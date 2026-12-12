/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { blockToday, remaining, reserve, settle } from "../src/budget.mjs";
import { BUDGET, FREE } from "../src/limits.mjs";
import { dayKey, runsLeftToday, sliceFor } from "../src/schedule.mjs";
import { DAY, HOUR, MIN, NOW, makeDb } from "./helpers.mjs";

test("the daily cap leaves room under the provider's free minutes", () => {
  assert.ok(BUDGET.dailyCapMs <= FREE.browserMsPerDay - 90_000, "at least 90 seconds of slack for idle tails and clock differences");
  assert.equal(BUDGET.dailyCapMs, 8 * MIN);
  assert.ok(BUDGET.maxSliceMs + BUDGET.overheadMs <= 120_000, "a run fits the script timeout's maximum");
});

test("a reservation is taken only while it fits, and never past the cap", async () => {
  const db = makeDb();
  let taken = 0;
  for (let i = 0; i < 20; i++) {
    const r = await reserve(db, NOW, 80_000);
    taken += r.ms;
  }
  assert.equal(taken, BUDGET.dailyCapMs, "exactly the cap, in six slices of 80 s");
  assert.equal((await remaining(db, NOW)).leftMs, 0);
  assert.equal((await reserve(db, NOW, 80_000)).ms, 0);
});

test("the last bit of the day is refused when it is too small to start a browser for", async () => {
  const db = makeDb();
  assert.equal((await reserve(db, NOW, BUDGET.dailyCapMs - 10_000)).ms, BUDGET.dailyCapMs - 10_000);
  assert.equal((await reserve(db, NOW, 80_000)).ms, 0, "10 s is under the minimum slice");
});

test("settling gives back what a run did not use, and counts what it did", async () => {
  const db = makeDb();
  const r = await reserve(db, NOW, 80_000);
  await settle(db, r.day, r.ms, 30_000, 7);
  const left = await remaining(db, NOW);
  assert.equal(left.reservedMs, 30_000);
  assert.equal(left.usedMs, 30_000);
  assert.equal(left.visits, 7);
  assert.equal(left.leftMs, BUDGET.dailyCapMs - 30_000);
});

test("a run that is killed never settles, so its whole slice stays counted", async () => {
  const db = makeDb();
  await reserve(db, NOW, 80_000);
  const left = await remaining(db, NOW);
  assert.equal(left.reservedMs, 80_000, "too high is safe, too low is not");
});

test("a run that used more than it reserved is counted at what it used", async () => {
  const db = makeDb();
  const r = await reserve(db, NOW, 60_000);
  await settle(db, r.day, r.ms, 75_000, 3);
  assert.equal((await remaining(db, NOW)).reservedMs, 75_000);
});

test("the provider's 429 blocks the rest of the UTC day, and the next day starts clean", async () => {
  const db = makeDb();
  await blockToday(db, NOW);
  assert.equal((await reserve(db, NOW, 80_000)).ms, 0);
  assert.equal((await remaining(db, NOW)).blocked, true);
  const tomorrow = NOW + DAY;
  assert.notEqual(dayKey(tomorrow), dayKey(NOW));
  assert.equal((await reserve(db, tomorrow, 80_000)).ms, 80_000);
  assert.equal((await remaining(db, NOW)).resetsAt, "2026-12-12T00:00:00.000Z");
});

test("the day is the UTC day the provider counts in", () => {
  assert.equal(dayKey(Date.parse("2026-12-11T23:59:59Z")), "2026-12-11");
  assert.equal(dayKey(Date.parse("2026-12-12T00:00:00Z")), "2026-12-12");
});

test("twelve runs a day, each an even share, and a quiet run's time rolls over", () => {
  assert.equal(24 / BUDGET.cronEveryHours, 12);
  assert.equal(runsLeftToday(Date.parse("2026-12-11T00:07:00Z")), 12);
  assert.equal(runsLeftToday(Date.parse("2026-12-11T22:07:00Z")), 1);
  assert.equal(sliceFor(BUDGET.dailyCapMs, 12), 40_000);
  assert.ok(sliceFor(BUDGET.dailyCapMs, 12) >= BUDGET.minSliceMs, "an even share is still worth a run");
  // Runs that use nothing leave the whole day for the next ones, up to the cap on one run.
  assert.equal(sliceFor(BUDGET.dailyCapMs, 2), BUDGET.maxSliceMs);
  assert.equal(sliceFor(0, 3), 0);
});

test("a whole day of runs, however long each takes, stays inside the cap", async () => {
  const db = makeDb();
  let reserved = 0;
  for (let hour = 0; hour < 24; hour += BUDGET.cronEveryHours) {
    const at = Date.parse("2026-12-11T00:07:00Z") + hour * HOUR;
    const left = (await remaining(db, at)).leftMs;
    const r = await reserve(db, at, sliceFor(left, runsLeftToday(at)));
    reserved += r.ms;
    // Every run uses all of its slice and the provider's idle tail on top.
    if (r.ms) {
      await settle(db, r.day, r.ms, r.ms + 5_000, 5);
    }
  }
  const day = await remaining(db, NOW);
  assert.ok(reserved <= BUDGET.dailyCapMs, "no reservation pushed the day over");
  assert.ok(day.usedMs <= FREE.browserMsPerDay, "even with every run overrunning, under the provider's 10 minutes");
});
