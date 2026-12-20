/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The list's life in D1. The rules are the command line's own
// (crawler/src/lifecycle.mjs: two separate checks at least 30 minutes
// apart, 14 days of life, release after two clean checks); this file only
// moves entries between the database and the state object those rules work on.

import { LIFECYCLE } from "../../crawler/src/config.mjs";
import { emptyState, listed, prune } from "../../crawler/src/lifecycle.mjs";
import { renderEvidence, renderList } from "../../crawler/src/publish.mjs";
import { guard } from "./data.mjs";
import { EXPORT } from "./limits.mjs";
import { safeJson } from "./queue.mjs";

const DAY = 86_400_000;
const marks = n => Array.from({ length: n }, (_, i) => `?${i + 1}`).join(",");

/** The state the lifecycle rules need for these hosts. */
export async function loadState(db, hosts) {
  const state = emptyState();
  if (!hosts.length) {
    return state;
  }
  // Notices too: a later visit that changes nothing must not delete one (noticeStatement saves what the state holds).
  const [rows, notices] = await Promise.all([
    db.prepare(`SELECT host, data FROM entries WHERE host IN (${marks(hosts.length)})`).bind(...hosts).all(),
    db.prepare(`SELECT host, data FROM notices WHERE host IN (${marks(hosts.length)})`).bind(...hosts).all(),
  ]);
  for (const r of rows.results ?? []) {
    state.entries[r.host] = safeJson(r.data, null);
  }
  for (const r of notices.results ?? []) {
    const watch = safeJson(r.data, null);
    if (watch) {
      state.watch[r.host] = watch;
    }
  }
  return state;
}

/** The statement that saves one host's entry, or deletes the row if the state has none. */
export function entryStatement(db, state, host, now) {
  const entry = state.entries[host];
  if (!entry) {
    return db.prepare("DELETE FROM entries WHERE host = ?1").bind(host);
  }
  const expires = Date.parse(entry.expires ?? entry.clearedUntil ?? "") || 0;
  return db
    .prepare("INSERT INTO entries (host, status, expires, updated_at, data) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (host) DO UPDATE SET status = excluded.status, expires = excluded.expires, updated_at = excluded.updated_at, data = excluded.data")
    .bind(host, entry.status, expires, now, JSON.stringify(entry));
}

/** The statement that saves or removes one host's quiet notice (a suspicious, never listed, host). */
export function noticeStatement(db, state, host, now) {
  const watch = state.watch[host];
  if (!watch) {
    return db.prepare("DELETE FROM notices WHERE host = ?1").bind(host);
  }
  return db
    .prepare("INSERT INTO notices (host, expires, data) VALUES (?1, ?2, ?3) ON CONFLICT (host) DO UPDATE SET expires = excluded.expires, data = excluded.data")
    .bind(host, Date.parse(watch.expires) || now + DAY, JSON.stringify(watch));
}

/** Entries that want another look: pending ones (their second check) and confirmed ones in the last half of their life. */
export async function dueEntries(db, now) {
  const rows = await db
    // Pending second checks first: they decide what gets listed; refreshes of listed hosts can wait a run.
    .prepare("SELECT host, status, data FROM entries WHERE status = 'pending' OR (status = 'confirmed' AND expires < ?1) ORDER BY status = 'pending' DESC, expires LIMIT 200")
    .bind(now + (LIFECYCLE.ttlDays * DAY) / 2)
    .all();
  return (rows.results ?? []).map(r => {
    const entry = safeJson(r.data, {});
    return { host: r.host, status: r.status, url: entry.url ?? `https://${r.host}/`, notBefore: recheckAfter(entry, now) };
  });
}

/** When a pending host may be looked at again: just after the lifecycle's gap since its first malicious check. */
export function recheckAfter(entry, now = 0) {
  const first = (entry.checks ?? []).find(c => c.verdict == "malicious" && c.high);
  return first ? Math.max(now, Date.parse(first.at) + (LIFECYCLE.minGapMinutes + 1) * 60_000) : now;
}

/**
 * The lifecycle's own pruning (unconfirmed entries after 3 days, expired and
 * cleared entries released), saved. Returns what changed.
 */
export async function pruneEntries(db, now) {
  const rows = await db.prepare("SELECT host, status, data FROM entries WHERE status IN ('pending', 'confirmed', 'cleared') LIMIT 3000").all();
  const state = emptyState();
  const before = new Map();
  for (const r of rows.results ?? []) {
    const entry = safeJson(r.data, null);
    if (entry) {
      state.entries[r.host] = entry;
      before.set(r.host, r.status);
    }
  }
  const removed = prune(state, now);
  const statements = [];
  for (const [host, status] of before) {
    const entry = state.entries[host];
    if (!entry || entry.status != status) {
      statements.push(entryStatement(db, state, host, now));
    }
  }
  statements.push(db.prepare("DELETE FROM notices WHERE expires < ?1").bind(now));
  statements.push(db.prepare("DELETE FROM entries WHERE status = 'released' AND updated_at < ?1").bind(now - 30 * DAY));
  await db.batch(statements);
  return { ...removed, changed: statements.length - 2 };
}

/**
 * The hosts that may be listed now, with the command line's rules: confirmed
 * (two checks apart), not expired, and not a host the guard says is never
 * listed (the allowlist, a shared platform, an address).
 */
export async function listedEntries(db, now) {
  const rows = await db.prepare("SELECT data FROM entries WHERE status = 'confirmed' AND expires > ?1 ORDER BY updated_at DESC LIMIT ?2").bind(now, EXPORT.maxListed * 2).all();
  const state = emptyState();
  for (const r of rows.results ?? []) {
    const entry = safeJson(r.data, null);
    if (entry?.host) {
      state.entries[entry.host] = entry;
    }
  }
  return listed(state, guard, now).slice(0, EXPORT.maxListed);
}

/**
 * Build the two files the publish job reads and store them. A request then
 * reads one row and parses nothing (SaqrCorp/SShield-Extended's docs/DETECTION.md section 10.4).
 */
export async function rebuildExport(db, now) {
  const entries = await listedEntries(db, now);
  const text = renderList(entries, now);
  const json = renderEvidence(entries, now);
  await db.batch([
    db.prepare("INSERT INTO meta (key, value) VALUES ('export.txt', ?1) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(text),
    db.prepare("INSERT INTO meta (key, value) VALUES ('export.json', ?1) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(json),
  ]);
  return { count: entries.length, text, json };
}

/** The stored export, or an empty one before the first run has built it. */
export async function readExport(db, kind, now) {
  const row = await db.prepare("SELECT value FROM meta WHERE key = ?1").bind(`export.${kind}`).first();
  if (row) {
    return row.value;
  }
  return kind == "txt" ? renderList([], now) : renderEvidence([], now);
}
