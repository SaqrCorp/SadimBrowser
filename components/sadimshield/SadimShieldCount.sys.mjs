/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield's blocked count, the number on the new tab's SShield card (owner,
 * 2026-12-17; docs/SHIELD.md section 7.1). No browser API here, so Node tests
 * it (tests/shield/count.test.mjs); SadimShield.sys.mjs keeps the count in
 * memory and writes it to COUNT_FILE in the profile about once a minute and at
 * shutdown.
 *
 * What it keeps: per ISO week, four numbers (ads, trackers, harmful pages,
 * other), for this week and last week only, and the same four numbers for all
 * time. No address, site, rule, list or time of day. A private or Tor window's
 * requests are never counted. Clearing history clears it (Firefox's Sanitizer,
 * item sadimShieldCount, patches/0168).
 */

export const COUNT_FILE = "sadim-shield-count.json";
export const COUNT_VERSION = 1;
export const FLUSH_MS = 60 * 1000;
export const COUNT_KEYS = Object.freeze(["ads", "trackers", "harmful", "other"]);
/** What the new tab can show: this week (the default) or all time (sadim.home.shield.period). */
export const PERIODS = Object.freeze(["week", "all"]);

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_NAME = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

function emptyCounts() {
  return Object.fromEntries(COUNT_KEYS.map(k => [k, 0]));
}

function add(counts, key, n) {
  counts[key] = Math.min(Number.MAX_SAFE_INTEGER, counts[key] + n);
}

/** An empty record: { version, weeks: { "2026-W51": { ads, trackers, harmful, other } }, total: { ... } }. */
export function emptyRecord() {
  return { version: COUNT_VERSION, weeks: {}, total: emptyCounts() };
}

/** The calendar day ms falls on, as UTC midnight, so daylight saving cannot shift it. */
function calendarDay(ms) {
  const local = new Date(ms);
  return Date.UTC(local.getFullYear(), local.getMonth(), local.getDate());
}

/**
 * The ISO 8601 week of a time, on the device's own calendar day: "2026-W51".
 * Weeks start on Monday; week 1 holds the year's first Thursday.
 */
export function isoWeek(ms) {
  const day = calendarDay(ms);
  const weekday = new Date(day).getUTCDay() || 7;
  // The Thursday of this week decides the year.
  const thursday = new Date(day + (4 - weekday) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY_MS)) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** The week before the one ms falls in. */
export function previousWeek(ms) {
  return isoWeek(ms - 7 * DAY_MS);
}

/** The local midnight that starts the Monday of the week ms falls in. */
export function weekStart(ms) {
  const local = new Date(ms);
  const weekday = local.getDay() || 7;
  return new Date(local.getFullYear(), local.getMonth(), local.getDate() - (weekday - 1)).getTime();
}

/**
 * Whether one SShield action counts: a request it blocked or replaced with a
 * stand-in, never one it only rewrote or allowed, and never in a private or
 * Tor window.
 */
export function countable(note, { isPrivate = false, isTor = false } = {}) {
  if (isPrivate || isTor || !note || typeof note != "object") {
    return false;
  }
  return note.action == "block" || note.action == "redirect";
}

/** The key a list category counts under. */
export function countKey(category) {
  return COUNT_KEYS.includes(category) && category != "other" ? category : "other";
}

/** Adds n to one key of one week and of the total, in place. Returns data. */
export function addCount(data, week, category, n = 1) {
  if (!WEEK_NAME.test(week) || !Number.isSafeInteger(n) || n <= 0) {
    return data;
  }
  const key = countKey(category);
  add((data.weeks[week] ??= emptyCounts()), key, n);
  add(data.total, key, n);
  return data;
}

/** Adds every count in from into into, weeks and total, in place. Returns into. */
export function mergeCounts(into, from) {
  for (const [week, counts] of Object.entries(from.weeks)) {
    if (!WEEK_NAME.test(week)) {
      continue;
    }
    const target = (into.weeks[week] ??= emptyCounts());
    for (const key of COUNT_KEYS) {
      const n = counts[key] ?? 0;
      if (Number.isSafeInteger(n) && n > 0) {
        add(target, key, n);
      }
    }
  }
  for (const key of COUNT_KEYS) {
    const n = from.total?.[key] ?? 0;
    if (Number.isSafeInteger(n) && n > 0) {
      add(into.total, key, n);
    }
  }
  return into;
}

/** Drops every week but the one ms falls in and the one before, in place; the total stays. Returns data. */
export function keepWeeks(data, ms) {
  const keep = new Set([isoWeek(ms), previousWeek(ms)]);
  for (const week of Object.keys(data.weeks)) {
    if (!keep.has(week)) {
      delete data.weeks[week];
    }
  }
  return data;
}

/**
 * Clears what Firefox's clear history asks for, in place. range is the
 * Sanitizer's [start, end] in microseconds, or null for everything. The count
 * has no time finer than a week, so a range clears every kept week it touches
 * (this week always, last week too when the range starts before this Monday)
 * and takes those weeks out of the total. Everything clears the total too.
 * Returns data.
 */
export function clearRange(data, range, ms) {
  if (!range) {
    data.weeks = {};
    data.total = emptyCounts();
    return data;
  }
  const start = range[0] / 1000;
  const drop = [isoWeek(ms)];
  if (start < weekStart(ms)) {
    drop.push(previousWeek(ms));
  }
  for (const week of drop) {
    const counts = data.weeks[week];
    if (!counts) {
      continue;
    }
    for (const key of COUNT_KEYS) {
      data.total[key] = Math.max(0, data.total[key] - counts[key]);
    }
    delete data.weeks[week];
  }
  return data;
}

/**
 * The saved file's text, checked: only week names, only the four keys, only
 * whole numbers of zero or more. Anything else is an empty record. A total
 * below the kept weeks' sum is raised to it.
 */
export function parseRecord(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return emptyRecord();
  }
  if (!raw || raw.version != COUNT_VERSION || !raw.weeks || typeof raw.weeks != "object") {
    return emptyRecord();
  }
  const data = emptyRecord();
  for (const [week, counts] of Object.entries(raw.weeks)) {
    if (counts && typeof counts == "object") {
      mergeCounts(data, { weeks: { [week]: counts } });
    }
  }
  const sum = emptyCounts();
  for (const counts of Object.values(data.weeks)) {
    for (const key of COUNT_KEYS) {
      add(sum, key, counts[key]);
    }
  }
  for (const key of COUNT_KEYS) {
    const n = raw.total?.[key];
    data.total[key] = Math.max(Number.isSafeInteger(n) && n > 0 ? n : 0, sum[key]);
  }
  return data;
}

/**
 * What the new tab shows: ads and trackers together, and harmful pages apart,
 * for the week ms falls in or for all time. Null when SShield blocked nothing
 * in that period, so the card never says zero.
 */
export function totals(data, ms, period = "week") {
  const counts = period == "all" ? data.total : data.weeks[isoWeek(ms)];
  const blocked = (counts?.ads ?? 0) + (counts?.trackers ?? 0);
  const harmful = counts?.harmful ?? 0;
  return blocked > 0 || harmful > 0 ? { blocked, harmful, period: period == "all" ? "all" : "week" } : null;
}
