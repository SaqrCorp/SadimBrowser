/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// scripts/sync-sshield.mjs reads the copy contract SShield-Extended carries
// (browser.json) instead of the list it keeps itself, and refuses a pin whose
// top level holds something the contract does not place. The trees are given
// here as a Map of path to text, as the download hands them over, so the
// contract path is exercised without a network.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";

import { TREES, contractOf, mapping, unmapped } from "../../scripts/sync-sshield.mjs";

const CONTRACT = {
  browser: "SaqrCorp/SadimBrowser",
  trees: [
    { from: "engine/", to: "components/sadimshield/rust/core/" },
    { from: "test/vectors/", to: "tests/shield/vectors/" },
    { from: "lib/", to: "shield/lib/" },
    { from: "accounts/", to: "components/sadimshield/accounts/" },
    { from: "server.json", to: "shield/server.json" },
  ],
  modules: { rules: "Rules" },
  never: ["docs/", "test/", "site/", "browser.json", "README.md"],
};

const upstreamOf = (paths, contract = CONTRACT) => {
  const map = new Map(paths.map(path => [path, ""]));
  if (contract) map.set("browser.json", JSON.stringify(contract));
  return map;
};

test("the contract is read from the pin, and its absence is not an error", () => {
  const withIt = upstreamOf(["lib/rules.mjs"]);
  assert.equal(contractOf(withIt).trees.length, CONTRACT.trees.length);
  assert.equal(contractOf(new Map([["lib/rules.mjs", ""]])), null);
});

test("a contract that cannot be used stops the sync with what is wrong", () => {
  assert.throws(() => contractOf(upstreamOf([], { trees: [] })), /names no trees/);
  assert.throws(() => contractOf(upstreamOf([], { trees: [{ from: "lib/" }] })), /without from and to/);
  const broken = new Map([["browser.json", "{not json"]]);
  assert.throws(() => contractOf(broken), /not JSON/);
});

test("a top-level path the contract neither copies nor refuses is named", () => {
  // The failure that left accounts/ out of the browser: upstream grew a tree,
  // the browser's list did not, and nothing said so.
  const missing = upstreamOf(["lib/rules.mjs", "accounts/index.mjs"], { ...CONTRACT, trees: CONTRACT.trees.filter(t => t.from !== "accounts/") });
  assert.deepEqual(unmapped(missing, contractOf(missing)), ["accounts"]);
  const placed = upstreamOf(["lib/rules.mjs", "accounts/index.mjs"]);
  assert.deepEqual(unmapped(placed, contractOf(placed)), []);
  // Refused paths are placed too, and a refused directory covers what is in it.
  assert.deepEqual(unmapped(upstreamOf(["docs/BROWSER.md", "test/vectors/a.json", "README.md"]), contractOf(upstreamOf([]))), []);
});

test("the mapping is the contract's, and what the browser owns grows only by whole directories", () => {
  const map = mapping(CONTRACT);
  assert.deepEqual(map.trees[0], ["engine/", "components/sadimshield/rust/core/"]);
  assert.deepEqual(map.modules, CONTRACT.modules);
  // The directories the browser already owns wholesale stay, and a new tree
  // that lands somewhere new adds that directory. A file destination does not
  // hand the sync a directory to prune: it is one file.
  assert.deepEqual(map.owned, [
    "components/sadimshield/rust/core/",
    "tests/shield/vectors/",
    "shield/",
    "components/sadimshield/accounts/",
  ]);
  assert.ok(!map.owned.includes("shield/server.json"));
});

test("without a contract the sync carries the list it always had", () => {
  const map = mapping(null);
  assert.deepEqual(map.trees, TREES);
  assert.ok(map.owned.includes("shield/"));
  // The pin before the contract still names accounts/ itself, so a re-sync of
  // an old pin copies the same trees it did before this change.
  assert.ok(map.trees.some(([from]) => from == "accounts/"));
});
