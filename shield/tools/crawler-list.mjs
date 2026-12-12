#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// node shield/tools/crawler-list.mjs <dir>
// Fetches SShield's own crawler list (the source crawler-dangerous) with the
// token in SHIELD_CRAWLER_TOKEN into <dir>/crawler-dangerous.txt, for
// shield-publish.yml's crawler job. It never fails the publish: a crawler
// that is down, or not set up, writes an empty file, which build.mjs leaves
// out of the bundle.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fetchList } from "./fetch.mjs";

const dir = process.argv[2] ?? "crawler";
const sources = JSON.parse(readFileSync(new URL("../sources.json", import.meta.url), "utf8")).lists;
const source = sources.find(s => s.id == "crawler-dangerous");
let text = "";
try {
  text = (await fetchList(source)).text;
  console.log(`${source.id}: ${Buffer.byteLength(text)} bytes`);
} catch (e) {
  console.log(`::warning title=No crawler list::${e.message}; the bundle ships without it.`);
}
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/${source.id}.txt`, text);
