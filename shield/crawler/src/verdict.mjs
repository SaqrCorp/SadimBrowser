/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// From signals to a verdict (SaqrCorp/SShield-Extended's docs/DETECTION.md section 7).
//
//   malicious   score 80 or more, and either one decisive signal or two
//               signals of which one is strong. Still needs a second,
//               independent check before it reaches the list (store.mjs).
//   suspicious  score 35 or more. Never blocks; at most a quiet notice.
//   clean       everything else, and every host on the allowlist.
//
// A visit that could not load a page says "inconclusive" and neither
// confirms nor clears anything.

import { SCORING } from "./config.mjs";
import { isOfficial, registrableDomain } from "./domain.mjs";
import { ALL_SIGNALS, freshCertificate, privacy } from "./signals.mjs";

/**
 * Everything the signals need besides the capture.
 *
 * @param {{brands: object[], guard: Function, tracker?: (host: string) => boolean, miners: object, now?: number}} parts
 */
export function makeContext({ brands, guard, tracker = null, miners, now = Date.now() }) {
  return { brands, guard, tracker, miners, now, isOfficial };
}

export function judge(cap, ctx) {
  const signals = [];
  for (const fn of ALL_SIGNALS) {
    try {
      const s = fn(cap, ctx);
      if (s) {
        signals.push(s);
      }
    } catch (e) {
      // A bug in one signal must not decide a verdict; it is recorded and skipped.
      signals.push({ id: `error-${fn.name}`, strength: "weak", score: 0, blocking: false, evidence: [`the check failed: ${String(e.message).slice(0, 100)}`] });
    }
  }
  const blocking = signals.filter(s => s.blocking && s.score > 0);
  const fresh = blocking.length ? freshCertificate(cap, ctx.now) : null;
  if (fresh) {
    signals.push(fresh);
    blocking.push(fresh);
  }
  const score = Math.min(100, blocking.reduce((n, s) => n + s.score, 0));
  const decisive = blocking.some(s => s.strength == "decisive");
  const strong = blocking.some(s => s.strength == "strong" || s.strength == "decisive");
  const distinct = new Set(blocking.map(s => s.id)).size;

  let verdict = "clean";
  if (score >= SCORING.malicious && (decisive || (distinct >= SCORING.minSignals && strong))) {
    verdict = "malicious";
  } else if (score >= SCORING.suspicious) {
    verdict = "suspicious";
  }

  const hosts = [cap.finalHost, cap.host].filter(Boolean);
  const allowlisted = hosts.find(h => ctx.guard.allowlisted(h));
  // The evidence belongs to the site that served the page: a visit that ended
  // on another site cannot list the host it started from (section 8.1).
  const elsewhere = Boolean(cap.host && cap.finalHost) && registrableDomain(cap.host) != registrableDomain(cap.finalHost);
  const result = {
    verdict,
    score,
    confidence: Math.min(1, score / 100),
    high: verdict == "malicious" && (decisive || score >= 90) && !elsewhere,
    status: "ok",
    signals: signals.sort((a, b) => b.score - a.score),
    privacy: privacy(cap, ctx),
  };
  // A network failure shows Chrome's own error page, which has text: never read it as a clean site.
  const unreached = /^net::/.test(cap.error ?? "") || /^chrome-error:/.test(cap.finalUrl ?? "");
  if (cap.error == "dns" || cap.error == "timeout" || cap.error == "budget" || cap.error == "crash" || unreached || (cap.error && !cap.text)) {
    result.status = "inconclusive";
    result.reason = cap.error;
    result.verdict = verdict == "malicious" ? "suspicious" : verdict;
    result.high = false;
  }
  if (allowlisted && result.verdict != "clean") {
    result.overridden = `${allowlisted} is on the allowlist`;
    result.verdict = "clean";
    result.high = false;
  }
  return result;
}
