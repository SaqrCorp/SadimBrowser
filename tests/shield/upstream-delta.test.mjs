/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A file this repository keeps different from SShield-Extended is a decision,
// and the decision is only as good as its reason: --check fails on a difference
// nobody wrote down and on an entry whose difference has gone. These tests hold
// the file to that.

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { deltaOf } from "../../scripts/sync-sshield.mjs";

const DELTA = new URL("../../scripts/upstream-delta.json", import.meta.url).pathname;
const PIN = new URL("../../shield/upstream.json", import.meta.url).pathname;

test("every file kept different says why, and since when", () => {
  const delta = JSON.parse(readFileSync(DELTA, "utf8"));
  assert.ok(Array.isArray(delta.entries) && delta.entries.length > 0, "the delta names its files");
  for (const entry of delta.entries) {
    assert.ok(entry.path && entry.path.includes("/"), `a path: ${JSON.stringify(entry)}`);
    assert.ok(entry.why && entry.why.trim().length >= 20, `${entry.path} says why`);
    assert.match(entry.since, /^\d{4}-\d{2}-\d{2}$/, `${entry.path} says when`);
  }
  assert.equal(new Set(delta.entries.map(e => e.path)).size, delta.entries.length, "no file is listed twice");
});

test("the delta is written against the pin it is checked with", () => {
  const delta = JSON.parse(readFileSync(DELTA, "utf8"));
  const pin = JSON.parse(readFileSync(PIN, "utf8"));
  assert.equal(delta.pin, pin.commit, "move the delta's pin with the sync, and re-read every reason when you do");
});

test("an entry without a reason is refused, not counted", () => {
  const dir = mkdtempSync(join(tmpdir(), "upstream-delta-"));
  const file = join(dir, "delta.json");
  writeFileSync(file, JSON.stringify({ entries: [{ path: "shield/tools/build.mjs", why: "" }] }));
  assert.throws(() => deltaOf(file), /has no reason/);
  writeFileSync(file, JSON.stringify({ entries: [{ path: "shield/tools/build.mjs", why: "because" }] }));
  assert.throws(() => deltaOf(file), /has no reason/, "a short reason is no reason");
  writeFileSync(file, JSON.stringify({ entries: [{ path: "shield/tools/build.mjs", why: "a difference somebody decided on purpose" }] }));
  assert.equal(deltaOf(file).size, 1, "and a real one is taken");
});
