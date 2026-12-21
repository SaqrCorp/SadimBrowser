/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The daily browser-minute counter (SaqrCorp/SShield-Extended's docs/DETECTION.md section 10.4).
//
// The free plan gives 10 browser minutes a day and answers 429 after that. The
// counter keeps the crawler at BUDGET.dailyCapMs (8 minutes) by reserving the
// time of a run before the run starts and settling the real time afterwards:
//
//   reserve  adds the slice to the day's reserved time, only if it fits
//   settle   replaces the slice with the time actually used (never less)
//
// A run that is killed half way never settles, so its whole slice stays
// counted: the counter can be too high, never too low. Every function takes
// the database (D1) and the time as arguments.

import { dayKey, nextMidnight } from "./schedule.mjs";
import { BUDGET } from "./limits.mjs";

/**
 * Take `wantMs` of today's browser time, or what is left of it.
 *
 * @returns {Promise<{day: string, ms: number}>} ms is 0 when there is not enough left or the day is blocked.
 */
export async function reserve(db, now, wantMs) {
  const day = dayKey(now);
  await db.prepare("INSERT OR IGNORE INTO budget (day) VALUES (?1)").bind(day).run();
  const row = await db.prepare("SELECT reserved_ms, blocked FROM budget WHERE day = ?1").bind(day).first();
  if (!row || row.blocked) {
    return { day, ms: 0 };
  }
  const ms = Math.min(wantMs, BUDGET.dailyCapMs - row.reserved_ms);
  if (ms < BUDGET.minSliceMs) {
    return { day, ms: 0 };
  }
  // The condition repeats the arithmetic so a second writer cannot push the day over the cap.
  const done = await db
    .prepare("UPDATE budget SET reserved_ms = reserved_ms + ?2, runs = runs + 1 WHERE day = ?1 AND blocked = 0 AND reserved_ms + ?2 <= ?3")
    .bind(day, ms, BUDGET.dailyCapMs)
    .run();
  return { day, ms: done.meta.changes == 1 ? ms : 0 };
}

/** Replace a run's reservation with the time it really used. */
export async function settle(db, day, reservedMs, usedMs, visits) {
  const used = Math.max(0, Math.round(usedMs));
  await db
    .prepare("UPDATE budget SET reserved_ms = MAX(0, reserved_ms - ?2 + ?3), used_ms = used_ms + ?3, visits = visits + ?4 WHERE day = ?1")
    .bind(day, reservedMs, used, visits)
    .run();
}

/** The provider said no for today (HTTP 429 "time limit"): no more runs until the next UTC day. */
export async function blockToday(db, now) {
  const day = dayKey(now);
  await db.prepare("INSERT OR IGNORE INTO budget (day) VALUES (?1)").bind(day).run();
  await db.prepare("UPDATE budget SET blocked = 1 WHERE day = ?1").bind(day).run();
}

/** What is left today, for the status page and for sizing a run. */
export async function remaining(db, now) {
  const day = dayKey(now);
  const row = await db.prepare("SELECT reserved_ms, used_ms, runs, visits, blocked FROM budget WHERE day = ?1").bind(day).first();
  const reserved = row?.reserved_ms ?? 0;
  return {
    day,
    capMs: BUDGET.dailyCapMs,
    reservedMs: reserved,
    usedMs: row?.used_ms ?? 0,
    runs: row?.runs ?? 0,
    visits: row?.visits ?? 0,
    blocked: Boolean(row?.blocked),
    leftMs: row?.blocked ? 0 : Math.max(0, BUDGET.dailyCapMs - reserved),
    resetsAt: new Date(nextMidnight(now)).toISOString(),
  };
}

/** Old days are deleted; the table stays a few rows long. */
export async function pruneBudget(db, now) {
  await db.prepare("DELETE FROM budget WHERE day < ?1").bind(dayKey(now - 14 * 86_400_000)).run();
}
