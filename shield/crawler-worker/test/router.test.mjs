/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { authorized } from "../src/auth.mjs";
import { rebuildExport } from "../src/entries.mjs";
import { handle } from "../src/index.mjs";
import { DAY, HOUR, NOW, makeDb } from "./helpers.mjs";

const ORIGIN = "https://sadim-shield-crawler.sshield.workers.dev";
const TOKEN = "k".repeat(40);
const req = (path, { method = "GET", token = TOKEN, body } = {}) => new Request(`${ORIGIN}${path}`, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, body });

function confirmed(db, host, expiresAt, extra = {}) {
  const entry = { host, url: `https://${host}/`, status: "confirmed", firstSeen: new Date(NOW - DAY).toISOString(), lastConfirmed: new Date(NOW - HOUR).toISOString(), expires: new Date(expiresAt).toISOString(), sources: ["ct"], clears: 0, checks: [{ run: "a", at: new Date(NOW - DAY).toISOString(), verdict: "malicious", score: 95, high: true, status: "ok" }, { run: "b", at: new Date(NOW - HOUR).toISOString(), verdict: "malicious", score: 95, high: true, status: "ok" }], evidence: [{ id: "clipboard-lure", strength: "decisive", score: 90, evidence: ["a copied command"] }], ...extra };
  db.sqlite.prepare("INSERT INTO entries (host, status, expires, updated_at, data) VALUES (?, ?, ?, ?, ?)").run(host, entry.status, expiresAt, NOW, JSON.stringify(entry));
}

test("the token endpoints refuse everything without the exact token, and an unset token refuses everyone", async () => {
  const db = makeDb();
  for (const path of ["/verdicts.txt", "/verdicts.json", "/reviews.json", "/state"]) {
    assert.equal((await handle(req(path, { token: null }), { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN }, { now: NOW })).status, 401, path);
    assert.equal((await handle(req(path, { token: "k".repeat(39) }), { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN }, { now: NOW })).status, 401, path);
    assert.equal((await handle(req(path), { DB: db }, { now: NOW })).status, 401, `${path} with no token set`);
    assert.equal((await handle(req(path, { token: "" }), { DB: db, SHIELD_CRAWLER_TOKEN: "" }, { now: NOW })).status, 401);
  }
  assert.equal((await handle(req("/candidates", { method: "POST", token: null, body: "{}" }), { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN }, { now: NOW })).status, 401);
  assert.equal(await authorized(new Request(ORIGIN, { headers: { authorization: "Bearer short" } }), "short"), false, "a short token is never accepted");
  assert.equal(await authorized(new Request(ORIGIN, { headers: { authorization: `Basic ${TOKEN}` } }), TOKEN), false);
});

test("/status carries the last failure beside the last run", async () => {
  const db = makeDb();
  db.sqlite.prepare("INSERT INTO meta (key, value) VALUES ('last_run', ?)").run(JSON.stringify({ runId: "r9", at: new Date(NOW).toISOString(), outcome: "backoff", until: new Date(NOW + HOUR).toISOString() }));
  db.sqlite.prepare("INSERT INTO meta (key, value) VALUES ('last_failure', ?)").run(JSON.stringify({ at: new Date(NOW - HOUR).toISOString(), runId: "r8", outcome: "browser-failed", status: 500, message: "boom" }));
  const body = await (await handle(req("/status", { token: null }), { DB: db }, { now: NOW })).json();
  assert.equal(body.lastRun.outcome, "backoff");
  assert.equal(body.lastFailure.outcome, "browser-failed");
  assert.equal(body.lastFailure.status, 500);
  assert.equal(body.lastFailure.message, "boom");
  // Before anything has failed there is nothing to show, and /status still answers.
  const empty = await (await handle(req("/status", { token: null }), { DB: makeDb() }, { now: NOW })).json();
  assert.equal(empty.lastFailure, null);
});

test("the verdict export has only confirmed, unexpired, unguarded hosts", async () => {
  const db = makeDb();
  confirmed(db, "listed-scam.example", NOW + 10 * DAY);
  confirmed(db, "expired-scam.example", NOW - HOUR);
  confirmed(db, "www.google.com", NOW + 10 * DAY);
  db.sqlite.prepare("INSERT INTO entries (host, status, expires, updated_at, data) VALUES ('pending.example', 'pending', 0, ?, '{\"host\":\"pending.example\"}')").run(NOW);
  db.sqlite.prepare("INSERT INTO entries (host, status, expires, updated_at, data) VALUES ('released.example', 'released', 0, ?, '{\"host\":\"released.example\"}')").run(NOW);
  await rebuildExport(db, NOW);
  const env = { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN };
  const txt = await (await handle(req("/verdicts.txt"), env, { now: NOW })).text();
  assert.deepEqual(txt.split("\n").filter(l => l && !l.startsWith("#")), ["listed-scam.example"]);
  assert.match(txt, /^# Title: /m);
  const json = await (await handle(req("/verdicts.json"), env, { now: NOW })).json();
  assert.deepEqual(json.entries.map(e => e.host), ["listed-scam.example"]);
  assert.equal(json.entries[0].checks.length, 2);
});

test("before the first run the export is empty, not an error", async () => {
  const res = await handle(req("/verdicts.txt"), { DB: makeDb(), SHIELD_CRAWLER_TOKEN: TOKEN }, { now: NOW });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /# Entries: 0/);
});

test("candidates are pushed with the token, in small batches", async () => {
  const db = makeDb();
  const env = { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN };
  const ok = await handle(req("/candidates", { method: "POST", body: JSON.stringify({ items: [{ host: "nbe-login.example", source: "ct", score: 40 }] }) }), env, { now: NOW });
  assert.deepEqual(await ok.json(), { ok: true, queued: 1, dropped: 0 });
  const big = await handle(req("/candidates", { method: "POST", body: "x".repeat(70 * 1024) }), env, { now: NOW });
  assert.equal(big.status, 413);
});

test("the job's certificate positions are kept, as whole numbers only", async () => {
  const db = makeDb();
  const env = { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN };
  const put = body => handle(req("/state", { method: "PUT", body: JSON.stringify(body) }), env, { now: NOW });
  assert.equal((await put({ ctCheckpoints: { "https://log.example/": 1234 } })).status, 200);
  assert.deepEqual(await (await handle(req("/state"), env, { now: NOW })).json(), { ctCheckpoints: { "https://log.example/": 1234 }, ctBackoff: {} });
  assert.equal((await put({ ctCheckpoints: { "https://log.example/": 1300 }, ctBackoff: { "https://slow.example/": NOW + 1000 } })).status, 200);
  assert.deepEqual(await (await handle(req("/state"), env, { now: NOW })).json(), { ctCheckpoints: { "https://log.example/": 1300 }, ctBackoff: { "https://slow.example/": NOW + 1000 } });
  assert.equal((await put({ ctCheckpoints: { x: "a" } })).status, 400);
  assert.equal((await put({ ctCheckpoints: [1] })).status, 400);
  assert.equal((await put({ ctCheckpoints: {}, ctBackoff: { x: -1 } })).status, 400);
});

test("/status is public and names no host", async () => {
  const res = await handle(new Request(`${ORIGIN}/status`), { DB: makeDb() }, { now: NOW });
  const body = await res.json();
  assert.equal(body.budget.capMs, 480_000);
  assert.equal(body.queued, 0);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
});

test("anything else is a 404 with no body to learn from", async () => {
  const res = await handle(new Request(`${ORIGIN}/admin`), { DB: makeDb() }, { now: NOW });
  assert.equal(res.status, 404);
});

test("every data answer, refusals and 404s included, carries a policy that loads and frames nothing", async () => {
  const db = makeDb();
  const answers = [
    await handle(new Request(`${ORIGIN}/status`), { DB: db }, { now: NOW }),
    await handle(new Request(`${ORIGIN}/nothing-here`), { DB: db }, { now: NOW }),
    await handle(req("/verdicts.txt", { token: null }), { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN }, { now: NOW }),
    await handle(req("/state"), { DB: db, SHIELD_CRAWLER_TOKEN: TOKEN }, { now: NOW }),
  ];
  for (const res of answers) {
    assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; frame-ancestors 'none'", res.url);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  }
});
