#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Build the bundle, and when a list shrank past the drop guard, leave that list
// out instead of publishing nothing.
//
//   node scripts/build-bundle.mjs <the arguments build.mjs takes>
//
// The build refuses a bundle a browser would refuse, and one of those refusals
// is the drop guard: a list that lost more than 30% of its rules since the
// installed bundle is a broken upstream file, not a clean-up (docs/SHIELD.md
// section 6.6). A browser refuses the same bundle for the same reason, so
// publishing the smaller list cannot work: every client would keep the bundle
// it has, and when the old one expires there is nothing to move to.
//
// Sometimes the upstream list really did shrink. 2026-12-23: Phishing.Database
// moved both lists into sharded folders and its ACTIVE links list came back
// with 60,665 entries where the bundle in service was built from about 590,000,
// which the guard reads as a broken file.
//
// So: the list is left out of this bundle, the omission names it and says why,
// the run raises a warning for it, and every other list still ships before the
// old bundle expires. The owner decides whether the shrink is real; a bundle
// that keeps the other thirteen lists fresh is better than one that waits.
//
// Node only; no packages.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = join(ROOT, "shield/tools/build.mjs");
const GUARD = /lost more than \d+% of their rules: (.+)$/m;

/** The list ids a failed build named as shrunken, and nothing else. */
export function shrunkenFrom(output) {
  const hit = GUARD.exec(output ?? "");
  if (!hit) return [];
  return hit[1].split(",").map(id => id.trim()).filter(Boolean);
}

function build(args) {
  const run = spawnSync(process.execPath, [BUILD, ...args], { encoding: "utf8", cwd: process.cwd() });
  if (run.stdout) process.stdout.write(run.stdout);
  if (run.stderr) process.stderr.write(run.stderr);
  return run;
}

function main(argv) {
  const first = build(argv);
  if (first.status == 0) return;
  const shrunken = shrunkenFrom(`${first.stderr ?? ""}\n${first.stdout ?? ""}`);
  if (!shrunken.length) process.exit(first.status ?? 1);
  const lists = argv[argv.indexOf("--lists") + 1];
  if (!lists) throw new Error("--lists is required");
  const omittedFile = join(lists, "omitted.json");
  const omitted = existsSync(omittedFile) ? JSON.parse(readFileSync(omittedFile, "utf8")) : [];
  for (const id of shrunken) {
    rmSync(join(lists, `${id}.txt`), { force: true });
    omitted.push({
      id,
      reason: `${id}: upstream lost more than 30% of its rules since the bundle this replaces; left out rather than published smaller`,
      kept: false,
    });
    console.log(`::warning title=List left out::${id} shrank past the drop guard upstream and is not in this bundle.`);
  }
  writeFileSync(omittedFile, `${JSON.stringify(omitted, null, 1)}\n`);
  const second = build(argv);
  process.exit(second.status ?? 1);
}

if (process.argv[1] && process.argv[1].endsWith("build-bundle.mjs")) main(process.argv.slice(2));
