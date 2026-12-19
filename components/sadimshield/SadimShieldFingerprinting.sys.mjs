/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Fingerprinting protection, SShield's switch in Settings, off by default
 * (owner, 2026-12-18; docs/SHIELD.md section 13). On, it adds targets to
 * Gecko's own fingerprinting protection (SadimShieldFingerprintRules.sys.mjs,
 * ADDITIONS): sites read fixed values for the graphics card's model, the
 * window's place and frame, the colour depth and media errors, and Standard
 * gets Strict's canvas, fonts, maths and core count targets as well. Gecko
 * already tags a canvas copied as a PNG with 16 bytes keyed to the site and
 * the session (image/encoders/png/nsPNGEncoder.cpp) and leaves its pixels
 * real; that stays as it is. Never privacy.resistFingerprinting: it changes
 * the language, the time zone and the user agent.
 *
 * What it writes: privacy.fingerprintingProtection.overrides and
 * privacy.baselineFingerprintingProtection.overrides, its targets after the
 * build's own text; and, for the sites where the person turned it off in the
 * site panel (the permission FINGERPRINT_PERMISSION, DENY_ACTION, on the
 * site's registrable domain), the two granularOverrides preferences, its
 * exceptions after the build's own. All four go on the default branch, at
 * each start and each change, never into a user value: libpref keeps the
 * default branch in memory and never saves it to prefs.js, so the profile
 * keeps only the person's choices (the switch and the sites), a crash leaves
 * nothing behind, and a build without this module, a rollback included,
 * starts with Gecko's own values. Gecko reads the four late enough: every
 * reader watches them (nsRFPService.cpp in every process, nsContentUtils.cpp
 * for open documents, FingerprintingWebCompatService.sys.mjs), and
 * SadimShield.init runs before the first window, so before any web page.
 *
 * A mode where either of its two preferences has a value set by hand
 * (about:config, user.js) or is locked stays as the build has it: a value set
 * by hand wins over the default branch, and a site could not be turned off in
 * that mode without writing into it.
 *
 * Mozilla's list of sites that need an exception is already in the profile:
 * Remote Settings brings it in its startup bundle and Firefox applies it
 * (FingerprintingWebCompatService.sys.mjs). This module only reads it from the
 * profile, to repeat it in its own exceptions, and makes no request. A profile
 * that cannot be read is not an empty list: the module uses the last list it
 * read, or writes nothing, so an exception never takes the place of one of
 * Mozilla's that Gecko holds with removals alone. With a site turned off, the
 * targets wait for the list as well and come in with the site's exception,
 * at startup too (docs/SHIELD.md 13.7).
 *
 * Not in the Tor window: its own profile resists fingerprinting with
 * privacy.resistFingerprinting, which Gecko checks first.
 */

import {
  MODES,
  addTokens,
  exceptionsFor,
  missing,
} from "moz-src:///browser/components/sadimshield/SadimShieldFingerprintRules.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  RemoteSettings: "resource://services-settings/remote-settings.sys.mjs",
});

export const FINGERPRINT_PREF = "sadim.shield.fingerprinting";
// The site panel's switch: DENY_ACTION means the protection is off there.
export const FINGERPRINT_PERMISSION = "sadim-shield-fingerprinting";
const ENABLED_PREF = "sadim.shield.enabled";
// The Tor window's own profile sets this (components/tor/profile/tor-window-prefs.js).
const TOR_PREF = "sadim.tor.window.instance";
// Gecko's preferences (modules/libpref/init/all.js), one of each per mode.
const ADDED = Object.freeze({
  fpp: "privacy.fingerprintingProtection.overrides",
  baseline: "privacy.baselineFingerprintingProtection.overrides",
});
const EXCEPTIONS = Object.freeze({
  fpp: "privacy.fingerprintingProtection.granularOverrides",
  baseline: "privacy.baselineFingerprintingProtection.granularOverrides",
});
const GECKO_PREFS = Object.freeze([...Object.values(ADDED), ...Object.values(EXCEPTIONS)]);
// Mozilla's list of exceptions (Remote Settings), read from the profile only:
// syncIfEmpty false makes no request, and with no dump or empty-list fallback
// a read that fails throws instead of answering an empty list.
const COLLECTION = "fingerprinting-protection-overrides";
// Off, Gecko leaves Mozilla's list out (FingerprintingWebCompatService.sys.mjs,
// #onRemoteUpdate), so its exceptions are not repeated either.
const REMOTE_PREF = "privacy.fingerprintingProtection.remoteOverrides.enabled";
const PROFILE_ONLY = Object.freeze({ syncIfEmpty: false, dumpFallback: false, emptyListFallback: false });

/** Whether a value set by hand, or a lock, decides this preference rather than its default. */
function byHand(pref) {
  return Services.prefs.prefHasUserValue(pref) || Services.prefs.prefIsLocked(pref);
}

class Fingerprinting {
  #started = false;
  #on = false;
  #listening = false;
  // True while this module writes the defaults, so it does not answer itself.
  #writing = false;
  #queue = Promise.resolve();
  // Mozilla's list as last read, or null before a read has worked.
  #records = null;
  // Gecko's four preferences as the build sets them, read before any write.
  #built = {};

  /** Called by SadimShield.init, before the first window opens (browser-before-ui-startup). */
  init() {
    if (this.#started) {
      return;
    }
    this.#started = true;
    const defaults = Services.prefs.getDefaultBranch("");
    for (const pref of GECKO_PREFS) {
      this.#built[pref] = defaults.getStringPref(pref, "");
    }
    this.#on = this.#wanted();
    for (const pref of [FINGERPRINT_PREF, ENABLED_PREF, REMOTE_PREF, ...GECKO_PREFS]) {
      Services.prefs.addObserver(pref, this);
    }
    Services.obs.addObserver(this, "perm-changed");
    Services.obs.addObserver(this, "last-pb-context-exited");
    // Off, the defaults are the build's already. On, the first write starts
    // at once rather than after this task: with no site off it waits for
    // nothing, so the targets are in before the first window.
    if (this.#on) {
      this.#listen();
      this.#queue = this.#write().catch(e => console.error("SShield: fingerprinting protection not written", e));
    }
  }

  /** Whether the protection is on: the switch, and SShield itself. */
  get on() {
    return this.#on;
  }

  #wanted() {
    return (
      Services.prefs.getBoolPref(ENABLED_PREF, true) &&
      Services.prefs.getBoolPref(FINGERPRINT_PREF, false) &&
      !Services.prefs.getBoolPref(TOR_PREF, false)
    );
  }

  observe(subject, topic, data) {
    if (topic == "nsPref:changed") {
      if (GECKO_PREFS.includes(data)) {
        // One of Gecko's four set or reset by hand: a value set by hand takes
        // its mode back, and resetting it gives the mode to the switch again.
        if (this.#on && !this.#writing) {
          this.#update();
        }
        return;
      }
      if (data == REMOTE_PREF) {
        // Gecko takes Mozilla's list in or out, so the exceptions that repeat it follow.
        if (this.#on) {
          this.#update();
        }
        return;
      }
      const wanted = this.#wanted();
      if (wanted == this.#on) {
        return;
      }
      this.#on = wanted;
      if (wanted) {
        this.#listen();
      }
      this.#update();
    } else if (topic == "perm-changed" && this.#on) {
      // "cleared" (every permission removed) names no permission.
      let type = null;
      try {
        type = subject?.QueryInterface(Ci.nsIPermission).type;
      } catch {}
      if (data == "cleared" || type == FINGERPRINT_PERMISSION) {
        this.#update();
      }
    } else if (topic == "last-pb-context-exited" && this.#on) {
      // Firefox drops the private session's permissions at this point.
      this.#update();
    }
  }

  /** A new version of Mozilla's list changes the exceptions that repeat it. */
  #listen() {
    if (this.#listening) {
      return;
    }
    this.#listening = true;
    lazy.RemoteSettings(COLLECTION).on("sync", ({ data }) => {
      if (this.#on) {
        this.#update(data?.current);
      }
    });
  }

  /**
   * Write the defaults again, after the writes before. Resolves once they are
   * in Gecko and rejects when they could not be written, so the site panel can
   * say so; the writes after it go on either way.
   */
  #update(records = null) {
    const run = this.#queue.then(() => this.#write(records));
    this.#queue = run.catch(e => console.error("SShield: fingerprinting protection not written", e));
    return run;
  }

  /**
   * Mozilla's list from the profile. Not synced into it yet, the list is
   * empty, and Firefox has none either. A read that fails gives the last list
   * read, or throws, so nothing is written on a guess.
   */
  async #mozillaList() {
    try {
      this.#records = await lazy.RemoteSettings(COLLECTION).get(PROFILE_ONLY);
    } catch (e) {
      if (e?.name == "EmptyDatabaseError") {
        return [];
      }
      if (!this.#records) {
        throw e;
      }
      console.warn("SShield: Mozilla's fingerprinting exceptions not read, using the last list read:", e.message);
    }
    return this.#records;
  }

  /**
   * Put Gecko's four defaults where the switch, the sites and Mozilla's list
   * say, or back to the build's: while the protection is off, and in a mode
   * where a value set by hand or a lock decides one of its two preferences.
   * Mozilla's list is read only while a site is off and Gecko applies it.
   */
  async #write(records) {
    if (records) {
      this.#records = records;
    }
    const sites = this.#on ? this.offSites() : [];
    if (sites.length) {
      if (!Services.prefs.getBoolPref(REMOTE_PREF, true)) {
        records = [];
      }
      records ??= await this.#mozillaList();
      if (!this.#on) {
        // Turned off meanwhile: the write queued then puts the build's values back.
        return;
      }
    }
    // All four worked out first, so what can throw while working them out
    // throws before any of them changes.
    const values = new Map();
    for (const mode of MODES) {
      const added = ADDED[mode];
      const exceptions = EXCEPTIONS[mode];
      const mine = this.#on && !byHand(added) && !byHand(exceptions);
      values.set(added, mine ? addTokens(this.#built[added], mode) : this.#built[added]);
      let entries = [];
      if (mine && sites.length) {
        let own = [];
        try {
          own = JSON.parse(this.#built[exceptions] || "[]");
        } catch {}
        entries = exceptionsFor({
          sites,
          records,
          mode,
          owned: missing(this.#built[added], mode),
          own: Array.isArray(own) ? own : [],
        });
      }
      values.set(exceptions, entries.length ? JSON.stringify(entries) : this.#built[exceptions]);
    }
    const defaults = Services.prefs.getDefaultBranch("");
    this.#writing = true;
    try {
      let targets = false;
      for (const [pref, value] of values) {
        if (defaults.getStringPref(pref, "") !== value) {
          defaults.setStringPref(pref, value);
          targets ||= Object.values(ADDED).includes(pref);
        }
      }
      if (targets) {
        this.#refill(defaults);
      }
    } finally {
      this.#writing = false;
    }
  }

  /**
   * Gecko works out an excepted site's targets when it fills its list of
   * exceptions, against the targets on then (nsRFPService.cpp,
   * SetFingerprintingOverrides), so after the added targets change, Mozilla's
   * exceptions are stale. Firefox fills the list again whenever an exceptions
   * preference changes (FingerprintingWebCompatService.sys.mjs): give one's
   * default text that reads the same, then put it back.
   */
  #refill(defaults) {
    const pref = Object.values(EXCEPTIONS).find(p => !byHand(p));
    if (pref) {
      const value = defaults.getStringPref(pref, "");
      defaults.setStringPref(pref, value ? `${value} ` : "[]");
      defaults.setStringPref(pref, value);
    }
  }

  /** The registrable domains where the person turned the protection off, in any window. */
  offSites() {
    const sites = new Set();
    for (const perm of Services.perms.getAllByTypes([FINGERPRINT_PERMISSION])) {
      if (perm.capability == Ci.nsIPermissionManager.DENY_ACTION) {
        sites.add(perm.principal.host);
      }
    }
    return [...sites];
  }

  /**
   * The registrable domain of a web page, the scope Gecko keeps an exception
   * in, or "" for a page that has none (not http or https, an IP address).
   */
  siteOf(principal) {
    try {
      if (!principal?.isContentPrincipal || !/^https?$/.test(principal.URI.scheme)) {
        return "";
      }
      const site = Services.eTLD.getBaseDomain(principal.URI);
      return /^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(site) && !/^[\d.]+$/.test(site) ? site : "";
    } catch {
      return "";
    }
  }

  /** The principal the site panel's switch is stored on, in the page's window. */
  #sitePrincipal(principal, privateBrowsingId = principal.originAttributes.privateBrowsingId) {
    return Services.scriptSecurityManager.createContentPrincipal(
      Services.io.newURI(`https://${this.siteOf(principal)}`),
      { ...principal.originAttributes, privateBrowsingId }
    );
  }

  /** Whether the site panel can turn the protection off for this page's site. */
  canChange(principal) {
    return this.#on && !!this.siteOf(principal);
  }

  /** Whether the protection is off for this page's site. */
  siteOff(principal) {
    const site = this.siteOf(principal);
    return !!site && this.offSites().includes(site);
  }

  /**
   * Turn the protection off or back on for a page's site. A private window's
   * choice ends with the private session. Gecko keeps one list of exceptions
   * for every window, so a site off in a private window is off in every window
   * until then. Resolves once Gecko has the new list, so a reload gets it, and
   * rejects when it could not be written, with the site's permissions put back
   * as they were: the same principals, capabilities and expiry.
   */
  setSiteOff(principal, off) {
    if (!this.siteOf(principal)) {
      throw new Error("Fingerprinting protection has no site for this page");
    }
    // Back on, it is back on for the site in normal and private windows alike.
    const touched = off
      ? [this.#sitePrincipal(principal)]
      : [0, 1].map(id => this.#sitePrincipal(principal, id));
    const before = touched
      .map(p => Services.perms.getPermissionObject(p, FINGERPRINT_PERMISSION, true))
      .filter(Boolean);
    if (off) {
      const isPrivate = principal.originAttributes.privateBrowsingId > 0;
      Services.perms.addFromPrincipal(
        touched[0],
        FINGERPRINT_PERMISSION,
        Ci.nsIPermissionManager.DENY_ACTION,
        isPrivate ? Ci.nsIPermissionManager.EXPIRE_SESSION : Ci.nsIPermissionManager.EXPIRE_NEVER
      );
    } else {
      for (const p of touched) {
        Services.perms.removeFromPrincipal(p, FINGERPRINT_PERMISSION);
      }
    }
    return this.#update().catch(e => {
      // Gecko's list was not changed: the permissions it was written from go back too.
      for (const p of touched) {
        Services.perms.removeFromPrincipal(p, FINGERPRINT_PERMISSION);
      }
      for (const perm of before) {
        Services.perms.addFromPrincipal(perm.principal, perm.type, perm.capability, perm.expireType, perm.expireTime);
      }
      throw e;
    });
  }
}

export const SadimShieldFingerprinting = new Fingerprinting();
