/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Time keeping for the browser budget: the UTC day the provider counts in, and
// how many runs are left today, so a run takes its share of what remains.

import { BUDGET } from "./limits.mjs";

/** The provider's daily limit resets at midnight UTC, so the day is a UTC date. */
export function dayKey(now) {
  return new Date(now).toISOString().slice(0, 10);
}

export function nextMidnight(now) {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

/** Runs still to come today, this one included: the cron fires every BUDGET.cronEveryHours hours from 00:xx UTC. */
export function runsLeftToday(now, everyHours = BUDGET.cronEveryHours) {
  const hour = new Date(now).getUTCHours();
  const total = Math.floor(24 / everyHours);
  const done = Math.floor(hour / everyHours);
  return Math.max(1, total - done);
}

/** This run's share of what is left of the day: an even share of the runs still to come, so time a quiet run did not use rolls over to the next. */
export function sliceFor(remainingMs, runsLeft) {
  return Math.min(BUDGET.maxSliceMs, Math.floor(remainingMs / Math.max(1, runsLeft)));
}
