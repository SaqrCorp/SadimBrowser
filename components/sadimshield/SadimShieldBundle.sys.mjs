/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield's updates: fetch the signed manifest and emergency file,
 * download the lists they name, compile a new engine off the main thread,
 * check it with the manifest's canaries, and put it into use. Requests that
 * start afterwards use the new engine; no restart, no app update.
 *
 * Every step can fail, and a failure keeps the engine already in use. The
 * order of checks follows docs/SHIELD.md section 6.4: signature, format and
 * age, newer serial, rollout bucket, rule-count drop, file sizes and hashes,
 * compile, canaries, then install.
 */

import {
  LEVELS,
  LIMITS,
  PINNED_KEYS,
  TEST_PUBLIC_KEY,
  emergencyDangerousList,
  emergencyNotes,
  failedCanaries,
  isNewer,
  inRollout,
  listsForLevel,
  parseEmergency,
  parseManifest,
  sha256Hex,
  shrunkLists,
  updateNotes,
  verifyEnvelope,
} from "moz-src:///browser/components/sadimshield/SadimShieldRules.sys.mjs";
// The stand-ins and scriptlets, in the adblock crate's format, shipped with
// this build rather than with the signed bundle (docs/SHIELD.md section 6.7).
// A bundle may still name a resources file while the deployed one rotates
// out; it is ignored here, because scriptlets that arrive with a signed
// update are code in every tab.
import SHIPPED_RESOURCES from "moz-src:///browser/components/sadimshield/resources/generated.mjs";

/** The shipped resources as the engine's JSON, built once per process. */
let shippedResourcesJSON = null;
function shippedResources() {
  if (shippedResourcesJSON === null) {
    shippedResourcesJSON = JSON.stringify(SHIPPED_RESOURCES);
  }
  return shippedResourcesJSON;
}

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

const FETCH_TIMEOUT_MS = 60 * 1000;

/** Why an update was not installed; shown in Settings and the update log. */
export class UpdateRefused extends Error {
  constructor(reason, detail = "") {
    super(detail ? `${reason}: ${detail}` : reason);
    this.name = "UpdateRefused";
    this.reason = reason;
  }
}

async function download(url, { etag = "", maxBytes, signal }) {
  const headers = {};
  if (etag) {
    headers["If-None-Match"] = etag;
  }
  const response = await fetch(url, {
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    redirect: "error",
    headers,
    signal,
  });
  if (response.status == 304) {
    return { notModified: true };
  }
  if (response.status == 404) {
    return { missing: true };
  }
  if (!response.ok) {
    throw new UpdateRefused("network", `HTTP ${response.status} for ${url}`);
  }
  const length = Number(response.headers.get("content-length") || 0);
  if (length > maxBytes) {
    throw new UpdateRefused("too-large", url);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > maxBytes) {
    throw new UpdateRefused("too-large", url);
  }
  return { bytes, etag: response.headers.get("etag") || "" };
}

export class SadimShieldUpdater {
  #store;
  #service;
  #settings;
  #queue = Promise.resolve();
  // What is in use: {manifest, emergency, lists} or null.
  #installed = null;

  /**
   * @param {object} options
   * @param {SadimShieldStore} options.store
   * @param {nsISadimShield} options.service
   * @param {() => object} options.settings Returns {server, level, disabled,
   *   dangerous, debug, testKey, bucket}, read when each step runs.
   */
  constructor({ store, service, settings }) {
    this.#store = store;
    this.#service = service;
    this.#settings = settings;
  }

  get installed() {
    return this.#installed;
  }

  /** Whether any key can verify a bundle: false only in a build with no pinned key. */
  get canVerify() {
    return this.#keys().length > 0;
  }

  #keys() {
    return this.#settings().testKey ? [...PINNED_KEYS, TEST_PUBLIC_KEY] : PINNED_KEYS;
  }

  /** Run one step at a time; a failed step does not block the next. */
  #enqueue(step) {
    const run = this.#queue.then(step);
    this.#queue = run.catch(() => {});
    return run;
  }

  #url(path) {
    const server = this.#settings().server;
    if (!server.startsWith("https://")) {
      throw new UpdateRefused("server", "the server address must be https");
    }
    return new URL(path, server.endsWith("/") ? server : `${server}/`).href;
  }

  async #fetch(path, options) {
    const controller = new AbortController();
    const timer = lazy.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      return await download(this.#url(path), { ...options, signal: controller.signal });
    } catch (e) {
      if (e instanceof UpdateRefused) {
        throw e;
      }
      throw new UpdateRefused("network", e.message);
    } finally {
      lazy.clearTimeout(timer);
    }
  }

  async #verifyManifest(text, { allowExpired = false } = {}) {
    const verified = await verifyEnvelope(text, this.#keys(), LIMITS.manifestBytes);
    if (!verified) {
      throw new UpdateRefused("signature", "manifest");
    }
    try {
      return parseManifest(verified.payload, allowExpired ? { now: Date.parse(verified.payload.issued) } : {});
    } catch (e) {
      throw new UpdateRefused("format", e.message);
    }
  }

  async #verifyEmergency(text) {
    const verified = await verifyEnvelope(text, this.#keys(), LIMITS.emergencyBytes * 2);
    if (!verified) {
      throw new UpdateRefused("signature", "emergency");
    }
    try {
      return parseEmergency(verified.payload);
    } catch (e) {
      throw new UpdateRefused("format", e.message);
    }
  }

  /** Download the files of a manifest that are not saved yet. */
  async #downloadFiles(manifest) {
    // Only the lists. A resources file named by a bundle is not downloaded:
    // the stand-ins and scriptlets come with this build (shippedResources).
    const files = [...manifest.lists];
    for (const file of files) {
      if (await this.#store.hasFile(file.sha256)) {
        continue;
      }
      const { bytes, missing, notModified } = await this.#fetch(file.path, {
        maxBytes: file.bytes,
      });
      if (missing || notModified || !bytes) {
        throw new UpdateRefused("missing-file", file.path);
      }
      if (bytes.length != file.bytes || (await sha256Hex(bytes)) != file.sha256) {
        throw new UpdateRefused("hash", file.path);
      }
      await this.#store.writeFile(file.sha256, bytes);
    }
  }

  /** Compile the lists of a manifest, with emergency rules, into an engine. */
  async #compile(manifest, emergency) {
    const { level, disabled, dangerous, debug } = this.#settings();
    const lists = listsForLevel(manifest, level, disabled, { dangerous });
    const texts = [];
    for (const list of lists) {
      texts.push(await this.#store.readFileText(list.sha256));
    }
    // Urgent dangerous sites from the emergency file, looked up with the
    // bundle's own dangerous lists.
    const urgent = level in LEVELS ? emergencyDangerousList(emergency, { dangerous }) : null;
    if (urgent) {
      lists.push(urgent);
      texts.push(urgent.text);
    }
    const resources = shippedResources();
    try {
      return await this.#service.compile(
        lists.map(l => l.id),
        lists.map(l => l.category),
        texts,
        lists.map(l => l.trusted),
        emergency?.rules ?? "",
        resources,
        debug
      );
    } catch (e) {
      throw new UpdateRefused("compile", e?.message ?? String(e));
    }
  }

  /**
   * Check an engine with the canaries. Only lists at the current level were
   * compiled, so a canary is checked only when its list is in the build.
   */
  #checkCanaries(engine, manifest) {
    const { level, disabled, dangerous } = this.#settings();
    const compiled = new Set(
      listsForLevel(manifest, level, disabled, { dangerous }).map(l => l.id)
    );
    const applies = c => !c.list || compiled.has(c.list);
    const failures = failedCanaries(
      (url, source, type) => JSON.parse(engine.checkUrl(url, source, type)),
      {
        block: manifest.canaries.block.filter(applies),
        allow: manifest.canaries.allow.filter(applies),
      }
    );
    if (failures.length) {
      throw new UpdateRefused("canary", failures.slice(0, 3).join("; "));
    }
  }

  #install(engine, manifest, emergency) {
    this.#service.install(engine);
    this.#installed = { manifest, emergency, engine };
    Services.obs.notifyObservers(null, "sadim-shield-installed");
  }

  /**
   * Load and compile what is saved, at startup or after a Settings change.
   * An expired bundle still loads: old rules protect more than none. An
   * expired emergency file does not: its rules were meant to be short-lived.
   */
  loadSaved() {
    return this.#enqueue(async () => {
      const text = await this.#store.readManifest();
      if (!text) {
        this.#service.uninstall();
        this.#installed = null;
        return false;
      }
      const manifest = await this.#verifyManifest(text, { allowExpired: true });
      let emergency = null;
      const emergencyText = await this.#store.readEmergency();
      if (emergencyText) {
        try {
          emergency = await this.#verifyEmergency(emergencyText);
        } catch (e) {
          console.warn("SShield: the saved emergency rules were dropped:", e.message);
        }
      }
      const engine = await this.#compile(manifest, emergency);
      this.#install(engine, manifest, emergency);
      return true;
    });
  }

  /**
   * Check for a new bundle. Resolves with "installed", "current" or
   * "deferred" (outside this update's rollout); rejects with UpdateRefused.
   */
  checkBundle({ force = false } = {}) {
    return this.#enqueue(async () => {
      const state = await this.#store.state();
      let result;
      try {
        result = await this.#checkBundle(state, force);
        await this.#store.update({ lastCheck: Date.now(), lastError: "" });
      } catch (e) {
        await this.#refused(e, "bundle");
        throw e;
      }
      return result;
    });
  }

  async #checkBundle(state, force) {
    const fetched = await this.#fetch("manifest.json", {
      etag: force ? "" : state.manifestEtag,
      maxBytes: LIMITS.manifestBytes,
    });
    if (fetched.notModified || fetched.missing) {
      return "current";
    }
    const text = new TextDecoder().decode(fetched.bytes);
    const manifest = await this.#verifyManifest(text);
    if (!isNewer(state.serial, manifest.serial)) {
      await this.#store.update({ manifestEtag: fetched.etag });
      return "current";
    }
    if (!inRollout(manifest.rollout, this.#settings().bucket)) {
      // Not this profile's turn yet; the next check sees a wider rollout.
      return "deferred";
    }
    const shrunk = shrunkLists(this.#installed?.manifest, manifest);
    if (shrunk.length) {
      throw new UpdateRefused("shrunk", shrunk.join(", "));
    }
    await this.#downloadFiles(manifest);
    const emergency = this.#installed?.emergency ?? null;
    const engine = await this.#compile(manifest, emergency);
    this.#checkCanaries(engine, manifest);
    await this.#store.writeManifest(text);
    this.#install(engine, manifest, emergency);
    await this.#store.update({ serial: manifest.serial, manifestEtag: fetched.etag });
    await this.#store.addHistory({
      kind: "bundle",
      serial: manifest.serial,
      issued: manifest.issued,
      notes: { en: updateNotes(manifest, "en"), ar: updateNotes(manifest, "ar") },
    });
    await this.#store.prune(manifest.lists.map(l => l.sha256));
    return "installed";
  }

  /**
   * Check for new emergency rules. They are compiled together with the
   * installed lists and pass the same canaries before they are used.
   */
  checkEmergency({ force = false } = {}) {
    return this.#enqueue(async () => {
      const state = await this.#store.state();
      let result;
      try {
        result = await this.#checkEmergency(state, force);
        await this.#store.update({ lastEmergencyCheck: Date.now() });
      } catch (e) {
        await this.#refused(e, "emergency");
        throw e;
      }
      return result;
    });
  }

  async #checkEmergency(state, force) {
    if (!this.#installed) {
      // Emergency rules ride on a bundle; with none installed, wait for it.
      return "current";
    }
    const fetched = await this.#fetch("emergency.json", {
      etag: force ? "" : state.emergencyEtag,
      maxBytes: LIMITS.emergencyBytes * 2,
    });
    if (fetched.notModified || fetched.missing) {
      return "current";
    }
    const text = new TextDecoder().decode(fetched.bytes);
    const emergency = await this.#verifyEmergency(text);
    if (!isNewer(state.emergencySerial, emergency.serial)) {
      await this.#store.update({ emergencyEtag: fetched.etag });
      return "current";
    }
    if (!inRollout(emergency.rollout, this.#settings().bucket)) {
      return "deferred";
    }
    const { manifest } = this.#installed;
    const engine = await this.#compile(manifest, emergency);
    this.#checkCanaries(engine, manifest);
    await this.#store.writeEmergency(text);
    this.#install(engine, manifest, emergency);
    await this.#store.update({ emergencySerial: emergency.serial, emergencyEtag: fetched.etag });
    await this.#store.addHistory({
      kind: "emergency",
      serial: emergency.serial,
      issued: emergency.issued,
      notes: { en: emergencyNotes(emergency, "en"), ar: emergencyNotes(emergency, "ar") },
    });
    return "installed";
  }

  async #refused(error, kind) {
    const reason = error instanceof UpdateRefused ? error.reason : "error";
    console.warn(`SShield: ${kind} update not installed:`, error.message);
    await this.#store.update({ lastError: reason });
    // Network trouble is routine; only a refused update goes in the history.
    if (reason != "network" && reason != "server") {
      await this.#store.addHistory({ kind: "refused", of: kind, reason });
    }
  }
}
