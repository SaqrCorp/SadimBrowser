#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Run by .github/workflows/shield-crawler-feed.yml every few hours. It finds
// candidate hosts and pushes them to the crawler Worker's queue; it visits
// nothing. Reading certificates takes more CPU than a free Worker has (10 ms
// a run), so this job does it (docs/SHIELD-DETECTION.md section 10.4):
//
//   - Certificate Transparency: the newest entries of a few logs, names that
//     look like a protected brand (shield/crawler/src/ct.mjs, the command
//     line's own reader), the best look-alikes first;
//   - Phishing.Database: the hosts it lists as new today, and a few of its
//     active hosts as a cross-check of the list SShield already ships (a clean
//     visit is a probable false positive).
//
//   SHIELD_CRAWLER_TOKEN=... node shield/crawler-worker/tools/feed.mjs [--url <worker address>] [--dry-run]
//
// The log positions are kept in the Worker (GET and PUT /state), so a run
// continues where the last one stopped.

import { readFileSync } from "node:fs";
import { CT } from "../../crawler/src/config.mjs";
import { candidatesFromNames, fetchJson, pickLogs, scanLog, selectLogs } from "../../crawler/src/ct.mjs";
import { fetchText, newEntries, parseFeed } from "../../crawler/src/feeds.mjs";
import { QUEUE } from "../src/limits.mjs";

const LOG_LIST = "https://www.gstatic.com/ct/log_list/v3/log_list.json";
const DEFAULT_URL = "https://sadim-shield-crawler.sqr.workers.dev";
const CT_PER_RUN = 60;
// A feed of what is new today is visited in full (it is short); a feed of every active host is only a cross-check.
const NEW_PER_RUN = 40;
const SAMPLE_PER_RUN = 5;

const data = name => JSON.parse(readFileSync(new URL(`../../crawler/data/${name}`, import.meta.url), "utf8"));

/** CT candidates as the Worker's /candidates takes them: best look-alikes first, at most `max`. */
export function ctItems(names, brands, max = CT_PER_RUN) {
  return candidatesFromNames(names, brands)
    .map(c => ({ host: c.host, source: "ct", score: c.lookalike?.score ?? 0, certNotBefore: c.certNotBefore }))
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}

/**
 * What a feed gives the queue. A feed of new hosts (its id ends in "-new") is
 * taken in order, up to a cap. Any other feed is a cross-check: a few hosts
 * picked by the hour, so a rerun in the same hour sends the same ones.
 */
export function feedItems(entries, feedId, now) {
  if (/-new$/.test(feedId)) {
    const hosts = [...new Set(entries.map(e => e.host))].slice(0, NEW_PER_RUN);
    return hosts.map(host => ({ host, source: `feed:${feedId}`, score: 0 }));
  }
  const seed = Math.floor(now / 3_600_000);
  return newEntries(entries, undefined, { sample: SAMPLE_PER_RUN, seed }).fresh.map(e => ({ host: e.host, source: `feed:${feedId}`, score: 0 }));
}

/** Chunks that fit the Worker's limits: at most QUEUE.maxItemsPerPush items and QUEUE.maxPushBytes bytes. */
export function chunks(items) {
  const out = [];
  let cur = [];
  for (const item of items) {
    const next = [...cur, item];
    if (next.length > QUEUE.maxItemsPerPush || JSON.stringify({ items: next }).length > QUEUE.maxPushBytes) {
      out.push(cur);
      cur = [item];
    } else {
      cur = next;
    }
  }
  if (cur.length) {
    out.push(cur);
  }
  return out;
}

async function call(base, token, path, init = {}, fetchImpl = fetch) {
  const res = await fetchImpl(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) {
    throw new Error(`${init.method ?? "GET"} ${path}: HTTP ${res.status}`);
  }
  return res.json();
}

export async function main(argv, env = process.env) {
  const arg = name => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const base = (arg("--url") ?? DEFAULT_URL).replace(/\/$/, "");
  const dry = argv.includes("--dry-run");
  const token = env.SHIELD_CRAWLER_TOKEN ?? "";
  if (!token && !dry) {
    throw new Error("SHIELD_CRAWLER_TOKEN is not set");
  }
  const now = Date.now();
  const brands = data("brands.json").brands;
  const items = [];

  // Certificate Transparency.
  const state = dry ? { ctCheckpoints: {} } : await call(base, token, "/state");
  const checkpoints = { ...(state.ctCheckpoints ?? {}) };
  const names = [];
  try {
    const logs = pickLogs(selectLogs(await fetchJson(LOG_LIST), { now }), CT.logsPerRun, Math.floor(now / 3_600_000));
    for (const log of logs) {
      try {
        const r = await scanLog(log, { checkpoint: checkpoints[log.url] });
        checkpoints[log.url] = r.next;
        names.push(...r.names);
        console.log(`ct: ${log.url} read ${r.names.length} names`);
      } catch (e) {
        console.log(`ct: ${log.url} failed: ${e.message}`);
      }
    }
  } catch (e) {
    console.log(`ct: no log list: ${e.message}`);
  }
  const ct = ctItems(names, brands);
  console.log(`ct: ${ct.length} look-alike candidates`);
  items.push(...ct);

  // The feeds SShield already ships.
  for (const feed of data("feeds.json").feeds) {
    try {
      const sample = feedItems(parseFeed(await fetchText(feed.url), feed.format), feed.id, now);
      console.log(`feed ${feed.id}: ${sample.length} sampled`);
      items.push(...sample);
    } catch (e) {
      console.log(`feed ${feed.id} failed: ${e.message}`);
    }
  }

  if (dry) {
    console.log(JSON.stringify(items.slice(0, 10), null, 1));
    return;
  }
  let queued = 0;
  for (const chunk of chunks(items)) {
    queued += (await call(base, token, "/candidates", { method: "POST", body: JSON.stringify({ items: chunk }) })).queued;
  }
  // Positions are saved after the candidates are accepted, so a failed push is read again, not skipped.
  await call(base, token, "/state", { method: "PUT", body: JSON.stringify({ ctCheckpoints: checkpoints }) });
  console.log(`pushed ${items.length} candidates, ${queued} queued`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`error: ${e.message}`);
    process.exit(1);
  });
}
