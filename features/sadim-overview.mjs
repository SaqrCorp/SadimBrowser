/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, General: "Built into Sadim" («مدمج في سديم»), under Saqr ID at the
 * top of Settings (internal redesign notes, round 3). One tile per feature
 * Sadim adds to Firefox, each with the feature's state now in a few words,
 * read from its own preferences: SShield, the VPN handler, the Private window
 * with Tor, Wasl, the search engine, the tab layout, the memory and energy
 * savers and the address bar's quick actions. A tile opens the feature's
 * section, or the feature itself where it has no section (Wasl, the Tor
 * window, quick actions), so every feature is one click from the page Settings
 * opens on. Nothing here changes a setting.
 *
 * A tile's words never name keys (SadimBrowser #127,
 * docs/research/2026-12-18-settings-look.md): the keys for Wasl, the Tor window
 * and quick actions show at the tile's end while the pointer is on it or the
 * keyboard has focused it, and screen readers get them as the tile's keyboard
 * shortcut and description (showKeys), all read from the window's own <key>, so
 * they stay right when the keys change. The regional options have no tile
 * (owner, 2026-12-18): they are not a main feature, and stay in Settings,
 * Languages (features/sadim-regional.mjs).
 *
 * Imported by Firefox's account-sync.mjs, the General pane's module, and
 * listed first in that pane's groups (patches/0185-sadim-settings-pages.patch).
 * Below it, "Shortcuts" opens the two Firefox pages General has no door to: the cache and the site data, and the
 * saved passwords (owner, 2026-12-20).
 *
 * The tiles' look is theme/browser/themes/shared/sadim/settings.css.
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";
// Saqr ID, the group above this one in General (sadim-saqrid.mjs).
import "chrome://browser/content/preferences/config/sadim-saqrid.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  SadimFeatures: "moz-src:///browser/components/sadimfeatures/SadimFeatures.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  ShortcutUtils: "resource://gre/modules/ShortcutUtils.sys.mjs",
});

const FEATURES_FTL = { path: "browser/sadim/features.ftl", optional: true };
document.l10n.addResourceIds([FEATURES_FTL]);

const ICONS = "chrome://browser/skin/sadim/icons/";

/** The browser window Settings is in: Wasl, the Tor window and the address bar live there. */
function browserWindow() {
  return window.browsingContext.topChromeWindow;
}

/**
 * Re-render a tile when one of its preferences changes.
 *
 * @param {string[]} prefs Preference names the tile reads.
 * @returns {(emitChange: Function) => Function} A Setting `setup` callback.
 */
function watchPrefs(prefs) {
  return emitChange => {
    for (let pref of prefs) {
      Services.prefs.addObserver(pref, emitChange);
    }
    return () => {
      for (let pref of prefs) {
        Services.prefs.removeObserver(pref, emitChange);
      }
    };
  };
}

function boolPref(name, fallback = false) {
  return Services.prefs.getBoolPref(name, fallback);
}

/** aria-keyshortcuts' names for a <key>'s modifiers, and the order it writes them in. */
const ARIA_MODIFIERS = { control: "Control", ctrl: "Control", alt: "Alt", shift: "Shift", meta: "Meta" };
const ARIA_ORDER = ["Control", "Alt", "Shift", "Meta"];
/** XUL keycodes whose name is not the keycode in CamelCase, as "VK_PAGE_DOWN" is "PageDown" and "VK_F2" is "F2". */
const ARIA_KEYCODES = {
  VK_UP: "ArrowUp",
  VK_DOWN: "ArrowDown",
  VK_LEFT: "ArrowLeft",
  VK_RIGHT: "ArrowRight",
  VK_COMMA: ",",
  VK_PERIOD: ".",
};

/**
 * The keys of a <key> as aria-keyshortcuts writes them: the modifiers by their KeyboardEvent names, then the key
 * ("Control+Alt+W"; "Alt+Meta+W" on macOS, where accel is the Command key).
 *
 * @param {Element} key A <key> element.
 * @param {boolean} [mac] Whether accel is the Command key and access the Control key, as on macOS.
 * @returns {string} "" when the <key> names no key.
 */
export function ariaKeysOf(key, mac = Services.appinfo.OS == "Darwin") {
  let names = new Set();
  for (let modifier of (key.getAttribute("modifiers") ?? "").split(/[\s,]+/)) {
    if (modifier == "accel") {
      modifier = mac ? "meta" : "control";
    } else if (modifier == "access") {
      modifier = mac ? "control" : "alt";
    }
    if (ARIA_MODIFIERS[modifier]) {
      names.add(ARIA_MODIFIERS[modifier]);
    }
  }
  let keycode = key.getAttribute("keycode")?.toUpperCase();
  let main = keycode
    ? (ARIA_KEYCODES[keycode] ??
      keycode
        .replace(/^VK_/, "")
        .toLowerCase()
        .replace(/(?:^|_)(\w)/g, (_, letter) => letter.toUpperCase()))
    : key.getAttribute("key")?.toUpperCase();
  return main ? [...ARIA_ORDER.filter(name => names.has(name)), main].join("+") : "";
}

/**
 * The keys of a <key> in the browser window, as its menu writes them ("Ctrl+Alt+W"; "⌥⌘W" on macOS) and as
 * aria-keyshortcuts writes them; null when the window has no such key.
 *
 * @param {string|Element} keyRef The <key> element, or its id.
 * @returns {{ text: string, aria: string } | null}
 */
function shortcutOf(keyRef) {
  let key = typeof keyRef == "string" ? browserWindow()?.document.getElementById(keyRef) : keyRef;
  let text = key && lazy.ShortcutUtils.prettifyShortcut(key);
  return text ? { text, aria: ariaKeysOf(key) } : null;
}

const HTML_NS = "http://www.w3.org/1999/xhtml";

/**
 * Give a tile the keys of a <key>: shown at the end of its state's line in the muted tone while the pointer is on it
 * or the keyboard has focused it (settings.css, ::part(sadim-keys), ::part(sadim-text) and ::part(sadim-button)),
 * and to screen readers as its button's aria-keyshortcuts and description, the tile's "-keys" message ("Shortcut:
 * Ctrl+Alt+W"). The tile is Firefox's moz-box-button, which has a place for neither, so both go into its button
 * after it renders, outside the parts its template fills: the description before its arrow, the keys last in its
 * text, whose grid puts them beside the state. The button is a part too: keyboard focus is :focus-visible on the
 * button, while the tile around it only matches :focus. Every render of the tile calls this again, so the keys stay
 * those of the window's <key>.
 *
 * @param {object} config The tile's control config: its id and l10nId.
 * @param {string|Element} keyRef The <key> element in the browser window, or its id. An add-on's key has no id of its
 *   own (see WASL_KEYSET), so it is passed as the element.
 */
async function showKeys(config, keyRef) {
  let shortcut = shortcutOf(keyRef);
  // The tile renders after getControlConfig returns.
  await Promise.resolve();
  let tile = document.getElementById(config.id);
  await tile?.updateComplete;
  let button = tile?.buttonEl;
  let text = button?.querySelector(".text-content");
  if (!text) {
    return;
  }
  button.part.add("sadim-button");
  let words = button.querySelector("#sadim-keys-words");
  if (!words) {
    words = document.createElementNS(HTML_NS, "span");
    words.id = "sadim-keys-words";
    words.hidden = true;
    button.insertBefore(words, tile.navIcon);
  }
  document.l10n.setAttributes(words, `${config.l10nId}-keys`, { shortcut: shortcut?.text ?? "none" });
  button.setAttribute("aria-describedby", words.id);
  let keys = text.querySelector(".sadim-keys");
  if (!shortcut) {
    keys?.remove();
    text.part.remove("sadim-text");
    button.removeAttribute("aria-keyshortcuts");
    return;
  }
  if (!keys) {
    text.part.add("sadim-text");
    keys = document.createElementNS(HTML_NS, "span");
    keys.className = "sadim-keys";
    keys.setAttribute("part", "sadim-keys");
    keys.setAttribute("aria-hidden", "true");
    // Keys read left to right in Arabic too ("Ctrl+Alt+W"); the grid, not this, puts them at the line's end.
    keys.dir = "ltr";
    text.append(keys);
  }
  keys.textContent = shortcut.text;
  button.setAttribute("aria-keyshortcuts", shortcut.aria);
}

/**
 * Open a section of Settings, with the same call the section rail uses. "pane-subcategory" scrolls to the group or
 * row whose data-subcategory names it and draws the focus line round it, so a tile lands on what it describes.
 */
function openPane(pane) {
  return e => {
    e?.preventDefault();
    window.gotoPref(pane);
  };
}

Preferences.addSetting({
  id: "sadimOverviewShield",
  setup: watchPrefs(["sadim.shield.enabled", "sadim.shield.level"]),
  getControlConfig(config) {
    let state = boolPref("sadim.shield.enabled", true)
      ? Services.prefs.getStringPref("sadim.shield.level", "standard")
      : "off";
    return { ...config, l10nArgs: { state } };
  },
  onUserClick: openPane("paneSadimShield"),
});

Preferences.addSetting({
  id: "sadimOverviewVpn",
  setup: watchPrefs(["sadim.vpn.active"]),
  getControlConfig(config) {
    let state = boolPref("sadim.vpn.active") ? "on" : "off";
    return { ...config, l10nArgs: { state } };
  },
  onUserClick: openPane("paneSadimVpn"),
});

/** The Tor window's command, absent or hidden in a build without tor (patches/0061). */
function torMenuItem() {
  return browserWindow()?.document.getElementById("menu_newSadimTorWindow");
}

Preferences.addSetting({
  id: "sadimOverviewTor",
  visible: () => {
    let item = torMenuItem();
    return !!item && !item.hidden;
  },
  getControlConfig(config) {
    showKeys(config, "key_sadimTorWindow");
    return config;
  },
  onUserClick(e) {
    e?.preventDefault();
    browserWindow()?.document.getElementById("Tools:SadimTorWindow")?.doCommand();
  },
});

/**
 * Wasl's keys are the add-on's own, and the surface they open is ours. Wasl's button is the add-on's browser action
 * (`commands._execute_browser_action`, Ctrl+Alt+W, extensions/wasl/extension/manifest.json), the background turns a
 * click on it into `sadimWasl.togglePanel` (extension/background.js), and the API's parent script toggles the docked
 * panel with it (extension/api/parent.js; the panel is features/SadimWaslPanel.sys.mjs). Firefox builds one <key> per
 * add-on command into a keyset named after the add-on, and gives an id to a sidebar-action key only
 * (ExtensionShortcuts.sys.mjs in the build's omni.ja: `ext-keyset-id-${makeWidgetId(id)}` for the keyset, and
 * `ext-key-id-${makeWidgetId(id)}-sidebar-action` in buildKeyFromShortcut), so this key has no id of its own and is
 * found in that keyset. Wasl has one command, so the keyset holds one key.
 */
const WASL_KEYSET = "ext-keyset-id-wasl_sadim";

/**
 * Wasl's <key> in the browser window, or null: Firefox registers no keys for the add-on in a private window, where it
 * is not allowed, and a build without the add-on has no keyset at all.
 */
function waslKey() {
  return browserWindow()?.document.querySelector(`#${WASL_KEYSET} > key`) ?? null;
}

Preferences.addSetting({
  id: "sadimOverviewWasl",
  // Hidden because the tile has no action yet: Wasl has no Settings section, and this tile's click should open the
  // panel (features/SadimWaslPanel.sys.mjs). It comes back with that click, not with a command: the sidebar command the
  // tile was built on is gone (09cbaa3). The click is these three lines, left out because a Wasl tile is a surface the
  // owner has not asked for (2026-12-21):
  //   onUserClick(e) {
  //     e?.preventDefault();
  //     browserWindow()?.gSadimWaslPanel?.toggle();
  //   },
  visible: () => false,
  getControlConfig(config) {
    showKeys(config, waslKey());
    return config;
  },
});

Preferences.addSetting({
  id: "sadimOverviewSearch",
  setup(emitChange) {
    let observe = (subject, topic, data) => {
      if (data == "engine-default") {
        emitChange();
      }
    };
    Services.obs.addObserver(observe, "browser-search-engine-modified");
    // The first render can come before the search service has read its engines.
    lazy.SearchService.promiseInitialized.then(emitChange, () => {});
    return () => Services.obs.removeObserver(observe, "browser-search-engine-modified");
  },
  getControlConfig(config) {
    let engine = "";
    if (lazy.SearchService.isInitialized) {
      engine = lazy.SearchService.defaultEngine?.name ?? "";
    }
    return { ...config, l10nArgs: { engine } };
  },
  onUserClick: openPane("paneSearch"),
});

Preferences.addSetting({
  id: "sadimOverviewTabs",
  setup: watchPrefs(["sidebar.verticalTabs"]),
  getControlConfig(config) {
    let vertical = boolPref("sidebar.verticalTabs");
    return {
      ...config,
      iconSrc: ICONS + (vertical ? "panel-left.svg" : "panel-top.svg"),
      l10nArgs: { layout: vertical ? "sidebar" : "top" },
    };
  },
  onUserClick: openPane("paneTabsBrowsing-layout"),
});

Preferences.addSetting({
  id: "sadimOverviewSavers",
  setup: watchPrefs(["sadim.memorysaver.enabled", "sadim.energysaver.enabled"]),
  getControlConfig(config) {
    let memory = boolPref("sadim.memorysaver.enabled");
    let energy = boolPref("sadim.energysaver.enabled");
    let state = memory && energy ? "both" : memory ? "memory" : energy ? "energy" : "off";
    return { ...config, l10nArgs: { state } };
  },
  onUserClick: openPane("paneTabsBrowsing-sadimSavers"),
});

/**
 * Firefox's own pages that General has no door to (owner, 2026-12-20: "add shortcuts in general settings, the cache
 * and the cookies in one button that takes you to their page, and a passwords button"). Neither changes anything here:
 * the cache and the site data open the privacy pane that owns them, and the passwords open Firefox's own list.
 */
Preferences.addSetting({
  id: "sadimShortcutSiteData",
  onUserClick: openPane("panePrivacy"),
});

Preferences.addSetting({
  id: "sadimShortcutPasswords",
  onUserClick(e) {
    e?.preventDefault();
    browserWindow()?.openTrustedLinkIn("about:logins", "tab");
  },
});

/** The address bar's list of actions, opened as F2 opens it (features/SadimFeatures.sys.mjs). */
Preferences.addSetting({
  id: "sadimOverviewActions",
  getControlConfig(config) {
    showKeys(config, "key_sadimActions");
    return config;
  },
  onUserClick(e) {
    e?.preventDefault();
    let win = browserWindow();
    if (!win?.gURLBar) {
      return;
    }
    lazy.SadimFeatures.openActions(win);
  },
});

SettingGroupManager.registerGroups({
  sadimOverview: {
    l10nId: "sadim-overview-group",
    headingLevel: 2,
    items: [
      { id: "sadimOverviewShield", l10nId: "sadim-overview-shield", control: "moz-box-button", iconSrc: ICONS + "shield-check.svg" },
      { id: "sadimOverviewVpn", l10nId: "sadim-overview-vpn", control: "moz-box-button", iconSrc: ICONS + "network.svg" },
      { id: "sadimOverviewTor", l10nId: "sadim-overview-tor", control: "moz-box-button", iconSrc: ICONS + "globe-lock.svg" },
      { id: "sadimOverviewWasl", l10nId: "sadim-overview-wasl", control: "moz-box-button", iconSrc: "chrome://browser/skin/sadim/wasl.svg" },
      { id: "sadimOverviewSearch", l10nId: "sadim-overview-search", control: "moz-box-button", iconSrc: ICONS + "search.svg" },
      { id: "sadimOverviewTabs", l10nId: "sadim-overview-tabs", control: "moz-box-button", iconSrc: ICONS + "panel-top.svg" },
      { id: "sadimOverviewSavers", l10nId: "sadim-overview-savers", control: "moz-box-button", iconSrc: ICONS + "gauge.svg" },
      { id: "sadimOverviewActions", l10nId: "sadim-overview-actions", control: "moz-box-button", iconSrc: ICONS + "command.svg" },
    ],
  },
  sadimShortcuts: {
    l10nId: "sadim-shortcuts-group",
    headingLevel: 2,
    items: [
      { id: "sadimShortcutSiteData", l10nId: "sadim-shortcuts-sitedata", control: "moz-box-button", iconSrc: ICONS + "trash.svg" },
      { id: "sadimShortcutPasswords", l10nId: "sadim-shortcuts-passwords", control: "moz-box-button", iconSrc: ICONS + "key-round.svg" },
    ],
  },
});
