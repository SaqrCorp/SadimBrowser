/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// What the crawler remembers between runs, and the rules for when a host may
// be on the list (docs/SHIELD-DETECTION.md section 8):
//
//   pending     one run saw it as malicious with high confidence. It waits.
//   confirmed   a second run, later and apart from the first, saw it again.
//               Only confirmed hosts are listed, and only until `expires`.
//   cleared     a report said the site is not dangerous. Off the list for a while.
//   review      cleared more than once: only a person may list it again.
//
// Every function takes the time as an argument and changes the state it is
// given; nothing reads a clock or a file except load and save.

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { LIFECYCLE } from "./config.mjs";

const DAY = 86_400_000;
const MINUTE = 60_000;

export function emptyState() {
  return { v: 1, updated: null, runs: [], entries: {}, watch: {}, feeds: {}, ctCheckpoints: {} };
}

export function loadState(path) {
  if (!existsSync(path)) {
    return emptyState();
  }
  const state = JSON.parse(readFileSync(path, "utf8"));
  if (state.v !== 1) {
    throw new Error(`${path}: state format ${state.v} is not 1`);
  }
  return { ...emptyState(), ...state };
}

export function saveState(path, state, now = Date.now()) {
  state.updated = new Date(now).toISOString();
  writeFileSync(`${path}.tmp`, `${JSON.stringify(state, null, 1)}\n`);
  renameSync(`${path}.tmp`, path);
}

function check(runId, now, result) {
  return { run: runId, at: new Date(now).toISOString(), verdict: result.verdict, score: result.score, high: Boolean(result.high), status: result.status };
}

function evidenceOf(result) {
  return result.signals
    .filter(s => s.blocking && s.score > 0)
    .slice(0, 6)
    .map(s => ({ id: s.id, strength: s.strength, score: s.score, evidence: s.evidence.slice(0, 3) }));
}

/**
 * Fold one visit into the state.
 *
 * @param {object} state
 * @param {{host: string, url: string, source: string}} target
 * @param {{verdict: string, score: number, high?: boolean, status: string, signals: object[]}} result
 * @returns {string} What happened: "pending", "confirmed", "reconfirmed", "dropped", "expired", "kept", "ignored", "watch" or "none".
 */
export function recordVisit(state, target, result, { runId, now }) {
  const host = target.host;
  let entry = state.entries[host];
  const mark = check(runId, now, result);
  if (entry) {
    entry.checks = [...entry.checks, mark].slice(-8);
  }
  if (result.status == "inconclusive") {
    return "ignored";
  }

  if (result.verdict == "malicious" && result.high) {
    delete state.watch[host];
    if (entry && (entry.status == "review" || (entry.status == "cleared" && now < Date.parse(entry.clearedUntil)))) {
      return "ignored";
    }
    if (!entry || entry.status == "released") {
      state.entries[host] = {
        host,
        url: target.url,
        status: "pending",
        firstSeen: new Date(now).toISOString(),
        clears: entry?.clears ?? 0,
        sources: [target.source],
        checks: [mark],
        evidence: evidenceOf(result),
      };
      return "pending";
    }
    entry.evidence = evidenceOf(result);
    if (!entry.sources.includes(target.source)) {
      entry.sources.push(target.source);
    }
    if (entry.status == "pending") {
      const firstMalicious = entry.checks.find(c => c.verdict == "malicious" && c.high && c.run != runId);
      if (firstMalicious && now - Date.parse(firstMalicious.at) >= LIFECYCLE.minGapMinutes * MINUTE) {
        entry.status = "confirmed";
        entry.lastConfirmed = new Date(now).toISOString();
        entry.expires = new Date(now + LIFECYCLE.ttlDays * DAY).toISOString();
        return "confirmed";
      }
      return "kept";
    }
    if (entry.status == "confirmed") {
      entry.lastConfirmed = new Date(now).toISOString();
      entry.expires = new Date(now + LIFECYCLE.ttlDays * DAY).toISOString();
      return "reconfirmed";
    }
    // cleared, and the clearance has run out: start again as pending.
    entry.status = "pending";
    entry.firstSeen = new Date(now).toISOString();
    entry.checks = [mark];
    delete entry.clearedUntil;
    return "pending";
  }

  if (result.verdict == "malicious" || result.verdict == "suspicious") {
    // Not enough to list: remember it for a quiet notice, nothing more.
    if (!entry || entry.status == "pending") {
      state.watch[host] = { host, url: target.url, at: new Date(now).toISOString(), score: result.score, signals: evidenceOf(result), expires: new Date(now + LIFECYCLE.ttlDays * DAY / 2).toISOString() };
      if (entry && entry.status == "pending") {
        return "kept";
      }
      return "watch";
    }
    return "kept";
  }

  // Clean.
  delete state.watch[host];
  if (!entry) {
    return "none";
  }
  if (entry.status == "pending") {
    delete state.entries[host];
    return "dropped";
  }
  if (entry.status == "confirmed") {
    const lastTwo = entry.checks.slice(-2);
    if (lastTwo.length == 2 && lastTwo.every(c => c.verdict == "clean" && c.status == "ok") && lastTwo[0].run != lastTwo[1].run) {
      entry.status = "released";
      delete entry.expires;
      return "expired";
    }
    return "kept";
  }
  return "kept";
}

/** Reports that sites are not dangerous: take them off the list for a while. */
export function applyClearReports(state, hosts, { now }) {
  let changed = 0;
  for (const host of hosts) {
    const entry = state.entries[host];
    if (!entry || entry.status == "released") {
      continue;
    }
    entry.clears = (entry.clears ?? 0) + 1;
    entry.status = entry.clears >= LIFECYCLE.humanReviewAfterClears ? "review" : "cleared";
    entry.clearedUntil = new Date(now + LIFECYCLE.clearedDays * DAY).toISOString();
    delete entry.expires;
    delete state.watch[host];
    changed++;
  }
  return changed;
}

/** Drop what has run out: pending entries nobody confirmed, confirmed entries past their time, old notices. */
export function prune(state, now) {
  const removed = { pending: 0, expired: 0, watch: 0 };
  for (const [host, entry] of Object.entries(state.entries)) {
    if (entry.status == "pending" && now - Date.parse(entry.firstSeen) > LIFECYCLE.pendingDays * DAY) {
      delete state.entries[host];
      removed.pending++;
    } else if (entry.status == "confirmed" && now >= Date.parse(entry.expires)) {
      entry.status = "released";
      delete entry.expires;
      removed.expired++;
    } else if (entry.status == "cleared" && now >= Date.parse(entry.clearedUntil)) {
      entry.status = "released";
      delete entry.clearedUntil;
    }
  }
  for (const [host, w] of Object.entries(state.watch)) {
    if (now >= Date.parse(w.expires)) {
      delete state.watch[host];
      removed.watch++;
    }
  }
  return removed;
}

/**
 * The hosts that may be listed now: confirmed, in time, and passing the guard.
 *
 * @param {(host: string) => string | null} guard
 */
export function listed(state, guard, now) {
  return Object.values(state.entries)
    .filter(e => e.status == "confirmed" && now < Date.parse(e.expires) && guard(e.host) == null)
    .sort((a, b) => Date.parse(b.lastConfirmed) - Date.parse(a.lastConfirmed))
    .slice(0, LIFECYCLE.maxListed);
}

/** Hosts to look at again first: second checks for pending entries, then confirmed entries nearing their end. */
export function dueForRecheck(state, now) {
  const out = [];
  for (const e of Object.values(state.entries)) {
    if (e.status == "pending") {
      out.push({ host: e.host, url: e.url, source: "recheck", priority: 0 });
    } else if (e.status == "confirmed" && Date.parse(e.expires) - now < (LIFECYCLE.ttlDays * DAY) / 2) {
      out.push({ host: e.host, url: e.url, source: "recheck", priority: 1 });
    }
  }
  return out.sort((a, b) => a.priority - b.priority);
}
