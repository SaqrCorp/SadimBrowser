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
 */

import { FEATURES_FTL } from "./SadimDates.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
});

ChromeUtils.defineLazyGetter(
  lazy,
  "l10n",
  () => new Localization([FEATURES_FTL], true)
);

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
    icon: ICONS + "panel-top.svg",
    isVisible: () => verticalTabs(),
    onPick: (_queryContext, controller) => {
      controller.browserWindow.SidebarController.toggleVerticalTabs();
    },
  },
  "sadim-split": {
    name: "split",
    icon: ICONS + "columns-2.svg",
    isVisible: () => {
      let tab = topWindow()?.gBrowser.selectedTab;
      return (
        Services.prefs.getBoolPref("browser.tabs.splitView.enabled", false) &&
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
