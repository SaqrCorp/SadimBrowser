#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Download the lists of shield/sources.json into a folder, as <id>.txt, for
// shield/tools/build.mjs. Node only; no packages.
//
//   node shield/tools/fetch.mjs <dir> [shield/sources.json]
//
// One server job fetches each list, never each browser (docs/SHIELD.md 6.1).
// It sends the last ETag of each list (<dir>/etags.json), so an unchanged
// list costs its host a 304, and keeps the old file when a download fails.
// A source may name `tokenEnv` (an environment variable holding a bearer
// token) and `optional: true` (an unreadable list is empty, not fatal).

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LIMITS } from "../../components/sadimshield/SadimShieldRules.sys.mjs";

const USER_AGENT = "SadimShieldBundler/1 (+https://github.com/SaqrCorp/SadimBrowser)";

// Hosts whose lists SShield never ships, matched on the list address's host
// (docs/SHIELD.md 4.2 and 12.1): abuse.ch's feeds (URLhaus and the rest) are
// free for not-for-profit use only, OpenPhish's free feed is not for
// commercial use, and Google Safe Browsing's lists come only through its API
// under Google's terms. A mirror of such data on another host is not caught by
// a host match, so a new list's origin is checked by a person before it is
// added (docs/SHIELD.md 4.3).
export const REFUSED_HOSTS = Object.freeze([
  { host: "abuse.ch", under: true },
  { host: "openphish.com", under: true },
  { host: "safebrowsing.googleapis.com", under: false },
]);

/** The refused host a list address names, or null. */
export function refusedHost(url) {
  let host;
  try {
    host = new URL(url).hostname.replace(/\.$/, "");
  } catch {
    return null;
  }
  for (const r of REFUSED_HOSTS) {
    if (host == r.host || (r.under && host.endsWith(`.${r.host}`))) {
      return r.host;
    }
  }
  return null;
}

export async function fetchList(source, etag = "", fetchImpl = fetch, env = process.env) {
  if (!source.url.startsWith("https://")) {
    throw new Error(`${source.id}: the address must be https`);
  }
  if (refusedHost(source.url)) {
    throw new Error(`${source.id}: lists from ${refusedHost(source.url)} are not shipped`);
  }
  // A source behind a bearer token names the environment variable that holds it
  // (the crawler Worker's /verdicts.txt, shield/crawler-worker/README.md). The
  // token is never written to the source file or the log.
  const token = source.tokenEnv ? (env[source.tokenEnv] ?? "") : "";
  if (source.tokenEnv && !token) {
    throw new Error(`${source.id}: ${source.tokenEnv} is not set`);
  }
  const response = await fetchImpl(source.url, {
    headers: { "User-Agent": USER_AGENT, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(etag ? { "If-None-Match": etag } : {}) },
    signal: AbortSignal.timeout(60_000),
  });
  if (response.status == 304) {
    return { unchanged: true };
  }
  if (!response.ok) {
    throw new Error(`${source.id}: HTTP ${response.status}`);
  }
  const text = await response.text();
  // A dangerous source is cleaned and hashed before it ships, so it may be
  // larger as downloaded (shield/tools/dangerous.mjs).
  const limit = source.category == "dangerous" ? LIMITS.dangerousSourceBytes : LIMITS.listBytes;
  if (Buffer.byteLength(text) > limit) {
    throw new Error(`${source.id}: over ${limit} bytes`);
  }
  // An HTML error page served with 200 is not a list.
  if (/^\s*<(!doctype|html)/i.test(text)) {
    throw new Error(`${source.id}: the server sent a web page`);
  }
  return { text, etag: response.headers.get("etag") ?? "" };
}

async function main([dir, sourcesFile = "shield/sources.json"]) {
  if (!dir) {
    throw new Error("fetch.mjs <dir> [sources.json]");
  }
  mkdirSync(dir, { recursive: true });
  const etagsFile = join(dir, "etags.json");
  const etags = existsSync(etagsFile) ? JSON.parse(readFileSync(etagsFile, "utf8")) : {};
  const sources = JSON.parse(readFileSync(sourcesFile, "utf8")).lists;
  let failed = 0;
  for (const source of sources) {
    const file = join(dir, `${source.id}.txt`);
    // A list behind a token that this job does not hold, already fetched by
    // the job that does (shield-publish.yml's crawler job), is kept as is.
    if (source.tokenEnv && !process.env[source.tokenEnv] && existsSync(file)) {
      console.log(`${source.id}: kept, fetched with its token by an earlier job`);
      continue;
    }
    try {
      const result = await fetchList(source, existsSync(file) ? etags[source.id] : "");
      if (result.unchanged) {
        console.log(`${source.id}: unchanged`);
        continue;
      }
      writeFileSync(file, result.text);
      etags[source.id] = result.etag;
      console.log(`${source.id}: ${Buffer.byteLength(result.text)} bytes`);
    } catch (e) {
      // An optional source (a list that only adds to the others) that cannot
      // be read is an empty list for this build: the build still runs, and the
      // log says why. Any other source keeps its last copy or stops the job.
      if (source.optional && !existsSync(file)) {
        writeFileSync(file, "");
        console.error(`warning: ${e.message}; ${source.id} is empty for this build`);
        continue;
      }
      failed++;
      console.error(`error: ${e.message}${existsSync(file) ? " (kept the last copy)" : ""}`);
    }
  }
  writeFileSync(etagsFile, `${JSON.stringify(etags, null, 1)}\n`);
  if (failed && sources.some(s => !existsSync(join(dir, `${s.id}.txt`)))) {
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`error: ${e.message}`);
    process.exit(1);
  });
}
