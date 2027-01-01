/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's address bar actions. Firefox's quick actions provider matches what
 * the user types against each action's words and shows the action as a
 * button; ">" (or F2, SadimFeatures.sys.mjs) lists every action. Firefox's
 * QuickActionsLoaderDefault.load() calls load() here after adding its own
 * actions (patches/0090-sadim-features.patch).
 *
 * Labels and words live in browser/sadim/features.ftl: the label is
 * sadim-quickactions-<name>, the words sadim-quickactions-cmd-<name>, a comma
 * separated list. The Arabic words also list the English ones, so either
 * language finds an action.
 *
 * The Wasl add-on offers actions through a hook object it puts on the browser
 * window: SadimWasl.run(action, window), with action one of "summarise",
 * "translate", "explain-selection" or "ask-page". Each action is added once a
 * window has its hook: refresh() runs for every new window, and a feature that
 * sets its hook later calls SadimQuickActions.refresh() itself. The Tor window
 * action runs the Tools:SadimTorWindow command (patches/0061), which
 * TorStartup.onWindow disables in a build without tor.
 *
 * Wasl's selection actions (explain, translate) show only when the page has
 * selected text, as Wasl's own menu does; a whole page is translated by the
 * translate-page action, which is Firefox Translations.
 *
 * Two actions answer what people praise in other browsers
 * (docs/research/browser-ui-2026-12.md): copying the page's address with
 * the trackers Firefox knows taken out (Arc's Ctrl+Shift+C; here Alt+Shift+L,
 * SadimFeatures.sys.mjs, since Ctrl+Shift+C is the Inspector), and closing
 * the tabs of this space that no one opened for a week (Chrome's tab
 * declutter, Safari's "close tabs after one week"), only when asked. Each
 * says what it did in Firefox's confirmation hint under the address bar.
 *
 * Read later saves the page's article to this device, removes it, and opens
 * the list (SadimReadLater.sys.mjs; the competitor research of 2026-12-15).
 */

import { FEATURES_FTL } from "./SadimDates.sys.mjs";
import { MENA_PREF } from "./SadimRegion.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  SadimReadLater: "moz-src:///browser/components/sadimfeatures/SadimReadLater.sys.mjs",
});

ChromeUtils.defineLazyGetter(
  lazy,
  "l10n",
  () => new Localization([FEATURES_FTL], true)
);
ChromeUtils.defineLazyGetter(lazy, "ClipboardHelper", () =>
  Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper)
);
ChromeUtils.defineLazyGetter(lazy, "QueryStringStripper", () =>
  Cc["@mozilla.org/url-query-string-stripper;1"].getService(
    Ci.nsIURLQueryStringStripper
  )
);

/** Firefox's switch for "Copy Clean Link"; the copy action follows it. */
export const STRIP_ON_SHARE_PREF =
  "privacy.query_stripping.strip_on_share.enabled";

/** A tab nobody opened for this many days counts as unused. */
export const UNUSED_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const ICONS = "chrome://browser/skin/sadim/icons/";
const WASL_ICON = "chrome://browser/skin/sadim/wasl.svg";
/** Opens the private window with Tor (patches/0061, components/tor/modules/TorStartup.sys.mjs). */
const TOR_WINDOW_COMMAND = "Tools:SadimTorWindow";

/** Firefox's actions Sadim drops: both open Mozilla's pages (its help site and Firefox Labs). */
export const REMOVED_ACTIONS = ["help", "labs"];

/**
 * The hook object another Sadim feature put on a browser window, when it has
 * the method Sadim calls; otherwise null.
 *
 * @param {object} win A browser window.
 * @param {string} name The hook's global name, for example "SadimWasl".
 * @param {string} method The method Sadim calls on it.
 * @returns {object|null}
 */
export function hook(win, name, method) {
  let value = win?.[name];
  return typeof value?.[method] == "function" ? value : null;
}

/**
 * The words a -cmd- message lists, lowercased and trimmed, without blanks or
 * repeats, as Firefox's own loader reads its commands.
 *
 * @param {string} value
 * @returns {string[]}
 */
export function commandWords(value) {
  let words = (value ?? "").split(",").map(word => word.trim().toLowerCase());
  return [...new Set(words.filter(Boolean))];
}

const topWindow = () => lazy.BrowserWindowTracker.getTopWindow();
const selectedBrowser = () => topWindow()?.gBrowser.selectedBrowser;
const verticalTabs = () =>
  Services.prefs.getBoolPref("sidebar.verticalTabs", false);

const FOCUS_PREF = "sadim.focus.enabled";
const focusMode = () => Services.prefs.getBoolPref(FOCUS_PREF, false);

/** Runs a <command> of the window that picked the action. */
const command = id => (_queryContext, controller) => {
  controller.browserWindow.document.getElementById(id).doCommand();
};

/** Opens a Settings pane. */
const settings = pane => (_queryContext, controller) => {
  controller.browserWindow.openPreferences(pane);
};

/**
 * Whether the page in a tab has selected text Wasl can read: in the top
 * document of an http or https page, where Wasl reads a selection
 * (scripting.executeScript on the top frame). Asks the page's Finder actor,
 * the question Firefox's find bar asks to fill its field; only whether there
 * is text is kept, and the text goes nowhere.
 *
 * @param {object} browser A tab's <browser>.
 * @returns {Promise<boolean>}
 */
export async function pageHasSelection(browser) {
  let uri = browser?.currentURI;
  if (!uri || !(uri.schemeIs("http") || uri.schemeIs("https"))) {
    return false;
  }
  try {
    let actor = browser.browsingContext.currentWindowGlobal.getActor("Finder");
    let result = await actor.sendQuery("Finder:GetInitialSelection", {});
    // A selection in a subframe has an id here and no text; Wasl cannot read it.
    return !result?.focusedChildBrowserContextId && !!result?.selectedText;
  } catch {
    return false;
  }
}

/** Whether each window's selected tab had a selection when last checked. */
const selections = new WeakMap();

/**
 * Whether the copy action has an address to copy: a web page or a file, not
 * the new tab or Firefox's own pages.
 *
 * @param {nsIURI} [uri] The tab's address.
 */
export function canCopyAddress(uri) {
  return !!uri && ["http", "https", "file"].some(scheme => uri.schemeIs(scheme));
}

/**
 * The address the copy action puts on the clipboard, as the address bar's
 * "Copy Clean Link" does: the page's own address (reader view's original
 * page, no user name or password), less the tracking parameters Firefox's
 * strip list names when its switch is on. Arabic and other letters stay
 * letters (displaySpec), so the address reads the same where it is pasted.
 *
 * @param {nsIURI} uri The tab's address.
 * @param {{readable: function, strip: function|null}} how readable is the
 *   address bar's makeURIReadable; strip is the query string stripper's
 *   stripForCopyOrShare, or null when stripping is off. Either may throw.
 * @returns {string}
 */
export function cleanAddress(uri, { readable, strip }) {
  let shown = uri;
  try {
    shown = readable(uri) ?? uri;
  } catch {}
  if (strip) {
    try {
      shown = strip(shown) ?? shown;
    } catch {}
  }
  return shown.displaySpec;
}

/**
 * The tabs a window can close as unused: not opened for `days` days, and
 * none the user keeps on purpose or would miss now. Pinned tabs, tabs in a
 * group or a split view, the current tab, tabs playing sound and tabs hidden
 * from this space (another space's, or an add-on's) stay.
 *
 * @param {Iterable<{pinned: boolean, selected: boolean, group?: object|null,
 *   splitview?: object|null, soundPlaying?: boolean, hidden: boolean,
 *   lastAccessed: number}>} tabs The window's tabs.
 * @param {number} now The time, in ms since the epoch.
 * @param {number} [days]
 * @returns {Array} The tabs to close, in their order.
 */
export function unusedTabs(tabs, now, days = UNUSED_DAYS) {
  let before = now - days * DAY_MS;
  return [...tabs].filter(
    tab =>
      !tab.pinned &&
      !tab.selected &&
      !tab.group &&
      !tab.splitview &&
      !tab.soundPlaying &&
      !tab.hidden &&
      tab.lastAccessed > 0 &&
      tab.lastAccessed < before
  );
}

/**
 * Says what an action did in Firefox's confirmation hint, under the address
 * bar, or over the page when the toolbar is hidden (full screen). No moving
 * check mark: the words say it (docs/DESIGN.md, "Motion").
 *
 * @param {Window} win A browser window.
 * @param {string} messageId A message of features.ftl, which every browser
 *   window has (SadimFeatures.init).
 * @param {object} [options] ConfirmationHint.show's options.
 */
export function showConfirmation(win, messageId, options = {}) {
  let urlbar = win.gURLBar;
  let onToolbar = !!urlbar?.checkVisibility?.();
  // The field's box, not the address bar itself: a popup marks its anchor
  // "open", which on the address bar opens its list under the hint.
  let field = urlbar?.querySelector?.(".urlbar-input-container") ?? urlbar;
  let anchor = onToolbar ? field : win.gBrowser.selectedBrowser;
  win.ConfirmationHint?.show(anchor, messageId, {
    hideCheckmark: true,
    position: onToolbar ? "after_start" : "overlap",
    ...options,
  });
}

/**
 * Copies the current tab's address, cleaned (cleanAddress), and says so.
 *
 * @param {Window} win A browser window.
 * @returns {boolean} Whether there was an address to copy.
 */
export function copyAddress(win) {
  let uri = win.gBrowser.selectedBrowser?.currentURI;
  if (!canCopyAddress(uri)) {
    return false;
  }
  let strip = Services.prefs.getBoolPref(STRIP_ON_SHARE_PREF, false)
    ? u => lazy.QueryStringStripper.stripForCopyOrShare(u)
    : null;
  let address = cleanAddress(uri, {
    readable: u => win.gURLBar.makeURIReadable(u),
    strip,
  });
  lazy.ClipboardHelper.copyString(address);
  showConfirmation(win, "sadim-confirmation-hint-address-copied");
  return true;
}

/**
 * Closes the window's unused tabs (unusedTabs) at once, after Firefox's
 * usual question when there are more than Ctrl+Shift+T can bring back, and
 * says how many closed and how to reopen them.
 *
 * @param {Window} win A browser window.
 * @returns {number} How many tabs closed.
 */
export function closeUnusedTabs(win) {
  let { gBrowser } = win;
  let tabs = unusedTabs(gBrowser.tabs, Date.now());
  if (
    !tabs.length ||
    !gBrowser.warnAboutClosingTabs(
      tabs.length,
      gBrowser.closingTabsEnum.MULTI_SELECTED
    )
  ) {
    return 0;
  }
  // One batch, so Ctrl+Shift+T ("Reopen closed tabs") brings all of them back.
  gBrowser.removeTabs(tabs, { isUserTriggered: true });
  showConfirmation(win, "sadim-confirmation-hint-unused-closed", {
    l10nArgs: { tabCount: tabs.length },
    descriptionId: "sadim-confirmation-hint-unused-closed-undo",
    showDescription: true,
  });
  return tabs.length;
}

/** Asks Wasl to do something with the current page or its selection. */
const wasl = (action, { selection = false } = {}) => ({
  hook: ["SadimWasl", "run"],
  icon: WASL_ICON,
  isVisible: () => {
    let win = topWindow();
    return (
      !!hook(win, "SadimWasl", "run") &&
      (!selection || selections.get(win) === true)
    );
  },
  onPick: (_queryContext, controller) => {
    let win = controller.browserWindow;
    hook(win, "SadimWasl", "run")?.run(action, win);
  },
});

/**
 * Each action: the name of its strings in features.ftl, an icon, when it
 * shows, and what it does. Keys start with "sadim-" so they never meet one of
 * Firefox's.
 */
export const ACTIONS = {
  "sadim-privacy": {
    name: "privacy",
    icon: ICONS + "shield.svg",
    onPick: settings("privacy"),
  },
  "sadim-search-settings": {
    name: "search-settings",
    icon: ICONS + "search.svg",
    onPick: settings("search"),
  },
  "sadim-languages": {
    name: "languages",
    icon: ICONS + "globe.svg",
    onPick: settings("languages"),
  },
  "sadim-home": {
    name: "home",
    icon: ICONS + "house.svg",
    onPick: settings("home"),
  },
  "sadim-dates": {
    name: "dates",
    icon: ICONS + "calendar-days.svg",
    // Its settings, the Regional group, show only in MENA (SadimRegion.sys.mjs).
    isVisible: () => Services.prefs.getBoolPref(MENA_PREF, false),
    onPick: settings("languages-sadimRegional"),
  },
  "sadim-tabs": {
    name: "tabs",
    icon: ICONS + "scan-search.svg",
    onPick: (_queryContext, controller) => {
      let win = controller.browserWindow;
      // The address bar closes its list after a pick; search tabs ("%") after that.
      Services.tm.dispatchToMainThread(() =>
        win.gURLBar.search("%", { searchModeEntry: "shortcut" })
      );
    },
  },
  "sadim-duplicates": {
    name: "duplicates",
    icon: ICONS + "copy-x.svg",
    isVisible: () =>
      !!topWindow()?.gBrowser.getAllDuplicateTabsToClose().length,
    onPick: (_queryContext, controller) => {
      controller.browserWindow.gBrowser.removeAllDuplicateTabs();
    },
  },
  "sadim-unused": {
    name: "unused",
    icon: ICONS + "hourglass.svg",
    isVisible: () =>
      unusedTabs(topWindow()?.gBrowser.tabs ?? [], Date.now()).length > 0,
    onPick: (_queryContext, controller) => {
      closeUnusedTabs(controller.browserWindow);
    },
  },
  "sadim-copy-address": {
    name: "copy-address",
    icon: ICONS + "link.svg",
    isVisible: () => canCopyAddress(selectedBrowser()?.currentURI),
    onPick: (_queryContext, controller) => {
      copyAddress(controller.browserWindow);
    },
  },
  "sadim-sidebar-tabs": {
    name: "sidebar-tabs",
    icon: ICONS + "panel-left.svg",
    isVisible: () => !verticalTabs(),
    onPick: (_queryContext, controller) => {
      controller.browserWindow.SidebarController.toggleVerticalTabs();
    },
  },
  "sadim-top-tabs": {
    name: "top-tabs",
    icon: ICONS + "layout-panel-top.svg",
    isVisible: () => verticalTabs(),
    onPick: (_queryContext, controller) => {
      controller.browserWindow.SidebarController.toggleVerticalTabs();
    },
  },
  // Focus mode (tabs/SadimFocus.sys.mjs): on and off by its pref, which every window follows.
  "sadim-focus-on": {
    name: "focus-on",
    icon: ICONS + "panel-top.svg",
    isVisible: () => !focusMode(),
    onPick: () => {
      Services.prefs.setBoolPref(FOCUS_PREF, true);
    },
  },
  "sadim-focus-off": {
    name: "focus-off",
    icon: ICONS + "minimize-2.svg",
    isVisible: () => focusMode(),
    onPick: () => {
      Services.prefs.setBoolPref(FOCUS_PREF, false);
    },
  },
  "sadim-split": {
    name: "split",
    icon: ICONS + "columns-2.svg",
    isVisible: () => {
      let tab = topWindow()?.gBrowser.selectedTab;
      return (
        Services.prefs.getBoolPref("browser.tabs.splitView.enabled", true) &&
        !!tab &&
        !tab.pinned &&
        !tab.splitview
      );
    },
    onPick: (_queryContext, controller) => {
      controller.browserWindow.BrowserCommands.addTabSplitView();
    },
  },
  "sadim-unsplit": {
    name: "unsplit",
    icon: ICONS + "app-window.svg",
    isVisible: () => !!topWindow()?.gBrowser.selectedTab?.splitview,
    onPick: (_queryContext, controller) => {
      controller.browserWindow.BrowserCommands.separateTabSplitView();
    },
  },
  "sadim-reader": {
    name: "reader",
    icon: ICONS + "book-open-text.svg",
    isVisible: () => {
      let browser = selectedBrowser();
      return (
        !!browser &&
        (browser.isArticle ||
          browser.currentURI.spec.startsWith("about:reader"))
      );
    },
    onPick: command("View:ReaderView"),
  },
  "sadim-read-later": {
    name: "read-later",
    icon: ICONS + "bookmark-plus.svg",
    isVisible: () => !!lazy.SadimReadLater?.canSave(topWindow()),
    onPick: (_queryContext, controller) => {
      lazy.SadimReadLater.save(controller.browserWindow);
    },
  },
  "sadim-read-later-remove": {
    name: "read-later-remove",
    icon: ICONS + "bookmark-minus.svg",
    isVisible: () => !!lazy.SadimReadLater?.isSaved(topWindow()),
    onPick: (_queryContext, controller) => {
      lazy.SadimReadLater.remove(controller.browserWindow);
    },
  },
  "sadim-read-later-list": {
    name: "read-later-list",
    icon: ICONS + "library-big.svg",
    onPick: (_queryContext, controller) => {
      lazy.SadimReadLater.showList(controller.browserWindow);
    },
  },
  "sadim-translate-page": {
    name: "translate-page",
    icon: ICONS + "languages.svg",
    // Firefox enables and shows its Translate command when the page can be
    // translated (browser.js); the action follows it.
    isVisible: () => {
      let cmd = topWindow()?.document.getElementById("cmd_translate");
      return !!cmd && !cmd.hidden && !cmd.hasAttribute("disabled");
    },
    onPick: command("cmd_translate"),
  },
  "sadim-tor": {
    name: "tor",
    icon: ICONS + "shield-half.svg",
    isVisible: () => {
      let cmd = topWindow()?.document.getElementById(TOR_WINDOW_COMMAND);
      return !!cmd && !cmd.hasAttribute("disabled");
    },
    onPick: command(TOR_WINDOW_COMMAND),
  },
  "sadim-wasl-summarise": { name: "wasl-summarise", ...wasl("summarise") },
  "sadim-wasl-translate-selection": {
    name: "wasl-translate-selection",
    ...wasl("translate", { selection: true }),
  },
  "sadim-wasl-explain": {
    name: "wasl-explain",
    ...wasl("explain-selection", { selection: true }),
  },
  "sadim-wasl-ask": { name: "wasl-ask", ...wasl("ask-page") },
};

/**
 * The actions to offer for the given browser windows: every action without a
 * hook, and each hooked action once one window has its hook.
 *
 * @param {object[]} windows
 * @returns {string[]} Keys of ACTIONS.
 */
export function availableActions(windows) {
  return Object.entries(ACTIONS)
    .filter(
      ([, action]) =>
        !action.hook || windows.some(win => hook(win, ...action.hook))
    )
    .map(([key]) => key);
}

export const SadimQuickActions = {
  /** The provider, once load() ran; Firefox's quick actions provider. */
  provider: null,
  /** Keys of the actions added so far. */
  added: new Set(),
  /** The words of every action, by key, read once from features.ftl. */
  words: null,

  /**
   * Checks whether a window's selected tab has selected text, for Wasl's
   * selection actions. SadimFeatures runs it when the address bar gets focus
   * and before F2 opens the actions.
   *
   * @param {object} win A browser window.
   */
  async checkSelection(win) {
    selections.set(win, await pageHasSelection(win.gBrowser?.selectedBrowser));
  },

  /** The copy action, for its key (Alt+Shift+L, SadimFeatures.sys.mjs). */
  copyAddress,

  /**
   * Adds Sadim's actions to Firefox's provider and drops Mozilla's help and
   * Labs actions. Called once, by QuickActionsLoaderDefault.load().
   *
   * @param {object} provider ActionsProviderQuickActions.
   */
  async load(provider) {
    for (let key of REMOVED_ACTIONS) {
      if (provider.getAction(key)) {
        provider.removeAction(key);
      }
    }
    let keys = Object.keys(ACTIONS);
    let messages = await lazy.l10n.formatValues(
      keys.map(key => ({ id: `sadim-quickactions-cmd-${ACTIONS[key].name}` }))
    );
    this.words = new Map(keys.map((key, i) => [key, commandWords(messages[i])]));
    this.provider = provider;
    this.refresh();
  },

  /**
   * Adds the actions that can run now: hooked actions appear once a window
   * has the hook. Called by load() and for every new browser window.
   */
  refresh() {
    if (!this.provider) {
      return;
    }
    let windows = lazy.BrowserWindowTracker.orderedWindows;
    for (let key of availableActions(windows)) {
      if (this.added.has(key)) {
        continue;
      }
      let { name, icon, isVisible, onPick } = ACTIONS[key];
      this.provider.addAction(key, {
        commands: this.words.get(key),
        icon,
        label: `sadim-quickactions-${name}`,
        isVisible,
        onPick,
      });
      this.added.add(key);
    }
  },
};
