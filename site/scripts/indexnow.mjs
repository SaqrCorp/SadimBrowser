// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Prints the IndexNow ping's JSON body for a deploy (site/lib/indexnow.mjs),
// or nothing when no page changed. deploy-site.yml sends what it prints.
// Node 24, no packages.
//
//   node site/scripts/indexnow.mjs <built sitemap.xml> [<sitemap.xml served before the deploy>]
//
// A missing or unreadable second file counts as no old sitemap, so every
// address is sent.
import { readFileSync } from "node:fs";
import { indexNowBody } from "../lib/indexnow.mjs";

const [built, before] = process.argv.slice(2);
if (!built) throw new Error("usage: node site/scripts/indexnow.mjs <built sitemap.xml> [<old sitemap.xml>]");
let old = "";
try {
  old = before ? readFileSync(before, "utf8") : "";
} catch {
  old = "";
}
const body = indexNowBody(readFileSync(built, "utf8"), old);
if (body) process.stdout.write(`${JSON.stringify(body)}\n`);
