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
// For the owner, one page:
//   GET /waitlist/count?t=   counts only, no addresses: how many registered,
//                            per list, per language, per day, and the channel
//                            each kept sign-up arrived from. A Worker secret
//                            (WAITLIST_COUNT_TOKEN) in the query, compared in
//                            constant time; unset, the route is a 404. Nothing
//                            on the page is stored, and nothing there leaves
//                            the browser: no script, no picture, no font.
//
// One row per address and feature (schema.sql waitlist_entries). Joining
// again keeps the first row and gets the same page, so the answer never says
// whether an address was already on the list. No IP address, user agent or
// anything else is stored. The daily Cron Trigger (prune) deletes a row
// still unconfirmed 7 days after its confirm email (never one whose confirm
// email has not gone out) and a notified row 12 months after its email. A row
// still unconfirmed whose confirm email went out over ten minutes ago gets one
// more when the address joins again, so a lost or filtered email can be asked
// for; the ask is remembered in waitlist_again, because a job id alone would
// look to Wasl like the email already sent.
//
// A sign-up's channel is counted, never stored on the row (schema.sql
// waitlist_sources): the link's ?from= tag is one of SOURCES, or site.

import LIST from "../../waitlist/features.json" with { type: "json" };
import { readCapped, senderBucket } from "./limit.js";

export const APP = LIST.app;
// The launch list is the browser itself: one row in features.json beside the
// paid features, so the same confirm, leave and notify-on-open path sends the
// launch email when its `open` turns true. LISTS is every list this Worker
// keeps; FEATURES stays the paid ones the site's waitlist page offers.
export const LISTS = [LIST.launch, ...LIST.features];
export const FEATURES = LIST.features.map((f) => f.id);
// The Arc campaign's own list: the reader who came from Arc can say, in the
// same form, that they want their Arc data brought across. It is not in
// features.json, so it never reaches the static page, and waitlist_entries
// takes any feature id, so recording it needs no migration (owner via main,
// 2026-12-21: the option lands only if nothing has to be migrated).
export const ARC_FEATURE = "arcimport";
const ARC_FEATURE_NAME = { en: "The import from Arc", ar: "الاستيراد من Arc" };
const ALL = [...LISTS.map((f) => f.id), ARC_FEATURE];
// The lists the owner's count reports: the ones in features.json, and the Arc
// import, which is a list a reader can join even though no page offers it.
const COUNTED = [...LISTS, { id: ARC_FEATURE, name: ARC_FEATURE_NAME }];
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
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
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
// A second confirm email for the same row only after ten minutes: short
// enough that a lost or filtered email can be asked for again, long enough
// that a double click sends one email and not two, so the form still cannot be
// used to fill someone's inbox.
const CONFIRM_AGAIN_MS = 10 * MINUTE;

// The channels a link can name with ?from= (site/lib/pages.mjs bakes a tag into
// the pages it builds; a post elsewhere carries its own). Anything else counts
// as site, so a made-up tag can neither flood the table nor split a count.
export const SOURCES = [
  "site",
  "download",
  "campus",
  "facebook",
  "telegram",
  "whatsapp",
  "x",
  "youtube",
  "reddit",
  "hackernews",
  "producthunt",
  "lobsters",
  "mastodon",
  "newsletter",
  "creator",
  "github",
  "friend",
  // The campaign link for people arriving from a browser that is closing
  // (owner, 2026-12-21: ن7). It is also the only tag that puts the page's
  // section for those readers in the HTML.
  "arc-users",
];
export const DEFAULT_SOURCE = "site";
// A count a day and a channel (schema.sql waitlist_sources).
const COUNT_SOURCE = `INSERT INTO waitlist_sources (day, source, joins) VALUES (?1, ?2, 1)
ON CONFLICT (day, source) DO UPDATE SET joins = joins + 1`;

/** The link's channel tag, or site. */
export function tagOf(request) {
  const params = new URL(request.url).searchParams;
  // The campaign link the owner distributes names the channel `source`; the
  // pages the site builds use `from`. Both mean the same thing here.
  const asked = (params.get("source") ?? params.get("from") ?? "").trim().toLowerCase();
  return SOURCES.includes(asked) ? asked : DEFAULT_SOURCE;
}

async function countSource(env, day, source) {
  try {
    await env.CRASHES.prepare(COUNT_SOURCE).bind(day, source).run();
  } catch (error) {
    // The sign-up is kept either way; a lost count is not a lost address.
    console.error(`waitlist: channel not counted: ${error?.name ?? "Error"}`);
  }
}

const TEXT = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
const notFound = () => new Response("Not found\n", { status: 404, headers: TEXT });
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// Joining again changes nothing, except that a row still unconfirmed whose
// confirm email went out over ten minutes ago gets one more.
const INSERT = `INSERT INTO waitlist_entries (email, feature, lang, state, token, created_at)
VALUES (?1, ?2, ?3, 'unconfirmed', ?4, ?5)
ON CONFLICT (email, feature) DO UPDATE SET confirm_mailed_at = NULL
WHERE state = 'unconfirmed' AND confirm_mailed_at IS NOT NULL AND confirm_mailed_at < ?6`;

// A second ask is a job Wasl has not sent, and Wasl remembers what it sent by
// the job id and the time the row became due (Wasl packages/core waitlists.ts,
// WaitlistJobSchema dueAt). Clearing confirm_mailed_at alone leaves the job
// looking like the one already sent, so the row and the time of this ask are
// written here and the job carries it. A row that existed before this ask is
// one whose created_at is older than the window; a row inserted just now is
// not, so a first sign-up records nothing and its due time stays created_at.
const AGAIN = `INSERT INTO waitlist_again (id, at)
SELECT id, ?3 FROM waitlist_entries
WHERE email = ?1 AND feature = ?2 AND confirm_mailed_at IS NULL AND created_at < ?4
ON CONFLICT (id) DO UPDATE SET at = excluded.at`;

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
  const features = ALL.filter((f) => picked.includes(f));
  if (!email || !features.length || picked.some((f) => !ALL.includes(f))) return seeOther(lang, "retry");
  // Only a sign-up that would be kept counts, so a mistyped address does not
  // use up the hour.
  if (!allowed(senderBucket(request), now.getTime())) return seeOther(lang, "retry");
  const at = now.toISOString();
  const again = new Date(now.getTime() - CONFIRM_AGAIN_MS).toISOString();
  const source = tagOf(request);
  // One batch is one transaction: every feature's row is kept, or none is.
  try {
    const claimed = await env.CRASHES.prepare(CLAIM_JOIN).bind(at.slice(0, 10)).run();
    if (!claimed?.meta?.changes) return seeOther(lang, "retry");
    const kept = await env.CRASHES.batch([
      ...features.map((feature) => env.CRASHES.prepare(INSERT).bind(email, feature, lang, newToken(), at, again)),
      ...features.map((feature) => env.CRASHES.prepare(AGAIN).bind(email, feature, at, again)),
    ]);
    // The channel is counted only when a row was kept, so joining again for a
    // feature already on the list adds nothing to it. The rows come first in
    // the batch, so only they are read here.
    if (kept.slice(0, features.length).some((r) => r?.meta?.changes)) await countSource(env, at.slice(0, 10), source);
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
  if (row) {
    await env.CRASHES.batch([
      env.CRASHES.prepare("DELETE FROM waitlist_entries WHERE email = ?1").bind(row.email),
      env.CRASHES.prepare("DELETE FROM waitlist_again WHERE id NOT IN (SELECT id FROM waitlist_entries)"),
    ]);
  }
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

const openFeatures = () => LISTS.filter((f) => f.open).map((f) => f.id);
const featureOf = (id) =>
  id === ARC_FEATURE
    ? { id: ARC_FEATURE, name: ARC_FEATURE_NAME, link: "https://sadim.saqrcorp.tech/" }
    : LISTS.find((f) => f.id === id);

// due_at is when the row last became due a confirm email: its join, or the
// second ask recorded in waitlist_again. Wasl sends a job again when that time
// changes, so the job carries it.
const PENDING = `SELECT 'confirm' AS kind, e.id, e.email, e.feature, e.lang, e.token, e.created_at,
  COALESCE(g.at, e.created_at) AS due_at
FROM waitlist_entries e LEFT JOIN waitlist_again g ON g.id = e.id
WHERE e.state = 'unconfirmed' AND e.confirm_mailed_at IS NULL
UNION ALL
SELECT 'open' AS kind, e.id, e.email, e.feature, e.lang, e.token, e.created_at, e.created_at
FROM waitlist_entries e
WHERE e.state = 'confirmed' AND e.feature IN (SELECT value FROM json_each(?1))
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
      dueAt: row.due_at,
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
    ALL.map((f) => [f, Object.fromEntries(STATES.map((s) => [s, results.filter((r) => r.feature === f && r.state === s).length]))]),
  );
  return json({ app: APP, features: LISTS, counts, rows: results });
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
    env.CRASHES.prepare("DELETE FROM waitlist_again WHERE id NOT IN (SELECT id FROM waitlist_entries)"),
  ]);
  const counts = { unconfirmed: a.meta.changes, notified: b.meta.changes, seen: c.meta.changes };
  console.log(`waitlist: pruned ${JSON.stringify(counts)}`);
  return counts;
}

// --- The count page ---------------------------------------------------------
//
// GET /waitlist/count, and /<lang>/waitlist/count/: how many registered, and
// nothing about who. Counts only, so the page can be public: no address, no
// channel, no per-day detail. A Worker secret (WAITLIST_COUNT_TOKEN) in ?t=
// adds the owner's detail on the same page: the per-day rows, the language
// split and the channel each kept sign-up arrived from. The token is compared
// in constant time; with no secret set, ?t= is ignored and the public page is
// served. No script, no picture, no font: reading the page makes no other
// request, and nothing on it is stored.
//
// On 21 December this page was closed for a few hours, by a commit that read
// "owner via main, 2026-12-21: it is his to see, not the world's" and answered
// a stranger with the site's 404. He never said it. The attribution was an
// agent's, the page had been public by design since it was written, and it is
// public again. The token adds the owner's detail; it does not gate the page.
// Do not close it again on the strength of that comment: the only thing true
// in it is that the number is his, which is a reason for the detail to sit
// behind the token, not for the page to disappear.
//
// No word for the `open` flag appears here. It means "the thing this list
// waits for exists, so Wasl sends the one email", and every list takes
// sign-ups from the day its form posts its id, so a state column built from it
// read as "closed" beside a list that was open (2026-12-20). What a reader
// needs is how many have been told.
export const COUNT_TOKEN_MIN = 32;
const DAYS_SHOWN = 14;

const COUNT_PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex",
  "cache-control": "no-store",
};

// The public page is the same for everyone, so it may sit at the edge for a
// minute: the number stays close without every reader reaching the database.
const PUBLIC_COUNT_HEADERS = { ...COUNT_PAGE_HEADERS, "cache-control": "public, max-age=60" };

const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const count = (value) => Number(value ?? 0).toLocaleString("en-US");

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

async function countTokenOk(request, env) {
  const secret = env?.WAITLIST_COUNT_TOKEN;
  const given = new URL(request.url).searchParams.get("t") ?? "";
  if (typeof secret !== "string" || secret.length < COUNT_TOKEN_MIN || !given) return false;
  const [a, b] = await Promise.all([sha256(secret), sha256(given)]);
  let differ = 0;
  for (let i = 0; i < a.length; i++) differ |= a[i] ^ b[i];
  return differ === 0;
}

// One block per line: a name, then its numbers in words, so a phone shows the
// whole thing without a column running off the edge or a name breaking inside
// a word. From 640px the two sit on one line, the numbers on the right.
function lines(items) {
  if (!items.length) return "<p class=\"none\">Nothing yet.</p>";
  const rows = items.map(([name, detail]) => `<li><span class="k">${esc(name)}</span><span class="v">${esc(detail)}</span></li>`);
  return `<ul class="rows">\n${rows.join("\n")}\n</ul>`;
}

async function countPage(request, env, now) {
  if (request.method !== "GET") {
    return new Response("Method not allowed\n", { status: 405, headers: { ...TEXT, allow: "GET" } });
  }
  // A wrong token, a short secret or none at all is the public page: the
  // token adds the owner's detail, it does not decide whether the page exists.
  const owner = await countTokenOk(request, env);
  const all = (sql, ...args) => (args.length ? env.CRASHES.prepare(sql).bind(...args) : env.CRASHES.prepare(sql)).all();
  const [total, confirmed, states, byList] = await Promise.all([
    all("SELECT count(DISTINCT email) AS addresses FROM waitlist_entries"),
    all("SELECT count(DISTINCT email) AS addresses FROM waitlist_entries WHERE state = 'confirmed'"),
    all("SELECT state, count(*) AS rows FROM waitlist_entries GROUP BY state"),
    all("SELECT feature, state, count(*) AS rows FROM waitlist_entries GROUP BY feature, state"),
  ]);
  const rows = (result) => result?.results ?? [];
  const addresses = Number(rows(total)[0]?.addresses ?? 0);
  const ready = Number(rows(confirmed)[0]?.addresses ?? 0);
  const stateRows = Object.fromEntries(rows(states).map((r) => [r.state, Number(r.rows)]));

  // One row per list in features.json's order, with a state's count or 0.
  const listRows = COUNTED.map((list) => {
    const mine = rows(byList).filter((r) => r.feature === list.id);
    const of = (state) => count(mine.find((r) => r.state === state)?.rows ?? 0);
    const name = `${list.name.en} / ${list.name.ar}`;
    return [name, `${of("confirmed")} confirmed · ${of("unconfirmed")} unconfirmed · ${of("notified")} told it is open`];
  });

  const when = now.toISOString().slice(0, 16).replace("T", " ");
  let body = `<h1>Sadim waitlist</h1>
<p class="when">Counted ${esc(when)} UTC. Nothing on this page is an address.</p>
<p class="big">${count(addresses)} <span>addresses on the list</span></p>
<p class="sub">${count(ready)} confirmed, ${count(Math.max(addresses - ready, 0))} waiting for a confirm click.</p>
<h2>By list</h2>
${lines(listRows)}`;

  if (owner) {
    const since = new Date(now.getTime() - DAYS_SHOWN * DAY).toISOString();
    const [byLang, byDay, bySource] = await Promise.all([
      all("SELECT lang, count(DISTINCT email) AS addresses FROM waitlist_entries GROUP BY lang"),
      all(
        "SELECT substr(created_at, 1, 10) AS day, count(*) AS rows, count(DISTINCT email) AS addresses FROM waitlist_entries WHERE created_at >= ?1 GROUP BY day ORDER BY day DESC",
        since,
      ),
      all("SELECT day, source, joins FROM waitlist_sources WHERE day >= ?1 ORDER BY day DESC, joins DESC", since),
    ]);
    const plural = (n, one, many) => `${count(n)} ${n === 1 ? one : many}`;
    const dayRows = rows(byDay).map((r) => [r.day, `${plural(Number(r.addresses), "address", "addresses")} · ${plural(Number(r.rows), "row", "rows")}`]);
    const sourceRows = rows(bySource).map((r) => [r.source, `${r.day} · ${plural(Number(r.joins), "sign-up kept", "sign-ups kept")}`]);
    const langRows = rows(byLang).map((r) => [r.lang, plural(Number(r.addresses), "address", "addresses")]);
    body += `
<p class="sub">Rows: ${count(stateRows.confirmed ?? 0)} confirmed, ${count(stateRows.unconfirmed ?? 0)} unconfirmed, ${count(stateRows.notified ?? 0)} already emailed.</p>
<h2>By language</h2>
${lines(langRows)}
<h2>Sign-ups a day, last ${DAYS_SHOWN} days</h2>
${lines(dayRows)}
<h2>The channel a kept sign-up came from</h2>
<p class="sub">The tag in the link the reader arrived on. Counted a day; a person's row never records it.</p>
${lines(sourceRows)}`;
  }

  body += `\n<p class="foot">A row is one address and one list, so an address on two lists is two rows. Joining again adds nothing.</p>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sadim waitlist</title>
<style>
body{margin:2rem auto;max-width:46rem;padding:0 1rem;font:16px/1.5 system-ui,sans-serif;color:#1b1b1f;background:#fff}
h1{font-size:1.4rem;margin:0 0 .25rem}h2{font-size:1rem;margin:2rem 0 .5rem}
.when,.sub,.foot{color:#555;margin:.25rem 0}
.big{font-size:2.5rem;font-weight:600;margin:1.5rem 0 .25rem}
.big span{font-size:1rem;font-weight:400;color:#555}
.rows{list-style:none;margin:0;padding:0}
.rows li{padding:.5rem 0;border-bottom:1px solid #e3e3e8}
.rows .k{display:block;font-weight:600;overflow-wrap:anywhere}
.rows .v{display:block;color:#555;font-variant-numeric:tabular-nums}
.none{color:#555}
@media (min-width:640px){.rows li{display:flex;align-items:baseline;justify-content:space-between;gap:1.5rem}
.rows .k{display:inline}.rows .v{display:inline;text-align:right;white-space:nowrap}}
@media (prefers-color-scheme:dark){body{color:#eee;background:#16161a}.rows li{border-bottom-color:#2c2c33}.when,.sub,.foot,.big span,.rows .v,.none{color:#a5a5b0}}
</style>
</head>
<body>
${body}
</body>
</html>
`;
  return new Response(html, { headers: owner ? COUNT_PAGE_HEADERS : PUBLIC_COUNT_HEADERS });
}

// A page whose link names a channel: the form it holds posts to the join with
// that tag, so the count knows where the reader came from and the row does not.
// Built pages carry no tag, so this adds one only when ?from= is a known tag.
export const TAGGED_PAGES = /^\/(ar|en)\/(waitlist|download)\/$/;
const JOIN_ACTION = /action="\/waitlist\/join(\?[^"]*)?"/g;

export async function tagged(request, response, env = {}) {
  if (request.method !== "GET" || !TAGGED_PAGES.test(new URL(request.url).pathname)) return response;
  const tag = tagOf(request);
  if (tag === DEFAULT_SOURCE) return response;
  if (!(response.headers.get("content-type") ?? "").startsWith("text/html")) return response;
  let html = (await response.text()).replace(JOIN_ACTION, `action="/waitlist/join?from=${tag}"`);
  if (tag === ARC_SOURCE && ARC_LINK.test(new URL(request.url).pathname)) {
    html = withArc(html, request);
  }
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-store");
  return new Response(html, { status: response.status, headers });
}

// The channel whose link also carries the section for readers arriving from a
// browser that is closing (owner, 2026-12-21: ن7). The words live here because
// there is no page of their own: the section exists only on this link.
export const ARC_SOURCE = "arc-users";
const ARC_LINK = /^\/(ar|en)\/waitlist\/$/;
// Above the form, not below it (owner, 2026-12-21): a reader who came from
// that campaign link meets the section before the ask.
const ARC_BEFORE = '<div class="wrap-wide dl-soon" id="join">';

const ARC = {
  en: {
    heading: "Coming from Arc?",
    line: "We are sorry and sad to hear that Arc is closing. The import from Arc is built: spaces, pinned tabs, bookmarks, passwords and history.",
    save: "Arc's own notice says it stops working on macOS and Windows on 22 December 2026, and that you can save your Spaces and tabs as a list of links before then. Do that now: the import cannot bring back what Arc deletes.",
    state: "The import arrives with the first release. We have not run it against a real Arc export yet, and we will before then.",
  },
  ar: {
    heading: "قادم من Arc؟",
    line: "نأسف ونحزن لسماع خبر إغلاق متصفح Arc. والاستيراد من Arc مبني في سديم: المساحات، والتبويبات المثبتة، والمفضلة، وكلمات المرور، والسجل.",
    save: "تقول نشرة Arc نفسها إنه يتوقف على macOS وويندوز في ٢٢ ديسمبر ٢٠٢٦، وإنه يمكنك حفظ مساحاتك وتبويباتك في قائمة روابط قبل ذلك. افعلها الآن: الاستيراد لا يعيد ما حذفه Arc.",
    state: "يصل الاستيراد مع الإصدار الأول. لم نجرّبه بعد على تصدير حقيقي من Arc، وسنجرّبه قبل ذلك.",
  },
};

const escapeHtml = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The waitlist page has one h1 already, so the section's heading is an h2 here.
function arcSection(lang) {
  const a = ARC[lang] ?? ARC.en;
  return `<section class="a-arc">
<div class="wrap-wide">
<h2 id="arc-title">${escapeHtml(a.heading)}</h2>
<p>${escapeHtml(a.line)}</p>
<p>${escapeHtml(a.save)}</p>
<p class="a-arc-state">${escapeHtml(a.state)}</p>
</div>
</section>
`;
}

function withArc(html, request) {
  const at = html.indexOf(ARC_BEFORE);
  // Nowhere to put it: the generic page is still a page.
  if (at < 0) return html;
  const lang = new URL(request.url).pathname.startsWith("/ar/") ? "ar" : "en";
  const withSection = html.slice(0, at) + arcSection(lang) + html.slice(at);
  return withArcOption(withSection, lang);
}

// The option itself, inside the form: a reader who came from Arc ticks it and
// their row carries the import beside the launch list. Checked, because the
// link they arrived on is the reason they are here; unticking it is one click.
// The Arabic is فصحى, as the rest of the page is (owner via main, 2026-12-21).
const ARC_OPTION = {
  en: "Bring my Arc data across when Sadim opens",
  ar: "انقل بياناتي من Arc عند إصدار سديم",
};

function withArcOption(html, lang) {
  const submit = html.indexOf('<button class="button-big" type="submit">');
  if (submit < 0) return html;
  const box = `<label class="wl-check"><input type="checkbox" name="feature" value="${ARC_FEATURE}" checked> <span>${escapeHtml(ARC_OPTION[lang] ?? ARC_OPTION.en)}</span></label>
`;
  return html.slice(0, submit) + box + html.slice(submit);
}

// null when the path is not the waitlist's, so the site answers it.
export function waitlist(request, env, now = new Date()) {
  const path = new URL(request.url).pathname;
  if (path === "/waitlist/join") return join(request, env, now);
  if (path === "/waitlist/confirm") return confirm(request, env);
  if (path === "/waitlist/leave") return leave(request, env);
  if (path === "/waitlist/count" || /^\/(en|ar)\/waitlist\/count\/?$/.test(path)) {
    return countPage(request, env, now);
  }
  if (path.startsWith("/waitlist/api/")) return api(request, env, now);
  return null;
}
