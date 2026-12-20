/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { handle } from "../src/index.mjs";
import { REPORT_URL } from "../../lib/hosts.mjs";
import { PRIORITY, REPORTS } from "../src/limits.mjs";
import { makeHostPolicy } from "../src/network.mjs";
import { limitKey, reportHost } from "../src/report.mjs";
import { HOUR, MIN, NOW, fakeFetch, makeDb } from "./helpers.mjs";

const ORIGIN = "https://sadim-shield-crawler.sshield.workers.dev";
const SECRET = "turnstile-secret-for-tests";
const TOKEN = "t".repeat(32);
const turnstile = (answer = { success: true, hostname: "sadim-shield-crawler.sshield.workers.dev", action: "report" }) => fakeFetch({ "challenges.cloudflare.com": { body: JSON.stringify(answer) } });
const env = db => ({ DB: db, TURNSTILE_SECRET_KEY: SECRET, TURNSTILE_SITE_KEY: "site-key", SHIELD_CRAWLER_TOKEN: TOKEN });

function post(body, { headers = {}, ip = "198.51.100.7", raw } = {}) {
  return new Request(`${ORIGIN}/report`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json", origin: ORIGIN, "cf-connecting-ip": ip, ...headers }, body: raw ?? JSON.stringify({ token: "x".repeat(20), ...body }) });
}
// Every host answers with a public address here; the resolving rule has its
// own tests below and in network.test.mjs.
const allowAll = async () => "public";
const send = (db, body, opts = {}, fetchImpl = turnstile(), now = NOW) => handle(post(body, opts), env(db), { now, fetchImpl, allowHost: allowAll });
const count = (db, table) => db.one(`SELECT COUNT(*) AS n FROM ${table}`).n;

test("a report names a bare host: a path, query, user name, port, scheme or space is refused, never trimmed", () => {
  assert.equal(reportHost("evil-bank.example"), "evil-bank.example");
  assert.equal(reportHost("Evil-Bank.Example."), "evil-bank.example");
  for (const bad of ["https://evil.example", "evil.example/login", "evil.example?x=1", "evil.example#top", "me@evil.example", "evil.example:8443", "evil example", "evil.example\n", "http://evil.example/", "localhost", "203.0.113.9", "[::1]", "", "a".repeat(260) + ".example", 42, null]) {
    assert.equal(reportHost(bad), null, String(bad));
  }
});

test("a dangerous report queues the host at the report priority, as a lead", async () => {
  const db = makeDb();
  const res = await send(db, { host: "evil-bank.example", reason: "dangerous" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  const row = db.one("SELECT host, source, priority, url FROM queue");
  assert.deepEqual({ ...row }, { host: "evil-bank.example", source: "report", priority: PRIORITY.report, url: "https://evil-bank.example/" });
  assert.equal(count(db, "entries"), 0, "a report lists nothing");
  assert.equal(count(db, "reviews"), 0);
});

test("a name that answers with a private address is refused, whatever the name says", async () => {
  // A wildcard-DNS service makes any public-looking name answer with the
  // address its maker chose: 127.0.0.1.nip.io, localtest.me and
  // 10.0.0.1.sslip.io are all the crawler's own network. The answer decides.
  const addresses = { "127.0.0.1.nip.io": ["127.0.0.1"], "localtest.me": ["127.0.0.1"], "10.0.0.1.sslip.io": ["10.0.0.1"], "evil-bank.example": ["93.184.216.34"] };
  const allowHost = makeHostPolicy(async host => addresses[host] ?? null);
  const db = makeDb();
  const report = (host, ip) => handle(post({ host, reason: "dangerous" }, { ip }), env(db), { now: NOW, fetchImpl: turnstile(), allowHost });
  for (const [i, host] of ["127.0.0.1.nip.io", "localtest.me", "10.0.0.1.sslip.io"].entries()) {
    const res = await report(host, `198.51.100.${i + 1}`);
    assert.equal(res.status, 400, host);
    assert.equal((await res.json()).error, "host_not_public");
  }
  assert.equal(count(db, "queue"), 0, "nothing reached the queue");
  // An ordinary public host still goes through.
  assert.equal((await report("evil-bank.example", "198.51.100.9")).status, 200);
  assert.equal(db.one("SELECT host FROM queue").host, "evil-bank.example");
});

test("a host the resolver cannot answer for is refused too (fail closed)", async () => {
  const db = makeDb();
  const unknown = makeHostPolicy(async () => null);
  const res = await handle(post({ host: "evil-bank.example", reason: "dangerous" }), env(db), { now: NOW, fetchImpl: turnstile(), allowHost: unknown });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "host_not_public");
  assert.equal(count(db, "queue"), 0);
});

test("a report about an allowlisted host answers OK and queues nothing", async () => {
  const db = makeDb();
  assert.equal((await send(db, { host: "www.google.com", reason: "dangerous" })).status, 200);
  assert.equal(count(db, "queue"), 0);
});

test("a mistake report goes to the review list and never touches the entries", async () => {
  const db = makeDb();
  db.sqlite.prepare("INSERT INTO entries (host, status, expires, updated_at, data) VALUES ('held.example', 'confirmed', ?, ?, '{}')").run(NOW + 5 * HOUR, NOW);
  const before = JSON.stringify(db.list("SELECT * FROM entries"));
  for (let i = 0; i < 2; i++) {
    assert.equal((await send(db, { host: "held.example", reason: "mistake" }, { ip: `198.51.100.${i + 1}` })).status, 200);
  }
  assert.equal(JSON.stringify(db.list("SELECT * FROM entries")), before, "the entry is exactly as it was");
  const review = db.one("SELECT reports FROM reviews WHERE host = 'held.example'");
  assert.equal(review.reports, 2);
  const queued = db.one("SELECT priority, source FROM queue WHERE host = 'held.example'");
  assert.equal(queued.priority, PRIORITY.mistakeRecheck, "the crawler's own host is checked again sooner");
  // A host the crawler does not hold is only noted for a person.
  await send(db, { host: "never-held.example", reason: "mistake" });
  assert.equal(db.one("SELECT COUNT(*) AS n FROM queue WHERE host = 'never-held.example'").n, 0);
  assert.equal(db.one("SELECT reports FROM reviews WHERE host = 'never-held.example'").reports, 1);
});

test("a mistake report on a host in the way of release changes nothing about the two-check rule", async () => {
  const db = makeDb();
  const entry = { host: "held.example", url: "https://held.example/", status: "confirmed", expires: new Date(NOW + HOUR).toISOString(), checks: [] };
  db.sqlite.prepare("INSERT INTO entries (host, status, expires, updated_at, data) VALUES ('held.example', 'confirmed', ?, ?, ?)").run(NOW + HOUR, NOW, JSON.stringify(entry));
  await send(db, { host: "held.example", reason: "mistake" });
  assert.equal(db.one("SELECT status FROM entries").status, "confirmed");
});

test("Turnstile fails closed: no secret, a failed check, a wrong host, a bad token, an unreachable service and a timeout all mean no report", async () => {
  const db = makeDb();
  const body = { host: "evil-bank.example", reason: "dangerous" };
  assert.equal((await handle(post(body), { ...env(db), TURNSTILE_SECRET_KEY: "" }, { now: NOW, fetchImpl: turnstile() })).status, 503);
  assert.equal((await send(db, body, {}, turnstile({ success: false }))).status, 403);
  assert.equal((await send(db, body, {}, turnstile({ success: true, hostname: "evil.example", action: "report" }))).status, 403);
  assert.equal((await send(db, body, {}, turnstile({ success: true, hostname: "sadim-shield-crawler.sshield.workers.dev", action: "login" }))).status, 403);
  assert.equal((await send(db, body, {}, turnstile({ success: true }))).status, 403, "an answer with no host or action is not enough");
  assert.equal((await send(db, { ...body, token: "short" }, {}, turnstile())).status, 403);
  assert.equal((await send(db, body, {}, fakeFetch({}))).status, 403);
  assert.equal((await send(db, body, {}, fakeFetch({ "challenges.cloudflare.com": { status: 500 } }))).status, 403);
  assert.equal((await send(db, body, {}, fakeFetch({ "challenges.cloudflare.com": { body: "not json" } }))).status, 403);
  assert.equal(count(db, "queue"), 0);
  assert.equal(count(db, "report_limits"), 0, "a failed check does not even count against the address");
});

test("Turnstile is asked with the secret and the person's token, nothing else of theirs", async () => {
  const db = makeDb();
  const fetchImpl = turnstile();
  await send(db, { host: "evil-bank.example", reason: "dangerous" }, {}, fetchImpl);
  const asked = fetchImpl.calls[0];
  assert.equal(asked.url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.deepEqual([...asked.init.body.keys()].sort(), ["response", "secret"]);
});

test("input is validated before Turnstile is asked", async () => {
  const db = makeDb();
  const fetchImpl = turnstile();
  assert.equal((await send(db, { host: "https://evil.example/x?y=1", reason: "dangerous" }, {}, fetchImpl)).status, 400);
  assert.equal((await send(db, { host: "evil.example", reason: "other" }, {}, fetchImpl)).status, 400);
  assert.equal((await send(db, null, { raw: "{not json" }, fetchImpl)).status, 400);
  assert.equal(fetchImpl.calls.length, 0);
});

test("an address may send five reports a day, and the form 300; the sixth gets 429", async () => {
  const db = makeDb();
  for (let i = 0; i < REPORTS.perAddressPerDay; i++) {
    assert.equal((await send(db, { host: `evil${i}.example`, reason: "dangerous" })).status, 200);
  }
  const sixth = await send(db, { host: "evil9.example", reason: "dangerous" });
  assert.equal(sixth.status, 429);
  assert.equal((await sixth.json()).error, "address_limit");
  // Another address, and the next day, are fine.
  assert.equal((await send(db, { host: "evil9.example", reason: "dangerous" }, { ip: "198.51.100.99" })).status, 200);
  assert.equal((await send(db, { host: "evil9.example", reason: "dangerous" }, {}, turnstile(), NOW + 24 * HOUR)).status, 200);
});

test("the whole form has a daily cap", async () => {
  const db = makeDb();
  db.sqlite.prepare("INSERT INTO report_days (day, n) VALUES ('2026-12-11', ?)").run(REPORTS.perDay);
  const res = await send(db, { host: "evil.example", reason: "dangerous" });
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error, "day_limit");
});

test("the address is kept only as a keyed hash, for two days", async () => {
  const db = makeDb();
  await send(db, { host: "evil-bank.example", reason: "dangerous" });
  const rows = db.list("SELECT * FROM report_limits");
  assert.equal(rows.length, 1);
  assert.match(rows[0].who, /^[0-9a-f]{32}$/);
  assert.equal(await limitKey(SECRET, "198.51.100.7", "2026-12-11"), rows[0].who);
  assert.notEqual(await limitKey("another-secret", "198.51.100.7", "2026-12-11"), rows[0].who, "keyed with the secret");
  assert.notEqual(await limitKey(SECRET, "198.51.100.7", "2026-12-12"), rows[0].who, "a new key each day");
  assert.equal(await limitKey(SECRET, "2001:db8:1:2:aaaa::1", "d"), await limitKey(SECRET, "2001:db8:1:2:bbbb::9", "d"), "an IPv6 network, not one address");
  assert.equal(await limitKey(SECRET, "2001:db8::1", "d"), await limitKey(SECRET, "2001:DB8:0:0:ffff::2", "d"), "a shortened address counts as its network");
  assert.notEqual(await limitKey(SECRET, "2001:db8::1", "d"), await limitKey(SECRET, "2001:db8:0:1::1", "d"));
  // Nothing in the database holds the address, a path or a query.
  const dump = JSON.stringify([db.list("SELECT * FROM queue"), db.list("SELECT * FROM report_limits"), db.list("SELECT * FROM report_days"), db.list("SELECT * FROM reviews")]);
  assert.doesNotMatch(dump, /198\.51\.100/);
});

test("only this site's own page may send a report, and only a small form or JSON", async () => {
  const db = makeDb();
  const body = { host: "evil.example", reason: "dangerous" };
  assert.equal((await send(db, body, { headers: { origin: "https://evil.example" } })).status, 403);
  assert.equal((await send(db, body, { headers: { origin: "null" } })).status, 403);
  const noOrigin = post(body);
  noOrigin.headers.delete("origin");
  assert.equal((await handle(noOrigin, env(db), { now: NOW, fetchImpl: turnstile(), allowHost: allowAll })).status, 403, "a missing Origin is refused too");
  assert.equal((await send(db, body)).status, 200);
  assert.equal((await send(db, body, { headers: { "content-type": "text/plain" } })).status, 415);
  assert.equal((await send(db, null, { raw: JSON.stringify({ host: "evil.example", reason: "dangerous", token: "x".repeat(REPORTS.maxBodyBytes) }) })).status, 413);
});

test("the report page's own form posts with Origin: null (no-referrer) and Sec-Fetch-Site, and is taken", async () => {
  const db = makeDb();
  const body = { host: "evil.example", reason: "dangerous" };
  // What a browser sends for the form on a page with Referrer-Policy: no-referrer.
  assert.equal((await send(db, body, { headers: { origin: "null", "sec-fetch-site": "same-origin" } })).status, 200);
  // Sec-Fetch-Site wins over a matching Origin: another site's page is refused.
  for (const site of ["cross-site", "same-site", "none"]) {
    assert.equal((await send(db, body, { headers: { "sec-fetch-site": site } })).status, 403, site);
  }
  const page = await handle(new Request(`${ORIGIN}/report`), env(db), { now: NOW });
  // The workers.dev host moves the page to the canonical address, and the
  // promise has to survive the move: a redirect's Referrer-Policy governs the
  // request that follows it.
  const canonical = new URL(REPORT_URL).origin;
  assert.equal(page.status, 301, "the page moved to its canonical address");
  assert.equal(page.headers.get("location"), `${canonical}/report`);
  assert.equal(page.headers.get("referrer-policy"), "no-referrer", "the reason the Origin is null, and it rides on the 301");
  // The page a person actually lands on says the same.
  const landed = await handle(new Request(`${canonical}/report`), env(db), { now: NOW });
  assert.equal(landed.status, 200);
  assert.equal(landed.headers.get("referrer-policy"), "no-referrer", "the page the form is on");
});

test("old report counters are deleted by the daily clean-up", async () => {
  const { housekeeping } = await import("../src/run.mjs");
  const db = makeDb();
  db.sqlite.exec("INSERT INTO report_limits (day, who, n) VALUES ('2026-12-08', 'a', 1), ('2026-12-10', 'b', 1), ('2026-12-11', 'c', 1)");
  db.sqlite.exec("INSERT INTO report_days (day, n) VALUES ('2026-12-08', 1), ('2026-12-11', 1)");
  await housekeeping(db, NOW);
  assert.deepEqual(db.list("SELECT who FROM report_limits ORDER BY who").map(r => r.who), ["b", "c"]);
  assert.equal(count(db, "report_days"), 1);
});

test("the review list keeps at most 500 hosts, newest first", async () => {
  const db = makeDb();
  db.sqlite.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${REPORTS.reviewsMax}) INSERT INTO reviews (host, reports, first_at, last_at) SELECT 'h' || i || '.example', 1, 1, i FROM n`);
  await send(db, { host: "newest.example", reason: "mistake" }, {}, turnstile(), NOW);
  assert.equal(count(db, "reviews"), REPORTS.reviewsMax);
  assert.equal(db.one("SELECT COUNT(*) AS n FROM reviews WHERE host = 'h1.example'").n, 0, "the oldest went");
  assert.equal(db.one("SELECT COUNT(*) AS n FROM reviews WHERE host = 'newest.example'").n, 1);
});

test("GET /reviews.json needs the token and lists reports for a person", async () => {
  const db = makeDb();
  await send(db, { host: "held.example", reason: "mistake" });
  const get = headers => handle(new Request(`${ORIGIN}/reviews.json`, { headers }), env(db), { now: NOW + MIN });
  assert.equal((await get({})).status, 401);
  assert.equal((await get({ authorization: "Bearer wrong" })).status, 401);
  const ok = await get({ authorization: `Bearer ${TOKEN}` });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.reviews[0].host, "held.example");
  assert.equal(body.reviews[0].reports, 1);
});

function form(fields, { accept = "text/html", ip = "198.51.100.7" } = {}) {
  return new Request(`${ORIGIN}/report`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept, origin: ORIGIN, "cf-connecting-ip": ip }, body: new URLSearchParams(fields) });
}

test("a form post gets a small page back, Arabic first, with its own policy", async () => {
  const db = makeDb();
  const res = await handle(form({ host: "evil-bank.example", reason: "dangerous", "cf-turnstile-response": "x".repeat(20) }), env(db), { now: NOW, fetchImpl: turnstile(), allowHost: allowAll });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^text\/html/);
  const nonce = /style-src 'nonce-([^']+)'/.exec(res.headers.get("content-security-policy"))[1];
  const html = await res.text();
  assert.ok(html.includes(`<style nonce="${nonce}">`));
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.doesNotMatch(html, /evil-bank/, "the page does not echo what was sent");
  assert.equal(db.one("SELECT host FROM queue").host, "evil-bank.example");
});

test("a refused form post says why, in both languages, and still sends no cookie", async () => {
  const db = makeDb();
  const res = await handle(form({ host: "https://evil.example/x", reason: "dangerous", "cf-turnstile-response": "x".repeat(20) }), env(db), { now: NOW, fetchImpl: turnstile(), allowHost: allowAll });
  assert.equal(res.status, 400);
  assert.equal(res.headers.get("set-cookie"), null);
  assert.match(await res.text(), /role="alert"/);
  assert.equal(db.one("SELECT COUNT(*) AS n FROM queue").n, 0);
});

test("a caller that asks for JSON gets JSON for a form post too", async () => {
  const db = makeDb();
  const res = await handle(form({ host: "evil.example", reason: "mistake", "cf-turnstile-response": "x".repeat(20) }, { accept: "application/json" }), env(db), { now: NOW, fetchImpl: turnstile(), allowHost: allowAll });
  assert.deepEqual(await res.json(), { ok: true });
});
