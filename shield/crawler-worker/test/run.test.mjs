/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { remaining } from "../src/budget.mjs";
import { listedEntries, readExport, rebuildExport } from "../src/entries.mjs";
import { BUDGET, FREE, PRIORITY, RUN, SUBREQUESTS } from "../src/limits.mjs";
import { makeHostPolicy, resolveHost } from "../src/network.mjs";
import { enqueue } from "../src/queue.mjs";
import { runOnce } from "../src/run.mjs";
import { HOUR, MIN, NOW, fakeBrowser, fakeFetch, makeDb, result, targetsOf, within } from "./helpers.mjs";

// Every host in these runs answers with a public address; the resolving rule
// has its own tests (network.test.mjs, report.test.mjs).
const allowAll = async () => "public";
const run = options => runOnce({ allowHost: allowAll, ...options });
const seed = (db, hosts, priority = 150, source = "ct") => enqueue(db, hosts.map(host => ({ host, url: `https://${host}/`, source, priority })), NOW - 10 * HOUR);
const alive = () => fakeFetch({ "*": { status: 200 } });
const malicious = hosts => fakeBrowser(code => ({ results: targetsOf(code).map(t => (hosts.includes(t.host) ? result(t.host, "malicious") : result(t.host, "clean"))), usedMs: 50_000 }));
const status = (db, host) => db.one("SELECT status FROM entries WHERE host = ?", host)?.status ?? null;

test("a malicious find waits for a second run, 30 minutes later, before it is listed", async () => {
  const db = makeDb();
  await seed(db, ["scam-login.example"]);
  const browser = malicious(["scam-login.example"]);

  const first = await run({ db, browser, now: NOW, fetchImpl: alive(), runId: "r1" });
  assert.equal(first.outcome, "ok");
  assert.equal(status(db, "scam-login.example"), "pending");
  assert.equal((await listedEntries(db, NOW)).length, 0, "one check lists nothing");
  const again = db.one("SELECT priority, not_before, source FROM queue WHERE host = 'scam-login.example'");
  assert.equal(again.priority, PRIORITY.recheck);
  assert.ok(again.not_before >= NOW + 30 * MIN, "the second check is not before the lifecycle's gap");

  // The same run id again, or too early: not a second check.
  const early = await run({ db, browser, now: NOW + 10 * MIN, fetchImpl: alive(), runId: "r2" });
  assert.equal(early.outcome, "nothing-to-visit");
  assert.equal(status(db, "scam-login.example"), "pending");

  const second = await run({ db, browser, now: NOW + 45 * MIN, fetchImpl: alive(), runId: "r3" });
  assert.equal(second.confirmed, 1);
  assert.equal(status(db, "scam-login.example"), "confirmed");
  const listed = await listedEntries(db, NOW + 46 * MIN);
  assert.deepEqual(listed.map(e => e.host), ["scam-login.example"]);
  assert.equal(await db.one("SELECT COUNT(*) AS n FROM queue").n, 0, "done hosts leave the queue");
});

test("the export has only confirmed, unexpired hosts, as a hosts list and as evidence", async () => {
  const db = makeDb();
  await seed(db, ["scam-login.example", "fine.example"]);
  const browser = malicious(["scam-login.example"]);
  await run({ db, browser, now: NOW, fetchImpl: alive(), runId: "r1" });
  await run({ db, browser, now: NOW + 45 * MIN, fetchImpl: alive(), runId: "r2" });
  const text = await readExport(db, "txt", NOW + HOUR);
  const lines = text.split("\n").filter(l => l && !l.startsWith("#"));
  assert.deepEqual(lines, ["scam-login.example"]);
  const evidence = JSON.parse(await readExport(db, "json", NOW + HOUR));
  assert.equal(evidence.count, 1);
  assert.equal(evidence.entries[0].checks.length, 2);
  assert.ok(evidence.entries[0].evidence.length);
  // After its 14 days an unconfirmed entry is gone from a rebuilt export.
  const later = NOW + 15 * 86_400_000;
  assert.equal((await rebuildExport(db, later)).count, 0);
});

test("a pending host that is clean the second time is dropped, never listed", async () => {
  const db = makeDb();
  await seed(db, ["maybe.example"]);
  await run({ db, browser: malicious(["maybe.example"]), now: NOW, fetchImpl: alive(), runId: "r1" });
  assert.equal(status(db, "maybe.example"), "pending");
  await run({ db, browser: malicious([]), now: NOW + 45 * MIN, fetchImpl: alive(), runId: "r2" });
  assert.equal(status(db, "maybe.example"), null);
  assert.equal((await listedEntries(db, NOW + HOUR)).length, 0);
});

test("a host the guard never lists is dropped from the queue without browser time", async () => {
  const db = makeDb();
  await seed(db, ["www.google.com", "plain.example"]);
  const browser = malicious([]);
  await run({ db, browser, now: NOW, fetchImpl: alive(), runId: "r1" });
  assert.deepEqual(browser.calls.flatMap(c => targetsOf(c.code).map(t => t.host)), ["plain.example"]);
  assert.equal(db.one("SELECT COUNT(*) AS n FROM queue WHERE host = 'www.google.com'").n, 0);
});

test("a host that answers with a private address leaves the queue without a request or a browser", async () => {
  const db = makeDb();
  await seed(db, ["127.0.0.1.nip.io", "plain.example"]);
  const browser = malicious([]);
  const fetchImpl = alive();
  const privateOnly = async host => (host == "127.0.0.1.nip.io" ? "private" : "public");
  await run({ db, browser, now: NOW, fetchImpl, runId: "r1", allowHost: privateOnly });
  assert.deepEqual(
    fetchImpl.calls.map(c => new URL(c.url).hostname),
    ["plain.example"],
    "no request left for the private name"
  );
  assert.deepEqual(
    browser.calls.flatMap(c => targetsOf(c.code).map(t => t.host)),
    ["plain.example"],
    "and no browser was sent to it"
  );
  assert.equal(db.one("SELECT COUNT(*) AS n FROM queue WHERE host = '127.0.0.1.nip.io'").n, 0, "it is not asked again");
});

test("a host the resolver cannot answer for is tried again later, never opened", async () => {
  const db = makeDb();
  await seed(db, ["flaky.example"]);
  const browser = malicious([]);
  const fetchImpl = alive();
  const r = await run({ db, browser, now: NOW, fetchImpl, runId: "r1", allowHost: async () => "unknown" });
  assert.equal(r.outcome, "nothing-to-visit");
  assert.equal(fetchImpl.calls.length, 0, "no request left");
  assert.equal(browser.calls.length, 0, "no browser started");
  const row = db.one("SELECT claimed_at, not_before FROM queue WHERE host = 'flaky.example'");
  assert.equal(row.claimed_at, 0, "free to be taken again");
  assert.ok(row.not_before > NOW, "not before a later run");
});

test("dead hosts cost no browser time, and are dropped after their last try", async () => {
  const db = makeDb();
  await seed(db, ["gone.example"]);
  const browser = malicious([]);
  const dead = fakeFetch({});
  let now = NOW;
  for (let i = 1; i <= RUN.attemptsMax; i++) {
    const r = await run({ db, browser, now, fetchImpl: dead, runId: `r${i}` });
    assert.equal(r.outcome, "nothing-to-visit");
    now += 30 * HOUR;
  }
  assert.equal(browser.calls.length, 0, "the browser was never started");
  assert.equal(db.one("SELECT COUNT(*) AS n FROM queue").n, 0);
  assert.equal((await remaining(db, NOW)).usedMs, 0);
});

test("a run settles the real time, sizes its call to its slice and closes the session", async () => {
  const db = makeDb();
  await seed(db, ["a.example", "b.example"]);
  const browser = malicious([]);
  await run({ db, browser, now: NOW, fetchImpl: alive(), runId: "r1" });
  const call = browser.calls[0];
  assert.equal(call.options.library, "playwright");
  assert.ok(call.options.timeout <= 120_000 && call.options.timeout >= 20_000);
  assert.deepEqual(browser.closed, ["session-1"]);
  const day = await remaining(db, NOW);
  assert.equal(day.usedMs, 50_000);
  assert.equal(day.reservedMs, 50_000, "the unused part of the slice is given back");
  assert.equal(day.visits, 2);
  assert.ok(day.usedMs <= BUDGET.dailyCapMs);
});

test("a browser that answers 429 'time limit' stops the crawler for the UTC day", async () => {
  const db = makeDb();
  await seed(db, ["a.example"]);
  const limited = fakeBrowser(() => new Response("Browser time limit exceeded for today", { status: 429 }));
  const r = await run({ db, browser: limited, now: NOW, fetchImpl: alive(), runId: "r1" });
  assert.equal(r.outcome, "day-limit");
  assert.equal((await remaining(db, NOW)).blocked, true);
  const browser = malicious([]);
  const later = await run({ db, browser, now: NOW + 4 * HOUR, fetchImpl: alive(), runId: "r2" });
  assert.equal(later.outcome, "no-budget");
  assert.equal(browser.calls.length, 0);
  assert.equal(db.one("SELECT COUNT(*) AS n FROM queue WHERE host = 'a.example'").n, 1, "the host waits for tomorrow");
});

test("repeated browser failures back the crawler off", async () => {
  const db = makeDb();
  await seed(db, ["a.example"]);
  const broken = fakeBrowser(() => new Response("boom", { status: 500 }));
  let now = NOW;
  for (let i = 0; i < RUN.failuresBeforeBackoff; i++) {
    const r = await run({ db, browser: broken, now, fetchImpl: alive(), runId: `r${i}` });
    assert.equal(r.outcome, "browser-failed");
    now += 5 * HOUR;
  }
  const next = await run({ db, browser: broken, now: now - 4 * HOUR, fetchImpl: alive(), runId: "rx" });
  assert.equal(next.outcome, "backoff");
  assert.equal(broken.calls.length, RUN.failuresBeforeBackoff);
  assert.equal(JSON.parse(db.one("SELECT value FROM meta WHERE key = 'last_run'").value).outcome, "backoff", "/status shows why nothing ran");

  // The reason survives the backoff runs that follow it, which is the whole
  // point: on 2026-12-21 the browser stage failed and the only record of why
  // was overwritten before anyone looked.
  const failure = JSON.parse(db.one("SELECT value FROM meta WHERE key = 'last_failure'").value);
  assert.equal(failure.outcome, "browser-failed");
  assert.equal(failure.status, 500);
  assert.match(failure.message, /boom/);
  assert.match(failure.runId, /^r\d$/);
  assert.ok(Date.parse(failure.at) > 0);
});

test("a host that keeps failing in the browser leaves the queue after its last try", async () => {
  const db = makeDb();
  await seed(db, ["crashes.example"]);
  const broken = fakeBrowser(() => new Response("boom", { status: 500 }));
  let now = NOW;
  for (let i = 0; i < RUN.attemptsMax; i++) {
    db.sqlite.prepare("DELETE FROM meta WHERE key IN ('failures', 'backoff_until')").run();
    assert.equal((await run({ db, browser: broken, now, fetchImpl: alive(), runId: `r${i}` })).outcome, "browser-failed");
    now += 5 * HOUR;
  }
  assert.equal(db.one("SELECT COUNT(*) AS n FROM queue").n, 0);
});

test("a quiet notice survives a later visit that changes nothing", async () => {
  const db = makeDb();
  await seed(db, ["odd.example"]);
  const suspicious = fakeBrowser(code => ({ results: targetsOf(code).map(t => result(t.host, "suspicious", { score: 40 })), usedMs: 5_000 }));
  await run({ db, browser: suspicious, now: NOW, fetchImpl: alive(), runId: "r1" });
  assert.equal(db.one("SELECT COUNT(*) AS n FROM notices").n, 1);
  await enqueue(db, [{ host: "odd.example", url: "https://odd.example/", source: "ct", priority: 150, recentMs: 0 }], NOW + HOUR);
  const unsure = fakeBrowser(code => ({ results: targetsOf(code).map(t => ({ ...result(t.host), result: { verdict: "clean", score: 0, high: false, status: "inconclusive", signals: [] } })), usedMs: 5_000 }));
  await run({ db, browser: unsure, now: NOW + 2 * HOUR, fetchImpl: alive(), runId: "r2" });
  assert.equal(db.one("SELECT COUNT(*) AS n FROM notices").n, 1, "an inconclusive visit keeps it");
});

test("a Worker without the browser binding fails cleanly", async () => {
  const db = makeDb();
  await seed(db, ["a.example"]);
  const r = await run({ db, browser: undefined, now: NOW, fetchImpl: alive(), runId: "r1" });
  assert.equal(r.outcome, "browser-failed");
  assert.equal((await remaining(db, NOW)).blocked, false);
});

test("two runs never overlap", async () => {
  const db = makeDb();
  await seed(db, ["a.example"]);
  db.sqlite.prepare("INSERT INTO meta (key, value) VALUES ('lease', ?)").run(String(NOW + 5 * MIN));
  const browser = malicious([]);
  assert.equal((await run({ db, browser, now: NOW, fetchImpl: alive() })).outcome, "busy");
  assert.equal(browser.calls.length, 0);
});

test("a run uses few database queries and few rows, far under the free plan's limits", async () => {
  const db = makeDb();
  await seed(db, Array.from({ length: 30 }, (_, i) => `site${i}.example`));
  db.stats.queries = 0;
  db.stats.rowsWritten = 0;
  await run({ db, browser: malicious(["site1.example"]), now: NOW, fetchImpl: alive(), runId: "r1" });
  assert.ok(db.stats.queries < FREE.d1QueriesPerInvocation - 10, `queries: ${db.stats.queries}`);
  assert.ok(db.stats.rowsWritten * 6 < FREE.d1RowsWrittenPerDay / 10, `rows written a run: ${db.stats.rowsWritten}`);
});

test("at most the preflight's share of hosts is claimed and at most the visit cap goes to the browser", async () => {
  const db = makeDb();
  await seed(db, Array.from({ length: 60 }, (_, i) => `site${i}.example`));
  const browser = malicious([]);
  const fetchImpl = alive();
  await run({ db, browser, now: NOW, fetchImpl, runId: "r1" });
  assert.ok(fetchImpl.calls.length <= RUN.preflightMax);
  assert.ok(targetsOf(browser.calls[0].code).length <= RUN.visitMax);
  assert.ok(fetchImpl.calls.every(c => c.init.headers["user-agent"].includes("SShieldBot") && c.init.redirect == "manual"));
});

test("the run's host budget is arithmetic over the plan's subrequests, not appetite", () => {
  // The allowance is shared: resolutions, requests, the browser call and the
  // run's own database work all come out of the same 50.
  const worst = RUN.preflightMax * SUBREQUESTS.perHost + SUBREQUESTS.browser + SUBREQUESTS.database + SUBREQUESTS.headroom;
  assert.ok(worst <= FREE.workerSubrequests, `a full run would spend ${worst} of ${FREE.workerSubrequests}`);
  assert.ok(RUN.visitMax <= RUN.preflightMax, "a run never sends more to the browser than it preflighted");
  assert.ok(RUN.preflightMax >= 4, `a run must still look at more than a handful: ${RUN.preflightMax}`);
});

test("one run stays inside the plan's subrequest allowance: resolutions, requests, the browser call and the database together", async () => {
  const db = makeDb();
  await seed(db, Array.from({ length: 60 }, (_, i) => `site${i}.example`));
  // The provider's behaviour at the cap: the next subrequest fails the invocation.
  // On 2026-12-21 a run spent the allowance on 22 hosts' resolutions and requests
  // and the browser call then threw this, so no site was ever scanned.
  let spent = 0;
  const capped = async (url, init) => {
    spent++;
    if (spent > FREE.workerSubrequests) {
      throw new Error("Too many subrequests by single Worker invocation");
    }
    const u = new URL(String(url));
    if (u.hostname == "cloudflare-dns.com") {
      const type = u.searchParams.get("type") == "AAAA" ? 28 : 1;
      return new Response(JSON.stringify({ Status: 0, Answer: [{ type, data: "93.184.216.34" }] }), { headers: { "content-type": "application/dns-json" } });
    }
    return new Response("", { status: 200 });
  };
  const browser = malicious([]);
  db.stats.queries = 0;
  const r = await run({ db, browser, now: NOW, fetchImpl: capped, runId: "r1", allowHost: makeHostPolicy(host => resolveHost(host, capped)) });
  assert.equal(r.outcome, "ok", "the run reached the browser instead of dying on the allowance");
  assert.equal(browser.calls.length, 1, "the browser was asked once");
  assert.ok(targetsOf(browser.calls[0].code).length >= 1, "and it was given sites");
  within(spent + db.stats.queries, FREE.workerSubrequests, "one run's subrequests and queries");
});
