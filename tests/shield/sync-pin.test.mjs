/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The pin is the one thing this script writes into the repository, and it used
// to write it before it validated it: `node scripts/sync-sshield.mjs fdcd578`
// rewrote shield/upstream.json to a short sha and only then refused the commit,
// leaving a broken pin in the working tree for whoever committed next. A typo
// must fail before anything is written.

import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";

const PIN = new URL("../../shield/upstream.json", import.meta.url).pathname;
const SCRIPT = new URL("../../scripts/sync-sshield.mjs", import.meta.url).pathname;

test("a short sha is refused, and the pin is not touched", () => {
  const before = readFileSync(PIN, "utf8");
  const run = spawnSync(process.execPath, [SCRIPT, "fdcd578"], { encoding: "utf8" });
  assert.notEqual(run.status, 0, "a short sha must fail");
  assert.match(run.stderr, /pin a full commit/);
  assert.equal(readFileSync(PIN, "utf8"), before, "shield/upstream.json must be unchanged");
});

test("a commit that is not hex at all is refused too", () => {
  const before = readFileSync(PIN, "utf8");
  const run = spawnSync(process.execPath, [SCRIPT, "main"], { encoding: "utf8" });
  assert.notEqual(run.status, 0);
  assert.equal(readFileSync(PIN, "utf8"), before);
});
