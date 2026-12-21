/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Every number the crawler Worker keeps itself to, in one place
// (SaqrCorp/SShield-Extended's docs/DETECTION.md section 10.4). The provider's free limits are in
// FREE, as read from the provider's pages on the date given there; everything
// else is a choice that stays well inside them.

/** The free plan's limits that matter here, as reported by the provider on 2026-12-11 (see the document for addresses). */
export const FREE = Object.freeze({
  browserMsPerDay: 10 * 60_000,
  browserConcurrent: 3,
  browserNewEveryMs: 20_000,
  browserIdleTimeoutMinMs: 10_000,
  workerCpuMs: 10,
  workerSubrequests: 50,
  workerRequestsPerDay: 100_000,
  d1QueriesPerInvocation: 50,
  d1RowsReadPerDay: 5_000_000,
  d1RowsWrittenPerDay: 100_000,
  cronTriggersPerAccount: 5,
});

/** How much browser time a day may be spent, and how it is shared out. */
export const BUDGET = Object.freeze({
  // 8 of the 10 free minutes: the other 2 cover the idle tail of a session, a run killed half way and the clock difference with the provider.
  dailyCapMs: 8 * 60_000,
  // The cron expression in wrangler.toml fires every CRON_EVERY_HOURS hours, so a day has 24 / that many runs.
  cronEveryHours: 2,
  // A run is not worth starting with less than this (the session's start-up alone takes seconds).
  minSliceMs: 25_000,
  // No run reserves more than this, so one run cannot eat the day.
  maxSliceMs: 90_000,
  // Added to every reservation for the session's start and its idle tail (the provider's shortest idle timeout is 10 s).
  overheadMs: 12_000,
  // A site is not started with less than this left of the run.
  minSiteMs: 10_000,
  // One browser call never runs longer than this.
  maxCallMs: 35_000,
});

/** What a run takes from the queue. */
export const RUN = Object.freeze({
  // Hosts looked at over plain HTTP before any browser time is spent.
  preflightMax: 22,
  preflightTimeoutMs: 4_000,
  // Hosts sent to the browser in one run, at most.
  visitMax: 18,
  // Pages open at once in the one browser: tabs, not browsers (the free plan allows 3 browsers; time is counted per browser).
  concurrency: 3,
  // A claimed host that did not finish within this is free to be taken again.
  claimTtlMs: 20 * 60_000,
  // A host that cannot be reached is dropped after this many tries.
  attemptsMax: 3,
  // A lease on the run, so two runs never overlap.
  leaseMs: 10 * 60_000,
  // After this many failed runs in a row, runs back off (doubling, up to a day).
  failuresBeforeBackoff: 3,
});

/** The queue and the records around it. */
export const QUEUE = Object.freeze({
  maxRows: 3_000,
  // A host looked at within this long is not queued again from a feed or CT.
  recentVisitMs: 7 * 86_400_000,
  maxItemsPerPush: 100,
  maxPushBytes: 48 * 1024,
  visitsKeepDays: 14,
  visitsKeepMax: 4_000,
  reviewsKeepDays: 60,
});

/** Priorities: higher goes first. A second check of a pending host always comes first. */
export const PRIORITY = Object.freeze({
  recheck: 1_000,
  mistakeRecheck: 900,
  report: 800,
  // CT and feed candidates carry 0 to 100 from the job that found them, added to this.
  candidateBase: 100,
});

/** The report form. */
export const REPORTS = Object.freeze({
  perAddressPerDay: 5,
  perDay: 300,
  // The same host reported again within this long is not queued again.
  recentMs: 6 * 3_600_000,
  maxBodyBytes: 4 * 1024,
  reviewsMax: 500,
  // A salted hash of an address is kept for this many days, then deleted.
  limitRowsKeepDays: 2,
});

/** What GET /verdicts.txt and /verdicts.json carry. */
export const EXPORT = Object.freeze({
  // Newest confirmations first. The export is built once and stored, so a request does not parse rows (10 ms of CPU).
  maxListed: 1_000,
});
