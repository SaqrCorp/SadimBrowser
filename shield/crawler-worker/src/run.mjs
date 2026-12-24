/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// One scheduled run (SaqrCorp/SShield-Extended's docs/DETECTION.md section 10.4), in this order:
//
//   1. take the lease (two runs never overlap) and honour a back-off;
//   2. reserve this run's share of today's browser minutes (budget.mjs);
//   3. take hosts from the queue, drop the ones the guard never lets in, and
//      ask each by plain HTTP whether it answers at all (preflight.mjs);
//   4. visit the ones that answer in one browser (browser-run.mjs);
//   5. fold each result into the list's life with the command line's rules
//      (entries.mjs), queue second checks, write the visits;
//   6. settle the real browser time, prune once a day, rebuild the export.
//
// Everything outside the browser is plain database work: a free Worker has
// 10 ms of CPU per run, and waiting on the network or the database is free.

import { recordVisit } from "../../crawler/src/lifecycle.mjs";
import { blockToday, pruneBudget, reserve, settle } from "./budget.mjs";
import { guard } from "./data.mjs";
import { visitInBrowser } from "./browser-run.mjs";
import { dueEntries, entryStatement, loadState, noticeStatement, pruneEntries, rebuildExport, recheckAfter } from "./entries.mjs";
import { makeHostPolicy } from "./network.mjs";
import { BUDGET, PRIORITY, QUEUE, REPORTS, RUN } from "./limits.mjs";
import { preflightAll } from "./preflight.mjs";
import { claim, dropStatements, enqueue, retryStatement } from "./queue.mjs";
import { dayKey, runsLeftToday, sliceFor } from "./schedule.mjs";

const HOUR = 3_600_000;
const DAY = 86_400_000;

const getMeta = async (db, key) => (await db.prepare("SELECT value FROM meta WHERE key = ?1").bind(key).first())?.value ?? null;
const setMetaStatement = (db, key, value) => db.prepare("INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(key, String(value));

/** Take the run's lease; false if another run holds it. */
async function takeLease(db, now) {
  const done = await db
    .prepare("INSERT INTO meta (key, value) VALUES ('lease', ?1) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE CAST(meta.value AS INTEGER) < ?2")
    .bind(String(now + RUN.leaseMs), now)
    .run();
  return done.meta.changes == 1;
}

const releaseLease = db => db.prepare("UPDATE meta SET value = '0' WHERE key = 'lease'").run();

/** After a failed visit: another try an hour per attempt later, or off the queue once it has had RUN.attemptsMax. */
export function failedStatement(db, item, now) {
  return item.attempts >= RUN.attemptsMax ? dropStatements(db, [item.host])[0] : retryStatement(db, item.host, now + (item.attempts + 1) * HOUR);
}

/**
 * @param {{db: object, browser: object, now?: number, fetchImpl?: Function, runId?: string, allowHost?: Function}} deps
 *   `allowHost`: what may be done with a host (network.mjs), asked before a
 *   host costs a request or a browser.
 * @returns {Promise<object>} A summary of the run, also kept as the `last_run` row.
 */
export async function runOnce({ db, browser, now = Date.now(), fetchImpl = fetch, runId = `w${now}`, allowHost = makeHostPolicy() }) {
  const summary = { runId, at: new Date(now).toISOString(), outcome: "started" };
  const finish = async (outcome, extra = {}) => {
    Object.assign(summary, { outcome }, extra);
    await setMetaStatement(db, "last_run", JSON.stringify(summary)).run();
    return summary;
  };

  const backoff = Number(await getMeta(db, "backoff_until")) || 0;
  if (now < backoff) {
    // Kept as the last run too, so /status shows why nothing was visited.
    return await finish("backoff", { until: new Date(backoff).toISOString() });
  }
  if (!(await takeLease(db, now))) {
    return { ...summary, outcome: "busy" };
  }
  let reservation = { day: dayKey(now), ms: 0 };
  let usedMs = 0;
  let visits = 0;
  try {
    // Housekeeping first, once a day: the run's own work is more important if it must be cut short.
    if ((await getMeta(db, "pruned_day")) != dayKey(now)) {
      await housekeeping(db, now);
    }

    const remainingMs = BUDGET.dailyCapMs - ((await db.prepare("SELECT reserved_ms FROM budget WHERE day = ?1").bind(dayKey(now)).first())?.reserved_ms ?? 0);
    const slice = sliceFor(remainingMs, runsLeftToday(now));
    reservation = await reserve(db, now, slice);
    if (!reservation.ms) {
      return await finish("no-budget", { remainingMs });
    }

    // Second checks are due before anything new.
    const due = await dueEntries(db, now);
    if (due.length) {
      await enqueue(db, due.map(d => ({ host: d.host, url: d.url, source: "recheck", priority: PRIORITY.recheck, notBefore: d.notBefore, recentMs: 0 })), now);
    }

    const claimed = await claim(db, now, RUN.preflightMax);
    const targets = [];
    const drops = [];
    const alive = [];
    const retries = [];
    for (const item of claimed) {
      if (guard(item.host)) {
        drops.push(item.host);
        continue;
      }
      // The queue's guard reads the name; this reads the answer (network.mjs).
      const verdict = await allowHost(item.host);
      if (verdict == "public") {
        targets.push(item);
      } else if (verdict == "private") {
        // A private or local address answered: the crawler never opens it, and
        // another try would only ask the same question again.
        drops.push(item.host);
      } else {
        // No answer this time: the same treatment as a host that did not answer.
        retries.push(retryStatement(db, item.host, now + (item.attempts + 1) * 6 * HOUR));
      }
    }
    const answers = await preflightAll(targets.map(t => t.host), fetchImpl, allowHost);
    for (const item of targets) {
      if (answers.get(item.host)?.alive) {
        alive.push(item);
      } else if (item.attempts >= RUN.attemptsMax) {
        drops.push(item.host);
      } else {
        retries.push(retryStatement(db, item.host, now + (item.attempts + 1) * 6 * HOUR));
      }
    }
    const batch = alive.slice(0, RUN.visitMax);
    for (const extra of alive.slice(RUN.visitMax)) {
      retries.push(retryStatement(db, extra.host, now));
    }
    const housekeepingStatements = [...dropStatements(db, drops), ...retries];
    if (housekeepingStatements.length) {
      await db.batch(housekeepingStatements);
    }
    summary.claimed = claimed.length;
    summary.dead = targets.length - alive.length;
    summary.dropped = drops.length;
    if (!batch.length) {
      return await finish("nothing-to-visit");
    }

    const answer = await visitInBrowser(browser, batch.map(b => ({ host: b.host, url: b.url, source: b.source, meta: b.meta })), { sliceMs: reservation.ms });
    usedMs = answer.usedMs;
    if (!answer.ok) {
      if (answer.dayLimit) {
        // The provider's limit, not the hosts': all of them wait for tomorrow.
        await db.batch(batch.map(b => retryStatement(db, b.host, now + (b.attempts + 1) * HOUR)));
        await blockToday(db, now);
        return await finish("day-limit", { message: answer.message });
      }
      // A host that has now failed RUN.attemptsMax runs leaves the queue, so one bad site cannot block it.
      await db.batch(batch.map(b => failedStatement(db, b, now)));
      const failures = (Number(await getMeta(db, "failures")) || 0) + 1;
      // The reason, kept beside the run: last_run is overwritten by the backoff
      // runs that follow, so on 2026-12-21 the only record of why the browser
      // stage failed was gone by the time anyone looked (SaqrCorp/SShield-Extended's docs/OPERATIONS.md).
      const failure = {
        at: new Date(now).toISOString(),
        runId,
        outcome: answer.dayLimit ? "day-limit" : "browser-failed",
        status: answer.status,
        message: answer.message,
      };
      const next = [setMetaStatement(db, "failures", failures), setMetaStatement(db, "last_failure", JSON.stringify(failure))];
      if (failures >= RUN.failuresBeforeBackoff) {
        next.push(setMetaStatement(db, "backoff_until", now + Math.min(DAY, 2 * HOUR * 2 ** (failures - RUN.failuresBeforeBackoff))));
      }
      await db.batch(next);
      return await finish("browser-failed", { status: answer.status, message: answer.message });
    }

    const stats = await record(db, batch, answer.results, runId, now);
    visits = stats.visited;
    Object.assign(summary, stats);
    await setMetaStatement(db, "failures", 0).run();
    if (stats.changedList) {
      await rebuildExport(db, now);
    }
    return await finish("ok", { usedMs });
  } finally {
    if (reservation.ms) {
      await settle(db, reservation.day, reservation.ms, usedMs, visits).catch(() => {});
    }
    await releaseLease(db).catch(() => {});
  }
}

/**
 * Fold each result into the list's life, queue second checks and write the
 * visits. One batch: a D1 batch counts as one query (50 per invocation).
 */
export async function record(db, batch, results, runId, now) {
  const byHost = new Map(batch.map(b => [b.host, b]));
  const state = await loadState(db, batch.map(b => b.host));
  const statements = [];
  const stats = { visited: 0, failed: 0, skipped: 0, pending: 0, confirmed: 0, changedList: false };
  for (const r of results) {
    const item = byHost.get(r.host);
    if (!item) {
      continue;
    }
    if (r.skipped || r.error || !r.result) {
      // Not looked at (out of time) or the visit crashed: another try, later.
      statements.push(r.skipped ? retryStatement(db, item.host, now) : failedStatement(db, item, now));
      r.skipped ? stats.skipped++ : stats.failed++;
      continue;
    }
    const target = { host: item.host, url: item.url, source: item.source };
    const before = state.entries[item.host]?.status;
    const action = recordVisit(state, target, r.result, { runId, now });
    stats.visited++;
    if (action == "pending") {
      stats.pending++;
    }
    if (action == "confirmed") {
      stats.confirmed++;
    }
    const after = state.entries[item.host]?.status;
    if (after == "confirmed" || before == "confirmed" || action == "expired") {
      stats.changedList = true;
    }
    statements.push(entryStatement(db, state, item.host, now), noticeStatement(db, state, item.host, now));
    statements.push(
      db
        .prepare("INSERT INTO visits (host, at, run_id, source, verdict, score, high, status, action, ms, signals) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)")
        .bind(item.host, now, runId, item.source, r.result.verdict, r.result.score, r.result.high ? 1 : 0, r.result.status, action, r.ms ?? 0, JSON.stringify(r.result.signals ?? []))
    );
    if (action == "pending") {
      // The second check must come from another run, at least the lifecycle's gap later.
      statements.push(
        db
          .prepare("INSERT INTO queue (host, url, source, priority, not_before, attempts, claimed_at, added_at, meta) VALUES (?1, ?2, 'recheck', ?3, ?4, 0, 0, ?5, '{}') ON CONFLICT (host) DO UPDATE SET source = 'recheck', priority = ?3, not_before = ?4, attempts = 0, claimed_at = 0")
          .bind(item.host, item.url, PRIORITY.recheck, recheckAfter(state.entries[item.host], now), now)
      );
    } else {
      statements.push(...dropStatements(db, [item.host]));
    }
  }
  if (statements.length) {
    await db.batch(statements);
  }
  return stats;
}

/** Once a day: old rows go, expired entries are released, the export is rebuilt (an entry may have expired). */
export async function housekeeping(db, now) {
  await db.batch([
    db.prepare("DELETE FROM visits WHERE at < ?1").bind(now - QUEUE.visitsKeepDays * DAY),
    db.prepare("DELETE FROM visits WHERE id <= (SELECT id FROM visits ORDER BY id DESC LIMIT 1 OFFSET ?1)").bind(QUEUE.visitsKeepMax),
    db.prepare("DELETE FROM report_limits WHERE day < ?1").bind(dayKey(now - REPORTS.limitRowsKeepDays * DAY)),
    db.prepare("DELETE FROM report_days WHERE day < ?1").bind(dayKey(now - REPORTS.limitRowsKeepDays * DAY)),
    db.prepare("DELETE FROM reviews WHERE last_at < ?1").bind(now - QUEUE.reviewsKeepDays * DAY),
    db.prepare("DELETE FROM queue WHERE claimed_at = 0 AND added_at < ?1 AND priority < ?2").bind(now - 14 * DAY, PRIORITY.report),
  ]);
  await pruneBudget(db, now);
  const pruned = await pruneEntries(db, now);
  await rebuildExport(db, now);
  await setMetaStatement(db, "pruned_day", dayKey(now)).run();
  return pruned;
}
