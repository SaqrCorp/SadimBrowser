/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Reports from the warning page's form (SaqrCorp/SShield-Extended's docs/DETECTION.md section 6.1).
// A report is a lead, never evidence: a "dangerous" report only puts a site in
// the queue, and a "not dangerous" report takes a listed site off the list for
// a while (store.mjs). One person cannot add a site to the list or keep one on it.

import { hostOf } from "./domain.mjs";

const KINDS = new Map([
  ["dangerous", "dangerous"],
  ["malicious", "dangerous"],
  ["phishing", "dangerous"],
  ["report", "dangerous"],
  ["not-dangerous", "not-dangerous"],
  ["safe", "not-dangerous"],
  ["false-positive", "not-dangerous"],
  ["mistake", "not-dangerous"],
]);

/**
 * Reports from a JSON array or JSON lines. Each is `{"url": "...", "type": "dangerous" | "not-dangerous",
 * "at": "<ISO time>"}`; `kind` and `report` are read as `type`. Anything else is dropped.
 *
 * @returns {{dangerous: {host: string, url: string, at: string}[], notDangerous: {host: string, url: string, at: string}[], dropped: number}}
 */
export function parseReports(text, { now = Date.now() } = {}) {
  let rows = [];
  const trimmed = text.trim();
  if (trimmed.startsWith("[")) {
    rows = JSON.parse(trimmed);
  } else {
    rows = trimmed
      .split(/\r?\n/)
      .filter(Boolean)
      .map(line => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      });
  }
  const out = { dangerous: [], notDangerous: [], dropped: 0 };
  const seen = new Set();
  for (const row of rows) {
    const url = typeof row?.url == "string" && /^https?:\/\//i.test(row.url) && row.url.length <= 2000 ? row.url : null;
    const kind = KINDS.get(String(row?.type ?? row?.kind ?? row?.report ?? "dangerous").toLowerCase());
    const host = url && hostOf(url);
    const at = Number.isFinite(Date.parse(row?.at)) ? new Date(row.at).toISOString() : new Date(now).toISOString();
    if (!host || !kind || seen.has(`${kind}:${host}`)) {
      out.dropped++;
      continue;
    }
    seen.add(`${kind}:${host}`);
    (kind == "dangerous" ? out.dangerous : out.notDangerous).push({ host, url, at });
  }
  return out;
}
