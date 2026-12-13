// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test (from worker/). Node 24, no packages. D1 is a small fake
// that keeps rows in a Map under schema.sql's UNIQUE (email, feature).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import worker from "../src/index.js";
import { cleanEmail, FEATURES, forgetTries, JOINS_PER_HOUR, MAX_BODY, MAX_EMAIL } from "../src/waitlist.js";

const HOST = "https://sadimbrowser.sqr.workers.dev";
const TOKEN = "w".repeat(40);

function fakeD1() {
  const rows = new Map();
  return {
    rows,
    async batch(statements) {
      for (const s of statements) await s.run();
    },
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              assert.match(sql, /^INSERT OR IGNORE INTO waitlist \(email, feature, locale, joined_at\)/);
              const [email, feature, locale, joined_at] = args;
              const key = `${email}\u0000${feature}`;
              if (!rows.has(key)) rows.set(key, { email, feature, locale, joined_at, invited_at: null });
            },
            async all() {
              assert.match(sql, /^SELECT email, feature, locale, joined_at, invited_at FROM waitlist/);
              const [feature] = args;
              return { results: [...rows.values()].filter((r) => feature === null || r.feature === feature) };
            },
          };
        },
      };
    },
  };
}

function assets() {
  return { fetch: () => new Response("page", { headers: { "content-type": "text/html" } }) };
}

const env = (extra = {}) => ({ CRASHES: fakeD1(), ASSETS: assets(), WAITLIST_READ_TOKEN: TOKEN, ...extra });

function join(environment, fields, { ip = "203.0.113.7", type = "application/x-www-form-urlencoded", method = "POST" } = {}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(fields)) for (const v of [value].flat()) params.append(name, v);
  const headers = { "content-type": type, "cf-connecting-ip": ip };
  return worker.fetch(new Request(`${HOST}/waitlist/join`, { method, headers, body: method === "POST" ? params.toString() : undefined }), environment);
}

const read = (environment, query = "", auth = `Bearer ${TOKEN}`) =>
  worker.fetch(new Request(`${HOST}/waitlist/list${query}`, { headers: auth ? { authorization: auth } : {} }), environment);

beforeEach(() => forgetTries());

test("a join keeps the address trimmed and lowercased, once per feature, and sends the reader to the thank-you page", async () => {
  const e = env();
  const res = await join(e, { email: "  Reader@Example.ORG ", feature: ["sync", "vpn"], lang: "ar" });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/ar/waitlist/joined/");
  assert.equal(res.headers.get("cache-control"), "no-store");
  const rows = [...e.CRASHES.rows.values()];
  assert.deepEqual(rows.map((r) => [r.email, r.feature, r.locale]), [["reader@example.org", "sync", "ar"], ["reader@example.org", "vpn", "ar"]]);
  assert.match(rows[0].joined_at, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(rows[0].invited_at, null);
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

test("joining again keeps the first day and gets the same answer", async () => {
  const e = env();
  const first = await join(e, { email: "a@example.org", feature: "vpn", lang: "en" });
  const row = e.CRASHES.rows.get("a@example.org\u0000vpn");
  row.joined_at = "2026-01-01";
  const again = await join(e, { email: "A@example.org", feature: "vpn", lang: "ar" });
  assert.equal(e.CRASHES.rows.size, 1);
  assert.equal(row.joined_at, "2026-01-01");
  assert.equal(row.locale, "en");
  assert.equal(first.status, again.status);
  assert.equal(again.headers.get("location"), "/ar/waitlist/joined/");
  assert.equal(await again.text(), "");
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
  assert.equal(e.CRASHES.rows.size, 0);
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
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/ar/waitlist/joined/");
  assert.equal(e.CRASHES.rows.size, 0);
});

test(`about ${JOINS_PER_HOUR} tries an hour from one connection, then the retry page; another connection is not held up`, async () => {
  const e = env();
  for (let i = 0; i < JOINS_PER_HOUR; i++) {
    const res = await join(e, { email: `r${i}@example.org`, feature: "sync", lang: "en" });
    assert.equal(res.headers.get("location"), "/en/waitlist/joined/");
  }
  const held = await join(e, { email: "late@example.org", feature: "sync", lang: "en" });
  assert.equal(held.headers.get("location"), "/en/waitlist/retry/");
  assert.ok(!e.CRASHES.rows.has("late@example.org\u0000sync"));
  const other = await join(e, { email: "late@example.org", feature: "sync", lang: "en" }, { ip: "198.51.100.2" });
  assert.equal(other.headers.get("location"), "/en/waitlist/joined/");
  // Mistyped addresses do not use up the hour.
  for (let i = 0; i < JOINS_PER_HOUR; i++) await join(e, { email: "x", lang: "en" }, { ip: "192.0.2.9" });
  assert.equal((await join(e, { email: "ok@example.org", feature: "vpn" }, { ip: "192.0.2.9" })).headers.get("location"), "/en/waitlist/joined/");
});

test("a failed write sends the reader to try again instead of an error page", async () => {
  const e = env();
  e.CRASHES.batch = async () => {
    throw new Error("D1_ERROR: no such table: waitlist");
  };
  const res = await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "ar" });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/ar/waitlist/retry/");
});

test("nothing about the connection is stored: the row has only the address, feature, language and days", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: "sync", lang: "en" }, { ip: "203.0.113.50" });
  const [row] = e.CRASHES.rows.values();
  assert.deepEqual(Object.keys(row).sort(), ["email", "feature", "invited_at", "joined_at", "locale"]);
  assert.doesNotMatch(JSON.stringify(row), /203\.0\.113/);
  const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
  const table = schema.slice(schema.indexOf("CREATE TABLE IF NOT EXISTS waitlist"));
  assert.match(table, /UNIQUE \(email, feature\)/);
  assert.doesNotMatch(table.slice(0, table.indexOf(");")), /ip|agent|country/i);
});

test("the join takes a small form POST only", async () => {
  const e = env();
  assert.equal((await join(e, {}, { method: "GET" })).status, 405);
  assert.equal((await join(e, { email: "a@example.org", feature: "sync" }, { type: "application/json" })).status, 400);
  assert.equal((await join(e, { email: "a@example.org", feature: "sync", pad: "x".repeat(MAX_BODY) })).status, 400);
  assert.equal(e.CRASHES.rows.size, 0);
});

test("the list is a 404 without the right token, and while the secret is unset", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: "sync" });
  for (const auth of [null, "", "Bearer", `Bearer ${"x".repeat(40)}`, `Bearer ${TOKEN}x`, TOKEN, `Basic ${TOKEN}`]) {
    const res = await read(e, "", auth);
    assert.equal(res.status, 404, String(auth));
    assert.doesNotMatch(await res.text(), /example\.org/);
  }
  const unset = env({ WAITLIST_READ_TOKEN: undefined });
  assert.equal((await read(unset, "", "Bearer ")).status, 404);
  assert.equal((await read(unset, "", "Bearer undefined")).status, 404);
  const post = await worker.fetch(new Request(`${HOST}/waitlist/list`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` } }), e);
  assert.equal(post.status, 404);
});

test("with the token the owner reads JSON or CSV, never cached", async () => {
  const e = env();
  await join(e, { email: "a@example.org", feature: ["sync", "vpn"], lang: "ar" });
  await join(e, { email: "=cmd@example.org", feature: "vpn", lang: "en" });
  const json = await read(e);
  assert.equal(json.status, 200);
  assert.equal(json.headers.get("cache-control"), "no-store");
  const data = await json.json();
  assert.deepEqual(data.counts, { sync: 1, vpn: 2 });
  assert.equal(data.rows.length, 3);
  const vpn = await (await read(e, "?feature=vpn")).json();
  assert.deepEqual(vpn.rows.map((r) => r.email).sort(), ["=cmd@example.org", "a@example.org"]);
  assert.equal((await read(e, "?feature=all")).status, 400);
  const csv = await read(e, "?format=csv");
  assert.equal(csv.headers.get("cache-control"), "no-store");
  assert.match(csv.headers.get("content-type"), /^text\/csv/);
  const lines = (await csv.text()).trim().split("\r\n");
  assert.equal(lines[0], "email,feature,locale,joined_at,invited_at");
  assert.ok(lines.includes("a@example.org,sync,ar," + data.rows[0].joined_at + ","));
  // A cell a spreadsheet would run stays text.
  assert.ok(lines.some((l) => l.startsWith("'=cmd@example.org,vpn,en,")));
});

test("the waitlist's features are the ones the site offers", async () => {
  const { COPY } = await import("../../site/lib/copy.mjs");
  for (const lang of ["ar", "en"]) assert.deepEqual(COPY[lang].waitlistFeatures.map(([id]) => id), FEATURES);
});

test("other paths still reach the site", async () => {
  const res = await worker.fetch(new Request(`${HOST}/waitlist/other`), env());
  assert.equal(res.status, 404);
  assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
});
