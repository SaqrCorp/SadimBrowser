/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Where the Tor window keeps its files. Everything lives in one folder next
// to the main profile's local data:
//
//   <main ProfLD>/tor-window/
//     profile/       the Tor window's own Sadim profile (private browsing only)
//     tor/           tor's data: guards and consensus, kept so the entry
//                    guards stay the same between sessions, as tor intends
//     bridges.json   the bridge choice, shared by Settings and about:sadim-tor
//     settings.json  the security level and the other Tor window choices,
//                    shared the same way (TorConfig.normalizeSettings)
//
// The bundled tor sits in the browser app folder, <install>/browser/tor/.

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import {
  BRIDGE_TYPES,
  normalizeSettings,
  parseBridgeLines,
} from "resource:///modules/sadimtor/TorConfig.sys.mjs";

const IS_WIN = AppConstants.platform == "win";

function binDir() {
  return PathUtils.join(Services.dirsvc.get("XCurProcD", Ci.nsIFile).path, "tor");
}

function exePath(bin) {
  return PathUtils.join(bin, IS_WIN ? "tor.exe" : "tor");
}

function layout(root) {
  let bin = binDir();
  let data = PathUtils.join(root, "tor");
  return {
    root,
    profile: PathUtils.join(root, "profile"),
    data,
    bridges: PathUtils.join(root, "bridges.json"),
    settings: PathUtils.join(root, "settings.json"),
    portFile: PathUtils.join(data, "control-port"),
    cookie: PathUtils.join(data, "control_auth_cookie"),
    empty: PathUtils.join(data, "torrc-empty"),
    bin,
    exe: exePath(bin),
    ptConfig: PathUtils.join(bin, "pluggable_transports", "pt_config.json"),
    ptRelative: IS_WIN ? "pluggable_transports\\" : "pluggable_transports/",
  };
}

export const TorPaths = {
  /** Paths as the main Sadim process sees them. */
  forMainInstance() {
    return layout(
      PathUtils.join(Services.dirsvc.get("ProfLD", Ci.nsIFile).path, "tor-window")
    );
  },

  /** Paths inside the Tor window's process: its profile is <root>/profile. */
  forTorInstance() {
    return layout(PathUtils.parent(Services.dirsvc.get("ProfD", Ci.nsIFile).path));
  },

  /** True when this build ships tor. */
  async bundled() {
    return IOUtils.exists(exePath(binDir()));
  },

  /**
   * @param {string} path
   * @returns {Promise<{type: string, custom: string}>}
   */
  async readBridges(path) {
    try {
      let saved = await IOUtils.readJSON(path);
      if (BRIDGE_TYPES.includes(saved?.type)) {
        return { type: saved.type, custom: String(saved.custom ?? "") };
      }
    } catch (e) {}
    return { type: "none", custom: "" };
  },

  /**
   * Save a choice. Custom lines are saved as typed, minus lines that are not
   * bridges, which the caller has already shown as an error.
   *
   * @param {string} path
   * @param {{type: string, custom?: string}} choice
   */
  async writeBridges(path, choice) {
    if (!BRIDGE_TYPES.includes(choice?.type)) {
      throw new Error("unknown bridge type");
    }
    let custom = parseBridgeLines(choice.custom).lines.join("\n");
    await IOUtils.makeDirectory(PathUtils.parent(path));
    await IOUtils.writeJSON(path, { type: choice.type, custom }, {
      tmpPath: path + ".tmp",
    });
  },

  /**
   * @param {string} path
   * @returns {Promise<object>} normalized, see TorConfig.DEFAULT_SETTINGS
   */
  async readSettings(path) {
    try {
      return normalizeSettings(await IOUtils.readJSON(path));
    } catch (e) {
      return normalizeSettings(null);
    }
  },

  /**
   * Save some settings, keeping the others.
   *
   * @param {string} path
   * @param {object} changes
   */
  async writeSettings(path, changes) {
    let settings = normalizeSettings({ ...(await this.readSettings(path)), ...changes });
    await IOUtils.makeDirectory(PathUtils.parent(path));
    await IOUtils.writeJSON(path, settings, { tmpPath: path + ".tmp" });
    return settings;
  },
};
