// The release gate's own tests: it lists the nine, it fails loudly on a tree
// that cannot pass, and a condition that cannot run is a failure rather than a
// pass. Standard library only.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const GATE = join(REPO, "scripts/release-gate.mjs");

const gate = (...args) =>
  spawnSync(process.execPath, [GATE, ...args], { cwd: REPO, encoding: "utf8", timeout: 120_000 });

test("it lists exactly nine questions, numbered 1 to 9", () => {
  const r = gate("--list");
  assert.equal(r.status, 0);
  const lines = r.stdout.trim().split("\n");
  assert.equal(lines.length, 9, "nine conditions, no more and no fewer");
  lines.forEach((line, i) => assert.match(line, new RegExp(`^${i + 1}\\. .+\\?$`)));
});

test("a tree with no version.txt fails, and says which condition and why", () => {
  const empty = mkdtempSync(join(tmpdir(), "gate-"));
  const r = gate("--root", empty, "--only", "1");
  assert.equal(r.status, 1, "a condition that cannot run is a failure, never a pass");
  assert.match(r.stdout, /FAIL\s+1\./);
  assert.match(r.stdout, /version\.txt is missing/);
  assert.match(r.stdout, /1 of 1 conditions do not hold/);
});

test("a release version is not enough on its own: the plan has to agree", () => {
  const tree = mkdtempSync(join(tmpdir(), "gate-"));
  writeFileSync(join(tree, "version.txt"), "153.9.0.1b4\n");
  const r = gate("--root", tree, "--only", "1");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /no a or b suffix/);
});

test("--json is machine-readable and names the conditions", () => {
  const r = gate("--json", "--only", "1");
  const parsed = JSON.parse(r.stdout);
  assert.equal(parsed.results.length, 1);
  assert.equal(parsed.results[0].id, "version");
  assert.equal(typeof parsed.results[0].pass, "boolean");
  assert.equal(parsed.passed, parsed.results[0].pass);
});

test("the gate runs on this tree and every condition reports evidence", () => {
  const r = gate("--json", "--only", "4,5,6");
  const parsed = JSON.parse(r.stdout);
  assert.equal(parsed.results.length, 3);
  for (const result of parsed.results) {
    assert.ok(result.evidence && result.evidence.length > 0, `${result.id} carries evidence`);
  }
  assert.equal(parsed.passed, true, "the checks that do not need a build or the network pass on main");
});
