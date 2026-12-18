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
 * privacy.baselineFingerprintingProtection.overrides, appending its targets to
 * whatever else is there; and, for the sites where the person turned it off in
 * the site panel (the permission FINGERPRINT_PERMISSION, DENY_ACTION, on the
 * site's registrable domain), the two granularOverrides preferences, keeping
 * any exception already in them. Those exceptions go on the default branch,
 * which libpref keeps in memory and never saves to prefs.js, so they end with
 * the session, crash included, as a private window's permission does; only a
 * granularOverrides that already held a value when the switch went on gets
 * them in that value. It records what it found and added in STATE_PREF, and
 * turning the switch off takes out only the targets it added and puts the
 * exceptions back as they were, at the next startup too when the switch, or
 * SShield, went off without this module (user.js, another build).
 *
 * Mozilla's list of sites that need an exception is already in the profile:
 * Remote Settings brings it in its startup bundle and Firefox applies it
 * (FingerprintingWebCompatService.sys.mjs). This module only reads it from the
 * profile, to repeat it in its own exceptions, and makes no request. A profile
 * that cannot be read is not an empty list: the module uses the last list it
 * read, or writes nothing, so an exception never takes the place of one of
 * Mozilla's that Gecko holds with removals alone.
 *
 * Not in the Tor window: its own profile resists fingerprinting with
 * privacy.resistFingerprinting, which Gecko checks first.
 */

import {
  MODES,
  addTokens,
  exceptionsFor,
  missing,
  removeTokens,
} from "moz-src:///browser/components/sadimshield/SadimShieldFingerprintRules.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  RemoteSettings: "resource://services-settings/remote-settings.sys.mjs",
});

export const FINGERPRINT_PREF = "sadim.shield.fingerprinting";
// The site panel's switch: DENY_ACTION means the protection is off there.
export const FINGERPRINT_PERMISSION = "sadim-shield-fingerprinting";
const ENABLED_PREF = "sadim.shield.enabled";
// What the switch found and added, so turning it off, even after a restart,
// takes out only that: per mode, {added: [targets], exceptions: the
// exceptions preference's user value before, or null}. Empty while the switch
// is off.
const STATE_PREF = "sadim.shield.fingerprinting.state";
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
// Mozilla's list of exceptions (Remote Settings), read from the profile only:
// syncIfEmpty false makes no request, and with no dump or empty-list fallback
// a read that fails throws instead of answering an empty list.
const COLLECTION = "fingerprinting-protection-overrides";
// Off, Gecko leaves Mozilla's list out (FingerprintingWebCompatService.sys.mjs,
// #onRemoteUpdate), so its exceptions are not repeated either.
const REMOTE_PREF = "privacy.fingerprintingProtection.remoteOverrides.enabled";
const PROFILE_ONLY = Object.freeze({ syncIfEmpty: false, dumpFallback: false, emptyListFallback: false });

class Fingerprinting {
  #started = false;
  #on = false;
  #listening = false;
  #queue = Promise.resolve();
  // Mozilla's list as last read, or null before a read has worked.
  #records = null;

  /** Called by SadimShield.init, before the first window opens. */
  init() {
    if (this.#started) {
      return;
    }
    this.#started = true;
    this.#on = this.#wanted();
    Services.prefs.addObserver(FINGERPRINT_PREF, this);
    Services.prefs.addObserver(ENABLED_PREF, this);
    Services.obs.addObserver(this, "perm-changed");
    Services.obs.addObserver(this, "last-pb-context-exited");
    if (this.#on) {
      this.#apply();
    } else if (this.#state()) {
      // Off, with what it added still there: take that out.
      this.#clear();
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
      const wanted = this.#wanted();
      if (wanted == this.#on) {
        return;
      }
      this.#on = wanted;
      if (wanted) {
        this.#apply();
      } else {
        this.#clear();
      }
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

  #apply() {
    if (!this.#listening) {
      this.#listening = true;
      // A new version of Mozilla's list changes the exceptions that repeat it.
      lazy.RemoteSettings(COLLECTION).on("sync", ({ data }) => {
        if (this.#on) {
          this.#update(data?.current);
        }
      });
    }
    // Each target about to be appended is the switch's, including one that
    // was there when the switch went on and has been taken out since; one
    // still there that it did not add stays someone else's.
    const prior = this.#state();
    const state = {};
    for (const mode of MODES) {
      const appending = missing(Services.prefs.getStringPref(ADDED[mode], ""), mode);
      state[mode] = prior
        ? { ...prior[mode], added: [...new Set([...prior[mode].added, ...appending])] }
        : {
            added: appending,
            exceptions: Services.prefs.prefHasUserValue(EXCEPTIONS[mode])
              ? Services.prefs.getStringPref(EXCEPTIONS[mode])
              : null,
          };
    }
    const recorded = JSON.stringify(state);
    if (recorded != Services.prefs.getStringPref(STATE_PREF, "")) {
      Services.prefs.setStringPref(STATE_PREF, recorded);
    }
    let changed = false;
    for (const mode of MODES) {
      const text = Services.prefs.getStringPref(ADDED[mode], "");
      const next = addTokens(text, mode);
      if (next != text) {
        Services.prefs.setStringPref(ADDED[mode], next);
        changed = true;
      }
    }
    if (changed) {
      this.#refill();
    }
    this.#update();
  }

  #clear() {
    const state = this.#state();
    for (const mode of MODES) {
      const next = removeTokens(Services.prefs.getStringPref(ADDED[mode], ""), state?.[mode]?.added ?? []);
      if (next) {
        Services.prefs.setStringPref(ADDED[mode], next);
      } else {
        Services.prefs.clearUserPref(ADDED[mode]);
      }
      const original = state?.[mode]?.exceptions ?? null;
      this.#setExceptions(mode, original, original);
    }
    Services.prefs.clearUserPref(STATE_PREF);
    this.#refill();
  }

  /** What #apply recorded when the switch went on, or null. */
  #state() {
    try {
      const state = JSON.parse(Services.prefs.getStringPref(STATE_PREF, ""));
      return MODES.every(mode => Array.isArray(state?.[mode]?.added)) ? state : null;
    } catch {
      return null;
    }
  }

  /**
   * Set a mode's exceptions preference to this value, or put back what it held
   * for null. With no value in it when the switch went on (original null), on
   * the default branch, back to Gecko's empty default for null: libpref keeps
   * that in memory only, a user value set since still wins, and #apply writes
   * it again from the permissions at startup. Otherwise in the user value,
   * which #clear puts back as it was.
   */
  #setExceptions(mode, value, original) {
    const pref = EXCEPTIONS[mode];
    if (original == null) {
      Services.prefs.getDefaultBranch("").setStringPref(pref, value ?? "");
    } else if (Services.prefs.getStringPref(pref, "") !== value || !Services.prefs.prefHasUserValue(pref)) {
      Services.prefs.setStringPref(pref, value);
    }
  }

  /**
   * Gecko works out an excepted site's targets when it fills its list of
   * exceptions, against the targets on then (nsRFPService.cpp,
   * SetFingerprintingOverrides), so after the added targets change, Mozilla's
   * exceptions are stale. Firefox fills the list again whenever an exceptions
   * preference changes: change one and put it back.
   */
  #refill() {
    const pref = EXCEPTIONS.baseline;
    if (Services.prefs.prefHasUserValue(pref)) {
      const value = Services.prefs.getStringPref(pref);
      Services.prefs.clearUserPref(pref);
      Services.prefs.setStringPref(pref, value);
    } else {
      Services.prefs.setStringPref(pref, "[]");
      Services.prefs.clearUserPref(pref);
    }
  }

  /**
   * Write the exceptions again, after the writes before. Resolves once they
   * are in Gecko's list and rejects when they could not be written, so the
   * site panel can say so; the writes after it go on either way.
   */
  #update(records = null) {
    const run = this.#queue.then(() => this.#writeExceptions(records));
    this.#queue = run.catch(e => console.error("SShield: fingerprinting exceptions not written", e));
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

  async #writeExceptions(records) {
    if (records) {
      this.#records = records;
    } else {
      records = await this.#mozillaList();
    }
    if (!this.#on) {
      return;
    }
    if (!Services.prefs.getBoolPref(REMOTE_PREF, true)) {
      records = [];
    }
    const sites = this.offSites();
    const state = this.#state();
    // Both values first, then the writes, so what can throw while working them
    // out throws before either mode changes.
    const writes = MODES.map(mode => {
      const original = state?.[mode]?.exceptions ?? null;
      let own = [];
      try {
        own = original ? JSON.parse(original) : [];
      } catch {}
      const entries = exceptionsFor({
        sites,
        records,
        mode,
        owned: state?.[mode]?.added ?? [],
        own: Array.isArray(own) ? own : [],
      });
      // No site off: the preference as it was before the switch went on.
      return [mode, sites.length && entries.length ? JSON.stringify(entries) : original, original];
    });
    for (const [mode, value, original] of writes) {
      this.#setExceptions(mode, value, original);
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
