/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's built-in add-ons, at startup before the first window
 * (browser-before-ui-startup, sadimaddons.manifest).
 *
 * The Wasl panel. Firefox lists every builtin-addons/<name>/manifest.json in
 * built_in_addons.json and installs those as system add-ons: hidden from
 * Add-ons and themes, which listed Wasl only when its sidebar menu opened its
 * page directly (and lost it again on the way back to the list). Wasl is
 * packaged one folder deeper (extensions/wasl/jar.mn) and installed here as a
 * built-in add-on instead: listed, still privileged (its experiment API needs
 * that, and extensions.experiments.enabled stays locked off), and one the user
 * can turn off. Firefox's maybeInstallBuiltinAddon compares only versions, and
 * Wasl keeps 2.0.0 between builds, so it is installed again whenever the build
 * changes; a user who turned Wasl off keeps it off.
 *
 * Firefox's Light, Dark and Alpenglow themes. Sadim's own themes replace them
 * (SadimThemeConfig.sys.mjs). A profile that used one moves, once, to Sadim's
 * default theme in the same mode: Light sets light, Dark sets dark (Settings,
 * Appearance, Mode), Alpenglow follows the system. The three are then removed.
 */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  BuiltInThemes: "resource:///modules/BuiltInThemes.sys.mjs",
});

export const WASL_ID = "wasl@sadim";
export const WASL_URL = "resource://builtin-addons/sadim/wasl/";
export const DEFAULT_THEME_ID = "default-theme@mozilla.org";

const PREFS = Object.freeze({
  waslBuild: "sadim.wasl.installedBuildID",
  retired: "sadim.appearance.retiredFirefoxThemes",
  activeTheme: "extensions.activeThemeID",
  darkMode: "ui.systemUsesDarkTheme",
});

/** Firefox's built-in themes Sadim removes, with the mode each one stood for (null: follow the system). */
export const RETIRED_THEMES = new Map([
  ["firefox-compact-light@mozilla.org", 0],
  ["firefox-compact-dark@mozilla.org", 1],
  ["firefox-alpenglow@mozilla.org", null],
]);

export const SadimAddons = {
  beforeUIStartup() {
    // Not awaited: the category manager calls this synchronously, and the
    // first window must not wait for an add-on install.
    this.ensureWasl().catch(e => console.error("Sadim: installing Wasl", e));
    this.retireFirefoxThemes().catch(e =>
      console.error("Sadim: retiring Firefox's themes", e)
    );
  },

  async ensureWasl() {
    const buildID = Services.appinfo.appBuildID;
    const addon = await lazy.AddonManager.getAddonByID(WASL_ID);
    const listed = addon && addon.isBuiltin && !addon.hidden;
    if (listed && Services.prefs.getStringPref(PREFS.waslBuild, "") == buildID) {
      return;
    }
    // A built-in install turns the add-on on; remember the user's choice.
    const keepOff = !!(listed && addon.userDisabled);
    await lazy.AddonManager.installBuiltinAddon(WASL_URL);
    if (keepOff) {
      const installed = await lazy.AddonManager.getAddonByID(WASL_ID);
      await installed?.disable();
    }
    Services.prefs.setStringPref(PREFS.waslBuild, buildID);
  },

  async retireFirefoxThemes() {
    if (Services.prefs.getBoolPref(PREFS.retired, false)) {
      return;
    }
    const active = Services.prefs.getStringPref(
      PREFS.activeTheme,
      DEFAULT_THEME_ID
    );
    if (RETIRED_THEMES.has(active)) {
      const mode = RETIRED_THEMES.get(active);
      if (mode !== null && !Services.prefs.prefHasUserValue(PREFS.darkMode)) {
        Services.prefs.setIntPref(PREFS.darkMode, mode);
      }
      const theme = await lazy.AddonManager.getAddonByID(DEFAULT_THEME_ID);
      await theme?.enable();
    }
    for (const id of RETIRED_THEMES.keys()) {
      const theme = await lazy.AddonManager.getAddonByID(id);
      if (theme?.isBuiltin) {
        await theme.uninstall();
      }
    }
    Services.prefs.setBoolPref(PREFS.retired, true);
  },

  /** Turns on a theme from Settings, Appearance, installing Sadim's built-in themes first if this profile has not yet. */
  async enableTheme(id) {
    let theme = await lazy.AddonManager.getAddonByID(id);
    if (!theme) {
      await lazy.BuiltInThemes.ensureBuiltInThemes();
      theme = await lazy.AddonManager.getAddonByID(id);
    }
    await theme?.enable();
  },
};
