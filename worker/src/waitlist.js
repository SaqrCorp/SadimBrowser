// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The waitlist for Sadim's planned paid features (site /<lang>/waitlist/,
// docs/PRIVACY.md). Nothing is on sale and no price is set.
//
//   POST /waitlist/join   the page's form: email, one or more `feature`,
//                         `lang` from the page, and the `website` honeypot.
//                         Always 303 to a static page: /<lang>/waitlist/joined/
//                         or, for a bad address, no feature, too many tries
//                         or a failed write, /<lang>/waitlist/retry/. The form
//                         works without
//                         script.
//   GET /waitlist/list    the rows for the owner, behind WAITLIST_READ_TOKEN
//                         (a Worker secret). JSON, or CSV with ?format=csv.
//                         404 without the token, and while it is unset.
//
// One row per address and feature: the address, the feature, the page's
// language and the day it joined (schema.sql). Joining again keeps the first
// day and gets the same page, so the answer never says whether an address
// was already on the list. No IP address, user agent or anything else is
// stored.

// The features on the page (site/lib/copy.mjs waitlistFeatures; a site test
// checks the two lists match).
export const FEATURES = ["sync", "vpn"];
export const LANGS = ["ar", "en"];
const DEFAULT_LANG = "en";
// RFC 5321's limits: 254 characters for the address, 64 before the @.
export const MAX_EMAIL = 254;
const MAX_LOCAL = 64;
// The form's body is a few hundred bytes; anything far larger is not it.
export const MAX_BODY = 4096;

// About 5 tries an hour from one connection, counted in this Worker
// isolate's memory and never written anywhere. Workers' Rate Limiting
// binding counts over 10 or 60 seconds only, so it cannot hold an hour.
// Cloudflare runs several isolates and replaces them, so a sender spread
// over many of them gets more; UNIQUE(email, feature) keeps a repeat from
// adding rows either way.
export const JOINS_PER_HOUR = 5;
const HOUR = 60 * 60 * 1000;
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

const TEXT = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
const INSERT = "INSERT OR IGNORE INTO waitlist (email, feature, locale, joined_at) VALUES (?1, ?2, ?3, ?4)";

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

const seeOther = (lang, page) =>
  new Response(null, { status: 303, headers: { location: `/${lang}/waitlist/${page}/`, "cache-control": "no-store" } });

async function join(request, env, now) {
  if (request.method !== "POST") {
    return new Response("Method not allowed\n", { status: 405, headers: { ...TEXT, allow: "POST" } });
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  const type = request.headers.get("content-type") ?? "";
  if (length > MAX_BODY || !type.startsWith("application/x-www-form-urlencoded")) {
    return new Response("Bad request\n", { status: 400, headers: TEXT });
  }
  const body = await request.text();
  if (body.length > MAX_BODY) return new Response("Bad request\n", { status: 400, headers: TEXT });
  const form = new URLSearchParams(body);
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
  if (!allowed(request.headers.get("cf-connecting-ip") ?? "", now.getTime())) return seeOther(lang, "retry");
  const day = now.toISOString().slice(0, 10);
  // One batch is one transaction: every feature's row is kept, or none is.
  // INSERT OR IGNORE makes trying again safe.
  try {
    await env.CRASHES.batch(features.map((feature) => env.CRASHES.prepare(INSERT).bind(email, feature, lang, day)));
  } catch (error) {
    console.error(`waitlist: join not stored: ${error?.name ?? "Error"}`);
    return seeOther(lang, "retry");
  }
  return seeOther(lang, "joined");
}

// The same check as crash.js: every character compared, whatever differs.
function sameToken(given, expected) {
  if (!expected || typeof given !== "string" || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// A spreadsheet runs a cell that starts with = + - or @; a quote keeps it text.
function csvCell(value) {
  const text = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const COLUMNS = ["email", "feature", "locale", "joined_at", "invited_at"];

async function list(request, env) {
  const auth = request.headers.get("authorization") ?? "";
  if (request.method !== "GET" || !auth.startsWith("Bearer ") || !sameToken(auth.slice(7), env.WAITLIST_READ_TOKEN)) {
    return new Response("Not found\n", { status: 404, headers: TEXT });
  }
  const url = new URL(request.url);
  const feature = url.searchParams.get("feature");
  if (feature !== null && !FEATURES.includes(feature)) return new Response(`feature=${FEATURES.join("|")}\n`, { status: 400, headers: TEXT });
  const { results } = await env.CRASHES.prepare(
    `SELECT ${COLUMNS.join(", ")} FROM waitlist WHERE ?1 IS NULL OR feature = ?1 ORDER BY joined_at, email, feature`,
  )
    .bind(feature)
    .all();
  if (url.searchParams.get("format") === "csv") {
    const lines = [COLUMNS.join(","), ...results.map((r) => COLUMNS.map((c) => csvCell(r[c])).join(","))];
    return new Response(`${lines.join("\r\n")}\r\n`, {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="sadim-waitlist.csv"', "cache-control": "no-store" },
    });
  }
  const counts = Object.fromEntries(FEATURES.map((f) => [f, results.filter((r) => r.feature === f).length]));
  return new Response(JSON.stringify({ counts, rows: results }), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

// null when the path is not the waitlist's, so the site answers it.
export function waitlist(request, env, now = new Date()) {
  const path = new URL(request.url).pathname;
  if (path === "/waitlist/join") return join(request, env, now);
  if (path === "/waitlist/list") return list(request, env);
  return null;
}
