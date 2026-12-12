/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Where Sadim keeps the user's VPN connections and rules.
//
// sadim-vpn.json in the profile holds names, kinds, servers and rules, nothing
// secret. A connection's secret (a WireGuard file, which carries the private
// key, or a proxy password) is encrypted with OSKeyStore, Firefox's OS key
// storage (Windows Credential Manager, the macOS keychain, libsecret on Linux,
// else the profile's NSS key store), and only the cipher text is saved. No
// secret is ever written to prefs.

import { INHERIT, OFF } from "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  OSKeyStore: "resource://gre/modules/OSKeyStore.sys.mjs",
});

const FILE_NAME = "sadim-vpn.json";
const VERSION = 1;

function emptyData() {
  return {
    version: VERSION,
    connections: [],
    rules: { profile: OFF, private: INHERIT, containers: {} },
  };
}

export class SadimVPNStore {
  #data = emptyData();
  #path;

  constructor(path = PathUtils.join(PathUtils.profileDir, FILE_NAME)) {
    this.#path = path;
  }

  async load() {
    let data;
    try {
      data = await IOUtils.readJSON(this.#path);
    } catch (e) {
      if (!DOMException.isInstance(e) || e.name != "NotFoundError") {
        console.error("Sadim VPN: unreadable settings, starting empty", e);
      }
      data = null;
    }
    if (data?.version === VERSION && Array.isArray(data.connections)) {
      this.#data = {
        version: VERSION,
        connections: data.connections,
        rules: { ...emptyData().rules, ...data.rules },
      };
    }
  }

  async #save() {
    await IOUtils.writeJSON(this.#path, this.#data, {
      tmpPath: this.#path + ".tmp",
    });
  }

  get connections() {
    return this.#data.connections.map(({ secret, ...c }) => ({
      ...c,
      hasSecret: !!secret,
    }));
  }

  get rules() {
    return structuredClone(this.#data.rules);
  }

  get(id) {
    return this.connections.find(c => c.id == id) || null;
  }

  /**
   * Adds or replaces a connection. A secret of undefined keeps the stored one;
   * an empty string removes it.
   *
   * @param {object} connection {id, name, kind, host, port, username, details}
   * @param {string} [secret]
   */
  async put(connection, secret) {
    let index = this.#data.connections.findIndex(c => c.id == connection.id);
    let old = index >= 0 ? this.#data.connections[index] : null;
    let { hasSecret: _ignored, ...entry } = connection;
    if (secret === undefined) {
      entry.secret = old?.secret || "";
    } else {
      entry.secret = secret ? await lazy.OSKeyStore.encrypt(secret) : "";
    }
    if (index >= 0) {
      this.#data.connections[index] = entry;
    } else {
      this.#data.connections.push(entry);
    }
    await this.#save();
  }

  async remove(id) {
    this.#data.connections = this.#data.connections.filter(c => c.id != id);
    let rules = this.#data.rules;
    if (rules.profile == id) {
      rules.profile = OFF;
    }
    if (rules.private == id) {
      rules.private = INHERIT;
    }
    for (let key of Object.keys(rules.containers)) {
      if (rules.containers[key] == id) {
        delete rules.containers[key];
      }
    }
    await this.#save();
  }

  /**
   * @param {"profile"|"private"|number} scope All tabs, private windows or a
   *   container's userContextId.
   * @param {string} value A connection id, OFF or INHERIT.
   */
  async setRule(scope, value) {
    let rules = this.#data.rules;
    if (scope == "profile") {
      rules.profile = value == INHERIT ? OFF : value;
    } else if (scope == "private") {
      rules.private = value;
    } else if (value == INHERIT) {
      delete rules.containers[scope];
    } else {
      rules.containers[scope] = value;
    }
    await this.#save();
  }

  async secret(id) {
    let entry = this.#data.connections.find(c => c.id == id);
    if (!entry?.secret) {
      return "";
    }
    // encrypt() stores UTF-8 bytes and decrypt() returns them one character
    // per byte; turn them back into text.
    let bytes = await lazy.OSKeyStore.decrypt(entry.secret, "sadim-vpn");
    return new TextDecoder().decode(
      Uint8Array.from(bytes, ch => ch.charCodeAt(0))
    );
  }
}
