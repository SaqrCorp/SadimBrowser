#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield lives in SaqrCorp/SShield-Extended. This copies it into Sadim at the
// commit pinned in shield/upstream.json (docs/SHIELD.md, "Where SShield
// lives"). Node 24 and tar; no packages.
//
//   node scripts/sync-sshield.mjs            write the copy
//   node scripts/sync-sshield.mjs --check    exit 1 if the copy differs from upstream's main
//   node scripts/sync-sshield.mjs <commit>   pin a new commit, then write
//
// --check asks SShield-Extended for its main commit (git ls-remote) and
// compares the copy with that, not only with the recorded pin: a pin that
// falls behind is exactly the drift this check exists to catch. Node 24, tar
// and git; no packages.
//
// It owns every file it writes: shield/ (all but upstream.json), the engine
// in components/sadimshield/rust/core, the four shared modules
// SadimShield{Rules,Brands,Lookalike,Procedural}.sys.mjs and
// tests/shield/vectors. Change those in SShield-Extended, never here.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PIN = "shield/upstream.json";

// Upstream path prefix -> Sadim path prefix. Anything upstream not listed here
// (docs, its own tests and workflows, licence files) stays there.
export const TREES = [
  ["engine/", "components/sadimshield/rust/core/"],
  ["test/vectors/", "tests/shield/vectors/"],
  ["lib/", "shield/lib/"],
  ["tools/", "shield/tools/"],
  ["crawler/", "shield/crawler/"],
  ["crawler-worker/", "shield/crawler-worker/"],
  ["filters/", "shield/filters/"],
  ["sources.json", "shield/sources.json"],
  ["allowlist.txt", "shield/allowlist.txt"],
  ["canaries.json", "shield/canaries.json"],
  ["server.json", "shield/server.json"],
  ["wrangler.toml", "shield/wrangler.toml"],
];

// The shared modules the browser loads under its own names.
export const MODULES = { rules: "Rules", brands: "Brands", lookalike: "Lookalike", procedural: "Procedural" };

// Folders whose every file this script owns; a file there that upstream no
// longer has is removed.
const OWNED = ["components/sadimshield/rust/core/", "tests/shield/vectors/", "shield/"];

const VECTORS_UP = `    serde_json::from_str(include_str!("../../test/vectors/url-expressions.json")).expect("vectors")`;
const VECTORS_HERE = `    serde_json::from_str(include_str!(
        "../../../../../tests/shield/vectors/url-expressions.json"
    ))
    .expect("vectors")`;

/** Upstream files (path -> text) to Sadim files (path -> text), at the pinned { repository, commit }. */
export function mapFiles(upstream, pin) {
  const out = new Map();
  for (const [path, upText] of upstream) {
    const text = researchLinks(upText, pin);
    for (const [from, to] of TREES) {
      if (path == from || (from.endsWith("/") && path.startsWith(from))) {
        const here = to + path.slice(from.length);
        out.set(here, path == "engine/src/tests.rs" ? engineTests(text) : crawlerHere(here, text));
      }
    }
    const lib = /^lib\/([a-z]+)\.mjs$/.exec(path);
    if (lib && MODULES[lib[1]]) {
      out.set(`components/sadimshield/SadimShield${MODULES[lib[1]]}.sys.mjs`, browserModule(text));
    }
  }
  return out;
}

// Until the cutover (docs/SHIELD.md section 11) Sadim deploys, feeds and reads
// the crawler Worker on its own account, workers.dev subdomain sqr, with the
// token in its own shield environment. Upstream's server.json and sources.json
// name SShield-Extended's account, whose Worker answers 401 to that token.
const CRAWLER_FILES = ["shield/server.json", "shield/sources.json"];
const CRAWLER_UP = /\bsadim-shield-crawler\.[a-z0-9-]+\.workers\.dev\b/g;
export const CRAWLER_HERE = "sadim-shield-crawler.sqr.workers.dev";

/** Points Sadim's copies of server.json and sources.json at the crawler Worker Sadim runs. */
export function crawlerHere(path, text) {
  return CRAWLER_FILES.includes(path) ? text.replace(CRAWLER_UP, CRAWLER_HERE) : text;
}

// The same pattern tests/identity/test_citations.py reads as a local citation.
const RESEARCH = /(?<![\w/-])docs\/research\//g;

/** Upstream's docs/research/ stays upstream, so a citation of it links to upstream at the pinned commit. */
export function researchLinks(text, { repository, commit }) {
  return text.replace(RESEARCH, `https://github.com/${repository}/blob/${commit}/docs/research/`);
}

// SShield's own lists, which the engine's tests read too.
const FILTERS_UP = `include_str!("../../filters/`;
const FILTERS_HERE = `include_str!("../../../../../shield/filters/`;

/** The engine's tests read the shared vectors and SShield's own lists from where Sadim keeps them. */
export function engineTests(text) {
  if (!text.includes(VECTORS_UP)) throw new Error("engine/src/tests.rs: the vectors include moved; update sync-sshield.mjs");
  if (!text.includes(FILTERS_UP)) throw new Error("engine/src/tests.rs: the filters include moved; update sync-sshield.mjs");
  return text.replace(VECTORS_UP, VECTORS_HERE).replaceAll(FILTERS_UP, FILTERS_HERE);
}

/** lib/<name>.mjs imports its siblings as ./<name>.mjs; the browser's copies are SadimShield<Name>.sys.mjs. */
export function browserModule(text) {
  return text.replace(/(from\s+["'])\.\/([a-z]+)\.mjs(["'])/g, (whole, open, name, close) => {
    if (!MODULES[name]) throw new Error(`lib imports ./${name}.mjs, which has no browser name`);
    return `${open}./SadimShield${MODULES[name]}.sys.mjs${close}`;
  });
}

/** Upstream's main as it is now, or null when git cannot say. */
function headCommit(repository) {
  const git = spawnSync("git", ["ls-remote", `https://github.com/${repository}.git`, "HEAD"], { encoding: "utf8", timeout: 30_000 });
  if (git.status != 0) return null;
  return /^([0-9a-f]{40})\s+HEAD$/m.exec(git.stdout ?? "")?.[1] ?? null;
}

function download(repository, commit) {
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repository)) throw new Error(`bad repository ${repository}`);
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`pin a full commit, not ${commit}`);
  const dir = mkdtempSync(join(tmpdir(), "sshield-"));
  const url = `https://codeload.github.com/${repository}/tar.gz/${commit}`;
  const curl = spawnSync("curl", ["-fsSL", "--retry", "3", url], { maxBuffer: 1 << 28 });
  if (curl.status != 0) throw new Error(`${url}: ${curl.stderr}`);
  const tar = spawnSync("tar", ["-xz", "--strip-components=1", "-C", dir], { input: curl.stdout });
  if (tar.status != 0) throw new Error(`tar: ${tar.stderr}`);
  const files = new Map();
  for (const path of walk(dir)) files.set(relative(dir, path).split("\\").join("/"), readFileSync(path, "utf8"));
  rmSync(dir, { recursive: true, force: true });
  return files;
}

function* walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

function owned() {
  const paths = [];
  for (const dir of OWNED) {
    if (!existsSync(join(ROOT, dir))) continue;
    for (const path of walk(join(ROOT, dir))) {
      const rel = relative(ROOT, path).split("\\").join("/");
      if (rel != PIN && !rel.startsWith("components/sadimshield/rust/core/target/")) paths.push(rel);
    }
  }
  return paths;
}

function main(args) {
  const check = args.includes("--check");
  const pin = JSON.parse(readFileSync(join(ROOT, PIN), "utf8"));
  const commit = args.find(a => !a.startsWith("--"));
  if (commit && check) throw new Error("--check takes no commit");
  if (commit) {
    pin.commit = commit;
    writeFileSync(join(ROOT, PIN), `${JSON.stringify(pin, null, 2)}\n`);
  }
  // --check asks what upstream's main holds now. Without git there is nothing
  // to ask, so it says so and checks the pin alone.
  const head = check ? headCommit(pin.repository) : null;
  if (check && !head) {
    console.error(`Could not ask ${pin.repository} for its main commit (git ls-remote failed); checking the pinned ${pin.commit} alone.`);
  }
  const at = head ?? pin.commit;
  const want = mapFiles(download(pin.repository, at), { ...pin, commit: at });
  const differ = [];
  for (const [path, text] of want) {
    const file = join(ROOT, path);
    const have = existsSync(file) ? readFileSync(file, "utf8") : null;
    if (have == text) continue;
    differ.push(`${have == null ? "missing" : "differs"}: ${path}`);
    if (!check) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
  for (const path of owned()) {
    if (want.has(path)) continue;
    differ.push(`not upstream: ${path}`);
    if (!check) rmSync(join(ROOT, path));
  }
  if (check && differ.length) {
    const where = head && head != pin.commit ? `upstream's main; the pin says ${pin.commit}` : `the pinned commit`;
    console.error(`SShield differs from ${pin.repository} at ${at} (${where}). Change it there if it is wrong, then run node scripts/sync-sshield.mjs ${at} and commit the pin.`);
    for (const line of differ) console.error(`  ${line}`);
    process.exit(1);
  }
  console.log(`${check ? "Matches" : "Synced"} ${pin.repository} at ${at}${differ.length && !check ? ` (${differ.length} files changed)` : ""}.`);
}

if (process.argv[1] == fileURLToPath(import.meta.url)) main(process.argv.slice(2));
