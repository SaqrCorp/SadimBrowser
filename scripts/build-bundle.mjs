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

import { LIMITS } from "../shield/lib/rules.mjs";
import { ruleLines } from "../shield/tools/build.mjs";
import { cleanDangerous, parseAllowlist } from "../shield/tools/dangerous.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = join(ROOT, "shield/tools/build.mjs");
const GUARD = /lost more than \d+% of their rules: (.+)$/m;

/** The list ids a failed build named as shrunken, and nothing else. */
export function shrunkenFrom(output) {
  const hit = GUARD.exec(output ?? "");
  if (!hit) return [];
  return hit[1].split(",").map(id => id.trim()).filter(Boolean);
}


/** What each list would publish with now, and what the bundle it replaces has. */
export function ruleCounts(listsDir, previousDir, root = ROOT) {
  const now = new Map();
  const was = new Map();
  const sources = JSON.parse(readFileSync(join(root, "shield/sources.json"), "utf8")).lists;
  const texts = new Map();
  for (const source of sources) {
    const file = join(listsDir, `${source.id}.txt`);
    if (existsSync(file)) texts.set(source.id, readFileSync(file, "utf8"));
  }
  const dangerous = sources.filter(s => s.category == "dangerous" && texts.has(s.id));
  const allowlistFile = join(root, "shield/allowlist.txt");
  const allowlist = parseAllowlist(existsSync(allowlistFile) ? readFileSync(allowlistFile, "utf8") : "");
  const cleaned = cleanDangerous(dangerous, texts, allowlist);
  for (const [id, text] of texts) {
    now.set(id, ruleLines(cleaned.get(id)?.text ?? text).size);
  }
  const manifestFile = previousDir ? join(previousDir, "manifest.payload.json") : null;
  if (manifestFile && existsSync(manifestFile)) {
    for (const entry of JSON.parse(readFileSync(manifestFile, "utf8")).lists) was.set(entry.id, entry.rules);
  }
  return { now, was };
}


/** Leave these lists out of the bundle, saying in its metadata why. */
export function leaveOutLists(ids, listsDir, argv, why, before = null) {
  const previous = argv.includes("--previous") ? argv[argv.indexOf("--previous") + 1] : null;
  const counts = ruleCounts(listsDir, previous);
  const omittedFile = join(listsDir, "omitted.json");
  const omitted = existsSync(omittedFile) ? JSON.parse(readFileSync(omittedFile, "utf8")) : [];
  const floor = Math.round(LIMITS.maxRuleDrop * 100);
  for (const id of ids) {
    rmSync(join(listsDir, `${id}.txt`), { force: true });
    const now = counts.now.get(id);
    const was = before?.get(id) ?? counts.was.get(id);
    // The reason is read by people, not only by the release gate: it says what
    // happened, with the numbers, so nobody later reads it as a list we chose
    // to drop.
    const reason =
      was && now
        ? `${id}: its source shrank from ${was} rules to ${now}, below the ${floor}% floor every browser enforces on a list it already has; left out of this bundle rather than published smaller`
        : `${id}: its source shrank below the ${floor}% floor every browser enforces on a list it already has; left out of this bundle rather than published smaller`;
    if (!omitted.some(o => o.id == id)) omitted.push({ id, reason, kept: false });
    console.log(`::warning title=List left out::${id} ${why} (${was ?? "?"} rules to ${now ?? "?"}) and is not in this bundle.`);
  }
  writeFileSync(omittedFile, `${JSON.stringify(omitted, null, 1)}\n`);
}

/** The lists this build would publish below the reference bundle's floor. */
export function shrunkenAgainst(reference, listsDir, argv) {
  const counts = ruleCounts(listsDir, argv.includes("--previous") ? argv[argv.indexOf("--previous") + 1] : null);
  return [...reference.keys()].filter(id => {
    const now = counts.now.get(id);
    return now !== undefined && now < reference.get(id) * (1 - LIMITS.maxRuleDrop);
  });
}

function build(args) {
  const run = spawnSync(process.execPath, [BUILD, ...args], { encoding: "utf8", cwd: process.cwd() });
  if (run.stdout) process.stdout.write(run.stdout);
  if (run.stderr) process.stderr.write(run.stderr);
  return run;
}

/**
 * The per-list rule counts of the bundle the browsers in the field hold.
 *
 * The build's drop guard compares against the previous run's bundle, and any
 * publish can move that: a bundle that left a list out becomes the baseline for
 * the next one, so a shrunken list can slip through on the second publish after
 * it is noticed. This file does not move unless a person moves it.
 */
export function reference(root = ROOT) {
  const file = join(root, "scripts/reference-bundle.json");
  if (!existsSync(file)) return new Map();
  return new Map(Object.entries(JSON.parse(readFileSync(file, "utf8")).lists ?? {}));
}

/** Lists this repository keeps out of every bundle, with the reason to publish. */
export function leaveOut(root = ROOT) {
  const file = join(root, "scripts/leave-out.json");
  if (!existsSync(file)) return new Map();
  return new Map(Object.entries(JSON.parse(readFileSync(file, "utf8")).lists ?? {}));
}

function main(argv) {
  // A list can be left out for a reason the guard cannot see: once a bundle has
  // shipped without it, the next bundle has nothing to compare it against.
  const listsDir = argv[argv.indexOf("--lists") + 1];
  const forced = leaveOut();
  if (listsDir && forced.size) {
    const omittedFile = join(listsDir, "omitted.json");
    const omitted = existsSync(omittedFile) ? JSON.parse(readFileSync(omittedFile, "utf8")) : [];
    for (const [id, reason] of forced) {
      rmSync(join(listsDir, `${id}.txt`), { force: true });
      if (!omitted.some(o => o.id == id)) omitted.push({ id, reason, kept: false });
      console.log(`::warning title=List left out::${id} is kept out of every bundle for now: ${reason}`);
    }
    writeFileSync(omittedFile, `${JSON.stringify(omitted, null, 1)}\n`);
  }
  const first = build(argv);
  // A successful build still has to pass the check the client makes against the
  // bundle it holds, not only the one against the last deploy.
  if (first.status == 0) {
    const held = reference();
    const below = shrunkenAgainst(held, listsDir, argv);
    if (!below.length) return;
    leaveOutLists(below, listsDir, argv, "shrank below the floor the browsers in the field enforce", held);
    process.exit(build(argv).status ?? 1);
  }
  const shrunken = shrunkenFrom(`${first.stderr ?? ""}\n${first.stdout ?? ""}`);
  if (!shrunken.length) process.exit(first.status ?? 1);
  const lists = argv[argv.indexOf("--lists") + 1];
  if (!lists) throw new Error("--lists is required");
  leaveOutLists(shrunken, lists, argv, "shrank below the floor the browsers in the field enforce");
  const second = build(argv);
  process.exit(second.status ?? 1);
}

if (process.argv[1] && process.argv[1].endsWith("build-bundle.mjs")) main(process.argv.slice(2));
