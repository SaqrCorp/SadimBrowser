/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Every file under components/sadimshield/ ships, or runs, by one of three
// routes: MOZ_SRC_FILES in moz.build for the modules the browser imports, jar.mn
// for the files the panel and the settings page load from a chrome: URL, and
// xpcshell.ini for the tests. A file in the tree that none of the three names is
// in no package and in no test run: it exists, its own tests pass, and nothing
// ever has it. That is how accounts/generated.mjs arrived on 2026-12-20 -
// complete, tested, in no build. The reverse is checked too, because a path a
// manifest names and the tree does not have stops a build or a test run rather
// than shipping something stale.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../components/sadimshield/", import.meta.url));
const read = name => readFileSync(join(ROOT, name), "utf8");

// The trees that are not part of this folder's build. The Rust crate has its own Cargo build, and its files are named
// there. profiles/ is upstream's browser tree that this build does not import yet: it is copied so the copy matches
// upstream (scripts/sync-sshield.mjs), and it is in no package until something names it here or in moz.build - the day
// a screen or the engine imports it, it moves out of this list (2026-12-30).
const SKIP = new Set(["rust", "profiles"]);

function files(dir = "") {
  const out = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) out.push(...files(path));
    } else if (/\.(mjs|js)$/.test(entry.name)) {
      out.push(path);
    }
  }
  return out.sort();
}

/** moz.build's MOZ_SRC_FILES: the chrome modules the browser imports. */
const build = () => {
  const block = /MOZ_SRC_FILES \+=\s*\[([\s\S]*?)\]/.exec(read("moz.build"));
  assert.ok(block, "moz.build has no MOZ_SRC_FILES list");
  return [...block[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
};

/** jar.mn's source paths: what is loaded from a chrome: URL. */
const jar = () => [...read("jar.mn").matchAll(/\(([^)]+)\)\s*$/gm)].map(m => m[1].trim());

/** xpcshell.ini's sections: the test files the harness runs. */
const manifest = () => [...read("tests/xpcshell/xpcshell.ini").matchAll(/^\[([^\]]+)\]\s*$/gm)]
  .map(m => m[1])
  .filter(name => name != "DEFAULT")
  .map(name => `tests/xpcshell/${name}`);

test("every file in the folder is in the build, the jar or the test manifest", () => {
  const named = new Set([...build(), ...jar(), ...manifest()]);
  const missing = files().filter(path => !named.has(path));
  assert.deepEqual(missing, [], `in the tree and in no package and no test run: ${missing.join(", ")}`);
});

test("every path the build file names is there", () => {
  const absent = build().filter(path => !existsSync(join(ROOT, path)));
  assert.deepEqual(absent, [], `moz.build names a file that is not there: ${absent.join(", ")}`);
});

test("every path the jar names is there", () => {
  const absent = jar().filter(path => !existsSync(join(ROOT, path)));
  assert.deepEqual(absent, [], `jar.mn names a file that is not there: ${absent.join(", ")}`);
});

test("every test the manifest names is there", () => {
  const absent = manifest().filter(path => !existsSync(join(ROOT, path)));
  assert.deepEqual(absent, [], `xpcshell.ini names a file that is not there: ${absent.join(", ")}`);
});
