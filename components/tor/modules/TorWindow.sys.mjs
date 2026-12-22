/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Opens a Private window with Tor from the main Sadim process. The window is
// a second Sadim process on its own profile (TorPaths), so it shares no
// cookie, cache, history, permission or connection with the user's other
// windows. A second open while it runs reaches the running process through
// Firefox's remote service and opens a new window there.

import { TorPaths } from "resource:///modules/sadimtor/TorPaths.sys.mjs";
import {
  TorControl,
  applyBridgesTo,
} from "resource:///modules/sadimtor/TorControl.sys.mjs";
import {
  parseBootstrap,
  parsePortFile,
  securityLevelPrefs,
  settingsUserJS,
} from "resource:///modules/sadimtor/TorConfig.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  NetUtil: "resource://gre/modules/NetUtil.sys.mjs",
});

const PREFS_URL = "chrome://browser/content/sadimtor/tor-window-prefs.js";

export const TorWindow = {
  /** True in the Tor window's own process. */
  get isTorInstance() {
    return Services.prefs.getBoolPref("sadim.tor.window.instance", false);
  },

  /**
   * Open a Tor window, optionally at an http(s) address.
   *
   * @param {string} [url]
   */
  async open(url) {
    if (this.isTorInstance) {
      let win = Services.wm.getMostRecentBrowserWindow();
      if (url) {
        win?.openTrustedLinkIn(url, "tab");
      } else {
        win?.OpenBrowserWindow();
      }
      return;
    }
    if (!(await TorPaths.bundled())) {
      throw new Error("this build has no tor");
    }
    let paths = TorPaths.forMainInstance();
    await IOUtils.makeDirectory(paths.profile, { permissions: 0o700 });
    await IOUtils.writeUTF8(
      PathUtils.join(paths.profile, "user.js"),
      this._userJS(await TorPaths.readSettings(paths.settings))
    );

    let args = ["--profile", paths.profile];
    if (url) {
      let parsed = URL.parse(url);
      if (!parsed || !["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("a Tor window opens http and https addresses only");
      }
      args.push("--new-tab", parsed.href);
    }
    let proc = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
    proc.init(Services.dirsvc.get("XREExeF", Ci.nsIFile));
    proc.startHidden = false;
    proc.runwAsync(args, args.length);
  },

  // The Tor window's preferences, rewritten before every launch so nothing
  // changed inside the Tor window outlives it. The interface language and the
  // light or dark look follow the main window's; the security level and the
  // page language come from settings.json.
  _userJS(settings) {
    let channel = lazy.NetUtil.newChannel({
      uri: PREFS_URL,
      loadUsingSystemPrincipal: true,
    });
    let text = lazy.NetUtil.readInputStreamToString(
      channel.open(),
      channel.contentLength,
      { charset: "UTF-8" }
    );
    let locale = Services.prefs.getStringPref("intl.locale.requested", "");
    text += `\n// From settings.json at launch (TorConfig.settingsUserJS).\n`;
    text += settingsUserJS(settings);
    text += `\n// Copied from the main profile at launch.\n`;
    text += `user_pref("intl.locale.requested", ${JSON.stringify(locale)});\n`;
    // The main window's light or dark look, however it was chosen (the
    // system, a theme or Settings), so the Tor window's frame and its own
    // pages match it. Its own profile has no theme choice to follow. Sites
    // still see light: resistFingerprinting reports it to every page.
    let win = Services.wm.getMostRecentWindow("navigator:browser");
    if (win) {
      let dark = win.matchMedia("(prefers-color-scheme: dark)").matches;
      text += `user_pref("ui.systemUsesDarkTheme", ${dark ? 1 : 0});\n`;
    }
    return text;
  },

  /**
   * Connect to the running Tor window's tor, or return null when there is
   * none. The caller closes the connection.
   *
   * @param {(line: string) => void} [onEvent]
   */
  async connect(onEvent) {
    let paths = this.isTorInstance
      ? TorPaths.forTorInstance()
      : TorPaths.forMainInstance();
    try {
      let port = parsePortFile(await IOUtils.readUTF8(paths.portFile));
      if (!port) {
        return null;
      }
      return await TorControl.connect(port, paths.cookie, onEvent);
    } catch (e) {
      return null;
    }
  },

  /**
   * The running Tor window's connection, for Settings.
   *
   * @returns {Promise<{running: boolean, progress: number, tag: string, summary: string, warning: string|null, error?: boolean}>}
   */
  async status() {
    let paths = this.isTorInstance
      ? TorPaths.forTorInstance()
      : TorPaths.forMainInstance();
    let control;
    try {
      if (!(await IOUtils.exists(paths.portFile))) {
        return { running: false, progress: 0, tag: "", summary: "", warning: null };
      }
      let port = parsePortFile(await IOUtils.readUTF8(paths.portFile));
      if (!port) {
        throw new Error("invalid Tor control port file");
      }
      control = await TorControl.connect(port, paths.cookie);
      let phase = parseBootstrap(await control.getInfo("status/bootstrap-phase"));
      return {
        running: true,
        progress: phase?.progress ?? 0,
        tag: phase?.tag ?? "",
        summary: phase?.summary ?? "",
        warning: phase?.warning ?? null,
      };
    } catch (e) {
      return { running: false, progress: 0, tag: "", summary: "", warning: null, error: true };
    } finally {
      control?.close();
    }
  },

  _paths() {
    return this.isTorInstance ? TorPaths.forTorInstance() : TorPaths.forMainInstance();
  },

  bridgesPath() {
    return this._paths().bridges;
  },

  readSettings() {
    return TorPaths.readSettings(this._paths().settings);
  },

  /**
   * Save some of the Tor window's settings. In the Tor window they apply at
   * once; from Settings they apply when the next Tor window opens, because
   * its preferences are written at launch.
   *
   * @param {object} changes
   */
  async saveSettings(changes) {
    let settings = await TorPaths.writeSettings(this._paths().settings, changes);
    if (this.isTorInstance) {
      applySettings(settings);
    }
    return settings;
  },

  readBridges() {
    return TorPaths.readBridges(this.bridgesPath());
  },

  /**
   * Save a bridge choice and, when a Tor window is running, switch its tor
   * to it now.
   *
   * @param {{type: string, custom?: string}} choice
   */
  async saveBridges(choice) {
    await TorPaths.writeBridges(this.bridgesPath(), choice);
    let saved = await this.readBridges();
    if (this.isTorInstance) {
      let { TorProcess } = ChromeUtils.importESModule(
        "resource:///modules/sadimtor/TorProcess.sys.mjs"
      );
      await TorProcess.applyBridges(saved);
      return;
    }
    let control = await this.connect();
    if (control) {
      try {
        await applyBridgesTo(control, saved, TorPaths.forMainInstance());
      } finally {
        control.close();
      }
    }
  },
};

/**
 * Apply settings to the running Tor window's preferences, as
 * TorConfig.settingsUserJS writes them at launch.
 *
 * @param {object} settings normalized
 */
export function applySettings(settings) {
  for (let [name, value] of securityLevelPrefs(settings.securityLevel)) {
    if (value === null) {
      Services.prefs.clearUserPref(name);
    } else if (typeof value == "boolean") {
      Services.prefs.setBoolPref(name, value);
    } else {
      Services.prefs.setIntPref(name, value);
    }
  }
  Services.prefs.setStringPref("sadim.tor.securityLevel", settings.securityLevel);
  // 2 makes Firefox set intl.accept_languages to English; 1 leaves it, so
  // clear what 2 set.
  let english = settings.englishPages != "no";
  Services.prefs.setIntPref("privacy.spoof_english", english ? 2 : 1);
  if (!english) {
    Services.prefs.clearUserPref("intl.accept_languages");
  }
}
