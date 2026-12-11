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

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LIMITS } from "../../components/sadimshield/SadimShieldRules.sys.mjs";

const USER_AGENT = "SadimShieldBundler/1 (+https://github.com/SaqrCorp/SadimBrowser)";

export async function fetchList(source, etag = "", fetchImpl = fetch) {
  if (!source.url.startsWith("https://")) {
    throw new Error(`${source.id}: the address must be https`);
  }
  const response = await fetchImpl(source.url, {
    headers: { "User-Agent": USER_AGENT, ...(etag ? { "If-None-Match": etag } : {}) },
    signal: AbortSignal.timeout(60_000),
  });
  if (response.status == 304) {
    return { unchanged: true };
  }
  if (!response.ok) {
    throw new Error(`${source.id}: HTTP ${response.status}`);
  }
  const text = await response.text();
  if (Buffer.byteLength(text) > LIMITS.listBytes) {
    throw new Error(`${source.id}: over ${LIMITS.listBytes} bytes`);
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
