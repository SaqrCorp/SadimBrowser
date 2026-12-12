/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { brands } from "../src/data.mjs";
import { QUEUE } from "../src/limits.mjs";
import { parseCandidates } from "../src/candidates.mjs";
import { chunks, ctItems, feedItems, healthProblem, main, restingLogs, sampleSize } from "../tools/feed.mjs";
import { NOW } from "./helpers.mjs";

test("certificate names become candidates: look-alikes only, the best first, capped", () => {
  const names = [
    { name: "nbe-secure-login.example", notBefore: "2026-12-11T10:00:00Z", log: "l" },
    { name: "weather-today.example", notBefore: "2026-12-11T10:00:00Z", log: "l" },
    { name: "www.google.com", notBefore: null, log: "l" },
  ];
  const items = ctItems(names, brands.brands);
  assert.deepEqual(items.map(i => i.host), ["nbe-secure-login.example"]);
  assert.equal(items[0].source, "ct");
  assert.ok(items[0].score >= 25 && items[0].score <= 100);
  assert.equal(items[0].certNotBefore, "2026-12-11T10:00:00Z");
  // What the job sends passes the Worker's own check, with the look-alike score as its priority.
  const { items: accepted } = parseCandidates({ items }, NOW);
  assert.equal(accepted.length, 1);
  assert.equal(ctItems(names.concat(names), brands.brands, 0).length, 0);
});

test("a feed of new hosts is taken in order, a feed of all active hosts only as a cross-check", () => {
  const entries = Array.from({ length: 500 }, (_, i) => ({ host: `site${i}.example`, url: `https://site${i}.example/` }));
  const fresh = feedItems(entries, "phishing-database-new", NOW);
  assert.equal(fresh.length, 40);
  assert.deepEqual(fresh.slice(0, 2).map(i => i.host), ["site0.example", "site1.example"]);
  const a = feedItems(entries, "phishing-database", NOW);
  assert.equal(a.length, 5);
  assert.deepEqual(a, feedItems(entries, "phishing-database", NOW + 60_000), "the same within the hour");
  assert.ok(a.every(i => i.source == "feed:phishing-database" && i.score == 0));
  assert.notDeepEqual(a, feedItems(entries, "phishing-database", NOW + 3 * 3_600_000));
  assert.equal(feedItems(entries, "phishing-database", NOW, 30).length, 30);
});

test("the cross-check grows with the room in the queue, within bounds", () => {
  assert.equal(sampleSize(0, 10), 60, "an empty queue takes the most");
  assert.equal(sampleSize(170, 10), 20);
  assert.equal(sampleSize(500, 0), 5, "a full queue still cross-checks a few");
  assert.equal(sampleSize(undefined, 0), 5, "no status: the old small sample");
});

test("a log that answered 429 rests until its time is up", () => {
  const resting = restingLogs({ "https://a.example/": NOW + 1, "https://b.example/": NOW - 1 }, NOW);
  assert.deepEqual([...resting], ["https://a.example/"]);
  assert.equal(restingLogs(undefined, NOW).size, 0);
});

test("the job fails when the Worker stopped running or its runs fail", () => {
  const at = new Date(NOW - 3_600_000).toISOString();
  assert.equal(healthProblem({ lastRun: { at, outcome: "ok" } }, NOW), null);
  assert.equal(healthProblem({ lastRun: { at, outcome: "nothing-to-visit" } }, NOW), null);
  assert.match(healthProblem({ lastRun: { at, outcome: "browser-failed", message: "500" } }, NOW), /failed: browser-failed \(500\)/);
  assert.match(healthProblem({ lastRun: { at: new Date(NOW - 9 * 3_600_000).toISOString(), outcome: "ok" } }, NOW), /9 hours ago/);
  assert.match(healthProblem({ lastRun: null }, NOW), /never finished/);
  assert.match(healthProblem(null, NOW), /did not answer/);
});

test("pushes are cut to the Worker's limits", () => {
  const items = Array.from({ length: 250 }, (_, i) => ({ host: `a-long-host-name-number-${i}.example`, source: "ct", score: 10, certNotBefore: "2026-12-11T10:00:00Z" }));
  const parts = chunks(items);
  assert.ok(parts.length >= 3);
  assert.equal(parts.flat().length, 250);
  for (const part of parts) {
    assert.ok(part.length <= QUEUE.maxItemsPerPush);
    assert.ok(JSON.stringify({ items: part }).length <= QUEUE.maxPushBytes);
  }
  assert.deepEqual(chunks([]), []);
});

test("without the token the job stops before it reads anything", async () => {
  await assert.rejects(main([], {}), /SHIELD_CRAWLER_TOKEN is not set/);
});
