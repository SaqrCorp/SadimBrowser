#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's crawler (SaqrCorp/SShield-Extended's docs/DETECTION.md). Node 24 and the Chromium that
// Playwright pins; no other package.
//
//   node src/cli.mjs run     [--out <dir>] [--limit <n>] [--ct] [--crtsh] [--feeds] [--reports <file>]
//                            [--trackers <dir>] [--minutes <n>] [--run-id <id>] [--emergency-form dangerous|rule]
//       One batch: discover, visit, judge, update <dir>/state.json and write the outputs.
//   node src/cli.mjs analyze <url> [--trackers <dir>]
//       One address, the verdict and the evidence on stdout. For maintainers.
//   node src/cli.mjs publish [--out <dir>]
//       Rebuild the outputs from <dir>/state.json.
//
// Outputs in <dir>: state.json, crawler-dangerous.txt, crawler-evidence.json,
// crawler-notices.json, results.jsonl, and emergency-entries.json for
// tools/emergency.mjs. Nothing is signed or uploaded here.

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser, visit } from "./browser.mjs";
import { CT, LIFECYCLE, LIMITS } from "./config.mjs";
import { candidatesFromNames, fetchJson, pickLogs, queryCrtSh, scanLog, selectLogs } from "./ct.mjs";
import { hostOf, splitHost } from "./domain.mjs";
import { fetchText, newEntries, parseFeed } from "./feeds.mjs";
import { makeGuard } from "./guard.mjs";
import { buildOutputs, LIST_ID } from "./publish.mjs";
import { parseReports } from "./reports.mjs";
import { applyClearReports, dueForRecheck, loadState, prune, recordVisit, saveState } from "./store.mjs";
import { loadTrackerHosts, makeTrackerMatcher } from "./trackers.mjs";
import { judge, makeContext } from "./verdict.mjs";

const DATA = new URL("../data/", import.meta.url);
const readData = name => JSON.parse(readFileSync(new URL(name, DATA), "utf8"));
const LOG_LIST = "https://www.gstatic.com/ct/log_list/v3/log_list.json";

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        out[a.slice(2)] = true;
      } else {
        out[a.slice(2)] = next;
        i++;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

function loadParts(args, now) {
  const brandsDoc = readData("brands.json");
  const allowlist = readData("allowlist.json");
  const guard = makeGuard(allowlist, brandsDoc);
  let tracker = null;
  let trackerLists = [];
  if (args.trackers) {
    const sources = JSON.parse(readFileSync(new URL("../../sources.json", import.meta.url), "utf8"));
    const { hosts, used } = loadTrackerHosts(args.trackers, sources);
    tracker = makeTrackerMatcher(hosts);
    trackerLists = used;
  }
  const ctx = makeContext({ brands: brandsDoc.brands, guard, tracker, miners: readData("miners.json"), now });
  return { brandsDoc, guard, ctx, trackerLists };
}

// ---- Discovery -------------------------------------------------------------

async function discover(args, state, parts, now, log) {
  const seed = Math.floor(now / 3_600_000);
  const sources = { reports: [], ct: [], feeds: [] };

  if (args.reports) {
    const reports = parseReports(readFileSync(args.reports, "utf8"), { now });
    const cleared = applyClearReports(state, reports.notDangerous.map(r => r.host), { now });
    log(`reports: ${reports.dangerous.length} dangerous, ${reports.notDangerous.length} not dangerous (${cleared} listed hosts cleared), ${reports.dropped} dropped`);
    sources.reports = reports.dangerous.map(r => ({ host: r.host, url: r.url, source: "report" }));
  }

  if (args.ct || args.crtsh) {
    const names = [];
    if (args.ct) {
      try {
        const logs = pickLogs(selectLogs(await fetchJson(LOG_LIST), { now }), CT.logsPerRun, seed);
        for (const l of logs) {
          try {
            const r = await scanLog(l, { checkpoint: state.ctCheckpoints[l.url] });
            state.ctCheckpoints[l.url] = r.next;
            names.push(...r.names);
            log(`ct: ${l.url} read ${r.names.length} names, next entry ${r.next}`);
          } catch (e) {
            log(`ct: ${l.url} failed: ${e.message}`);
          }
        }
      } catch (e) {
        log(`ct: no log list: ${e.message}`);
      }
    }
    if (args.crtsh) {
      const tokens = [...new Set(parts.brandsDoc.brands.flatMap(b => b.tokens).filter(t => t.length >= 5))].sort();
      const count = Math.min(Number(args["crtsh-brands"] ?? 6), tokens.length);
      for (let i = 0; i < count; i++) {
        const token = tokens[(seed * count + i) % tokens.length];
        try {
          const rows = await queryCrtSh(token, { now });
          names.push(...rows);
          log(`crt.sh: ${token} gave ${rows.length} names`);
        } catch (e) {
          log(`crt.sh: ${token} failed: ${e.message}`);
        }
      }
    }
    sources.ct = candidatesFromNames(names, parts.brandsDoc.brands).map(c => ({ host: c.host, url: c.url, source: "ct", meta: { certNotBefore: c.certNotBefore, lookalike: c.lookalike } }));
    log(`ct: ${sources.ct.length} lookalike candidates`);
  }

  if (args.feeds) {
    for (const feed of readData("feeds.json").feeds) {
      try {
        const entries = parseFeed(await fetchText(feed.url), feed.format);
        const { fresh, seen } = newEntries(entries, state.feeds[feed.id] ? new Set(state.feeds[feed.id]) : undefined, { seed });
        state.feeds[feed.id] = [...seen];
        sources.feeds.push(...fresh.map(e => ({ host: e.host, url: e.url, source: `feed:${feed.id}` })));
        log(`feed ${feed.id}: ${entries.length} entries, ${fresh.length} to visit`);
      } catch (e) {
        log(`feed ${feed.id} failed: ${e.message}`);
      }
    }
  }
  return sources;
}

/** Second checks first, then reports, then the other sources in turn, one host once. */
function buildQueue(state, sources, guard, now, limit) {
  const lanes = [dueForRecheck(state, now), sources.reports, sources.ct, sources.feeds];
  const queue = [];
  const seen = new Set();
  for (let i = 0; queue.length < limit && lanes.some(l => i < l.length); i++) {
    for (const lane of lanes) {
      const item = lane[i];
      if (!item || queue.length >= limit || seen.has(item.host) || guard.allowlisted(item.host)) {
        continue;
      }
      const reason = guard(item.host);
      if (reason && !/allowlist/.test(reason)) {
        // A private address, a local name or a shared suffix is never a target.
        continue;
      }
      seen.add(item.host);
      queue.push(item);
    }
  }
  return queue;
}

// ---- Commands --------------------------------------------------------------

function summaryLine(r) {
  return `${r.verdict.padEnd(10)} ${String(r.score).padStart(3)} ${r.action.padEnd(11)} ${r.host}`;
}

async function runBatch(args) {
  const now = Date.now();
  const out = args.out ?? "out";
  mkdirSync(out, { recursive: true });
  const log = msg => console.log(msg);
  const limit = Math.min(Number(args.limit ?? LIMITS.batchDefault), LIMITS.batchMax);
  const runId = String(args["run-id"] ?? process.env.GITHUB_RUN_ID ?? `local-${now}`);
  const statePath = join(out, "state.json");
  const state = loadState(statePath);
  const parts = loadParts(args, now);
  if (args.trackers) {
    log(`tracker lists: ${parts.trackerLists.join(", ") || "none found"}`);
  }

  const sources = await discover(args, state, parts, now, log);
  const queue = buildQueue(state, sources, parts.guard, now, limit);
  log(`run ${runId}: ${queue.length} sites to visit (limit ${limit})`);

  const results = [];
  const deadline = now + Number(args.minutes ?? 30) * 60_000;
  const browser = queue.length ? await launchBrowser() : null;
  try {
    for (const item of queue) {
      if (Date.now() > deadline) {
        log("time budget reached, stopping");
        break;
      }
      const visited = await visit(browser, item.url, { meta: { source: item.source, ...(item.meta ?? {}) }, interact: !args["no-interact"], probe: !args["no-probe"] });
      const verdict = judge(visited, { ...parts.ctx, now: Date.now() });
      const action = recordVisit(state, item, verdict, { runId, now: Date.now() });
      const row = {
        host: item.host,
        url: item.url,
        source: item.source,
        action,
        verdict: verdict.verdict,
        score: verdict.score,
        high: verdict.high,
        status: verdict.status,
        reason: verdict.reason,
        overridden: verdict.overridden,
        finalUrl: visited.finalUrl,
        chain: visited.chain.map(c => c.url).slice(0, 12),
        privacy: verdict.privacy,
        signals: verdict.signals.map(s => ({ id: s.id, strength: s.strength, score: s.score, blocking: s.blocking, evidence: s.evidence })),
        ms: visited.ms,
      };
      results.push(row);
      appendFileSync(join(out, "results.jsonl"), `${JSON.stringify(row)}\n`);
      log(summaryLine(row));
    }
  } finally {
    await browser?.close();
  }

  state.runs = [...state.runs, { id: runId, at: new Date(now).toISOString(), visited: results.length }].slice(-50);
  const removed = prune(state, Date.now());
  log(`pruned: ${removed.pending} unconfirmed, ${removed.expired} expired, ${removed.watch} old notices`);
  saveState(statePath, state);
  writeOutputs(out, state, parts.guard, Date.now(), log, args);
  writeStepSummary(results);
}

function writeOutputs(out, state, guard, now, log, args = {}) {
  const o = buildOutputs(state, guard, now, { emergencyForm: args["emergency-form"] == "rule" ? "rule" : "dangerous" });
  writeFileSync(join(out, `${LIST_ID}.txt`), o.list);
  writeFileSync(join(out, "crawler-evidence.json"), o.evidence);
  writeFileSync(join(out, "crawler-notices.json"), o.notices);
  writeFileSync(join(out, "emergency-entries.json"), `${JSON.stringify(o.emergency, null, 1)}\n`);
  log(`published: ${o.entries.length} listed hosts (each expires after ${LIFECYCLE.ttlDays} days unless confirmed again)`);
}

function writeStepSummary(results) {
  if (!process.env.GITHUB_STEP_SUMMARY) {
    return;
  }
  const rows = results.map(r => `| ${r.host} | ${r.verdict} | ${r.score} | ${r.action} | ${r.signals.filter(s => s.blocking).map(s => s.id).join(", ")} | ${r.privacy.level} |`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, ["## SShield crawler", "", "| Host | Verdict | Score | State | Signals | Tracking |", "| --- | --- | --- | --- | --- | --- |", ...rows, ""].join("\n"));
}

async function analyzeOne(args) {
  const url = args._[1];
  if (!url || !hostOf(url)) {
    throw new Error("analyze <url>");
  }
  const parts = loadParts(args, Date.now());
  const browser = await launchBrowser();
  try {
    const visited = await visit(browser, url, {});
    const verdict = judge(visited, parts.ctx);
    console.log(JSON.stringify({ url, finalUrl: visited.finalUrl, registrable: splitHost(visited.finalHost ?? "")?.registrable, ...verdict }, null, 1));
  } finally {
    await browser.close();
  }
}

function publishOnly(args) {
  const out = args.out ?? "out";
  const now = Date.now();
  const state = loadState(join(out, "state.json"));
  prune(state, now);
  writeOutputs(out, state, loadParts(args, now).guard, now, msg => console.log(msg), args);
}

async function main(argv) {
  const args = parseArgs(argv);
  switch (args._[0]) {
    case "run":
      return runBatch(args);
    case "analyze":
      return analyzeOne(args);
    case "publish":
      return publishOnly(args);
    default:
      console.log("usage: cli.mjs run | analyze <url> | publish  (see the header of this file)");
      process.exitCode = args._[0] ? 1 : 0;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`error: ${e.message}`);
    process.exit(1);
  });
}
