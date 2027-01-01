/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The three files that keep a sync honest: scripts/upstream-delta.json (files
// Sadim keeps different from SShield-Extended, with reasons),
// scripts/leave-out.json (lists kept out of every bundle) and
// scripts/reference-bundle.json (the per-list counts the browsers in the field
// hold). Each exists because of a failure on 2026-12-23: a sync that would have
// reverted the resources file, a publish that shipped a list every client
// refuses, and a guard whose baseline moved under it.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { deltas, deltaVerdict, differLine } from "../../scripts/sync-sshield.mjs";
import { leaveOut, reference, shrunkenAgainst } from "../../scripts/build-bundle.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ROOT = new URL("../../", import.meta.url).pathname;
const DELTA = new Map([["shield/tools/build.mjs", "keeps the resources file in the signed bundle"]]);

test("a file that differs from upstream and is not listed is named, not kept", () => {
  const verdict = deltaVerdict("shield/tools/fetch.mjs", DELTA, "sadim's copy", "upstream's copy");
  assert.equal(verdict, "differs");
  assert.equal(differLine(verdict, "shield/tools/fetch.mjs"), "differs: shield/tools/fetch.mjs");
  // A file upstream has and Sadim does not is named the same way.
  assert.equal(deltaVerdict("shield/tools/new.mjs", DELTA, null, "upstream's copy"), "missing");
  assert.equal(differLine("missing", "shield/tools/new.mjs"), "missing: shield/tools/new.mjs");
});

test("a listed file that no longer differs is stale, because its reason is no longer true", () => {
  assert.equal(deltaVerdict("shield/tools/build.mjs", DELTA, "same text", "same text"), "stale");
  assert.equal(differLine("stale", "shield/tools/build.mjs"), "stale: shield/tools/build.mjs");
});

test("an entry with no reason, or one too short to mean anything, is refused", () => {
  const dir = mkdtempSync(join(tmpdir(), "delta-"));
  mkdirSync(join(dir, "scripts"), { recursive: true });
  const write = files => writeFileSync(join(dir, "scripts/upstream-delta.json"), JSON.stringify({ files }));
  write({ "shield/tools/build.mjs": "" });
  assert.throws(() => deltas(dir), /needs a reason/);
  write({ "shield/tools/build.mjs": "because" });
  assert.throws(() => deltas(dir), /needs a reason/);
  write({ "shield/tools/build.mjs": "keeps the resources file in the signed bundle while the changeover runs" });
  assert.equal(deltas(dir).size, 1);
  // The file the repository ships carries a reason of its own for every entry.
  const shipped = JSON.parse(read("scripts/upstream-delta.json"));
  for (const [path, reason] of Object.entries(shipped.files)) {
    assert.ok(reason.trim().length >= 20, `${path} has no real reason`);
  }
});

test("a listed file is kept as Sadim has it, byte for byte", () => {
  // "kept" is the sync leaving the file alone: it is the only verdict for a
  // listed path that exists and differs, so the copy on disk survives the run.
  assert.equal(deltaVerdict("shield/tools/build.mjs", DELTA, "sadim's copy", "upstream's copy"), "kept");
  assert.notEqual(deltaVerdict("shield/tools/build.mjs", DELTA, "sadim's copy", "upstream's copy"), "differs");
});

test("the delta is pinned to the same commit as the sync", () => {
  const pin = JSON.parse(read("shield/upstream.json")).commit;
  const delta = JSON.parse(read("scripts/upstream-delta.json")).upstream;
  assert.match(delta, /^[0-9a-f]{40}$/);
  assert.equal(delta, pin, "the deltas were recorded against another pin: revisit them, then update scripts/upstream-delta.json");
});

test("a list below the reference floor is left out even when the build's own guard is satisfied", () => {
  // The 19:16 regression: the guard compares against the last deploy, which
  // already lacked the list, so nothing fired and the smaller list shipped.
  const dir = mkdtempSync(join(tmpdir(), "lists-"));
  const sources = JSON.parse(read("shield/sources.json")).lists;
  for (const source of sources) writeFileSync(join(dir, `${source.id}.txt`), "||example.test^\n");
  const ref = new Map([
    ["easylist", 83811],
    ["phishing-domains", 378354],
  ]);
  const argv = ["--lists", dir, "--out", join(dir, "out")];
  // Every list here is tiny, so both are below the floor; the point is that the
  // reference decides, without any --previous in the arguments.
  assert.deepEqual(shrunkenAgainst(ref, dir, argv).sort(), ["easylist", "phishing-domains"]);
});

test("an empty leave-out does not stop the reference check", () => {
  const dir = mkdtempSync(join(tmpdir(), "delta-"));
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "scripts/leave-out.json"), JSON.stringify({ lists: {} }));
  assert.equal(leaveOut(dir).size, 0);
  // The repository's own files: the leave-out names the list tonight, and the
  // reference still knows what the browsers hold.
  // 2027-01-02: the list is back in the bundle at the size its source carries
  // now, and no bundle in the field has carried it since 23 December, so it is
  // in neither file: nothing keeps it out and nothing holds it to its old size.
  assert.equal(leaveOut(ROOT).has("phishing-links"), false, "the list is back in the bundle");
  assert.equal(reference(ROOT).has("phishing-links"), false, "no baseline for a list no browser holds");
  assert.ok(reference(ROOT).get("phishing-domains") > 300000);
});
