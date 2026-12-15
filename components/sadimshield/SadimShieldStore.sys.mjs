/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield's files in the profile, in the folder sadim-shield/:
 *
 *   state.json      what is installed, the update checks' validators and the
 *                   update history the update log shows
 *   manifest.json   the installed bundle's signed manifest, as downloaded
 *   emergency.json  the installed emergency file, as downloaded
 *   files/<sha256>  the lists and resources the manifest names, by hash
 *   hidden.json     the elements the person hid with "Hide this element",
 *                   {site: [selectors]}, normal windows only
 *
 * Every write goes to a temporary file first and is renamed into place, so a
 * crash leaves the old file or the new one, never half of one. A file is
 * named by its hash, so a new bundle shares unchanged lists with the old one,
 * and a file is never changed after it is written. docs/SHIELD.md section 6.
 */

const FOLDER = "sadim-shield";
const HISTORY_MAX = 60;

function emptyState() {
  return {
    version: 1,
    serial: 0,
    emergencySerial: 0,
    manifestEtag: "",
    emergencyEtag: "",
    lastCheck: 0,
    lastEmergencyCheck: 0,
    lastError: "",
    history: [],
  };
}

export class SadimShieldStore {
  #dir;
  #state = null;

  /** @param {string} [profileDir] Defaults to the profile folder. */
  constructor(profileDir = PathUtils.profileDir) {
    this.#dir = PathUtils.join(profileDir, FOLDER);
  }

  get dir() {
    return this.#dir;
  }

  #path(...parts) {
    return PathUtils.join(this.#dir, ...parts);
  }

  async #write(path, data) {
    await IOUtils.makeDirectory(PathUtils.parent(path), { ignoreExisting: true });
    if (typeof data == "string") {
      await IOUtils.writeUTF8(path, data, { tmpPath: `${path}.tmp` });
    } else {
      await IOUtils.write(path, data, { tmpPath: `${path}.tmp` });
    }
  }

  async #readText(path) {
    try {
      return await IOUtils.readUTF8(path);
    } catch (e) {
      if (DOMException.isInstance(e) && e.name == "NotFoundError") {
        return null;
      }
      throw e;
    }
  }

  /** The saved state, read once; a missing or broken file is a fresh start. */
  async state() {
    if (!this.#state) {
      let saved = null;
      try {
        saved = JSON.parse((await this.#readText(this.#path("state.json"))) ?? "null");
      } catch (e) {
        console.warn("SShield: state.json is unreadable; starting again", e);
      }
      this.#state = saved?.version == 1 ? { ...emptyState(), ...saved } : emptyState();
    }
    return this.#state;
  }

  /** Change the state and save it. */
  async update(changes) {
    const state = await this.state();
    Object.assign(state, changes);
    await this.#write(this.#path("state.json"), JSON.stringify(state));
    return state;
  }

  /** Add one entry to the update history, newest first. */
  async addHistory(entry) {
    const state = await this.state();
    const history = [{ at: Date.now(), ...entry }, ...state.history].slice(0, HISTORY_MAX);
    return this.update({ history });
  }

  readManifest() {
    return this.#readText(this.#path("manifest.json"));
  }

  readEmergency() {
    return this.#readText(this.#path("emergency.json"));
  }

  writeManifest(text) {
    return this.#write(this.#path("manifest.json"), text);
  }

  writeEmergency(text) {
    return this.#write(this.#path("emergency.json"), text);
  }

  async removeEmergency() {
    await IOUtils.remove(this.#path("emergency.json"), { ignoreAbsent: true });
  }

  /** Whether a file with this hash is already saved. */
  hasFile(sha256) {
    return IOUtils.exists(this.#path("files", sha256));
  }

  /** Save a downloaded file under its hash. The caller checked the hash. */
  writeFile(sha256, bytes) {
    return this.#write(this.#path("files", sha256), bytes);
  }

  async readFileText(sha256) {
    const text = await this.#readText(this.#path("files", sha256));
    if (text === null) {
      throw new Error(`file ${sha256} is missing`);
    }
    return text;
  }

  readFileBytes(sha256) {
    return IOUtils.read(this.#path("files", sha256));
  }

  /** Delete saved files no manifest in `keep` names. */
  async prune(keep) {
    const wanted = new Set(keep);
    let children = [];
    try {
      children = await IOUtils.getChildren(this.#path("files"));
    } catch {
      return;
    }
    for (const path of children) {
      if (!wanted.has(PathUtils.filename(path))) {
        await IOUtils.remove(path, { ignoreAbsent: true });
      }
    }
  }

  /**
   * The hidden elements, {site: [selectors]}; a missing or broken file is
   * none. Rejects when the file is there but could not be read, so the caller
   * does not save over it.
   */
  async readHidden() {
    const text = await this.#readText(this.#path("hidden.json"));
    try {
      const saved = JSON.parse(text ?? "{}");
      return saved && typeof saved == "object" && !Array.isArray(saved) ? saved : {};
    } catch (e) {
      console.warn("SShield: hidden.json is broken; no elements hidden", e);
      return {};
    }
  }

  writeHidden(sites) {
    return this.#write(this.#path("hidden.json"), JSON.stringify(sites));
  }

  /** Delete everything: used by Settings' "Reset SShield". */
  async clear() {
    this.#state = null;
    await IOUtils.remove(this.#dir, { recursive: true, ignoreAbsent: true });
  }
}
