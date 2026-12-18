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
 * A tile's words never name keys (owner, 2026-12-18): the keys for Wasl, the
 * Tor window and quick actions are in the tile's tooltip, read from the
 * window's own <key>, so they stay right when the keys change. The regional
 * options have no tile: they are not a main feature, and stay in Settings,
 * Languages (features/sadim-regional.mjs).
 *
 * Imported by Firefox's account-sync.mjs, the General pane's module, and
 * listed first in that pane's groups (patches/0185-sadim-settings-pages.patch).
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

/**
 * The keys of a <key> in the browser window as its menu writes them ("Ctrl+Alt+W"; "⌥⌘W" on macOS), for a tile's
 * tooltip; "none" when the window has no such key, and the tooltip is then empty.
 *
 * @param {string} keyId The id of the <key> element.
 * @returns {string}
 */
function shortcutOf(keyId) {
  let key = browserWindow()?.document.getElementById(keyId);
  return (key && lazy.ShortcutUtils.prettifyShortcut(key)) || "none";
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
    return { ...config, l10nArgs: { shortcut: shortcutOf("key_sadimTorWindow") } };
  },
  onUserClick(e) {
    e?.preventDefault();
    browserWindow()?.document.getElementById("Tools:SadimTorWindow")?.doCommand();
  },
});

/**
 * The Wasl panel is the built-in add-on's sidebar (patches/0041, 0155). Its keys are the add-on's
 * _execute_sidebar_action command, whose <key> Firefox names after the sidebar (ExtensionShortcuts.sys.mjs).
 */
const WASL_SIDEBAR = "wasl_sadim-sidebar-action";

Preferences.addSetting({
  id: "sadimOverviewWasl",
  visible: () => !!browserWindow()?.SidebarController?.sidebars?.has(WASL_SIDEBAR),
  getControlConfig(config) {
    return { ...config, l10nArgs: { shortcut: shortcutOf("ext-key-id-" + WASL_SIDEBAR) } };
  },
  onUserClick(e) {
    e?.preventDefault();
    browserWindow()?.SidebarController.show(WASL_SIDEBAR);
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

/** The address bar's list of actions, opened as F2 opens it (features/SadimFeatures.sys.mjs). */
Preferences.addSetting({
  id: "sadimOverviewActions",
  getControlConfig(config) {
    return { ...config, l10nArgs: { shortcut: shortcutOf("key_sadimActions") } };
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
});
