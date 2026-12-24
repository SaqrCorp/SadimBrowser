/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield in the parent process: its preferences, its update schedule,
 * what it stopped on each tab, and the per-site switch. docs/SHIELD.md.
 *
 * Network blocking runs in C++ (SadimShield.cpp, called from Necko's URL
 * classifier). This module gives that service its engine, keeps it up to
 * date, and registers the window actor that hides page elements and runs
 * stand-in scripts (SadimShieldParent/Child.sys.mjs), keeps the elements a
 * person hid with "Hide this element" (content/panel.js), and a second actor
 * that warns on look-alike sign-in pages (SadimShieldLoginParent/Child, section
 * 12.7 of docs/SHIELD.md), which needs no lists.
 *
 * What it sends: a GET of the manifest every few hours and of the emergency
 * file every half hour, to sadim.shield.server, with no cookies, no referrer
 * and no identifier; an ETag makes an unchanged file a 304. Lists download
 * only when a new bundle names them.
 *
 * What it keeps: the blocked count for the new tab's SShield card, four
 * numbers per ISO week for this week and last and the same four for all time,
 * in COUNT_FILE in the profile; counted in memory and written about once a
 * minute and at shutdown, never from a private or Tor window
 * (SadimShieldCount.sys.mjs). Clearing history clears it (clearCount, called by
 * Firefox's Sanitizer, patches/0168). It never leaves the device.
 *
 * Fingerprinting protection, off by default, is SadimShieldFingerprinting.sys.mjs,
 * started here (docs/SHIELD.md section 13).
 */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";
import { SadimShieldStore } from "moz-src:///browser/components/sadimshield/SadimShieldStore.sys.mjs";
import { SadimShieldUpdater } from "moz-src:///browser/components/sadimshield/SadimShieldBundle.sys.mjs";
import { SadimShieldFingerprinting } from "moz-src:///browser/components/sadimshield/SadimShieldFingerprinting.sys.mjs";
import {
  FLUSH_MS,
  COUNT_FILE,
  addCount,
  countable,
  clearRange,
  emptyRecord as emptyCount,
  isoWeek,
  keepWeeks,
  mergeCounts,
  parseRecord,
  totals,
} from "moz-src:///browser/components/sadimshield/SadimShieldCount.sys.mjs";
import {
  CATEGORIES,
  LEVELS,
  siteOf,
} from "moz-src:///browser/components/sadimshield/SadimShieldRules.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  clearInterval: "resource://gre/modules/Timer.sys.mjs",
  setInterval: "resource://gre/modules/Timer.sys.mjs",
});
XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "service",
  "@saqrtech/sadim-shield;1",
  Ci.nsISadimShield
);

export const PREFS = Object.freeze({
  enabled: "sadim.shield.enabled",
  level: "sadim.shield.level",
  server: "sadim.shield.server",
  checkHours: "sadim.shield.checkHours",
  emergencyMinutes: "sadim.shield.emergencyMinutes",
  disabledLists: "sadim.shield.lists.disabled",
  // Settings' "Warn me about dangerous sites" (docs/SHIELD.md section 12).
  dangerous: "sadim.shield.dangerous",
  // Settings' "Warn me about look-alike sign-in pages" (section 12.7).
  lookalike: "sadim.shield.lookalike",
  testKey: "sadim.shield.testKey",
  bucket: "sadim.shield.bucket",
});

// The permission a site's state is kept as. SadimShield.cpp reads the same
// name, and so does Settings' exceptions list, so the three states are this
// permission's three capabilities rather than a store of our own: one place
// that the engine, the panel and the dialog can all read, and no second copy
// to fall out of step with it.
//
//   block  UNKNOWN_ACTION  no entry at all: the lists decide. Every site
//                          starts here, and it is the only state that stores
//                          nothing.
//   allow  DENY_ACTION     an exception, recorded: nothing is filtered here.
//                          This is what the panel's switch and a pause set,
//                          and what Settings lists.
//   noop   ALLOW_ACTION    the exception is refused for this site: the lists
//                          decide, and the record says the filtering was
//                          decided rather than merely left alone.
//
// The shape is uBlock Origin's (src/js/dynamic-net-filtering.js, block 1,
// allow 2, noop 3): the third value is the one that makes "we are not
// filtering here" tell apart from "we decided not to filter here".
export const SITE_PERMISSION = "sadim-shield";
export const SITE_STATES = Object.freeze({
  block: Ci.nsIPermissionManager.UNKNOWN_ACTION,
  allow: Ci.nsIPermissionManager.DENY_ACTION,
  noop: Ci.nsIPermissionManager.ALLOW_ACTION,
});
const STATE_OF_CAPABILITY = new Map([
  [Ci.nsIPermissionManager.DENY_ACTION, "allow"],
  [Ci.nsIPermissionManager.ALLOW_ACTION, "noop"],
]);
export const PAUSE_MS = 60 * 60 * 1000;
// A site the person chose to trust after a look-alike warning; ALLOW_ACTION.
export const LOOKALIKE_PERMISSION = "sadim-shield-lookalike";

const ACTOR = "SadimShield";
const LOGIN_ACTOR = "SadimShieldLogin";
const RECENT_MAX = 50;
// Elements hidden with "Hide this element": at most this many per site, each
// selector at most this long (the child builds it; docs/SHIELD.md section 5.4).
export const HIDDEN_PER_SITE = 100;
export const HIDDEN_SELECTOR_MAX = 1024;
// The Tor window's own profile sets this (components/tor/profile/tor-window-prefs.js).
const TOR_PREF = "sadim.tor.window.instance";

function prefs() {
  const level = Services.prefs.getStringPref(PREFS.level, "standard");
  return {
    enabled: Services.prefs.getBoolPref(PREFS.enabled, true),
    level: LEVELS[level] ? level : "standard",
    server: Services.prefs.getStringPref(PREFS.server, ""),
    disabled: Services.prefs
      .getStringPref(PREFS.disabledLists, "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean),
    dangerous: Services.prefs.getBoolPref(PREFS.dangerous, true),
    // The TEST key's private half is public, so only a build on the test
    // update channel (pull request and hand builds, mozconfigs/common) may
    // accept it; dev, beta and release never do, whatever the preference
    // says (docs/SECURITY.md R8.2).
    testKey:
      AppConstants.MOZ_UPDATE_CHANNEL == "test" &&
      Services.prefs.getBoolPref(PREFS.testKey, false),
    bucket: bucket(),
    // Rule texts are kept, and this is not a debug aid to switch off for
    // memory. The core names the list a matched rule came from by hashing the
    // rule's text (rust/core/src/lib.rs, Layer::source), and a page load is
    // stopped only when that list is a harmful one (the Document branch in
    // lib.rs). Without the texts the list is unknown, so no harmful page is
    // stopped and the panel cannot say which category acted - silently, with
    // nothing red. It costs about 4.8 MB of engine and 16 MB of process memory
    // (docs/SHIELD.md section 9.1); changing that needs a core that reports the
    // list without the rule's text. R8.5, tests/shield/repo.test.mjs.
    debug: true,
  };
}

/** The profile's fixed rollout number, 0 to 99, chosen once. */
function bucket() {
  let value = Services.prefs.getIntPref(PREFS.bucket, -1);
  if (value < 0 || value > 99) {
    value = Math.floor(Math.random() * 100);
    Services.prefs.setIntPref(PREFS.bucket, value);
  }
  return value;
}

/**
 * One tab's record: what SShield did on the page it shows. cleaned counts the
 * addresses it rewrote ($removeparam, urlskip=), which it did not block.
 */
function emptyRecord(innerWindowId) {
  return {
    innerWindowId,
    counts: Object.fromEntries(CATEGORIES.map(c => [c, 0])),
    other: 0,
    cleaned: 0,
    hosts: new Map(),
    recent: [],
  };
}

class Shield {
  #started = false;
  #store = null;
  #updater = null;
  #timer = null;
  // browserId -> record of the page in that tab. A record goes when its tab
  // closes and, for a private tab, when the last private window closes
  // (docs/AUDIT-STABILITY-2026-12.md S-S1).
  #tabs = new Map();
  #actorRegistered = false;
  #loginRegistered = false;
  // Hidden elements: site -> selectors. A normal window's are saved in
  // hidden.json (SadimShieldStore); a private window's stay in memory and go
  // with the private session. Changes, and Reset's clearing of them, run one
  // at a time in #hiddenQueue, so a save never lands after a reset.
  // #hiddenGeneration counts resets, #hiddenPrivateGeneration private
  // sessions and #hiddenSiteGeneration each site's "Show hidden elements", so
  // a pick that started before one is dropped (hiddenToken).
  #hiddenLoading = null;
  #hiddenPrivate = new Map();
  #hiddenQueue = Promise.resolve();
  #hiddenGeneration = 0;
  #hiddenPrivateGeneration = 0;
  #hiddenSiteGeneration = new Map();
  // The blocked count: what is saved, read once, what was counted since the
  // last write, and the writes in order, so a clear is never overwritten by an
  // older write.
  #countRead = null;
  #pending = emptyCount();
  #flushTimer = null;
  #writes = Promise.resolve();

  get updater() {
    return this.#updater;
  }

  get store() {
    return this.#store;
  }

  /** Called before the first window opens (browser-before-ui-startup). */
  init() {
    if (this.#started) {
      return;
    }
    this.#started = true;
    this.#store = new SadimShieldStore();
    this.#updater = new SadimShieldUpdater({
      store: this.#store,
      service: lazy.service,
      settings: prefs,
    });
    Services.obs.addObserver(this, "sadim-shield-acted");
    Services.obs.addObserver(this, "sadim-shield-installed");
    Services.obs.addObserver(this, "browsing-context-discarded");
    Services.obs.addObserver(this, "last-pb-context-exited");
    Services.obs.addObserver(this, "window-global-created");
    Services.prefs.addObserver("sadim.shield.", this);
    this.#applyEnabled();
    SadimShieldFingerprinting.init();
    this.#updater
      .loadSaved()
      .catch(e => console.warn("SShield: saved rules not loaded:", e.message));
    this.#hiddenSites().catch(e => console.warn("SShield: hidden elements not read:", e.message));
    this.#flushTimer = lazy.setInterval(() => this.flushCount(), FLUSH_MS);
  }

  /** Called when the browser is idle after startup: start checking. */
  startupIdle() {
    this.init();
    this.#schedule();
    this.#tick();
  }

  quit() {
    if (this.#timer) {
      lazy.clearInterval(this.#timer);
      this.#timer = null;
    }
    if (this.#flushTimer) {
      lazy.clearInterval(this.#flushTimer);
      this.#flushTimer = null;
    }
    // IOUtils finishes a write it has started before the profile goes away.
    this.flushCount();
  }

  get #countPath() {
    return PathUtils.join(PathUtils.profileDir, COUNT_FILE);
  }

  /** The saved count, read once; later writes change this object in place. */
  #readCount() {
    this.#countRead ??= IOUtils.readUTF8(this.#countPath).then(parseRecord, () => emptyCount());
    return this.#countRead;
  }

  /** Runs one change to the saved count after the ones before it, then writes the file. */
  #write(change) {
    this.#writes = this.#writes.then(async () => {
      try {
        const saved = await this.#readCount();
        change(saved);
        keepWeeks(saved, Date.now());
        await IOUtils.writeJSON(this.#countPath, saved, { tmpPath: `${this.#countPath}.tmp` });
      } catch (e) {
        console.warn("SShield: blocked count not saved:", e.message);
      }
    });
    return this.#writes;
  }

  /** Writes what was counted since the last write: this week and last week, and the total. */
  flushCount() {
    if (!Object.keys(this.#pending.weeks).length) {
      return this.#writes;
    }
    // The pending counts move into the saved record in the same step, so
    // count() never sees them in neither place.
    return this.#write(saved => {
      mergeCounts(saved, this.#pending);
      this.#pending = emptyCount();
    });
  }

  /**
   * Clears the count for Firefox's clear history (Sanitizer item
   * sadimShieldCount, patches/0168): range is [start, end] in microseconds, or
   * null for everything (SadimShieldCount.sys.mjs clearRange).
   */
  clearCount(range = null) {
    return this.#write(saved => {
      const now = Date.now();
      mergeCounts(saved, this.#pending);
      this.#pending = emptyCount();
      clearRange(saved, range, now);
    });
  }

  /**
   * The count for the new tab: { blocked, harmful, period } for this week
   * ("week") or all time ("all"), or null when SShield blocked nothing then.
   */
  async count(period = "week") {
    const saved = await this.#readCount();
    const now = Date.now();
    return totals(keepWeeks(mergeCounts(mergeCounts(emptyCount(), saved), this.#pending), now), now, period);
  }

  #applyEnabled() {
    const { enabled } = prefs();
    lazy.service.enabled = enabled;
    if (enabled && lazy.service.current) {
      this.#registerActor();
    } else {
      this.#unregisterActor();
    }
    this.#applyLookalike();
  }

  /**
   * The look-alike warning needs no lists: it runs from the brand list that
   * ships with the browser, so its actor does not wait for a bundle.
   */
  #applyLookalike() {
    if (prefs().enabled && Services.prefs.getBoolPref(PREFS.lookalike, true)) {
      this.#registerLoginActor();
    } else {
      this.#unregisterLoginActor();
    }
  }

  #registerLoginActor() {
    if (this.#loginRegistered) {
      return;
    }
    ChromeUtils.registerWindowActor(LOGIN_ACTOR, {
      parent: {
        esModuleURI: "moz-src:///browser/components/sadimshield/SadimShieldLoginParent.sys.mjs",
      },
      child: {
        esModuleURI: "moz-src:///browser/components/sadimshield/SadimShieldLoginChild.sys.mjs",
        events: { DOMContentLoaded: {} },
      },
      matches: ["http://*/*", "https://*/*"],
      allFrames: false,
      messageManagerGroups: ["browsers"],
    });
    this.#loginRegistered = true;
  }

  #unregisterLoginActor() {
    if (this.#loginRegistered) {
      ChromeUtils.unregisterWindowActor(LOGIN_ACTOR);
      this.#loginRegistered = false;
    }
  }

  #registerActor() {
    if (this.#actorRegistered) {
      return;
    }
    ChromeUtils.registerWindowActor(ACTOR, {
      parent: {
        esModuleURI: "moz-src:///browser/components/sadimshield/SadimShieldParent.sys.mjs",
      },
      child: {
        esModuleURI: "moz-src:///browser/components/sadimshield/SadimShieldChild.sys.mjs",
        events: { DOMDocElementInserted: { capture: true }, DOMContentLoaded: {} },
      },
      matches: ["http://*/*", "https://*/*"],
      allFrames: true,
      messageManagerGroups: ["browsers"],
    });
    this.#actorRegistered = true;
  }

  #unregisterActor() {
    if (this.#actorRegistered) {
      ChromeUtils.unregisterWindowActor(ACTOR);
      this.#actorRegistered = false;
    }
  }

  #schedule() {
    const minutes = Math.max(5, Services.prefs.getIntPref(PREFS.emergencyMinutes, 30));
    if (this.#timer) {
      lazy.clearInterval(this.#timer);
    }
    this.#timer = lazy.setInterval(() => this.#tick(), minutes * 60 * 1000);
  }

  /** One scheduled check: the emergency file always, the bundle when due. */
  async #tick() {
    const { enabled, server } = prefs();
    // No signing key yet means nothing could verify: fetch nothing.
    if (!enabled || !server || !this.#updater.canVerify) {
      return;
    }
    // The Tor window never asks Sadim's server for lists. Every other window's traffic leaves from the person's own
    // connection; a Tor window's leaves through tor, and the one mode that promises the browser keeps to itself would
    // otherwise contact the vendor at every start and every half hour after it. What is already on disk still blocks:
    // the engine reads the saved bundle whether or not a check runs, and a Tor window's own profile starts with none
    // (components/tor/profile/tor-window-prefs.js turns the new tab's blocks off for the same reason).
    if (Services.prefs.getBoolPref(TOR_PREF, false)) {
      return;
    }
    const hours = Math.max(1, Services.prefs.getIntPref(PREFS.checkHours, 6));
    const state = await this.#store.state();
    try {
      if (!this.#updater.installed || Date.now() - state.lastCheck >= hours * 3600e3) {
        await this.#updater.checkBundle();
      }
      await this.#updater.checkEmergency();
    } catch {
      // Logged and saved by the updater; the engine in use stays.
    }
    Services.obs.notifyObservers(null, "sadim-shield-checked");
  }

  /** Settings' "Check now". */
  async checkNow() {
    const bundle = await this.#updater.checkBundle({ force: true });
    const emergency = await this.#updater.checkEmergency({ force: true });
    Services.obs.notifyObservers(null, "sadim-shield-checked");
    return { bundle, emergency };
  }

  /** Settings' "Reset SShield": forget every saved file, hidden elements too, and download again. */
  async reset() {
    lazy.service.uninstall();
    this.#hiddenGeneration++;
    await this.#hiddenChange(async () => {
      await this.#store.clear();
      this.#hiddenLoading = null;
      this.#hiddenPrivate.clear();
    });
    await this.#updater.loadSaved();
    return this.checkNow();
  }

  observe(subject, topic, data) {
    switch (topic) {
      case "sadim-shield-acted":
        this.#count(subject, data);
        break;
      case "sadim-shield-installed":
        this.#applyEnabled();
        break;
      case "browsing-context-discarded":
        // A tab's top-level context goes when the tab closes; "replace" is a
        // process switch within the same tab, which keeps its browserId.
        if (data != "replace" && !subject.parent) {
          this.#tabs.delete(subject.browserId);
        }
        break;
      case "last-pb-context-exited":
        for (const [browserId, record] of this.#tabs) {
          if (record.private) {
            this.#tabs.delete(browserId);
          }
        }
        this.#hiddenPrivateGeneration++;
        this.#hiddenPrivate.clear();
        break;
      case "window-global-created": {
        // A pending cleaned address belongs to the next page its tab opens.
        const context = subject.browsingContext;
        const record = context && !context.parent && this.#tabs.get(context.browserId);
        if (record?.next && !subject.isInitialDocument) {
          record.innerWindowId = subject.innerWindowId;
          record.next = false;
        }
        break;
      }
      case "nsPref:changed":
        if (data == PREFS.enabled) {
          this.#applyEnabled();
        } else if (data == PREFS.lookalike) {
          this.#applyLookalike();
        } else if (
          data == PREFS.level ||
          data == PREFS.disabledLists ||
          data == PREFS.dangerous
        ) {
          // A different set of lists: compile again from the saved files.
          this.#updater
            .loadSaved()
            .catch(e => console.warn("SShield: rules not rebuilt:", e.message));
        } else if (data == PREFS.emergencyMinutes) {
          this.#schedule();
        }
        break;
    }
  }

  #count(subject, data) {
    let channel, note;
    try {
      channel = subject.QueryInterface(Ci.nsIChannel);
      note = JSON.parse(data);
    } catch {
      return;
    }
    const top = channel.loadInfo.browsingContext?.top;
    if (!top) {
      return;
    }
    const isPage = channel.loadInfo.externalContentPolicyType == Ci.nsIContentPolicy.TYPE_DOCUMENT;
    // A blocked page load has no window of its own yet; count it on the
    // page that will show the warning.
    const innerWindowId = isPage ? 0 : top.currentWindowGlobal?.innerWindowId ?? 0;
    let record = this.#tabs.get(top.browserId);
    if (!isPage && record?.before && innerWindowId == record.before && record.innerWindowId != innerWindowId) {
      return; // A last request of the page being left, which no panel shows now.
    }
    // A cleaned page load belongs to the page it opens, not the one before;
    // that page's window binds it ("window-global-created"), and any other
    // window starts a fresh record.
    const nextPage = isPage && note.action == "rewrite" && !record?.next;
    if (!record || nextPage || (record.innerWindowId != innerWindowId && !isPage)) {
      record = emptyRecord(innerWindowId);
      record.private = !!top.usePrivateBrowsing;
      record.next = nextPage;
      record.before = nextPage ? top.currentWindowGlobal?.innerWindowId ?? 0 : 0;
      this.#tabs.set(top.browserId, record);
    }
    const host = channel.URI.host;
    // A cleaned address loaded: it is no block, so it adds to neither the
    // counts nor the hosts blocked.
    if (note.action == "rewrite") {
      record.cleaned++;
    } else {
      if (note.category && note.category in record.counts) {
        record.counts[note.category]++;
      } else {
        record.other++;
      }
      record.hosts.set(host, (record.hosts.get(host) ?? 0) + 1);
    }
    // The weekly count: in memory until the next write, never from a private or Tor window.
    const isPrivate = channel.loadInfo.originAttributes.privateBrowsingId > 0;
    const isTor = Services.prefs.getBoolPref(TOR_PREF, false);
    if (countable(note, { isPrivate, isTor })) {
      addCount(this.#pending, isoWeek(Date.now()), note.category);
    }
    record.recent.unshift({
      host,
      action: note.action,
      category: note.category ?? null,
      list: note.list ?? null,
      rule: note.rule ?? null,
      emergency: !!note.emergency,
    });
    record.recent.length = Math.min(record.recent.length, RECENT_MAX);
    Services.obs.notifyObservers(null, "sadim-shield-counted", String(top.browserId));
  }

  /**
   * What SShield did on the page a browser shows: counts per category, hosts
   * and the last rules. Counts from an earlier page in the tab are dropped.
   */
  record(browser) {
    const record = this.#tabs.get(browser.browserId);
    const innerWindowId = browser.browsingContext?.currentWindowGlobal?.innerWindowId;
    if (!record || (record.innerWindowId && record.innerWindowId != innerWindowId)) {
      return emptyRecord(innerWindowId);
    }
    return record;
  }

  forgetTab(browser) {
    this.#tabs.delete(browser.browserId);
  }

  /**
   * The saved hidden elements, read once from hidden.json. A failed read is
   * not kept, so the next call reads again and no save replaces the file
   * until a read succeeds.
   */
  #hiddenSites() {
    if (!this.#hiddenLoading) {
      const loading = this.#store.readHidden().then(
        saved =>
          new Map(
            Object.entries(saved).filter(
              ([site, list]) => siteOf(site) == site && Array.isArray(list) && list.every(s => typeof s == "string")
            )
          ),
        e => {
          if (this.#hiddenLoading == loading) {
            this.#hiddenLoading = null;
          }
          throw e;
        }
      );
      this.#hiddenLoading = loading;
    }
    return this.#hiddenLoading;
  }

  /** Run a change to the hidden elements after the ones before it, failed or not. */
  #hiddenChange(task) {
    const run = this.#hiddenQueue.then(task);
    this.#hiddenQueue = run.catch(() => {});
    return run;
  }

  /**
   * Changes when Reset SShield, the site's "Show hidden elements" or, for a
   * private document, the end of the private session forgets its hidden
   * elements; a pick that saw another value is dropped.
   */
  hiddenToken(principal) {
    const place = this.#hiddenPlace(principal);
    if (!place) {
      return "";
    }
    const key = `${place.isPrivate}:${place.site}`;
    const session = place.isPrivate ? this.#hiddenPrivateGeneration : 0;
    return `${this.#hiddenGeneration}/${session}/${this.#hiddenSiteGeneration.get(key) ?? 0}`;
  }

  /** The map a document's hidden elements live in, and its site, or null. */
  #hiddenPlace(principal) {
    const site = siteOf(principal?.URI?.spec ?? "");
    if (!site) {
      return null;
    }
    return { site, isPrivate: principal.originAttributes.privateBrowsingId > 0 };
  }

  /** The selectors of the elements hidden on a document's site. */
  async hiddenSelectors(principal) {
    const place = this.#hiddenPlace(principal);
    if (!place) {
      return [];
    }
    if (place.isPrivate) {
      return this.#hiddenPrivate.get(place.site) ?? [];
    }
    try {
      return (await this.#hiddenSites()).get(place.site) ?? [];
    } catch (e) {
      console.warn("SShield: hidden elements not read:", e.message);
      return []; // The lists' own hiding still applies.
    }
  }

  /** How many elements are hidden on a site, for the panel. */
  async hiddenCount(principal) {
    return (await this.hiddenSelectors(principal)).length;
  }

  /**
   * Remember an element hidden on a site with "Hide this element". token is
   * hiddenToken() from when the pick started; the pick is dropped when it
   * changed before the save runs.
   */
  async hideElement(principal, selector, token = this.hiddenToken(principal)) {
    const place = this.#hiddenPlace(principal);
    const valid =
      typeof selector == "string" &&
      selector.length > 0 &&
      selector.length <= HIDDEN_SELECTOR_MAX &&
      !/[{}]/.test(selector);
    if (!place || !valid) {
      return false;
    }
    return this.#hiddenChange(async () => {
      if (this.hiddenToken(principal) != token) {
        return false;
      }
      const map = place.isPrivate ? this.#hiddenPrivate : await this.#hiddenSites();
      const list = (map.get(place.site) ?? []).filter(s => s != selector);
      list.push(selector);
      const next = new Map(map).set(place.site, list.slice(-HIDDEN_PER_SITE));
      // Memory changes only once the file has, so a failed save can be retried.
      if (!place.isPrivate) {
        await this.#store.writeHidden(Object.fromEntries(next));
      }
      map.set(place.site, next.get(place.site));
      return true;
    });
  }

  /** The panel's "Show hidden elements": forget every element hidden on a site. */
  async showHidden(principal) {
    const place = this.#hiddenPlace(principal);
    if (!place) {
      return;
    }
    // Picks started before this are dropped, not saved after the clear.
    const key = `${place.isPrivate}:${place.site}`;
    this.#hiddenSiteGeneration.set(key, (this.#hiddenSiteGeneration.get(key) ?? 0) + 1);
    await this.#hiddenChange(async () => {
      const map = place.isPrivate ? this.#hiddenPrivate : await this.#hiddenSites();
      if (!map.has(place.site)) {
        return;
      }
      if (!place.isPrivate) {
        const next = new Map(map);
        next.delete(place.site);
        await this.#store.writeHidden(Object.fromEntries(next));
      }
      map.delete(place.site);
    });
  }

  /** Whether SShield works at all: on, with lists installed. */
  get active() {
    return prefs().enabled && !!lazy.service.current;
  }

  get level() {
    return prefs().level;
  }

  /** The principal the per-site switch is stored on: the site's origin. */
  #sitePrincipal(principal) {
    const site = siteOf(principal?.URI?.spec ?? "");
    if (!site) {
      return null;
    }
    return Services.scriptSecurityManager.createContentPrincipal(
      Services.io.newURI(site),
      principal.originAttributes
    );
  }

  /**
   * A site's state: "block" (the lists decide), "allow" (an exception: nothing
   * is filtered there) or "noop" (the exception is refused: the lists decide,
   * on purpose).
   *
   * `off` is kept for everything that only asks whether SShield is off here,
   * and it is true for `allow` alone; `until` is when a timed exception ends,
   * 0 for "until turned back on".
   *
   * @returns {{state: string, off: boolean, until: number}}
   */
  siteState(principal) {
    const site = this.#sitePrincipal(principal);
    if (!site) {
      return { state: "block", off: false, until: 0 };
    }
    const perm = Services.perms.getPermissionObject(site, SITE_PERMISSION, true);
    const state = STATE_OF_CAPABILITY.get(perm?.capability) ?? "block";
    if (state != "allow") {
      return { state, off: false, until: 0 };
    }
    const timed = perm.expireType == Ci.nsIPermissionManager.EXPIRE_TIME;
    return { state, off: true, until: timed ? perm.expireTime : 0 };
  }

  /**
   * Record a site's state. `allow` may be timed, which is the pause the panel's
   * switch sets; `block` removes the entry, so the site is filtered and nothing
   * is recorded.
   */
  setSiteState(principal, state, { until = 0 } = {}) {
    const site = this.#sitePrincipal(principal);
    if (!site) {
      throw new Error("SShield works on web pages only");
    }
    const capability = SITE_STATES[state];
    if (capability === undefined) {
      throw new Error(`SShield has no site state called ${state}`);
    }
    if (state == "block") {
      Services.perms.removeFromPrincipal(site, SITE_PERMISSION);
      return;
    }
    const isPrivate = site.originAttributes.privateBrowsingId > 0;
    const expiry = until
      ? [Ci.nsIPermissionManager.EXPIRE_TIME, until]
      : [isPrivate ? Ci.nsIPermissionManager.EXPIRE_SESSION : Ci.nsIPermissionManager.EXPIRE_NEVER];
    Services.perms.addFromPrincipal(site, SITE_PERMISSION, capability, ...expiry);
  }

  /**
   * Turn SShield off on a site, for an hour or until turned back on. A private
   * window's choice ends with the private session.
   */
  pauseSite(principal, { always = false } = {}) {
    this.setSiteState(principal, "allow", { until: always ? 0 : Date.now() + PAUSE_MS });
  }

  /** Whether the look-alike warning is on: SShield on, and its own switch. */
  get lookalikeOn() {
    return prefs().enabled && Services.prefs.getBoolPref(PREFS.lookalike, true);
  }

  /** Has the person chosen to trust this site after a look-alike warning? */
  lookalikeTrusted(principal) {
    const site = this.#sitePrincipal(principal);
    if (!site) {
      return false;
    }
    const perm = Services.perms.getPermissionObject(site, LOOKALIKE_PERMISSION, true);
    return perm?.capability == Ci.nsIPermissionManager.ALLOW_ACTION;
  }

  /** Stop warning about this site. A private window's choice ends with the private session. */
  trustLookalike(principal) {
    const site = this.#sitePrincipal(principal);
    if (!site) {
      return;
    }
    Services.perms.addFromPrincipal(
      site,
      LOOKALIKE_PERMISSION,
      Ci.nsIPermissionManager.ALLOW_ACTION,
      site.originAttributes.privateBrowsingId > 0
        ? Ci.nsIPermissionManager.EXPIRE_SESSION
        : Ci.nsIPermissionManager.EXPIRE_NEVER
    );
  }

  resumeSite(principal) {
    this.setSiteState(principal, "block");
  }

  /** The update history, newest first, for Settings and the update log. */
  async history() {
    return (await this.#store.state()).history;
  }

  async status() {
    const state = await this.#store.state();
    const installed = this.#updater.installed;
    let stats = null;
    try {
      stats = installed ? JSON.parse(installed.engine.stats) : null;
    } catch {}
    return {
      enabled: prefs().enabled,
      level: prefs().level,
      serial: installed?.manifest.serial ?? 0,
      issued: installed?.manifest.issued ?? "",
      expired: installed ? Date.parse(installed.manifest.expires) < Date.now() : false,
      emergencySerial: installed?.emergency?.serial ?? 0,
      lists: installed?.manifest.lists ?? [],
      lastCheck: state.lastCheck,
      lastError: state.lastError,
      stats,
    };
  }
}

export const SadimShield = new Shield();
