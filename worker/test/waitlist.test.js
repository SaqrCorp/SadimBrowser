// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test (from worker/). Node 24, no packages. D1 is a small shim
// over node:sqlite with schema.sql applied, so the SQL the Worker sends is
// the SQL that runs. Wasl's key is an Ed25519 pair made here; fetch is
// replaced to serve its public half.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, test } from "node:test";
import LIST from "../../waitlist/features.json" with { type: "json" };
import worker from "../src/index.js";
import {
  cleanEmail,
  LISTS,
  DAY_JOINS,
  FEATURES,
  forgetKey,
  forgetTries,
  JOINS_PER_HOUR,
  MAX_BODY,
  MAX_EMAIL,
  newToken,
  prune,
  REVENUE,
  SIGNATURE_HEADER,
  SKEW_SECONDS,
  TOKEN_SLOT,
  WASL_KEY_URL,
  waitlist,
} from "../src/waitlist.js";

const HOST = "https://sadimbrowser.sqr.workers.dev";
const SCHEMA = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");

function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA);
  const statement = (sql, args = []) => ({
    bind: (...values) => statement(sql, values),
    async run() {
      const { changes } = db.prepare(sql).run(...args);
      return { meta: { changes: Number(changes) } };
    },
    async all() {
      return { results: db.prepare(sql).all(...args).map((r) => ({ ...r })) };
    },
    async first() {
      const row = db.prepare(sql).get(...args);
      return row ? { ...row } : null;
    },
  });
  return {
    db,
    rows: () => db.prepare("SELECT * FROM waitlist_entries ORDER BY id").all().map((r) => ({ ...r })),
    prepare: (sql) => statement(sql),
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const results = [];
        for (const s of statements) results.push(await s.run());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

// The static leave page as site/lib/pages.mjs writes it, per language, a page
// for every other path under a language, and no asset outside one.
const assets = () => ({
  fetch: (request) => {
    const path = new URL(request.url).pathname;
    const leave = /^\/(ar|en)\/waitlist\/leave\/$/.exec(path);
    if (leave) return new Response(`<html lang="${leave[1]}"><form method="post" action="/waitlist/leave?t=${TOKEN_SLOT}"><button>Leave</button></form></html>`, { headers: { "content-type": "text/html" } });
    const confirm = /^\/(ar|en)\/waitlist\/confirm\/$/.exec(path);
    if (confirm) return new Response(`<html lang="${confirm[1]}"><form method="post" action="/waitlist/confirm?t=${TOKEN_SLOT}"><button>Confirm</button></form></html>`, { headers: { "content-type": "text/html" } });
    if (!/^\/(ar|en)\//.test(path)) return new Response("missing", { status: 404 });
    return new Response("page", { headers: { "content-type": "text/html" } });
  },
});
const env = () => ({ CRASHES: d1(), ASSETS: assets() });

function join(environment, fields, { ip = "203.0.113.7", type = "application/x-www-form-urlencoded", method = "POST" } = {}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(fields)) for (const v of [value].flat()) params.append(name, v);
  const headers = { "content-type": type, "cf-connecting-ip": ip };
  return worker.fetch(new Request(`${HOST}/waitlist/join`, { method, headers, body: method === "POST" ? params.toString() : undefined }), environment);
}

// --- Wasl's key and signed requests --------------------------------------

const b64url = (bytes) => Buffer.from(bytes).toString("base64url");
const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
const other = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const realFetch = globalThis.fetch;
let keyFetches = 0;

async function sha256hex(text) {
  return Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).toString("hex");
}

async function signed(method, pathAndQuery, { body = "", seconds = Math.floor(Date.now() / 1000), key = pair.privateKey, header } = {}) {
  const message = `${method} ${pathAndQuery} ${seconds} ${await sha256hex(body)}`;
  const signature = b64url(await crypto.subtle.sign({ name: "Ed25519" }, key, new TextEncoder().encode(message)));
  const headers = { [SIGNATURE_HEADER]: header ?? `${seconds}.${signature}` };
  if (body) headers["content-type"] = "application/json";
  return new Request(`${HOST}${pathAndQuery}`, { method, headers, body: body || undefined });
}

// Ed25519 signs the same message the same way, so Wasl adds a random `n` to
// every request: two in one second then differ and neither is a replay.
let nonce = 0;
async function call(environment, method, pathAndQuery, options) {
  const withNonce = `${pathAndQuery}${pathAndQuery.includes("?") ? "&" : "?"}n=${++nonce}`;
  return worker.fetch(await signed(method, withNonce, options), environment);
}

const pending = async (e, limit = 50) => (await (await call(e, "GET", `/waitlist/api/pending?limit=${limit}`)).json()).jobs;
const markSent = (e, ids) => call(e, "POST", "/waitlist/api/sent", { body: JSON.stringify({ ids }) });

function setOpen(id, open) {
  LIST.features.find((f) => f.id === id).open = open;
}

beforeEach(() => {
  forgetTries();
  forgetKey();
  keyFetches = 0;
  globalThis.fetch = async (url) => {
    assert.equal(String(url), WASL_KEY_URL);
    keyFetches++;
    return new Response(`${b64url(publicRaw)}\n`);
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
  for (const f of LIST.features) f.open = false;
});

// --- The form ------------------------------------------------------------

test("a join keeps an unconfirmed row per feature with its own token, and sends the reader to the confirm page", async () => {
  const e = env();
  const res = await join(e, { email: "  Reader@Example.ORG ", feature: ["sync", "vpn"], lang: "ar" });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/ar/waitlist/joined/");
  assert.equal(res.headers.get("cache-control"), "no-store");
  const rows = e.CRASHES.rows();
  assert.deepEqual(rows.map((r) => [r.email, r.feature, r.lang, r.state]), [
    ["reader@example.org", "sync", "ar", "unconfirmed"],
    ["reader@example.org", "vpn", "ar", "unconfirmed"],
  ]);
  for (const r of rows) {
    assert.match(r.token, /^[A-Za-z0-9_-]{43}$/);
    assert.match(r.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.equal(r.confirm_mailed_at, null);
    assert.equal(r.notified_at, null);
  }
  assert.notEqual(rows[0].token, rows[1].token);
});

test("each language comes back to its own pages, and an unknown language to English", async () => {
  for (const [lang, page] of [["ar", "/ar/"], ["en", "/en/"], ["fr", "/en/"], [undefined, "/en/"]]) {
    forgetTries();
    const fields = { email: "a@example.org", feature: "sync", ...(lang ? { lang } : {}) };
    assert.equal((await join(env(), fields)).headers.get("location"), `${page}waitlist/joined/`);
    forgetTries();
    assert.equal((await join(env(), { ...fields, email: "nope" })).headers.get("location"), `${page}waitlist/retry/`);
  }
});

test("joining again keeps the first row and gets the same answer; a second confirm email only after ten minutes", async () => {
  const e = env();
  const first = await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  const [row] = e.CRASHES.rows();
  const again = await join(e, { email: "A@example.org", feature: "vpn", lang: "ar" });
  assert.deepEqual(e.CRASHES.rows(), [row]);
  assert.equal(first.status, again.status);
  assert.equal(again.headers.get("location"), "/ar/waitlist/joined/");
  // Mailed five minutes ago: joining again does not ask for another.
  const fiveAgo = new Date(Date.now() - 5 * 60_000).toISOString();
  e.CRASHES.db.prepare("UPDATE waitlist_entries SET confirm_mailed_at = ?").run(fiveAgo);
  forgetTries();
  await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  assert.equal(e.CRASHES.rows()[0].confirm_mailed_at, fiveAgo);
  // Joined two hours ago, mailed an hour ago and still unconfirmed: one more,
  // and the ask is kept so the job Wasl is handed is not the one it sent.
  e.CRASHES.db.prepare("UPDATE waitlist_entries SET created_at = ?, confirm_mailed_at = ?").run(
    new Date(Date.now() - 2 * 3600_000).toISOString(),
    new Date(Date.now() - 3600_000).toISOString(),
  );
  await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  assert.equal(e.CRASHES.rows()[0].confirm_mailed_at, null);
  assert.equal(e.CRASHES.rows()[0].token, row.token);
  const asked = e.CRASHES.db.prepare("SELECT id, at FROM waitlist_again").all();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].id, row.id);
  assert.match(asked[0].at, /^\d{4}-/);
  // A confirmed row is never asked again.
  e.CRASHES.db.prepare("UPDATE waitlist_entries SET state = 'confirmed', confirm_mailed_at = '2020-01-01T00:00:00.000Z'").run();
  await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  assert.equal(e.CRASHES.rows()[0].confirm_mailed_at, "2020-01-01T00:00:00.000Z");
});

test("a bad address, no feature or an unknown feature keeps nothing and sends the reader to try again", async () => {
  const e = env();
  const cases = [
    { email: "", feature: "sync" },
    { email: "no-at-sign", feature: "sync" },
    { email: "two@@example.org", feature: "sync" },
    { email: "a@localhost", feature: "sync" },
    { email: "a b@example.org", feature: "sync" },
    { email: `${"x".repeat(65)}@example.org`, feature: "sync" },
    { email: `a@${"x".repeat(MAX_EMAIL)}.org`, feature: "sync" },
    { email: "a@example.org" },
    { email: "a@example.org", feature: "mail" },
    { email: "a@example.org", feature: ["sync", "everything"] },
  ];
  for (const fields of cases) {
    forgetTries();
    const res = await join(e, { ...fields, lang: "en" });
    assert.equal(res.status, 303, JSON.stringify(fields));
    assert.equal(res.headers.get("location"), "/en/waitlist/retry/", JSON.stringify(fields));
  }
  assert.equal(e.CRASHES.rows().length, 0);
});

test("cleanEmail takes the shape of an address and nothing more", () => {
  assert.equal(cleanEmail(" Name.Last+tag@Mail.Example.com "), "name.last+tag@mail.example.com");
  assert.equal(cleanEmail("قارئ@مثال.مصر"), "قارئ@مثال.مصر");
  for (const bad of [null, 7, "", "@example.org", "a@", "a@example", "a@.org", "a@example..org", "a\n@example.org", "<a>@example.org"]) {
    assert.equal(cleanEmail(bad), null, String(bad));
  }
  assert.equal(cleanEmail(`${"a".repeat(64)}@${"b".repeat(MAX_EMAIL - 69)}.org`)?.length, MAX_EMAIL);
  assert.equal(cleanEmail(`${"a".repeat(64)}@${"b".repeat(MAX_EMAIL - 68)}.org`), null);
});

test("the honeypot drops the submission silently: the thank-you page and no row", async () => {
  const e = env();
  const res = await join(e, { email: "bot@example.org", feature: "sync", lang: "ar", website: "https://spam.example" });
  assert.equal(res.headers.get("location"), "/ar/waitlist/joined/");
  assert.equal(e.CRASHES.rows().length, 0);
});

test(`about ${JOINS_PER_HOUR} tries an hour from one connection, then the retry page; another connection is not held up`, async () => {
  const e = env();
  for (let i = 0; i < JOINS_PER_HOUR; i++) {
    assert.equal((await join(e, { email: `r${i}@example.org`, feature: "sync", lang: "en" })).headers.get("location"), "/en/waitlist/joined/");
  }
  assert.equal((await join(e, { email: "late@example.org", feature: "sync", lang: "en" })).headers.get("location"), "/en/waitlist/retry/");
  assert.ok(!e.CRASHES.rows().some((r) => r.email === "late@example.org"));
  const other = await join(e, { email: "late@example.org", feature: "sync", lang: "en" }, { ip: "198.51.100.2" });
  assert.equal(other.headers.get("location"), "/en/waitlist/joined/");
  // Mistyped addresses do not use up the hour.
  for (let i = 0; i < JOINS_PER_HOUR; i++) await join(e, { email: "x", lang: "en" }, { ip: "192.0.2.9" });
  assert.equal((await join(e, { email: "ok@example.org", feature: "vpn" }, { ip: "192.0.2.9" })).headers.get("location"), "/en/waitlist/joined/");
});

test(`at most ${DAY_JOINS} sign-ups are kept a day for everyone together, whatever the connection; the day's count is all that is stored`, async () => {
  const e = env();
  const today = new Date().toISOString().slice(0, 10);
  assert.equal((await join(e, { email: "first@example.org", feature: ["sync", "vpn"] })).headers.get("location"), "/en/waitlist/joined/");
  assert.deepEqual({ ...e.CRASHES.db.prepare("SELECT * FROM waitlist_days").get() }, { day: today, joins: 1 });
  e.CRASHES.db.prepare("UPDATE waitlist_days SET joins = ? WHERE day = ?").run(DAY_JOINS, today);
  for (const [i, ip] of ["198.51.100.20", "2001:db8:5::1"].entries()) {
    const res = await join(e, { email: `late${i}@example.org`, feature: "sync", lang: "ar" }, { ip });
    assert.equal(res.headers.get("location"), "/ar/waitlist/retry/");
  }
  assert.deepEqual(e.CRASHES.rows().map((r) => r.email), ["first@example.org", "first@example.org"]);
  // The next day starts again.
  e.CRASHES.db.prepare("UPDATE waitlist_days SET day = '2000-01-01'").run();
  assert.equal((await join(e, { email: "next@example.org", feature: "vpn" }, { ip: "198.51.100.21" })).headers.get("location"), "/en/waitlist/joined/");
  assert.deepEqual(Object.keys(e.CRASHES.db.prepare("SELECT * FROM waitlist_days").get()).sort(), ["day", "joins"]);
});

test("a failed write sends the reader to try again, and keeps no feature's row", async () => {
  const e = env();
  e.CRASHES.db.exec("DROP TABLE waitlist_entries");
  const res = await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "ar" });
  assert.equal(res.headers.get("location"), "/ar/waitlist/retry/");
});

test("nothing about the connection is stored", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: "sync", lang: "en" }, { ip: "203.0.113.50" });
  const [row] = e.CRASHES.rows();
  assert.deepEqual(Object.keys(row).sort(), ["confirm_mailed_at", "created_at", "email", "feature", "id", "lang", "notified_at", "state", "token"]);
  assert.doesNotMatch(JSON.stringify(row), /203\.0\.113/);
  const table = SCHEMA.slice(SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS waitlist_entries"));
  assert.doesNotMatch(table.slice(0, table.indexOf(");")), /\bip\b|agent|country/i);
});

test("the join takes a small form POST only", async () => {
  const e = env();
  assert.equal((await join(e, {}, { method: "GET" })).status, 405);
  assert.equal((await join(e, { email: "a@example.org", feature: "sync" }, { type: "application/json" })).status, 400);
  assert.equal((await join(e, { email: "a@example.org", feature: "sync", pad: "x".repeat(MAX_BODY) })).status, 400);
  // Sent in chunks with no Content-Length: read only up to MAX_BODY.
  let sent = 0;
  const stream = new ReadableStream({
    pull(controller) {
      sent += 1024;
      controller.enqueue(new TextEncoder().encode("x".repeat(1024)));
    },
  });
  const chunked = new Request(`${HOST}/waitlist/join`, {
    method: "POST",
    body: stream,
    duplex: "half",
    headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": "203.0.113.7" },
  });
  assert.equal((await worker.fetch(chunked, e)).status, 400);
  assert.ok(sent <= MAX_BODY + 3 * 1024, `read ${sent} bytes`);
  assert.equal(e.CRASHES.rows().length, 0);
});

test("tokens are 32 random bytes in base64url", () => {
  const seen = new Set(Array.from({ length: 200 }, newToken));
  assert.equal(seen.size, 200);
  for (const t of seen) {
    assert.match(t, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(t, "base64url").length, 32);
  }
});

// --- The email's links ---------------------------------------------------

const confirmGet = (e, token, headers = {}) => worker.fetch(new Request(`${HOST}/waitlist/confirm?t=${token}`, { headers }), e);
const confirmPost = (e, token, headers = {}) => worker.fetch(new Request(`${HOST}/waitlist/confirm?t=${token}`, { method: "POST", headers }), e);

test("the confirm link's GET confirms nothing: it shows the row's language's page with one button that posts the same token", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "ar" });
  const [sync] = e.CRASHES.rows();
  const res = await confirmGet(e, sync.token);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<html lang="ar">/);
  assert.ok(html.includes(`<form method="post" action="/waitlist/confirm?t=${sync.token}">`));
  assert.ok(!html.includes(TOKEN_SLOT));
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.equal(res.headers.get("x-robots-tag"), "noindex");
  // The page keeps its own policy and gets the rest of the baseline.
  assert.match(res.headers.get("content-security-policy"), /form-action 'self'/);
  assert.equal(res.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  // Opened any number of times, as a mail provider's link scanner would: no row changes.
  await confirmGet(e, sync.token);
  await confirmGet(e, sync.token);
  assert.deepEqual(e.CRASHES.rows().map((r) => r.state), ["unconfirmed", "unconfirmed"]);
});

test("the button's POST confirms only its own row and goes to the row's language", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "ar" });
  const [sync, vpn] = e.CRASHES.rows();
  const res = await confirmPost(e, sync.token);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/ar/waitlist/confirmed/");
  assert.equal(res.headers.get("cache-control"), "no-store");
  // The redirect gets the baseline the Worker adds to every answer (src/headers.js).
  assert.equal(res.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.equal(res.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.deepEqual(e.CRASHES.rows().map((r) => r.state), ["confirmed", "unconfirmed"]);
  // Twice is the same page; a notified row stays notified.
  e.CRASHES.db.prepare("UPDATE waitlist_entries SET state = 'notified' WHERE id = ?").run(sync.id);
  assert.equal((await confirmPost(e, sync.token)).headers.get("location"), "/ar/waitlist/confirmed/");
  assert.equal(e.CRASHES.rows()[0].state, "notified");
  assert.equal(vpn.state, "unconfirmed");
});

test("a confirm link whose row is gone, or a bad one, goes to the expired page in the reader's language", async () => {
  const e = env();
  for (const [t, lang, page] of [[newToken(), "ar-EG,ar;q=0.9", "/ar/"], ["short", "en-US", "/en/"], ["", null, "/en/"], ["' OR 1=1 --", "fr", "/en/"]]) {
    const headers = lang ? { "accept-language": lang } : {};
    assert.equal((await confirmGet(e, encodeURIComponent(t), headers)).headers.get("location"), `${page}waitlist/expired/`, t);
    assert.equal((await confirmPost(e, encodeURIComponent(t), headers)).headers.get("location"), `${page}waitlist/expired/`, t);
  }
  // Neither GET nor POST: not a method the link has.
  assert.equal((await worker.fetch(new Request(`${HOST}/waitlist/confirm?t=x`, { method: "PUT" }), e)).status, 405);
});

const leaveGet = (e, token, headers = {}) => worker.fetch(new Request(`${HOST}/waitlist/leave?t=${token}`, { headers }), e);
const leavePost = (e, token, body = "") =>
  worker.fetch(new Request(`${HOST}/waitlist/leave?t=${token}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body }), e);

test("the leave link's GET deletes nothing: it shows the row's language's page with one button that posts the same token", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "ar" });
  const [aSync] = e.CRASHES.rows();
  const res = await leaveGet(e, aSync.token);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<html lang="ar">/);
  assert.ok(html.includes(`<form method="post" action="/waitlist/leave?t=${aSync.token}">`));
  assert.ok(!html.includes(TOKEN_SLOT));
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.equal(res.headers.get("x-robots-tag"), "noindex");
  assert.match(res.headers.get("content-security-policy"), /form-action 'self'/);
  // The page keeps its own policy and referrer rule, and gets the rest of the baseline.
  assert.equal(res.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.equal(res.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.equal(res.headers.get("permissions-policy"), "camera=(), microphone=(), geolocation=()");
  // Opened any number of times, as a link scanner would: every row stays.
  await leaveGet(e, aSync.token);
  assert.equal(e.CRASHES.rows().length, 2);
  // A token that is gone, or a bad one, goes to the left page in the reader's language.
  assert.equal((await leaveGet(e, newToken(), { "accept-language": "ar" })).headers.get("location"), "/ar/waitlist/left/");
  assert.equal((await leaveGet(e, "<script>")).headers.get("location"), "/en/waitlist/left/");
});

test("the button's POST deletes every row for the address at once and goes to the left page", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "ar" });
  forgetTries();
  await join(e, { email: "b@example.org", feature: "sync", lang: "en" });
  const [aSync] = e.CRASHES.rows();
  const res = await leavePost(e, aSync.token);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/ar/waitlist/left/");
  assert.deepEqual(e.CRASHES.rows().map((r) => r.email), ["b@example.org"]);
  // Sent again: the same page, nothing else touched.
  assert.equal((await leavePost(e, aSync.token)).headers.get("location"), "/en/waitlist/left/");
  assert.equal(e.CRASHES.rows().length, 1);
  assert.equal((await worker.fetch(new Request(`${HOST}/waitlist/leave?t=x`, { method: "PUT" }), e)).status, 405);
});

test("a mail program's one-click leave (RFC 8058) deletes at once and gets a 200", async () => {
  const e = env();
  await join(e, { email: "b@example.org", feature: ["sync", "vpn"], lang: "en" });
  const [b] = e.CRASHES.rows();
  const res = await leavePost(e, b.token, "List-Unsubscribe=One-Click");
  assert.equal(res.status, 200);
  assert.equal(e.CRASHES.rows().length, 0);
});

// --- Wasl's signed API ---------------------------------------------------

test("a good signature reads the API; Wasl's key is fetched once and kept", async () => {
  const e = env();
  for (let i = 0; i < 3; i++) assert.equal((await call(e, "GET", "/waitlist/api/entries")).status, 200);
  assert.equal(keyFetches, 1);
});

test("with the WASL service binding, Wasl's key is read through it, never by a public fetch", async () => {
  const e = env();
  let bound = 0;
  e.WASL = {
    fetch: async (url) => {
      assert.equal(String(url), WASL_KEY_URL);
      bound++;
      return new Response(`${b64url(publicRaw)}\n`);
    },
  };
  assert.equal((await call(e, "GET", "/waitlist/api/entries")).status, 200);
  assert.equal(bound, 1);
  assert.equal(keyFetches, 0);
});

test("with WASL_WAITLIST_KEY pinned, Wasl's key is neither fetched nor read through the binding", async () => {
  const e = env();
  e.WASL_WAITLIST_KEY = b64url(publicRaw);
  e.WASL = {
    fetch: async () => {
      throw new Error("the binding must not be called");
    },
  };
  assert.equal((await call(e, "GET", "/waitlist/api/entries")).status, 200);
  assert.equal(keyFetches, 0);
});

test("an unsigned, badly signed, other-key, altered, stale or replayed request is a 404 and shows nothing", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: "sync" });
  const now = Math.floor(Date.now() / 1000);
  const bad = [
    new Request(`${HOST}/waitlist/api/pending`),
    await signed("GET", "/waitlist/api/pending", { header: "garbage" }),
    await signed("GET", "/waitlist/api/pending", { header: `${now}.${"A".repeat(86)}` }),
    await signed("GET", "/waitlist/api/pending", { key: other.privateKey }),
    await signed("GET", "/waitlist/api/pending", { seconds: now - SKEW_SECONDS - 5 }),
    await signed("GET", "/waitlist/api/pending", { seconds: now + SKEW_SECONDS + 5 }),
  ];
  // Signed for one path, sent to another.
  const moved = await signed("GET", "/waitlist/api/pending?limit=1");
  bad.push(new Request(`${HOST}/waitlist/api/pending?limit=500`, { headers: moved.headers }));
  // Signed for one body, sent with another.
  const body = await signed("POST", "/waitlist/api/sent", { body: JSON.stringify({ ids: [] }) });
  bad.push(new Request(`${HOST}/waitlist/api/sent`, { method: "POST", headers: body.headers, body: JSON.stringify({ ids: ["open:1"] }) }));
  for (const request of bad) {
    const res = await worker.fetch(request, e);
    assert.equal(res.status, 404, request.headers.get(SIGNATURE_HEADER) ?? "unsigned");
    assert.doesNotMatch(await res.text(), /example\.org/);
  }
  // The same signed request twice: the second is refused, even with a fresh key cache.
  const once = await signed("GET", "/waitlist/api/entries");
  const headers = once.headers;
  assert.equal((await worker.fetch(once, e)).status, 200);
  forgetKey();
  assert.equal((await worker.fetch(new Request(`${HOST}/waitlist/api/entries`, { headers }), e)).status, 404);
  // Two requests in one second without a nonce are the same request.
  const seconds = Math.floor(Date.now() / 1000);
  assert.equal((await worker.fetch(await signed("GET", "/waitlist/api/entries?limit=1", { seconds }), e)).status, 200);
  assert.equal((await worker.fetch(await signed("GET", "/waitlist/api/entries?limit=1", { seconds }), e)).status, 404);
  // A route that does not exist is a 404 before any check.
  assert.equal((await call(e, "GET", "/waitlist/api/other")).status, 404);
  assert.equal((await call(e, "DELETE", "/waitlist/api/entries")).status, 404);
});

test("without Wasl's key the API answers 503, then uses the last key read", async () => {
  const e = env();
  globalThis.fetch = async () => new Response("nope", { status: 500 });
  assert.equal((await call(e, "GET", "/waitlist/api/entries")).status, 503);
  globalThis.fetch = async () => new Response(b64url(new Uint8Array(16)));
  assert.equal((await call(e, "GET", "/waitlist/api/entries")).status, 503);
  globalThis.fetch = async () => new Response(b64url(publicRaw));
  assert.equal((await call(e, "GET", "/waitlist/api/entries")).status, 200);
});

test("pending lists confirm jobs oldest first with links in the row's language, and sent marks them", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: "vpn", lang: "ar" });
  forgetTries();
  await join(e, { email: "b@example.org", feature: ["sync", "vpn"], lang: "en" });
  e.CRASHES.db.prepare("UPDATE waitlist_entries SET created_at = '2026-12-01T00:00:00.000Z' WHERE email = 'b@example.org' AND feature = 'vpn'").run();
  const jobs = await pending(e);
  assert.deepEqual(jobs.map((j) => [j.kind, j.email, j.feature]), [
    ["confirm", "b@example.org", "vpn"],
    ["confirm", "a@example.org", "vpn"],
    ["confirm", "b@example.org", "sync"],
  ]);
  const [first, second] = jobs;
  const rowB = e.CRASHES.rows().find((r) => r.email === "b@example.org" && r.feature === "vpn");
  assert.deepEqual(first, {
    id: `confirm:${rowB.id}`,
    kind: "confirm",
    dueAt: rowB.created_at,
    email: "b@example.org",
    lang: "en",
    feature: "vpn",
    featureName: "Sadim's VPN",
    featureLink: LIST.features[1].link,
    confirmUrl: `${HOST}/waitlist/confirm?t=${rowB.token}`,
    leaveUrl: `${HOST}/waitlist/leave?t=${rowB.token}`,
  });
  assert.equal(second.lang, "ar");
  assert.equal(second.featureName, "شبكة VPN في سديم");
  assert.equal((await pending(e, 1)).length, 1);
  // Marked sent: not listed again, and the row keeps the time.
  const res = await markSent(e, [first.id, second.id]);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { updated: 2 });
  assert.deepEqual((await pending(e)).map((j) => j.email), ["b@example.org"]);
  assert.match(e.CRASHES.rows().find((r) => r.id === rowB.id).confirm_mailed_at, /^\d{4}-/);
  // Marking twice changes nothing.
  assert.deepEqual(await (await markSent(e, [first.id])).json(), { updated: 0 });
});

test("a row asked for again lists a job with a new due time, so Wasl sends it again; a join inside the window lists nothing", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  const [row] = e.CRASHES.rows();
  const [first] = await pending(e);
  assert.equal(first.id, `confirm:${row.id}`);
  assert.equal(first.dueAt, row.created_at);
  await markSent(e, [first.id]);
  assert.deepEqual(await pending(e), []);
  // Joined two hours ago, mailed an hour ago, still unconfirmed: the address
  // asks again.
  e.CRASHES.db.prepare("UPDATE waitlist_entries SET created_at = ?, confirm_mailed_at = ?").run(
    new Date(Date.now() - 2 * 3600_000).toISOString(),
    new Date(Date.now() - 3600_000).toISOString(),
  );
  forgetTries();
  await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  const [second] = await pending(e);
  assert.equal(second.id, first.id);
  assert.notEqual(second.dueAt, first.dueAt);
  assert.equal(second.dueAt, e.CRASHES.db.prepare("SELECT at FROM waitlist_again").get().at);
  // Asked again a minute after that email: nothing is listed and nothing is kept.
  await markSent(e, [second.id]);
  e.CRASHES.db.prepare("UPDATE waitlist_entries SET confirm_mailed_at = ?").run(new Date(Date.now() - 60_000).toISOString());
  forgetTries();
  await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  assert.deepEqual(await pending(e), []);
  assert.equal(e.CRASHES.db.prepare("SELECT count(*) AS n FROM waitlist_again").get().n, 1);
});

test("a feature set open in features.json lists one open job per confirmed row, never an unconfirmed or notified one", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "en" });
  forgetTries();
  await join(e, { email: "b@example.org", feature: "sync", lang: "ar" });
  forgetTries();
  await join(e, { email: "c@example.org", feature: "sync", lang: "en" });
  // Every confirm email went out; a and b confirmed sync, a confirmed vpn.
  await markSent(e, (await pending(e)).map((j) => j.id));
  for (const r of e.CRASHES.rows().filter((r) => r.email !== "c@example.org")) {
    // Confirming is the button's POST now (SAD-9); a GET only shows the page.
    await worker.fetch(new Request(`${HOST}/waitlist/confirm?t=${r.token}`, { method: "POST" }), e);
  }
  assert.deepEqual(await pending(e), []);
  setOpen("sync", true);
  const jobs = await pending(e);
  assert.deepEqual(jobs.map((j) => [j.kind, j.email, j.feature, j.featureName]), [
    ["open", "a@example.org", "sync", "Sadim sync"],
    ["open", "b@example.org", "sync", "المزامنة في سديم"],
  ]);
  assert.ok(jobs.every((j) => j.leaveUrl.startsWith(`${HOST}/waitlist/leave?t=`)));
  assert.deepEqual(await (await markSent(e, jobs.map((j) => j.id))).json(), { updated: 2 });
  const notified = e.CRASHES.rows().filter((r) => r.state === "notified");
  assert.deepEqual(notified.map((r) => [r.email, r.feature]), [["a@example.org", "sync"], ["b@example.org", "sync"]]);
  assert.ok(notified.every((r) => /^\d{4}-/.test(r.notified_at)));
  // Done: nothing more for sync. vpn is still closed.
  assert.deepEqual(await pending(e), []);
  // Opening a feature later picks up its confirmed rows.
  setOpen("vpn", true);
  assert.deepEqual((await pending(e)).map((j) => [j.kind, j.email, j.feature]), [["open", "a@example.org", "vpn"]]);
});

test("sent takes only job ids, and at most a batch", async () => {
  const e = env();
  for (const body of ["{", JSON.stringify({}), JSON.stringify({ ids: "open:1" }), JSON.stringify({ ids: ["drop:1"] }), JSON.stringify({ ids: [1] })]) {
    assert.equal((await call(e, "POST", "/waitlist/api/sent", { body })).status, 400, body);
  }
  assert.equal((await call(e, "POST", "/waitlist/api/sent", { body: JSON.stringify({ ids: Array(501).fill("open:1") }) })).status, 400);
  assert.deepEqual(await (await markSent(e, [])).json(), { updated: 0 });
});

test("entries gives counts per feature and state, the features, and the rows without tokens", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "en" });
  forgetTries();
  await join(e, { email: "b@example.org", feature: "sync", lang: "ar" });
  const [aSync] = e.CRASHES.rows();
  await worker.fetch(new Request(`${HOST}/waitlist/confirm?t=${aSync.token}`, { method: "POST" }), e);
  const res = await call(e, "GET", "/waitlist/api/entries");
  assert.equal(res.headers.get("cache-control"), "no-store");
  const data = await res.json();
  assert.equal(data.app, "sadim");
  // Wasl sees every list this Worker keeps, the launch list included.
  assert.deepEqual(data.features.map((f) => f.id), LISTS.map((f) => f.id));
  assert.deepEqual(data.counts, {
    launch: { unconfirmed: 0, confirmed: 0, notified: 0 },
    sync: { unconfirmed: 1, confirmed: 1, notified: 0 },
    vpn: { unconfirmed: 1, confirmed: 0, notified: 0 },
    // The Arc import: a list a reader can join from the campaign link, so it
    // is counted even though no page in features.json offers it.
    arcimport: { unconfirmed: 0, confirmed: 0, notified: 0 },
  });
  assert.equal(data.rows.length, 3);
  assert.deepEqual(Object.keys(data.rows[0]).sort(), ["confirm_mailed_at", "created_at", "email", "feature", "notified_at", "state"]);
  assert.doesNotMatch(JSON.stringify(data), new RegExp(aSync.token));
});

test("revenue tells Wasl the sponsored shortcut is off and sync and the VPN are planned, signed only", async () => {
  const e = env();
  assert.equal((await worker.fetch(new Request(`${HOST}/waitlist/api/revenue`), e)).status, 404);
  const res = await call(e, "GET", "/waitlist/api/revenue");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), {
    streams: [
      { id: "sponsored-shortcut", state: "off", switchName: "browser.sadim.sponsored.listURL", priced: false },
      { id: "sync", state: "planned", switchName: null, priced: false },
      { id: "vpn", state: "planned", switchName: null, priced: false },
    ],
    sponsored: { on: false, switchName: "browser.sadim.sponsored.listURL", live: 0, signed: false },
    plans: [],
    keys: [],
  });
  // Every planned stream is a paid waitlist feature, the launch list is not one,
  // and the answer holds while the browser's pref is empty.
  assert.deepEqual(
    REVENUE.streams.filter((s) => s.state === "planned").map((s) => s.id),
    LIST.features.map((f) => f.id),
  );
  assert.ok(!REVENUE.streams.some((s) => s.id === "launch"));
  const prefs = readFileSync(new URL("../../settings/prefs.js", import.meta.url), "utf8");
  assert.match(prefs, /^pref\("browser\.sadim\.sponsored\.listURL", ""\);$/m);
});

// --- The daily prune -------------------------------------------------------

test("the daily prune deletes rows unconfirmed 7 days after their confirm email, never one not yet mailed, notified past 12 months, and old seen signatures", async () => {
  const e = env();
  const now = new Date("2026-12-13T03:41:00.000Z");
  const insert = e.CRASHES.db.prepare(
    "INSERT INTO waitlist_entries (email, feature, lang, state, token, created_at, confirm_mailed_at, notified_at) VALUES (?, 'sync', 'en', ?, ?, ?, ?, ?)",
  );
  const old = "2025-01-01T00:00:00.000Z";
  insert.run("mailed-8-days@example.org", "unconfirmed", newToken(), old, "2026-12-05T03:00:00.000Z", null);
  insert.run("mailed-6-days@example.org", "unconfirmed", newToken(), old, "2026-12-07T04:00:00.000Z", null);
  // Joined a year ago, but Wasl never sent the confirm email: kept until it does.
  insert.run("never-mailed@example.org", "unconfirmed", newToken(), old, null, null);
  insert.run("old-confirmed@example.org", "confirmed", newToken(), old, old, null);
  insert.run("old-notified@example.org", "notified", newToken(), old, old, "2025-12-12T00:00:00.000Z");
  insert.run("new-notified@example.org", "notified", newToken(), old, old, "2025-12-14T00:00:00.000Z");
  const seconds = Math.floor(now.getTime() / 1000);
  e.CRASHES.db.prepare("INSERT INTO waitlist_seen (signature, seen_at) VALUES (?, ?)").run("old", seconds - 3600);
  e.CRASHES.db.prepare("INSERT INTO waitlist_seen (signature, seen_at) VALUES (?, ?)").run("new", seconds - 60);
  assert.deepEqual(await prune(e, now), { unconfirmed: 1, notified: 1, seen: 1 });
  assert.deepEqual(e.CRASHES.rows().map((r) => r.email), [
    "mailed-6-days@example.org",
    "never-mailed@example.org",
    "old-confirmed@example.org",
    "new-notified@example.org",
  ]);
  assert.deepEqual(e.CRASHES.db.prepare("SELECT signature FROM waitlist_seen").all().map((r) => r.signature), ["new"]);
});

test("the Worker's scheduled handler runs the prune at the trigger's time", async () => {
  const e = env();
  e.CRASHES.db
    .prepare("INSERT INTO waitlist_entries (email, feature, lang, token, created_at, confirm_mailed_at) VALUES ('a@example.org', 'sync', 'en', ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')")
    .run(newToken());
  const waits = [];
  worker.scheduled({ scheduledTime: Date.parse("2026-12-13T03:41:00Z"), cron: "41 3 * * *" }, e, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  assert.equal(e.CRASHES.rows().length, 0);
  assert.match(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"), /\[triggers\]\ncrons = \["41 3 \* \* \*"\]/);
});

test("schema.sql is safe to apply on every deploy: CREATE ... IF NOT EXISTS only, and twice changes nothing", () => {
  const statements = SCHEMA.replace(/--.*$/gm, "").split(";").map((x) => x.trim()).filter(Boolean);
  assert.ok(statements.length >= 4);
  for (const sql of statements) assert.match(sql, /^CREATE (TABLE|INDEX) IF NOT EXISTS /, sql.slice(0, 60));
  const e = env();
  e.CRASHES.db.prepare("INSERT INTO waitlist_entries (email, feature, lang, token, created_at) VALUES ('a@example.org', 'sync', 'en', ?, '2026-12-13T00:00:00.000Z')").run(newToken());
  e.CRASHES.db.exec(SCHEMA);
  assert.equal(e.CRASHES.rows().length, 1);
  const workflow = readFileSync(new URL("../../.github/workflows/deploy-site.yml", import.meta.url), "utf8");
  const apply = workflow.indexOf("d1 execute sadim-crashes --remote --file schema.sql");
  assert.ok(apply > 0 && apply < workflow.indexOf("wrangler@4.173.1 deploy"), "the schema is applied before the deploy");
});

// --- Shared --------------------------------------------------------------

test("the paid features are the ones the site offers, each open or not", async () => {
  const { COPY } = await import("../../site/lib/copy.mjs");
  for (const lang of ["ar", "en"]) assert.deepEqual(COPY[lang].waitlistFeatures.map(([id]) => id), LIST.features.map((f) => f.id));
  const committed = JSON.parse(readFileSync(new URL("../../waitlist/features.json", import.meta.url), "utf8"));
  assert.ok(committed.features.every((f) => typeof f.open === "boolean"));
});

test("the launch list is the browser, closed until 1.0 opens, and named in both languages", async () => {
  assert.equal(LIST.launch.id, "launch");
  assert.equal(LIST.launch.open, false);
  assert.ok(LIST.launch.name.en && LIST.launch.name.ar);
  assert.equal(LISTS[0].id, "launch");
  // It is not one of the paid features the site's waitlist page offers.
  const { COPY } = await import("../../site/lib/copy.mjs");
  for (const lang of ["ar", "en"]) assert.ok(!COPY[lang].waitlistFeatures.some(([id]) => id === "launch"));
});

test("other paths still reach the site, and the old owner's read is gone", async () => {
  for (const path of ["/waitlist/other", "/waitlist/list"]) {
    const res = await worker.fetch(new Request(`${HOST}${path}`, { headers: { authorization: "Bearer x" } }), env());
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
  }
  assert.equal(waitlist(new Request(`${HOST}/en/waitlist/`), env()), null);
});

// --- The owner's count page and the channel tag ---------------------------

const TOKEN = "c".repeat(40);
const counted = () => ({ ...env(), WAITLIST_COUNT_TOKEN: TOKEN });
const countAt = (environment, query = `t=${TOKEN}`) => worker.fetch(new Request(`${HOST}/waitlist/count?${query}`), environment);

test("the count page is public: the counts to anyone, the owner's detail only with the token", async () => {
  const e = counted();
  // Anyone with the URL gets the counts: no secret, no query, no account.
  const open = await worker.fetch(new Request(`${HOST}/waitlist/count`), e);
  assert.equal(open.status, 200);
  assert.match(open.headers.get("content-security-policy"), /default-src 'none'/);
  assert.equal(open.headers.get("cache-control"), "public, max-age=60", "the public page may sit at the edge for a minute");
  assert.equal(open.headers.get("x-robots-tag"), "noindex");
  assert.match(await open.text(), /addresses on the list/);
  // Both languages, with and without the trailing slash, answer the same page.
  for (const path of ["/en/waitlist/count", "/en/waitlist/count/", "/ar/waitlist/count/"]) {
    const res = await worker.fetch(new Request(`${HOST}${path}`), env());
    assert.equal(res.status, 200, path);
    assert.match(await res.text(), /addresses on the list/, path);
  }
  // A wrong token, a short secret or no secret set is the public page, never
  // the owner's detail: the token adds the detail, it does not gate the page.
  for (const environment of [e, env(), { ...env(), WAITLIST_COUNT_TOKEN: "short" }]) {
    for (const query of ["t=nope", ""]) {
      const res = await countAt(environment, query);
      assert.equal(res.status, 200, `${query} is the public page`);
      const html = await res.text();
      assert.match(html, /addresses on the list/);
      assert.doesNotMatch(html, /By language/, `${query} must not show the owner's detail`);
    }
  }
  // The owner's own view: the same page with the detail, and never cached.
  const owner = await countAt(e);
  assert.equal(owner.status, 200);
  assert.equal(owner.headers.get("cache-control"), "no-store", "the owner's view is not cached");
  assert.equal(owner.headers.get("x-robots-tag"), "noindex");
  assert.match(await owner.text(), /By language/);
});

test("the count page says how many registered, per list, language and day, and holds no address", async () => {
  const e = counted();
  await join(e, { email: "one@example.org", feature: "launch", lang: "ar" });
  forgetTries();
  await join(e, { email: "two@example.org", feature: ["launch", "sync"], lang: "en" });
  const [first] = e.CRASHES.rows();
  await worker.fetch(new Request(`${HOST}/waitlist/confirm?t=${first.token}`, { method: "POST" }), e);
  const html = await (await countAt(e)).text();
  assert.match(html, /2 <span>addresses on the list<\/span>/);
  assert.match(html, /1 confirmed, 1 waiting for a confirm click/);
  assert.match(html, /Sadim 1\.0 \/ سديم ١٫٠/);
  assert.match(html, /Sadim sync \//);
  assert.match(html, /<span class="k">ar<\/span><span class="v">1 address<\/span>/);
  assert.doesNotMatch(html, /one@example\.org|two@example\.org/);
  assert.doesNotMatch(html, /<script|<img|<link/i);
});

test("the count page shows a stranger the number and never an address", async () => {
  const e = env();
  await join(e, { email: "one@example.org", feature: "launch", lang: "ar" });
  const res = await worker.fetch(new Request(`${HOST}/waitlist/count`), e);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /1 <span>addresses on the list<\/span>/);
  assert.doesNotMatch(html, /one@example\.org/, "a stranger never sees an address");
  assert.doesNotMatch(html, /By language|Sign-ups a day|The channel a kept sign-up came from/, "and never the owner's detail");
});

test("a kept sign-up counts its channel a day; joining again adds nothing, and the row holds no tag", async () => {
  const e = env();
  const post = (from, email) =>
    worker.fetch(
      new Request(`${HOST}/waitlist/join${from ? `?from=${from}` : ""}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": "203.0.113.9" },
        body: new URLSearchParams({ email, feature: "launch", lang: "en" }).toString(),
      }),
      e,
    );
  assert.equal((await post("campus", "a@example.org")).status, 303);
  forgetTries();
  assert.equal((await post("campus", "b@example.org")).status, 303);
  forgetTries();
  // The same address on the same list keeps the first row, so nothing new is kept.
  assert.equal((await post("campus", "a@example.org")).status, 303);
  forgetTries();
  assert.equal((await post("made-up", "c@example.org")).status, 303);
  const sources = e.CRASHES.db.prepare("SELECT day, source, joins FROM waitlist_sources ORDER BY source").all();
  assert.deepEqual(sources.map((r) => [r.source, Number(r.joins)]), [["campus", 2], ["site", 1]]);
  assert.ok(e.CRASHES.rows().every((r) => !JSON.stringify(r).includes("campus") && !JSON.stringify(r).includes("made-up")));
});

test("a link that names a channel puts it in the page's form; an unknown tag, or another page, changes nothing", async () => {
  const html = `<html><form method="post" action="/waitlist/join"><input type="hidden" name="lang" value="en"></form></html>`;
  const e = { ...env(), ASSETS: { fetch: async () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }) } };
  const at = (path) => worker.fetch(new Request(`${HOST}${path}`), e);
  assert.match(await (await at("/en/waitlist/?from=campus")).text(), /action="\/waitlist\/join\?from=campus"/);
  assert.match(await (await at("/en/download/?from=reddit")).text(), /action="\/waitlist\/join\?from=reddit"/);
  assert.match(await (await at("/en/waitlist/")).text(), /action="\/waitlist\/join"/);
  assert.doesNotMatch(await (await at("/en/waitlist/?from=evil")).text(), /evil/);
  assert.doesNotMatch(await (await at("/en/features/?from=campus")).text(), /from=campus/);
});

test("a campaign link for readers leaving another browser carries that section; the plain page does not", async () => {
  const html = `<html><head><link rel="canonical" href="https://sadim.saqrcorp.tech/en/waitlist/"></head><body><div class="wrap-wide page-head"><h1>Join the waitlist</h1></div><div class="wrap-wide dl-soon" id="join"><form method="post" action="/waitlist/join"><button class="button-big" type="submit">Join</button></form></div><section class="wrap-wide wl-paid" aria-labelledby="paid-title"></section></body></html>`;
  const e = { ...env(), ASSETS: { fetch: async () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }) } };
  const at = (path) => worker.fetch(new Request(`${HOST}${path}`), e);
  const withSection = await (await at("/en/waitlist/?source=arc-users")).text();
  assert.match(withSection, /<section class="a-arc">/);
  assert.match(withSection, /Coming from Arc\?/);
  assert.match(withSection, /22 December 2026/);
  // The section sits before the paid features, and the page stays the waitlist's own.
  assert.ok(withSection.indexOf('class="a-arc"') < withSection.indexOf('id="join"'));
  assert.match(withSection, /rel="canonical" href="https:\/\/sadim.saqrcorp.tech\/en\/waitlist\/"/);
  const arabic = await (await at("/ar/waitlist/?source=arc-users")).text();
  assert.match(arabic, /قادم من Arc؟/);
  assert.match(arabic, /٢٢ ديسمبر ٢٠٢٦/);
  // Without the parameter there is no section and no trace of one.
  // The option that records the import rides in the same form, checked, and
  // only on this link: the built page never has to name Arc at all.
  assert.match(withSection, /<input type="checkbox" name="feature" value="arcimport" checked>/);
  assert.match(withSection, /Bring my Arc data across when Sadim opens/);
  assert.match(arabic, /انقل بياناتي من Arc عند إصدار سديم/);
  const plain = await (await at("/en/waitlist/")).text();
  assert.doesNotMatch(plain, /a-arc|Arc/);
  assert.doesNotMatch(plain, /arcimport/);
});

test("a sign-up from the campaign link records the Arc import beside the launch list", async () => {
  const e = env();
  forgetTries();
  await join(e, { email: "arc@example.org", feature: ["launch", "arcimport"], lang: "en" });
  const rows = e.CRASHES.rows().map((r) => r.feature).sort();
  assert.deepEqual(rows, ["arcimport", "launch"]);
});

test("the launch list, once open, lists one open email for each confirmed row on it", async () => {
  const e = env();
  await join(e, { email: "launch@example.org", feature: "launch", lang: "ar" });
  const [row] = e.CRASHES.rows();
  await worker.fetch(new Request(`${HOST}/waitlist/confirm?t=${row.token}`, { method: "POST" }), e);
  assert.equal((await pending(e)).length, 0, "closed: nothing to send");
  LIST.launch.open = true;
  try {
    const jobs = await pending(e);
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].kind, "open");
    assert.equal(jobs[0].feature, "launch");
    assert.equal(jobs[0].featureName, "سديم ١٫٠");
  } finally {
    LIST.launch.open = false;
  }
});
