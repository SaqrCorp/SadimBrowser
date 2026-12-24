/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The queue of hosts waiting for a visit (SaqrCorp/SShield-Extended's docs/DETECTION.md section
// 10.4). One row per host; the most urgent goes first. Every function takes
// the database (D1) and the time as arguments, and keeps to few queries: the
// free plan allows 50 per invocation, and a batch counts as one.

import { PRIORITY, QUEUE, RUN } from "./limits.mjs";

const UPSERT = `
INSERT INTO queue (host, url, source, priority, not_before, attempts, claimed_at, added_at, meta)
SELECT ?1, ?2, ?3, ?4, ?5, 0, 0, ?6, ?7
WHERE NOT EXISTS (SELECT 1 FROM visits WHERE host = ?1 AND at > ?8)
ON CONFLICT (host) DO UPDATE SET
  source = CASE WHEN excluded.priority > queue.priority THEN excluded.source ELSE queue.source END,
  not_before = MIN(queue.not_before, excluded.not_before),
  priority = MAX(queue.priority, excluded.priority)`;

/**
 * Add hosts to the queue.
 *
 * @param {{host: string, url: string, source: string, priority: number, notBefore?: number, meta?: object, recentMs?: number}[]} items
 *   `recentMs`: skip the host if it was visited within this long (default one week).
 * @returns {Promise<number>} How many were offered to the queue (hosts visited recently are skipped silently).
 */
export async function enqueue(db, items, now) {
  if (!items.length) {
    return 0;
  }
  const count = await db.prepare("SELECT COUNT(*) AS n FROM queue").first();
  // A full queue still takes what is more urgent than candidates: reports and rechecks.
  const room = Math.max(0, QUEUE.maxRows - (count?.n ?? 0));
  const take = items.filter(i => i.priority >= PRIORITY.report).concat(items.filter(i => i.priority < PRIORITY.report).slice(0, room));
  if (!take.length) {
    return 0;
  }
  await db.batch(
    take.map(i =>
      db
        .prepare(UPSERT)
        .bind(i.host, i.url, i.source, Math.round(i.priority), i.notBefore ?? 0, now, JSON.stringify(i.meta ?? {}), now - (i.recentMs ?? QUEUE.recentVisitMs))
    )
  );
  return take.length;
}

/**
 * Take the most urgent hosts that are due and not claimed by another run, and
 * mark them claimed. Each claim counts an attempt, so a host that keeps
 * crashing a run is dropped after RUN.attemptsMax tries.
 *
 * @returns {Promise<{host: string, url: string, source: string, priority: number, attempts: number, meta: object}[]>}
 */
export async function claim(db, now, limit) {
  const rows = await db
    .prepare("SELECT host, url, source, priority, attempts, meta FROM queue WHERE not_before <= ?1 AND claimed_at < ?2 ORDER BY priority DESC, added_at LIMIT ?3")
    .bind(now, now - RUN.claimTtlMs, limit)
    .all();
  const picked = rows.results ?? [];
  if (!picked.length) {
    return [];
  }
  await db.batch(picked.map(r => db.prepare("UPDATE queue SET claimed_at = ?2, attempts = attempts + 1 WHERE host = ?1").bind(r.host, now)));
  return picked.map(r => ({ ...r, attempts: r.attempts + 1, meta: safeJson(r.meta, {}) }));
}

/** Statements that take hosts off the queue: done, or given up on. */
export function dropStatements(db, hosts) {
  return hosts.map(h => db.prepare("DELETE FROM queue WHERE host = ?1").bind(h));
}

/** Statements that put a host back for another try, no sooner than `notBefore`. */
export function retryStatement(db, host, notBefore) {
  return db.prepare("UPDATE queue SET claimed_at = 0, not_before = ?2 WHERE host = ?1").bind(host, notBefore);
}

export async function queueSize(db) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM queue").first();
  return row?.n ?? 0;
}

export function safeJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}
