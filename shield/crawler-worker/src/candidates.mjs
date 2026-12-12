/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// POST /candidates: hosts the GitHub job found (new look-alike hosts from
// Certificate Transparency, a sample of Phishing.Database's active hosts).
// Reading certificates takes more CPU than a free Worker has (10 ms), so the
// job does it and pushes the result here, in small batches. The Worker checks
// every host again with the crawler's own rules before it queues one.

import { guard } from "./data.mjs";
import { bareHost } from "./hosts.mjs";
import { PRIORITY, QUEUE } from "./limits.mjs";
import { enqueue } from "./queue.mjs";

const SOURCES = /^(ct|feed:[a-z0-9-]{1,40})$/;

/**
 * @param {unknown} body `{ items: [{ host, source, score?, certNotBefore? }] }`
 * @returns {{items: object[], dropped: number}}
 */
export function parseCandidates(body, now) {
  const list = Array.isArray(body?.items) ? body.items.slice(0, QUEUE.maxItemsPerPush) : [];
  const seen = new Set();
  const items = [];
  let dropped = Math.max(0, (Array.isArray(body?.items) ? body.items.length : 0) - list.length);
  for (const raw of list) {
    const host = bareHost(raw?.host);
    const source = typeof raw?.source == "string" ? raw.source : "";
    // A host only: an address, a path or a port is not a candidate.
    if (!host || !SOURCES.test(source) || seen.has(host) || guard(host)) {
      dropped++;
      continue;
    }
    seen.add(host);
    const score = Number.isFinite(raw.score) ? Math.max(0, Math.min(100, Math.round(raw.score))) : 0;
    const meta = {};
    if (typeof raw.certNotBefore == "string" && Number.isFinite(Date.parse(raw.certNotBefore))) {
      meta.certNotBefore = raw.certNotBefore;
    }
    items.push({ host, url: `https://${host}/`, source, priority: PRIORITY.candidateBase + score, meta, notBefore: 0 });
  }
  return { items, dropped, now };
}

export async function pushCandidates(db, body, now) {
  const { items, dropped } = parseCandidates(body, now);
  const queued = await enqueue(db, items, now);
  return { queued, dropped };
}
