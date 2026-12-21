/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// POST /report: a person tells SShield that a site is dangerous, or that its
// warning is a mistake, with no GitHub account (SaqrCorp/SShield-Extended's docs/DETECTION.md
// decision 7 and section 10.4).
//
//   - The form (or a JSON body) names the host only. A full address, a path, a query, a port or
//     a user name is refused, never trimmed on the server: what is not sent
//     cannot be kept.
//   - Cloudflare Turnstile decides if a person is there. Any failure to ask
//     or to be answered is a refusal (fail closed), and with no secret set
//     the endpoint answers 503.
//   - Each address may send a few reports a day, and the whole form a few
//     hundred. The address is kept only as a salted hash of the address and
//     the day, which cannot be turned back, and the row is deleted after two
//     days.
//   - "dangerous" goes to the front of the queue (below a second check of a
//     host already pending) so the bot looks at it first. The bot's own
//     two-check rule still decides: a report alone lists nothing.
//   - "mistake" goes to a list for a person (GET /reviews.json). It never
//     unblocks anything by itself; if the crawler itself holds the host, the
//     bot looks again sooner, with the same rules as any visit.

import { guard } from "./data.mjs";
import { bareHost } from "./hosts.mjs";
import { PRIORITY, REPORTS } from "./limits.mjs";
import { makeHostPolicy } from "./network.mjs";
import { csp, makeNonce, renderResult } from "./page.mjs";
import { enqueue } from "./queue.mjs";
import { dayKey } from "./schedule.mjs";

export const REASONS = Object.freeze(["dangerous", "mistake"]);
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const reportHost = bareHost;

/** Ask Turnstile if a person sent this. Any doubt is false. */
export async function verifyTurnstile(secret, token, expectedHostname, fetchImpl = fetch) {
  if (typeof secret != "string" || !secret || typeof token != "string" || token.length < 10 || token.length > 2048) {
    return false;
  }
  try {
    const res = await fetchImpl(SITEVERIFY, { method: "POST", body: new URLSearchParams({ secret, response: token }), signal: AbortSignal.timeout(5_000) });
    if (!res.ok) {
      return false;
    }
    const answer = await res.json();
    // Both must match: a token made for another site, or for another form, is not ours.
    return answer?.success === true && answer.hostname == expectedHostname && answer.action == "report";
  } catch {
    return false;
  }
}

/** An IPv6 address's /64, written out in full, so 2001:db8::1 and 2001:db8:0:0::2 count as one network. */
export function network64(address) {
  const [head, tail] = address.toLowerCase().split("::");
  const groups = s => (s ? s.split(":") : []);
  const h = groups(head);
  const t = tail === undefined ? [] : groups(tail);
  const all = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return all.slice(0, 4).map(g => (Number.parseInt(g, 16) || 0).toString(16)).join(":");
}

/** The key a day's count is kept under: a keyed hash of the address (an IPv6 address by its /64) and the day. Never the address. */
export async function limitKey(secret, address, day) {
  const a = String(address ?? "");
  const network = a.includes(":") ? network64(a) : a;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`report-limit|${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${day}|${network}`)));
  return [...mac.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("");
}

/** Count one report against the address and the day; false when either limit is reached. */
export async function countReport(db, who, day) {
  const mine = await db.prepare("INSERT INTO report_limits (day, who, n) VALUES (?1, ?2, 1) ON CONFLICT (day, who) DO UPDATE SET n = n + 1 WHERE n < ?3").bind(day, who, REPORTS.perAddressPerDay).run();
  if (mine.meta.changes != 1) {
    return "address";
  }
  const all = await db.prepare("INSERT INTO report_days (day, n) VALUES (?1, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1 WHERE n < ?2").bind(day, REPORTS.perDay).run();
  return all.meta.changes == 1 ? null : "day";
}

/** What a report does once it is accepted. */
export async function applyReport(db, host, reason, now) {
  if (reason == "dangerous") {
    if (!guard(host)) {
      await enqueue(db, [{ host, url: `https://${host}/`, source: "report", priority: PRIORITY.report, recentMs: REPORTS.recentMs }], now);
    }
    return;
  }
  const statements = [
    db
      .prepare("INSERT INTO reviews (host, reports, first_at, last_at) VALUES (?1, 1, ?2, ?2) ON CONFLICT (host) DO UPDATE SET reports = reports + 1, last_at = ?2")
      .bind(host, now),
    // Only a host the crawler itself holds is looked at again; nothing is unblocked here.
    db
      .prepare("INSERT INTO queue (host, url, source, priority, not_before, attempts, claimed_at, added_at, meta) SELECT ?1, ?2, 'mistake', ?3, 0, 0, 0, ?4, '{}' WHERE EXISTS (SELECT 1 FROM entries WHERE host = ?1 AND status IN ('pending', 'confirmed')) ON CONFLICT (host) DO UPDATE SET priority = MAX(queue.priority, excluded.priority), not_before = 0")
      .bind(host, `https://${host}/`, PRIORITY.mistakeRecheck, now),
    // The review list stays short: past the cap, the oldest go.
    db.prepare("DELETE FROM reviews WHERE host IN (SELECT host FROM reviews ORDER BY last_at DESC LIMIT -1 OFFSET ?1)").bind(REPORTS.reviewsMax),
  ];
  await db.batch(statements);
}

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY" };

/** The answer: JSON for a caller that asks for it, a small page for a browser's form. */
function answer(request, { ok, key }, status) {
  if (/application\/json/i.test(request.headers.get("accept") ?? "")) {
    return new Response(JSON.stringify(ok ? { ok: true } : { ok: false, error: key }), { status, headers: { "content-type": "application/json; charset=utf-8", ...HEADERS } });
  }
  const nonce = makeNonce();
  return new Response(renderResult({ ok, key: ok ? `ok_${ok}` : key, nonce }), { status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": csp(nonce), ...HEADERS } });
}

/**
 * Was this post sent by a page of this Worker? Sec-Fetch-Site first: the
 * report page sends Referrer-Policy: no-referrer, so a browser posts its form
 * with Origin: null (Fetch standard, "append a request Origin header").
 * Without Sec-Fetch-Site (an older browser), the Origin must be ours.
 */
export function sameOrigin(request, url) {
  const site = request.headers.get("sec-fetch-site");
  if (site) {
    return site == "same-origin";
  }
  return request.headers.get("origin") == url.origin;
}

/** The fields of a report, from a form post or from JSON. */
async function readBody(request) {
  const type = request.headers.get("content-type") ?? "";
  const text = await request.text();
  if (text.length > REPORTS.maxBodyBytes) {
    return { error: "other", status: 413 };
  }
  if (/^application\/x-www-form-urlencoded\b/i.test(type)) {
    const form = new URLSearchParams(text);
    return { host: form.get("host"), reason: form.get("reason"), token: form.get("cf-turnstile-response") };
  }
  if (/^application\/json\b/i.test(type)) {
    try {
      const body = JSON.parse(text);
      return { host: body?.host, reason: body?.reason, token: body?.token };
    } catch {
      return { error: "other", status: 400 };
    }
  }
  return { error: "other", status: 415 };
}

/**
 * @param {Request} request
 * @param {{DB: object, TURNSTILE_SECRET_KEY?: string}} env
 * @param {{now?: number, fetchImpl?: Function, allowHost?: Function}} [options]
 *   `allowHost`: what may be done with a host (network.mjs); a report never
 *   queues one it answers "private" or "unknown" for.
 */
export async function handleReport(request, env, { now = Date.now(), fetchImpl = fetch, allowHost = makeHostPolicy() } = {}) {
  const url = new URL(request.url);
  if (!sameOrigin(request, url)) {
    // Another site's page, or a post with neither Sec-Fetch-Site nor our Origin.
    return answer(request, { key: "origin" }, 403);
  }
  if (!env.TURNSTILE_SECRET_KEY) {
    return answer(request, { key: "not_configured" }, 503);
  }
  const body = await readBody(request);
  if (body.error) {
    return answer(request, { key: body.error }, body.status);
  }
  if (!REASONS.includes(body.reason)) {
    return answer(request, { key: "reason" }, 400);
  }
  const host = reportHost(body.host);
  if (!host) {
    return answer(request, { key: "host_only" }, 400);
  }
  if (!(await verifyTurnstile(env.TURNSTILE_SECRET_KEY, body.token, url.hostname, fetchImpl))) {
    return answer(request, { key: "turnstile" }, 403);
  }
  const day = dayKey(now);
  const limited = await countReport(env.DB, await limitKey(env.TURNSTILE_SECRET_KEY, request.headers.get("cf-connecting-ip"), day), day);
  if (limited) {
    return answer(request, { key: limited == "address" ? "address_limit" : "day_limit" }, 429);
  }
  // A name is not a place: what the name answers with decides whether the
  // crawler may open it (network.mjs). Asked after Turnstile and after the
  // count, so a bot cannot spend the resolver's requests, and asked for a
  // "mistake" report too, which would otherwise queue a held host again.
  if ((await allowHost(host)) != "public") {
    return answer(request, { key: "host_not_public" }, 400);
  }
  await applyReport(env.DB, host, body.reason, now);
  return answer(request, { ok: body.reason, key: "" }, 200);
}
