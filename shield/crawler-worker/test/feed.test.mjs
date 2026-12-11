/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { brands } from "../src/data.mjs";
import { QUEUE } from "../src/limits.mjs";
import { parseCandidates } from "../src/candidates.mjs";
import { chunks, ctItems, feedItems, main } from "../tools/feed.mjs";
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

test("a feed of new hosts is taken in order, a feed of all active hosts only as a small cross-check", () => {
  const entries = Array.from({ length: 500 }, (_, i) => ({ host: `site${i}.example`, url: `https://site${i}.example/` }));
  const fresh = feedItems(entries, "phishing-database-new", NOW);
  assert.equal(fresh.length, 40);
  assert.deepEqual(fresh.slice(0, 2).map(i => i.host), ["site0.example", "site1.example"]);
  const a = feedItems(entries, "phishing-database", NOW);
  assert.equal(a.length, 5);
  assert.deepEqual(a, feedItems(entries, "phishing-database", NOW + 60_000), "the same within the hour");
  assert.ok(a.every(i => i.source == "feed:phishing-database" && i.score == 0));
  assert.notDeepEqual(a, feedItems(entries, "phishing-database", NOW + 3 * 3_600_000));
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
