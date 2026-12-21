/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The SShield crawler Worker "sadim-shield-crawler" (SaqrCorp/SShield-Extended's docs/DETECTION.md
// section 10.4): one Cron Trigger that visits a small batch of queued hosts
// in Cloudflare's own browser, and a few endpoints.
//
//   GET  /report                            the report page, Arabic and English (public)
//   POST /report                            a report: a form post or JSON, Turnstile (public)
//   GET  /status                            the day's browser budget and the queue size (public)
//   GET  /verdicts.txt  /verdicts.json      hosts that passed two checks and have not expired (bearer token)
//   GET  /reviews.json                      "this site is safe" reports for a person to read (bearer token)
//   POST /candidates                        hosts found by the GitHub job (bearer token)
//   GET  /state  PUT /state                 the job's certificate log positions and resting logs (bearer token)
//
// This Worker never signs anything and holds no signing key. The daily publish
// job reads /verdicts.txt and signs it with the rest of the bundle.
//
// Once server.json names the report form's canonical address
// (canonical.reportURL), GET /report on another host answers 301 to it, with
// the same ?site=. Posts, /status and the token endpoints keep answering on
// every host: installed Sadim builds and the GitHub jobs call them there.

import { canonicalRedirect } from "../../lib/hosts.mjs";
import { authorized } from "./auth.mjs";
import { remaining } from "./budget.mjs";
import { pushCandidates } from "./candidates.mjs";
import { readExport } from "./entries.mjs";
import { REPORTS } from "./limits.mjs";
import { csp, makeNonce, renderForm } from "./page.mjs";
import { makeHostPolicy } from "./network.mjs";
import { queueSize, safeJson } from "./queue.mjs";
import { handleReport } from "./report.mjs";
import { runOnce } from "./run.mjs";

const SECURE = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cross-origin-resource-policy": "same-origin" };
// Answers that are data, never a page: nothing in them may load or be framed.
const DATA = { ...SECURE, "content-security-policy": "default-src 'none'; frame-ancestors 'none'" };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...DATA } });
const text = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...DATA } });

export async function handle(request, env, { now = Date.now(), fetchImpl = fetch, allowHost = makeHostPolicy() } = {}) {
  const url = new URL(request.url);
  const method = request.method;
  const path = url.pathname;

  if (path == "/report" && method == "GET") {
    // The report page promises no referrer, and the move has to keep that
    // promise: a redirect's Referrer-Policy governs the request that follows
    // it, so without this the canonical host is handed a referrer the page
    // itself never sends.
    const moved = canonicalRedirect(request, "reportURL", { headers: { "referrer-policy": "no-referrer" } });
    if (moved) return moved;
    const nonce = makeNonce();
    const html = renderForm({ siteKey: env.TURNSTILE_SITE_KEY ?? "", site: url.searchParams.get("site"), nonce });
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": csp(nonce), "cache-control": "no-store", ...SECURE, "x-frame-options": "DENY" } });
  }
  if (path == "/report" && method == "POST") {
    const res = await handleReport(request, env, { now, fetchImpl, allowHost });
    for (const [k, v] of Object.entries(SECURE)) {
      res.headers.set(k, v);
    }
    return res;
  }
  if (path == "/status" && method == "GET") {
    const [budget, queued, last, failure] = await Promise.all([
      remaining(env.DB, now),
      queueSize(env.DB),
      env.DB.prepare("SELECT value FROM meta WHERE key = 'last_run'").first(),
      env.DB.prepare("SELECT value FROM meta WHERE key = 'last_failure'").first(),
    ]);
    // lastFailure is kept after a later run succeeds: it is the record of what
    // went wrong last, which a backoff run's summary would otherwise replace.
    return json({ budget, queued, lastRun: safeJson(last?.value, null), lastFailure: safeJson(failure?.value, null) });
  }

  const guarded = ["/verdicts.txt", "/verdicts.json", "/reviews.json", "/candidates", "/state"];
  if (guarded.includes(path)) {
    if (!(await authorized(request, env.SHIELD_CRAWLER_TOKEN))) {
      return json({ error: "unauthorized" }, 401);
    }
    if (path == "/verdicts.txt" && method == "GET") {
      return text(await readExport(env.DB, "txt", now));
    }
    if (path == "/verdicts.json" && method == "GET") {
      return new Response(await readExport(env.DB, "json", now), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...DATA } });
    }
    if (path == "/reviews.json" && method == "GET") {
      const rows = await env.DB.prepare("SELECT r.host, r.reports, r.first_at, r.last_at, e.status AS crawler_status FROM reviews r LEFT JOIN entries e ON e.host = r.host ORDER BY r.last_at DESC LIMIT ?1").bind(REPORTS.reviewsMax).all();
      return json({
        format: 1,
        generated: new Date(now).toISOString(),
        note: "Reports that a site is safe. A person reads this list; nothing reads it to unblock a site.",
        reviews: (rows.results ?? []).map(r => ({ host: r.host, reports: r.reports, firstAt: new Date(r.first_at).toISOString(), lastAt: new Date(r.last_at).toISOString(), crawlerStatus: r.crawler_status ?? null })),
      });
    }
    if (path == "/candidates" && method == "POST") {
      const raw = await request.text();
      if (raw.length > 64 * 1024) {
        return json({ error: "too_large" }, 413);
      }
      return json({ ok: true, ...(await pushCandidates(env.DB, safeJson(raw, null), now)) });
    }
    if (path == "/state" && method == "GET") {
      const rows = (await env.DB.prepare("SELECT key, value FROM meta WHERE key IN ('ct_checkpoints', 'ct_backoff')").all()).results ?? [];
      const of = key => safeJson(rows.find(r => r.key == key)?.value, {});
      return json({ ctCheckpoints: of("ct_checkpoints"), ctBackoff: of("ct_backoff") });
    }
    if (path == "/state" && method == "PUT") {
      const raw = await request.text();
      const body = safeJson(raw, null);
      const cp = body?.ctCheckpoints;
      // ctBackoff (optional): when each rate-limited log may be read again, in ms since the epoch.
      const rest = body?.ctBackoff ?? {};
      const counts = o => o && typeof o == "object" && !Array.isArray(o) && Object.values(o).every(v => Number.isInteger(v) && v >= 0);
      if (raw.length > 16 * 1024 || !counts(cp) || !counts(rest)) {
        return json({ error: "bad_state" }, 400);
      }
      const put = (key, value) => env.DB.prepare("INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(key, JSON.stringify(value));
      await env.DB.batch([put("ct_checkpoints", cp), put("ct_backoff", rest)]);
      return json({ ok: true });
    }
    return json({ error: "method" }, 405);
  }
  return text("Not found\n", 404);
}

export default {
  fetch(request, env) {
    return handle(request, env).catch(() => json({ error: "internal" }, 500));
  },
  async scheduled(controller, env) {
    await runOnce({ db: env.DB, browser: env.BROWSER, now: controller.scheduledTime, runId: `cron-${controller.scheduledTime}` });
  },
};
