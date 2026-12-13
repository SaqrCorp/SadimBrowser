/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The new tab's two protection blocks (internal newtab notes, internal redesign notes, Round 3): "SShield", its
 * state at a glance with the one thing to do about it, and "Your sites", what SShield stopped on the sites opened
 * today and the sites where it is off, each with a way to turn it back on. Not a vanity counter: every line is a
 * state the person can act on or a fact about a site they chose to open.
 *
 * Where the numbers come from, all on this device:
 * - SShield's own decisions. SadimShield.cpp reports every request it stops, answers with a stand-in or cleans
 *   (the "sadim-shield-acted" notification, a JSON note with the action and the category); SadimHomeFeed counts them
 *   into the ledger below, by local day, and by the site of the tab for today only. Private windows are never counted.
 * - Firefox's tracking protection, which Sadim keeps on strict: the log about:protections reads (TrackingDBService),
 *   for what SShield does not do itself (tracking cookies, fingerprinters, cryptominers, social trackers). Its
 *   "trackers" row is left out while SShield is working, because TrackingDBService also records SShield's own blocks
 *   there (STATE_REPLACED_TRACKING_CONTENT counts as TRACKERS_ID), so adding it would count them twice.
 *
 * No time-saved or data-saved figure: the bytes a stopped request would have cost are never known, and an estimate
 * per request is a guess shown as a fact (internal protection design notes). No browser API here, so Node tests it.
 */

/** SShield's categories (components/sadimshield/SadimShieldRules.sys.mjs CATEGORIES), and "other" for the rest. */
export const CATEGORIES = ["ads", "trackers", "harmful", "annoyances", "fixes", "dangerous", "other"];
/** Days kept in the ledger: this week, for the seven-day strip. */
export const LEDGER_DAYS = 7;
/** Sites kept for today; past this the site with the fewest is dropped first. */
export const LEDGER_SITES = 200;
/** Sites and exceptions the block lists by name. */
export const SHOWN_SITES = 3;

/** The day of a moment on this device's clock, as YYYY-MM-DD. */
export function dayKey(date) {
  const d = new Date(date);
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The seven days ending on `today` (YYYY-MM-DD), oldest first. Calendar arithmetic, so no clock change skips one. */
export function weekDays(today) {
  const [y, m, d] = today.split("-").map(Number);
  const out = [];
  for (let i = LEDGER_DAYS - 1; i >= 0; i--) {
    out.push(dayKey(new Date(y, m - 1, d - i, 12)));
  }
  return out;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const count = value => (Number.isSafeInteger(value) && value > 0 ? value : 0);

function emptyDay() {
  return { ...Object.fromEntries(CATEGORIES.map(c => [c, 0])), cleaned: 0 };
}

export function emptyLedger(today) {
  return { version: 1, days: {}, sites: { day: today, list: {} } };
}

/**
 * The ledger as read back from the profile, checked field by field: a broken or foreign file is a fresh start, a bad
 * number is 0, and only real day keys and host names survive.
 */
export function readLedger(json, today) {
  const out = emptyLedger(today);
  if (!json || typeof json !== "object" || json.version !== 1) {
    return out;
  }
  for (const [day, row] of Object.entries(json.days ?? {})) {
    if (DAY.test(day) && row && typeof row === "object") {
      out.days[day] = Object.fromEntries(Object.keys(emptyDay()).map(k => [k, count(row[k])]));
    }
  }
  if (json.sites?.day === today && json.sites.list && typeof json.sites.list === "object") {
    for (const [site, n] of Object.entries(json.sites.list)) {
      if (siteOf(site) === site && count(n)) {
        out.sites.list[site] = count(n);
      }
    }
  }
  return pruneLedger(out, today);
}

/** Drops days outside this week, and yesterday's sites. */
export function pruneLedger(ledger, today) {
  const keep = new Set(weekDays(today));
  for (const day of Object.keys(ledger.days)) {
    if (!keep.has(day)) {
      delete ledger.days[day];
    }
  }
  if (ledger.sites.day !== today) {
    ledger.sites = { day: today, list: {} };
  }
  return ledger;
}

/**
 * The host a site is named by: lower case, without "www.", only an http(s) host name (no address with a port, no
 * IP literal in brackets, no file or about: page). Null for anything else.
 */
export function siteOf(host) {
  if (typeof host !== "string") {
    return null;
  }
  const name = host.toLowerCase().replace(/^www\./, "");
  return name.length <= 253 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name) && !/^[\d.]+$/.test(name) ? name : null;
}

/**
 * SShield's note on one request (the "sadim-shield-acted" data), or null: the action is block, redirect (a
 * stand-in) or rewrite (an address cleaned); the category one of CATEGORIES, else "other".
 */
export function readNote(data) {
  let note;
  try {
    note = typeof data === "string" ? JSON.parse(data) : data;
  } catch {
    return null;
  }
  if (!note || !["block", "redirect", "rewrite"].includes(note.action)) {
    return null;
  }
  return { action: note.action, category: CATEGORIES.includes(note.category) ? note.category : "other" };
}

/**
 * Counts one decision into the ledger: a cleaned address as "cleaned", anything stopped (blocked or answered with a
 * stand-in) under its category; and, for today, under the site of the tab it happened in, when there is one.
 */
export function ledgerAdd(ledger, { today, note, site }) {
  pruneLedger(ledger, today);
  const row = (ledger.days[today] ??= emptyDay());
  if (note.action === "rewrite") {
    row.cleaned++;
    return ledger;
  }
  row[note.category]++;
  const name = siteOf(site);
  if (name) {
    const list = ledger.sites.list;
    if (!(name in list) && Object.keys(list).length >= LEDGER_SITES) {
      const [fewest] = Object.entries(list).sort((a, b) => a[1] - b[1])[0];
      delete list[fewest];
    }
    list[name] = (list[name] ?? 0) + 1;
  }
  return ledger;
}

/** What was stopped on a day: everything but cleaned addresses. */
export function stoppedOn(row) {
  return row ? CATEGORIES.reduce((sum, c) => sum + row[c], 0) : 0;
}

/**
 * SShield's state, the same reading as Settings' status line (components/sadimshield/content/settings.mjs
 * statusL10n): off; on with no lists yet; on with no lists because every check failed; lists past their expiry; the
 * last check failed; current.
 */
export function shieldState(status) {
  if (!status) {
    return "unavailable";
  }
  if (!status.enabled) {
    return "off";
  }
  if (!status.serial) {
    return status.lastError ? "failed" : "none";
  }
  if (status.expired) {
    return "expired";
  }
  return status.lastError ? "stale" : "current";
}

/** The one action each state offers, or null when all is well (the block then links to Settings quietly). */
export const SHIELD_ACTION = {
  unavailable: null,
  off: "on",
  none: "check",
  failed: "check",
  expired: "check",
  stale: "check",
  current: null,
};

/** TrackingDBService's event types (nsITrackingDBService), as about:protections names them. */
export const TRACKING_TYPES = {
  1: "trackers",
  2: "cookies",
  3: "cryptominers",
  4: "fingerprinters",
  5: "social",
  6: "fingerprinters",
};

/**
 * Firefox's tracking protection this week, by kind, from TrackingDBService rows ({ type, count }). The trackers row
 * counts only while SShield is not working, since it then holds SShield's blocks too (see the header).
 */
export function trackingCounts(rows, shieldWorking) {
  const out = { trackers: 0, cookies: 0, cryptominers: 0, fingerprinters: 0, social: 0 };
  for (const row of rows ?? []) {
    const kind = TRACKING_TYPES[row?.type];
    if (kind && !(kind === "trackers" && shieldWorking)) {
      out[kind] += count(row.count);
    }
  }
  return out;
}

/**
 * Sites where SShield is off (its "sadim-shield" permission set to deny), from rows { site, until } where until is
 * the end of an hour's pause or 0 for "until turned back on": paused ones first, soonest first, then by name.
 */
export function sortExceptions(rows) {
  return (rows ?? [])
    .filter(row => siteOf(row?.site) === row.site)
    .sort((a, b) => (b.until > 0) - (a.until > 0) || a.until - b.until || a.site.localeCompare(b.site));
}

/**
 * Everything the two blocks draw, from the ledger, SShield's status, Firefox's rows and the exceptions. `today` is
 * YYYY-MM-DD on this device.
 */
export function protectionView({ ledger, today, status, trackingRows, exceptions }) {
  const state = shieldState(status);
  const working = state === "current" || state === "stale";
  const week = weekDays(today).map(day => ({ day, stopped: stoppedOn(ledger.days[day]) }));
  const row = ledger.days[today] ?? emptyDay();
  const sites = Object.entries(ledger.sites.day === today ? ledger.sites.list : {})
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([site, stopped]) => ({ site, stopped }));
  const off = sortExceptions(exceptions);
  return {
    state,
    action: SHIELD_ACTION[state],
    level: status?.level ?? null,
    issued: status?.issued || null,
    today: {
      stopped: stoppedOn(row),
      ads: row.ads,
      trackers: row.trackers,
      // Harmful and dangerous pages stopped are named on their own: they matter more than a count of ads
      dangerous: row.harmful + row.dangerous,
      other: row.annoyances + row.fixes + row.other,
      cleaned: row.cleaned,
    },
    week,
    weekStopped: week.reduce((sum, d) => sum + d.stopped, 0),
    tracking: trackingCounts(trackingRows, working),
    sites: sites.slice(0, SHOWN_SITES),
    siteCount: sites.length,
    exceptions: off.slice(0, SHOWN_SITES),
    exceptionCount: off.length,
  };
}

/**
 * The bars of the seven-day strip, as heights from 0 to 1 of the tallest day; a day with anything stopped is never
 * drawn under `floor`, so a small day still shows, and an empty day is 0.
 */
export function barHeights(week, floor = 0.08) {
  const max = Math.max(0, ...week.map(d => d.stopped));
  return week.map(d => (d.stopped > 0 ? Math.max(floor, d.stopped / max) : 0));
}
