// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The waitlist for Sadim's planned paid features (site /<lang>/waitlist/,
// docs/PRIVACY.md). Nothing is on sale and no price is set. This Worker keeps
// the list and sends no email: Wasl (SaqrCorp/Wasl) reads the jobs below,
// sends each email from Saqr Tech's address and shows every app's list on its
// /admin page.
//
// For people, each answer a 303 to a static page on the site:
//   POST /waitlist/join      the page's form: email, one or more `feature`,
//                            `lang` from the page, and the `website` honeypot.
//                            /<lang>/waitlist/joined/, or /<lang>/waitlist/retry/
//                            for a bad address, no feature, too many tries or
//                            a failed write.
//   GET /waitlist/confirm?t= the confirm link: the static page
//                            /<lang>/waitlist/confirm/ with one button that
//                            posts the same token. A GET confirms nothing, so a
//                            mail provider's link scanner cannot confirm anyone
//                            (internal audit notes SAD-9).
//   POST /waitlist/confirm?t= confirms the row: a 303 to
//                            /<lang>/waitlist/confirmed/, or .../expired/ for a
//                            token that is gone.
//   GET /waitlist/leave?t=   the leave link: the static page
//                            /<lang>/waitlist/leave/ with one button that posts
//                            the same token. A GET deletes nothing, so a mail
//                            provider's link scanner cannot remove anyone.
//   POST /waitlist/leave?t=  deletes every row for that address at once: from
//                            the button, a 303 to /<lang>/waitlist/left/; from
//                            a mail program's one-click leave (RFC 8058, body
//                            List-Unsubscribe=One-Click), a 200.
//
// For Wasl, under /waitlist/api/, every request signed (verifySigned):
//   GET /waitlist/api/pending?limit=N  up to N jobs, oldest first: a confirm
//                            email for each unconfirmed row never mailed, and an
//                            open email for each confirmed row whose feature is
//                            open in waitlist/features.json.
//   POST /waitlist/api/sent  {"ids": [...]}: marks those jobs sent.
//   GET /waitlist/api/entries  counts per feature and state, and the rows.
//   GET /waitlist/api/revenue  what Sadim could earn, for Wasl's /admin
//                            "Revenue and marketing" (REVENUE).
// Anything there without a good signature is a 404.
//
// One row per address and feature (schema.sql waitlist_entries). Joining
// again keeps the first row and gets the same page, so the answer never says
// whether an address was already on the list. No IP address, user agent or
// anything else is stored. The daily Cron Trigger (prune) deletes a row
// still unconfirmed 7 days after its confirm email (never one whose confirm
// email has not gone out) and a notified row 12 months after its email.

import LIST from "../../waitlist/features.json" with { type: "json" };
import { readCapped, senderBucket } from "./limit.js";

export const APP = LIST.app;
export const FEATURES = LIST.features.map((f) => f.id);
export const LANGS = ["ar", "en"];
const DEFAULT_LANG = "en";
// RFC 5321's limits: 254 characters for the address, 64 before the @.
export const MAX_EMAIL = 254;
const MAX_LOCAL = 64;
// The form's body is a few hundred bytes; anything far larger is not it.
export const MAX_BODY = 4096;

// About 5 tries an hour from one connection (its address cut to a bucket,
// limit.js), counted in this Worker
// isolate's memory and never written anywhere. Workers' Rate Limiting
// binding counts over 10 or 60 seconds only, so it cannot hold an hour.
// Cloudflare runs several isolates and replaces them, so a sender spread
// over many of them gets more; UNIQUE(email, feature) keeps a repeat from
// adding rows either way.
export const JOINS_PER_HOUR = 5;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// A bound on the memory the counts take; past it they start over.
const MAX_TRACKED = 10_000;
const tries = new Map();

export function allowed(key, now) {
  const recent = (tries.get(key) ?? []).filter((t) => now - t < HOUR);
  if (recent.length >= JOINS_PER_HOUR) {
    tries.set(key, recent);
    return false;
  }
  if (!tries.has(key) && tries.size >= MAX_TRACKED) tries.clear();
  tries.set(key, [...recent, now]);
  return true;
}

export function forgetTries() {
  tries.clear();
}

// Sign-ups kept a day, for everyone together (schema.sql waitlist_days). The
// count per connection above lives in each isolate's memory, and an IPv6
// sender has a new /64 for every try, so on its own it bounds nothing: a flood
// of made-up addresses would write four rows per feature (the row and its
// three indexes) until D1's 100,000 row writes a day, which the crash intake
// shares, ran out, and would have Wasl mail every one of them. Past the cap a
// sign-up gets the retry page until 00:00 UTC.
export const DAY_JOINS = 1_000;
const CLAIM_JOIN = `INSERT INTO waitlist_days (day, joins) VALUES (?1, 1)
ON CONFLICT (day) DO UPDATE SET joins = joins + 1 WHERE joins < ${DAY_JOINS}`;

// How long a row may stay unconfirmed after its confirm email, and how long a
// notified row is kept.
export const UNCONFIRMED_DAYS = 7;
export const KEEP_NOTIFIED_MONTHS = 12;
// A second confirm email for the same row only after a day, so the form
// cannot be used to fill someone's inbox.
const CONFIRM_AGAIN_MS = DAY;

const TEXT = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
const notFound = () => new Response("Not found\n", { status: 404, headers: TEXT });
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// Joining again changes nothing, except that a row still unconfirmed whose
// confirm email went out over a day ago gets one more.
const INSERT = `INSERT INTO waitlist_entries (email, feature, lang, state, token, created_at)
VALUES (?1, ?2, ?3, 'unconfirmed', ?4, ?5)
ON CONFLICT (email, feature) DO UPDATE SET confirm_mailed_at = NULL
WHERE state = 'unconfirmed' AND confirm_mailed_at IS NOT NULL AND confirm_mailed_at < ?6`;

// Trimmed and lowercased, or null when it is not the shape of an address.
export function cleanEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > MAX_EMAIL || /[\s\u0000-\u001f\u007f<>,;"]/.test(email)) return null;
  const at = email.lastIndexOf("@");
  if (at < 1 || at > MAX_LOCAL || email.indexOf("@") !== at) return null;
  const domain = email.slice(at + 1);
  if (!/^[a-z0-9\u00a1-\uffff-]+(?:\.[a-z0-9\u00a1-\uffff-]+)+$/.test(domain)) return null;
  return email;
}

function base64url(bytes) {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64url(text) {
  const plain = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(plain, (c) => c.charCodeAt(0));
}

// 32 random bytes per row, for its confirm and leave links.
export const newToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const seeOther = (lang, page) =>
  new Response(null, { status: 303, headers: { location: `/${lang}/waitlist/${page}/`, "cache-control": "no-store" } });

// For a link whose row is gone: the reader's language, else English.
const guessLang = (request) => (/^\s*ar\b/i.test(request.headers.get("accept-language") ?? "") ? "ar" : DEFAULT_LANG);

async function join(request, env, now) {
  if (request.method !== "POST") {
    return new Response("Method not allowed\n", { status: 405, headers: { ...TEXT, allow: "POST" } });
  }
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("application/x-www-form-urlencoded")) {
    return new Response("Bad request\n", { status: 400, headers: TEXT });
  }
  // Read no further than MAX_BODY, with or without a Content-Length (limit.js).
  const bytes = await readCapped(request, MAX_BODY);
  if (bytes === null) return new Response("Bad request\n", { status: 400, headers: TEXT });
  const form = new URLSearchParams(new TextDecoder().decode(bytes));
  const lang = LANGS.includes(form.get("lang")) ? form.get("lang") : DEFAULT_LANG;
  // A person never sees the honeypot; whatever fills it gets the thank-you
  // page and nothing is kept.
  if (form.get("website")) return seeOther(lang, "joined");
  const email = cleanEmail(form.get("email"));
  const picked = form.getAll("feature");
  const features = FEATURES.filter((f) => picked.includes(f));
  if (!email || !features.length || picked.some((f) => !FEATURES.includes(f))) return seeOther(lang, "retry");
  // Only a sign-up that would be kept counts, so a mistyped address does not
  // use up the hour.
  if (!allowed(senderBucket(request), now.getTime())) return seeOther(lang, "retry");
  const at = now.toISOString();
  const again = new Date(now.getTime() - CONFIRM_AGAIN_MS).toISOString();
  // One batch is one transaction: every feature's row is kept, or none is.
  try {
    const claimed = await env.CRASHES.prepare(CLAIM_JOIN).bind(at.slice(0, 10)).run();
    if (!claimed?.meta?.changes) return seeOther(lang, "retry");
    await env.CRASHES.batch(
      features.map((feature) => env.CRASHES.prepare(INSERT).bind(email, feature, lang, newToken(), at, again)),
    );
  } catch (error) {
    console.error(`waitlist: join not stored: ${error?.name ?? "Error"}`);
    return seeOther(lang, "retry");
  }
  return seeOther(lang, "joined");
}

const rowOf = (env, token) => env.CRASHES.prepare("SELECT email, lang, state FROM waitlist_entries WHERE token = ?1").bind(token).first();

async function confirm(request, env) {
  if (request.method !== "GET" && request.method !== "POST") {
    return new Response("Method not allowed\n", { status: 405, headers: { ...TEXT, allow: "GET, POST" } });
  }
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const row = TOKEN.test(token) ? await rowOf(env, token) : null;
  if (!row) return seeOther(guessLang(request), "expired");
  if (request.method === "GET") {
    // The link only shows the page; the button posts (SAD-9). As with leaving,
    // opening the link any number of times confirms no one.
    return tokenPage(env, request, row.lang, "confirm", token);
  }
  await env.CRASHES.prepare("UPDATE waitlist_entries SET state = 'confirmed' WHERE token = ?1 AND state = 'unconfirmed'").bind(token).run();
  return seeOther(row.lang, "confirmed");
}

// In the static leave and confirm pages' forms (site/lib/pages.mjs
// waitlistLeavePage, waitlistConfirmPage); the Worker puts the row's token in
// its place.
export const TOKEN_SLOT = "__WAITLIST_TOKEN__";
// The site's _headers rules cover only responses served straight from the
// assets, so the Worker sets them on the page it returns. The token is in the
// page, so no cache keeps it and no link sends it on.
const TOKEN_PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex",
  "cache-control": "no-store",
};

/**
 * One of the site's token pages, with the row's token in place of TOKEN_SLOT.
 * TOKEN allows only [A-Za-z0-9_-], so it is safe inside the form's attribute.
 *
 * @param {object} env
 * @param {Request} request
 * @param {string} lang
 * @param {"confirm"|"leave"} page
 * @param {string} token
 * @returns {Promise<Response>}
 */
async function tokenPage(env, request, lang, page, token) {
  const asset = await env.ASSETS.fetch(new Request(new URL(`/${lang}/waitlist/${page}/`, request.url)));
  if (!asset.ok) return new Response("Not found\n", { status: 404, headers: TEXT });
  return new Response((await asset.text()).replaceAll(TOKEN_SLOT, token), { headers: TOKEN_PAGE_HEADERS });
}

async function leave(request, env) {
  if (request.method !== "GET" && request.method !== "POST") {
    return new Response("Method not allowed\n", { status: 405, headers: { ...TEXT, allow: "GET, POST" } });
  }
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const row = TOKEN.test(token) ? await rowOf(env, token) : null;
  if (request.method === "GET") {
    // A link used after leaving says the same: the address is not on the list.
    if (!row) return seeOther(guessLang(request), "left");
    return tokenPage(env, request, row.lang, "leave", token);
  }
  // Every feature's row for the address goes, not only this one's.
  if (row) await env.CRASHES.prepare("DELETE FROM waitlist_entries WHERE email = ?1").bind(row.email).run();
  // The one-click body is a few bytes; a larger one is not it.
  const bytes = await readCapped(request, MAX_BODY).catch(() => null);
  const body = bytes ? new TextDecoder().decode(bytes) : "";
  if (new URLSearchParams(body).get("List-Unsubscribe") === "One-Click") {
    return new Response("You have left the list.\n", { headers: TEXT });
  }
  return seeOther(row?.lang ?? guessLang(request), "left");
}

// --- Wasl's signed requests ------------------------------------------------
//
// Header x-saqr-waitlist: <unix seconds>.<signature>, the signature Ed25519,
// base64url without padding, over
//   "<METHOD> <path and query> <unix seconds> <sha256 hex of the body>"
// (the body is empty for a GET). The key is Wasl's public key, 32 raw bytes in
// base64url, at WASL_KEY_URL, kept for an hour. A request more than 5 minutes
// from now, or one already seen, is refused; seen signatures are kept in D1
// (waitlist_seen), so a replay to another isolate is refused too. Ed25519
// signs the same message the same way, so Wasl adds a random query parameter
// `n` to every request (ignored here): two alike in one second then differ.

export const WASL_KEY_URL = "https://wasl.saqrcorp.tech/.well-known/saqr-waitlist-key";
export const SIGNATURE_HEADER = "x-saqr-waitlist";
export const SKEW_SECONDS = 300;
const KEY_TTL = HOUR;
const MAX_API_BODY = 65_536;
const SIGNED = /^(\d{1,12})\.([A-Za-z0-9_-]{86})$/;
let keyCache = null;

export function forgetKey() {
  keyCache = null;
}

// Wasl runs on the same Cloudflare account, where a fetch from one Worker to
// another's workers.dev address is refused (error 1042). Wasl reaches this
// Worker through its own SADIM binding, and a call back to Wasl inside that
// request does not arrive, so the key is pinned in WASL_WAITLIST_KEY
// (wrangler.toml; it is public). Without it the key comes through the WASL
// service binding, or a public fetch.
async function waslKey(nowMs, env) {
  if (keyCache && keyCache.until > nowMs) return keyCache.key;
  try {
    if (env?.WASL_WAITLIST_KEY) {
      const raw = fromBase64url(String(env.WASL_WAITLIST_KEY).trim());
      if (raw.length !== 32) throw new Error("WASL_WAITLIST_KEY is not a 32-byte key");
      const key = await crypto.subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
      keyCache = { key, until: nowMs + KEY_TTL };
      return key;
    }
    const get = env?.WASL ? (url, init) => env.WASL.fetch(url, init) : fetch;
    const res = await get(WASL_KEY_URL, { redirect: "error", signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = fromBase64url((await res.text()).trim());
    if (raw.length !== 32) throw new Error("not a 32-byte key");
    const key = await crypto.subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
    keyCache = { key, until: nowMs + KEY_TTL };
    return key;
  } catch (error) {
    console.error(`waitlist: Wasl's key not read: ${error?.message ?? "Error"}`);
    // The last key read stays good until a new one can be read.
    return keyCache?.key ?? null;
  }
}

async function sha256hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The request's body when Wasl signed it, a Response to send back otherwise.
async function verifySigned(request, env, now) {
  const match = SIGNED.exec(request.headers.get(SIGNATURE_HEADER) ?? "");
  if (!match) return notFound();
  const seconds = Number(match[1]);
  if (Math.abs(now.getTime() / 1000 - seconds) > SKEW_SECONDS) return notFound();
  const bytes = await readCapped(request, MAX_API_BODY);
  if (bytes === null) return notFound();
  const body = new TextDecoder().decode(bytes);
  const key = await waslKey(now.getTime(), env);
  if (!key) return new Response("Key unavailable\n", { status: 503, headers: TEXT });
  const url = new URL(request.url);
  const message = `${request.method} ${url.pathname}${url.search} ${seconds} ${await sha256hex(body)}`;
  let good = false;
  try {
    good = await crypto.subtle.verify({ name: "Ed25519" }, key, fromBase64url(match[2]), new TextEncoder().encode(message));
  } catch {
    good = false;
  }
  if (!good) return notFound();
  const seen = await env.CRASHES.prepare("INSERT OR IGNORE INTO waitlist_seen (signature, seen_at) VALUES (?1, ?2)")
    .bind(match[2], seconds)
    .run();
  if (seen.meta.changes !== 1) return notFound();
  return { body };
}

export const PENDING_DEFAULT = 50;
export const PENDING_MAX = 200;
export const SENT_MAX = 500;

const openFeatures = () => LIST.features.filter((f) => f.open).map((f) => f.id);
const featureOf = (id) => LIST.features.find((f) => f.id === id);

const PENDING = `SELECT 'confirm' AS kind, id, email, feature, lang, token, created_at FROM waitlist_entries
WHERE state = 'unconfirmed' AND confirm_mailed_at IS NULL
UNION ALL
SELECT 'open' AS kind, id, email, feature, lang, token, created_at FROM waitlist_entries
WHERE state = 'confirmed' AND feature IN (SELECT value FROM json_each(?1))
ORDER BY created_at, id
LIMIT ?2`;

async function pending(request, env) {
  const url = new URL(request.url);
  const asked = Number.parseInt(url.searchParams.get("limit") ?? "", 10);
  const limit = Number.isInteger(asked) && asked > 0 ? Math.min(asked, PENDING_MAX) : PENDING_DEFAULT;
  const { results } = await env.CRASHES.prepare(PENDING).bind(JSON.stringify(openFeatures()), limit).all();
  const jobs = results.map((row) => {
    const feature = featureOf(row.feature);
    const lang = LANGS.includes(row.lang) ? row.lang : DEFAULT_LANG;
    return {
      id: `${row.kind}:${row.id}`,
      kind: row.kind,
      email: row.email,
      lang,
      feature: row.feature,
      featureName: feature?.name[lang] ?? row.feature,
      featureLink: feature?.link ?? `${url.origin}/`,
      confirmUrl: `${url.origin}/waitlist/confirm?t=${row.token}`,
      leaveUrl: `${url.origin}/waitlist/leave?t=${row.token}`,
    };
  });
  return json({ app: APP, jobs });
}

const MARK = {
  confirm: "UPDATE waitlist_entries SET confirm_mailed_at = ?2 WHERE id = ?1 AND state = 'unconfirmed' AND confirm_mailed_at IS NULL",
  open: "UPDATE waitlist_entries SET state = 'notified', notified_at = ?2 WHERE id = ?1 AND state = 'confirmed'",
};

async function sent(env, body, now) {
  let ids;
  try {
    ids = JSON.parse(body).ids;
  } catch {
    ids = null;
  }
  if (!Array.isArray(ids) || ids.length > SENT_MAX) return json({ error: `ids: up to ${SENT_MAX} job ids` }, 400);
  const at = now.toISOString();
  const statements = [];
  for (const id of ids) {
    const match = /^(confirm|open):(\d{1,15})$/.exec(typeof id === "string" ? id : "");
    if (!match) return json({ error: `not a job id: ${String(id).slice(0, 40)}` }, 400);
    statements.push(env.CRASHES.prepare(MARK[match[1]]).bind(Number(match[2]), at));
  }
  const results = statements.length ? await env.CRASHES.batch(statements) : [];
  return json({ updated: results.reduce((n, r) => n + (r.meta?.changes ?? 0), 0) });
}

export const STATES = ["unconfirmed", "confirmed", "notified"];

async function entries(env) {
  const { results } = await env.CRASHES.prepare(
    "SELECT email, feature, state, created_at, confirm_mailed_at, notified_at FROM waitlist_entries ORDER BY created_at, id",
  ).all();
  const counts = Object.fromEntries(
    FEATURES.map((f) => [f, Object.fromEntries(STATES.map((s) => [s, results.filter((r) => r.feature === f && r.state === s).length]))]),
  );
  return json({ app: APP, features: LIST.features, counts, rows: results });
}

async function api(request, env, now) {
  const path = new URL(request.url).pathname;
  const route = {
    "GET /waitlist/api/pending": 1,
    "POST /waitlist/api/sent": 1,
    "GET /waitlist/api/entries": 1,
    "GET /waitlist/api/revenue": 1,
  }[`${request.method} ${path}`];
  if (!route) return notFound();
  const signed = await verifySigned(request, env, now);
  if (signed instanceof Response) return signed;
  if (path === "/waitlist/api/pending") return pending(request, env);
  if (path === "/waitlist/api/sent") return sent(env, signed.body, now);
  if (path === "/waitlist/api/revenue") return json(REVENUE);
  return entries(env);
}

// What Sadim could earn, in the shape every app answers Wasl with
// (SaqrCorp/Wasl packages/core/src/revenue.ts). The sponsored new-tab shortcut
// is off: its switch, the pref browser.sadim.sponsored.listURL
// (settings/prefs.js), is empty, so no list is fetched, none is signed and
// none shows (sponsored/SadimSponsoredRules.mjs); worker/test/waitlist.test.js
// checks the pref is still empty. Sync and the VPN are planned, unpriced (the
// waitlist's features). No API plans or keys.
const SPONSORED_SWITCH = "browser.sadim.sponsored.listURL";
export const REVENUE = Object.freeze({
  streams: [
    { id: "sponsored-shortcut", state: "off", switchName: SPONSORED_SWITCH, priced: false },
    { id: "sync", state: "planned", switchName: null, priced: false },
    { id: "vpn", state: "planned", switchName: null, priced: false },
  ],
  sponsored: { on: false, switchName: SPONSORED_SWITCH, live: 0, signed: false },
  plans: [],
  keys: [],
});

// The daily Cron Trigger: rows unconfirmed 7 days after their confirm email,
// notified rows past 12 months, and seen signatures past the time window.
export async function prune(env, now = new Date()) {
  const mailed = new Date(now.getTime() - UNCONFIRMED_DAYS * DAY).toISOString();
  const kept = new Date(now);
  kept.setUTCMonth(kept.getUTCMonth() - KEEP_NOTIFIED_MONTHS);
  const seen = Math.floor(now.getTime() / 1000) - 2 * SKEW_SECONDS;
  const [a, b, c] = await env.CRASHES.batch([
    // Counted from the confirm email: a row Wasl has not mailed yet stays.
    env.CRASHES.prepare("DELETE FROM waitlist_entries WHERE state = 'unconfirmed' AND confirm_mailed_at < ?1").bind(mailed),
    env.CRASHES.prepare("DELETE FROM waitlist_entries WHERE state = 'notified' AND notified_at < ?1").bind(kept.toISOString()),
    env.CRASHES.prepare("DELETE FROM waitlist_seen WHERE seen_at < ?1").bind(seen),
  ]);
  const counts = { unconfirmed: a.meta.changes, notified: b.meta.changes, seen: c.meta.changes };
  console.log(`waitlist: pruned ${JSON.stringify(counts)}`);
  return counts;
}

// null when the path is not the waitlist's, so the site answers it.
export function waitlist(request, env, now = new Date()) {
  const path = new URL(request.url).pathname;
  if (path === "/waitlist/join") return join(request, env, now);
  if (path === "/waitlist/confirm") return confirm(request, env);
  if (path === "/waitlist/leave") return leave(request, env);
  if (path.startsWith("/waitlist/api/")) return api(request, env, now);
  return null;
}
