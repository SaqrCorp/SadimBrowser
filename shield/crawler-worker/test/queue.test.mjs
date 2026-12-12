/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCandidates, pushCandidates } from "../src/candidates.mjs";
import { PRIORITY, QUEUE, RUN } from "../src/limits.mjs";
import { claim, dropStatements, enqueue, queueSize, retryStatement } from "../src/queue.mjs";
import { DAY, HOUR, NOW, makeDb } from "./helpers.mjs";

const item = (host, priority = 100, extra = {}) => ({ host, url: `https://${host}/`, source: "ct", priority, ...extra });

test("the most urgent host goes first, then the oldest", async () => {
  const db = makeDb();
  await enqueue(db, [item("a.example", 100)], NOW);
  await enqueue(db, [item("b.example", 180), item("c.example", 100)], NOW + 1);
  const got = await claim(db, NOW + 2, 10);
  assert.deepEqual(got.map(g => g.host), ["b.example", "a.example", "c.example"]);
});

test("a host is in the queue once, at its highest priority", async () => {
  const db = makeDb();
  await enqueue(db, [item("a.example", 120)], NOW);
  await enqueue(db, [item("a.example", 150, { source: "report" })], NOW);
  await enqueue(db, [item("a.example", 110)], NOW);
  assert.equal(await queueSize(db), 1);
  const row = db.one("SELECT priority, source FROM queue");
  assert.equal(row.priority, 150);
  assert.equal(row.source, "report");
});

test("a claimed host is not given to a second run until its claim runs out", async () => {
  const db = makeDb();
  await enqueue(db, [item("a.example")], NOW);
  assert.equal((await claim(db, NOW, 5)).length, 1);
  assert.equal((await claim(db, NOW + MIN_(5), 5)).length, 0);
  const again = await claim(db, NOW + RUN.claimTtlMs + 1, 5);
  assert.equal(again.length, 1);
  assert.equal(again[0].attempts, 2);
});

const MIN_ = n => n * 60_000;

test("a host that was visited this week is not queued again, a report within hours is not either, a recheck always is", async () => {
  const db = makeDb();
  db.sqlite.prepare("INSERT INTO visits (host, at, run_id, source, verdict, score, high, status, action, ms) VALUES ('seen.example', ?, 'r', 'ct', 'clean', 0, 0, 'ok', 'none', 1)").run(NOW - DAY);
  await enqueue(db, [item("seen.example")], NOW);
  assert.equal(await queueSize(db), 0);
  await enqueue(db, [item("seen.example", PRIORITY.recheck, { recentMs: 0, source: "recheck" })], NOW);
  assert.equal(await queueSize(db), 1);
});

test("a host due later waits", async () => {
  const db = makeDb();
  await enqueue(db, [item("a.example", 100, { notBefore: NOW + HOUR })], NOW);
  assert.equal((await claim(db, NOW, 5)).length, 0);
  assert.equal((await claim(db, NOW + HOUR, 5)).length, 1);
});

test("a full queue refuses candidates and still takes reports and second checks", async () => {
  const db = makeDb();
  db.sqlite.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${QUEUE.maxRows}) INSERT INTO queue (host, url, source, priority, added_at) SELECT 'h' || i || '.example', 'https://h' || i || '.example/', 'ct', 100, 1 FROM n`);
  assert.equal(await enqueue(db, [item("new.example", 150)], NOW), 0);
  assert.equal(await enqueue(db, [item("rep.example", PRIORITY.report, { source: "report" }), item("again.example", PRIORITY.recheck, { source: "recheck" })], NOW), 2);
  assert.equal(await queueSize(db), QUEUE.maxRows + 2);
});

test("a host that is done or given up on leaves; one to try again goes back later", async () => {
  const db = makeDb();
  await enqueue(db, [item("a.example"), item("b.example"), item("c.example")], NOW);
  await claim(db, NOW, 5);
  await db.batch([...dropStatements(db, ["a.example"]), retryStatement(db, "b.example", NOW + 6 * HOUR)]);
  assert.deepEqual(db.list("SELECT host FROM queue ORDER BY host").map(r => r.host), ["b.example", "c.example"]);
  assert.equal(db.one("SELECT claimed_at FROM queue WHERE host = 'b.example'").claimed_at, 0);
  assert.equal(db.one("SELECT not_before FROM queue WHERE host = 'b.example'").not_before, NOW + 6 * HOUR);
});

test("pushed candidates are checked again: hosts only, the guard's refusals dropped, priority from the look-alike score", async () => {
  const db = makeDb();
  const out = await pushCandidates(
    db,
    {
      items: [
        { host: "nbe-secure-login.example", source: "ct", score: 55, certNotBefore: "2026-12-11T10:00:00Z" },
        { host: "https://evil.example/path?x=1", source: "ct", score: 99 },
        { host: "evil.example:8080", source: "ct" },
        { host: "203.0.113.9", source: "ct" },
        { host: "google.com", source: "ct", score: 90 },
        { host: "pages.dev", source: "feed:phishing-database" },
        { host: "ok-site.example", source: "made-up" },
        { host: "plain.example", source: "feed:phishing-database" },
        { host: "plain.example", source: "feed:phishing-database" },
      ],
    },
    NOW
  );
  assert.equal(out.queued, 2);
  const rows = db.list("SELECT host, priority, source, meta FROM queue ORDER BY priority DESC");
  assert.deepEqual(rows.map(r => [r.host, r.priority, r.source]), [
    ["nbe-secure-login.example", PRIORITY.candidateBase + 55, "ct"],
    ["plain.example", PRIORITY.candidateBase, "feed:phishing-database"],
  ]);
  assert.equal(JSON.parse(rows[0].meta).certNotBefore, "2026-12-11T10:00:00Z");
});

test("one push takes at most the batch size, and anything that is not a list is nothing", () => {
  const many = Array.from({ length: QUEUE.maxItemsPerPush + 40 }, (_, i) => ({ host: `h${i}.example`, source: "ct" }));
  const parsed = parseCandidates({ items: many }, NOW);
  assert.equal(parsed.items.length, QUEUE.maxItemsPerPush);
  assert.equal(parsed.dropped, 40);
  assert.deepEqual(parseCandidates(null, NOW).items, []);
  assert.deepEqual(parseCandidates({ items: "x" }, NOW).items, []);
});
