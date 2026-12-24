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
// A file Sadim keeps different from upstream on purpose, and why. The sync
// leaves it alone and --check does not count it as drift: a delta that is
// written down is not a silent local edit (2026-12-23).
const DELTA = "scripts/upstream-delta.json";

// Upstream path prefix -> Sadim path prefix. Anything upstream not listed here
// (docs, its own tests and workflows, licence files) stays there.
export const TREES = [
  ["engine/", "components/sadimshield/rust/core/"],
  ["test/vectors/", "tests/shield/vectors/"],
  ["lib/", "shield/lib/"],
  // Account protection, loaded by the browser as system modules: the password
  // rules, the breached-password check, the attempt limits and the takeover
  // signals. The same files Saqr ID uses (components/sadimshield/moz.build
  // lists them in MOZ_SRC_FILES).
  ["accounts/", "components/sadimshield/accounts/"],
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
// longer has is removed. The fallback list; the contract upstream publishes
// names the same folders when it is there.
const OWNED = ["components/sadimshield/rust/core/", "tests/shield/vectors/", "shield/"];

// What is copied used to be the TREES list alone, and a folder added upstream
// was silently left behind: the pin moved, the copy looked fresh, and a whole
// tree (accounts/, on 2026-12-19) was in the repository and in no browser.
// Upstream now publishes the mapping itself as browser.json, and this script
// reads it, so a tree is copied because upstream says so and not because
// someone remembered to add a line here.

/** The mapping upstream publishes (browser.json), or null for a pin that predates it. */
export function contractOf(upstream) {
  const text = upstream.get("browser.json");
  if (!text) return null;
  let contract;
  try {
    contract = JSON.parse(text);
  } catch (e) {
    throw new Error(`browser.json upstream is not JSON: ${e.message}`);
  }
  if (!Array.isArray(contract.trees) || contract.trees.length == 0) throw new Error("browser.json upstream names no trees");
  for (const tree of contract.trees) {
    if (typeof tree.from != "string" || typeof tree.to != "string") throw new Error(`browser.json upstream: a tree without from and to: ${JSON.stringify(tree)}`);
  }
  return contract;
}

/** Trees, module names and the folders this script owns, from the contract or from the fallback list. */
export function mapping(contract) {
  if (!contract) return { trees: TREES, modules: MODULES, owned: OWNED };
  const trees = contract.trees.map(tree => [tree.from, tree.to]);
  const modules = contract.modules ?? MODULES;
  // What the browser owns wholesale: the directories it copies into, and a new
  // destination adds its own directory and nothing above it. A contract cannot
  // make the sync delete a file the browser keeps for itself, so a tree that
  // lands inside a directory the browser also writes to is not owned whole.
  const owned = [...new Set([
    ...OWNED.filter(dir => trees.some(([, to]) => to.startsWith(dir))),
    ...trees.map(([, to]) => to).filter(to => to.endsWith("/") && !OWNED.some(dir => to.startsWith(dir))),
  ])];
  return { trees, modules, owned };
}

/**
 * Top-level entries of the upstream repository that are neither copied nor known to be left out. That is the
 * failure this script could not report before: something upstream has, that the browser will never see. Upstream's
 * own browser.json answers it when the pin has one; this list answers it for a pin that predates the contract.
 */
export const IGNORED = Object.freeze([
  ".agents/",
  ".editorconfig",
  ".gitattributes",
  ".github/",
  ".gitignore",
  "AGENTS.md",
  "CHANGELOG.md",
  "COMMERCIAL.md",
  "LICENSE",
  "NOTICE",
  "README.md",
  "SECURITY.md",
  "TRADEMARK.md",
  "baseline.json",
  "brand/",
  "browser.json",
  "docs/",
  "edge/",
  "forwarder/",
  "mail/",
  "site/",
  "test/",
  "waitlist/",
]);

export function unmapped(upstream, contract) {
  const taken = new Set(contract ? contract.trees.map(tree => tree.from) : TREES.map(([from]) => from));
  const never = new Set(contract ? (contract.never ?? []) : IGNORED);
  const named = name => taken.has(name) || taken.has(`${name}/`) || never.has(name) || never.has(`${name}/`);
  const out = new Set();
  for (const path of upstream.keys()) {
    const top = path.split("/")[0];
    if (!named(top)) out.add(top);
  }
  return [...out].sort();
}

const VECTORS_UP = `    serde_json::from_str(include_str!("../../test/vectors/url-expressions.json")).expect("vectors")`;
const VECTORS_HERE = `    serde_json::from_str(include_str!(
        "../../../../../tests/shield/vectors/url-expressions.json"
    ))
    .expect("vectors")`;

/** Upstream files (path -> text) to Sadim files (path -> text), at the pinned { repository, commit }. */
export function mapFiles(upstream, pin, map = mapping(null)) {
  const out = new Map();
  for (const [path, upText] of upstream) {
    if (NOT_CARRIED.includes(path)) continue;
    const text = citedDocs(researchLinks(upText, pin), pin);
    for (const [from, to] of map.trees) {
      if (path == from || (from.endsWith("/") && path.startsWith(from))) {
        const here = to + path.slice(from.length);
        out.set(here, path == "engine/src/tests.rs" ? engineTests(text) : crawlerHere(here, text));
      }
    }
    const lib = /^lib\/([a-z]+)\.mjs$/.exec(path);
    if (lib && map.modules[lib[1]]) {
      out.set(`components/sadimshield/SadimShield${map.modules[lib[1]]}.sys.mjs`, browserModule(text));
    }
  }
  return out;
}

// Until the cutover (docs/SHIELD.md section 11) Sadim deploys, feeds and reads
// the crawler Worker on its own account, workers.dev subdomain sqr, with the
// token in its own shield environment. Upstream's server.json and sources.json
// name SShield-Extended's account, whose Worker answers 401 to that token.
const CRAWLER_FILES = ["shield/server.json", "shield/sources.json"];

// Upstream's lib/ tree is copied whole, and four of its files also travel as browser modules, so each of those lands
// twice: shield/lib/<name>.mjs and components/sadimshield/SadimShield<Name>.sys.mjs. Both copies are live for three of
// them - shield/tools imports lib/rules.mjs, lib/rules.mjs imports ./procedural.mjs, tools/brands.mjs writes
// lib/brands.mjs - but lib/lookalike.mjs was the second copy of a module nothing in the tree imported: the browser
// loads the module, tools/confusables.mjs reads it as a table, and no file asked for shield/lib/lookalike.mjs.
export const NOT_CARRIED = Object.freeze(["lib/lookalike.mjs"]);

// The copy's READMEs and tools cite SShield's own docs by path ("docs/DETECTION.md section 7") and name the workflows
// that run the crawler and the audit. Three of those docs are not in this repository at all, and four of the ten
// workflows are not either: site-audit.yml, shield-live-check.yml, shield-alerts.yml and shield-site-deploy.yml. A
// citation that names a path this tree does not have is a claim no one can check, so those are pointed at the
// repository they live in. The docs stay upstream rather than being copied in: they are upstream's prose, and this
// tree's tests hold what it adds to no em or en dashes, which they carry. The six workflows that are here -
// shield-tests.yml, shield-publish.yml, shield-crawl.yml, shield-crawler-tests.yml, shield-crawler-deploy.yml,
// shield-crawler-feed.yml - keep their names as written.
export const UPSTREAM_DOCS = Object.freeze(["docs/DETECTION.md", "docs/OPERATIONS.md", "docs/SECURITY-BASELINE.md"]);
export const UPSTREAM_WORKFLOWS = Object.freeze([
  "site-audit.yml",
  "shield-live-check.yml",
  "shield-alerts.yml",
  "shield-site-deploy.yml",
]);

const CITED = /(?<![\w/])(docs\/(?:DETECTION|OPERATIONS|SECURITY-BASELINE)\.md)/g;
const WORKFLOW = /(?:\.github\/workflows\/)?\b(site-audit|shield-live-check|shield-alerts|shield-site-deploy)\.yml\b/g;

/** A citation of a doc or workflow this repository does not have, pointed at the repository that has it. */
export function citedDocs(text, { repository }) {
  return text
    .replace(CITED, (whole, path) => (UPSTREAM_DOCS.includes(path) ? `${repository}'s ${path}` : whole))
    .replace(WORKFLOW, (whole, name) => `${repository}'s .github/workflows/${name}.yml`);
}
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


/**
 * What the sync does with one file.
 *
 * "same" is nothing to do. "kept" is a recorded delta, which is left byte for
 * byte as Sadim has it. "differs" and "missing" are drift that has to be fixed
 * upstream, and "stale" is a delta with nothing behind it any more: an entry
 * that upstream now matches, so the reason recorded for it is no longer true.
 */
export function deltaVerdict(path, delta, have, want) {
  if (have == want) return delta.has(path) ? "stale" : "same";
  if (!delta.has(path)) return have == null ? "missing" : "differs";
  return have == null ? "missing" : "kept";
}

/** The line the check prints for one file, with the path in it. */
export function differLine(verdict, path) {
  return `${verdict}: ${path}`;
}

/** The recorded deltas: Sadim path -> why it differs. An entry with no reason is refused. */
export function deltas(root = ROOT) {
  const file = join(root, DELTA);
  if (!existsSync(file)) return new Map();
  const listed = JSON.parse(readFileSync(file, "utf8")).files ?? {};
  const out = new Map();
  for (const [path, reason] of Object.entries(listed)) {
    if (typeof reason != "string" || reason.trim().length < 20) {
      throw new Error(`${DELTA}: ${path} needs a reason of its own, not "${reason}"`);
    }
    out.set(path, reason);
  }
  return out;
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

/**
 * The files this script owns, as the repository holds them.
 *
 * It used to walk the working tree, which made the check cry wolf: a build
 * artifact git ignores (shield/crawler-worker/src/generated/runner-source.mjs,
 * written by `npm test` in that folder) was reported as "not upstream" on a
 * tree that was exactly right, and the first CI run after a build would have
 * failed for nothing. Git decides what the repository holds; the walk stays as
 * the fallback for a checkout with no git to ask.
 */
function owned(map = mapping(null)) {
  const keep = rel => rel && rel != PIN && !rel.startsWith("components/sadimshield/rust/core/target/");
  const listed = spawnSync("git", ["-C", ROOT, "ls-files", "-z", "--", ...map.owned], { encoding: "utf8" });
  if (listed.status == 0 && typeof listed.stdout == "string") {
    return listed.stdout.split("\0").filter(keep);
  }
  const paths = [];
  for (const dir of map.owned) {
    if (!existsSync(join(ROOT, dir))) continue;
    for (const path of walk(join(ROOT, dir))) {
      const rel = relative(ROOT, path).split("\\").join("/");
      if (keep(rel)) paths.push(rel);
    }
  }
  return paths;
}

function main(args) {
  const check = args.includes("--check");
  // --check --pin-only compares the copy with the commit the pin names, and
  // does not ask what upstream's main is now. A release gate uses it: a
  // release must not wait on an unrelated commit landing upstream, and a check
  // that can be blocked by someone else's Tuesday gets switched off. The
  // question "is the pin behind main?" is a separate, non-blocking report.
  const pinOnly = args.includes("--pin-only");
  if (pinOnly && !check) throw new Error("--pin-only goes with --check");
  const pin = JSON.parse(readFileSync(join(ROOT, PIN), "utf8"));
  const commit = args.find(a => !a.startsWith("--"));
  if (commit && check) throw new Error("--check takes no commit");
  // Before anything is written: a short sha used to be written to the pin and
  // only then refused, so a typo left a broken pin in the working tree for the
  // next person to commit. The check comes first now, and the pin is untouched.
  if (commit && !/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error(`pin a full commit, not ${commit}: a pin is the 40 hex characters git prints, and ${commit} is ${commit.length}`);
  }
  if (commit) {
    pin.commit = commit;
    writeFileSync(join(ROOT, PIN), `${JSON.stringify(pin, null, 2)}\n`);
  }
  // --check asks what upstream's main holds now. Without git there is nothing
  // to ask, so it says so and checks the pin alone.
  const head = check && !pinOnly ? headCommit(pin.repository) : null;
  if (check && !head && !pinOnly) {
    console.error(`Could not ask ${pin.repository} for its main commit (git ls-remote failed); checking the pinned ${pin.commit} alone.`);
  }
  const at = head ?? pin.commit;
  const upstream = download(pin.repository, at);
  const contract = contractOf(upstream);
  const map = mapping(contract);
  const left = unmapped(upstream, contract);
  if (left.length) {
    throw new Error(
      `${pin.repository} at ${at} has ${left.join(", ")}, and its browser.json neither copies it nor refuses it. ` +
        "Name it in browser.json upstream (a tree, or in never) before pinning this commit."
    );
  }
  if (!contract) {
    console.error(`No browser.json at ${at}: using the list this script carries. A pin from before the contract can hide a tree; re-pin to a commit that has it.`);
  }
  const want = mapFiles(upstream, { ...pin, commit: at }, map);
  const delta = deltas();
  const differ = [];
  for (const [path, text] of want) {
    const file = join(ROOT, path);
    const have = existsSync(file) ? readFileSync(file, "utf8") : null;
    const verdict = deltaVerdict(path, delta, have, text);
    if (verdict == "same" || verdict == "kept") continue;
    differ.push(differLine(verdict, path));
    if (!check) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
  // A delta whose file no longer differs from upstream, or that upstream no
  // longer has, is a reason someone is still trusting for nothing.
  for (const path of delta.keys()) {
    if (!want.has(path)) differ.push(differLine("stale", path));
  }
  for (const path of owned(map)) {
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
  const kept = [...delta.keys()].filter(path => want.has(path));
  const note = kept.length ? `, ${kept.length} delta${kept.length == 1 ? "" : "s"} kept (${DELTA})` : "";
  console.log(`${check ? "Matches" : "Synced"} ${pin.repository} at ${at}${differ.length && !check ? ` (${differ.length} files changed)` : ""}${note}.`);
}

if (process.argv[1] == fileURLToPath(import.meta.url)) main(process.argv.slice(2));
