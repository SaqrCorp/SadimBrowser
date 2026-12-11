/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The one script Browser Run runs is made from the command line's own files.
// These tests keep it that way: nothing is copied, nothing Node-only gets in.

import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { bundle, transform } from "../build/bundle.mjs";
import { RUNNER_SOURCE } from "../src/generated/runner-source.mjs";
import { sourceFor } from "../src/browser-run.mjs";

// The joined script is one function expression, as Browser Run takes it.
const evaluate = code => new Function(`return (${code})`)();

test("the bundle is one async function expression with no import, export or Node name", () => {
  const code = bundle();
  assert.match(code, /^async \(\{ browser \}\) => \{/);
  assert.doesNotMatch(code, /^\s*(import|export)\s/m);
  assert.doesNotMatch(code, /\bnode:|\brequire\(|\bprocess\.|\bBuffer\b|import\.meta/);
  // It parses as a function body.
  evaluate(code);
});

test("it holds the command line's own signal and verdict code and its data, not copies", () => {
  const code = bundle();
  for (const name of ["signals.mjs", "verdict.mjs", "guard.mjs", "domain.mjs", "runner.mjs", "capture.mjs", "interact.mjs", "collector.mjs"]) {
    assert.ok(code.includes(`__mods["${name}"]`), name);
  }
  assert.ok(code.includes('"neverBlockSuffixes"'), "the allowlist is in it");
  assert.ok(code.includes('"tokens"'), "the brand list is in it");
  assert.equal(RUNNER_SOURCE, bundle(), "src/generated is up to date (run node build/bundle.mjs)");
});

test("a file that imports a Node module stops the build", () => {
  assert.throws(() => transform("x.mjs", 'import { readFileSync } from "node:fs";\nexport const a = 1;\n'), /not a sibling file/);
  assert.throws(() => transform("x.mjs", 'import x from "./y.mjs";\n'), /does not read/);
  assert.throws(() => transform("x.mjs", "export const a = process.env.X;\n"), /Node-only/);
});

test("a tiny tree is joined, in dependency order, and runs", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bundle-"));
  writeFileSync(join(dir, "a.mjs"), 'import { b, twice as t } from "./b.mjs";\nexport async function runVisits(browser, targets, data, o) {\n  return [t(b), data.brands.x, o.concurrency];\n}\n');
  writeFileSync(join(dir, "b.mjs"), "export const b = 21;\nexport function twice(n) {\n  return n * 2;\n}\n");
  for (const f of ["brands.json", "allowlist.json", "miners.json"]) {
    writeFileSync(join(dir, f), f == "brands.json" ? '{"x":"y"}' : "{}");
  }
  const code = bundle({ srcDir: dir, dataDir: dir, entry: "a.mjs" }).replace("__INPUT__", JSON.stringify({ targets: [], windowMs: 1000, concurrency: 3 }));
  const fn = evaluate(code);
  assert.deepEqual(await fn({ browser: {} }), [42, "y", 3]);
});

test("the Worker puts one run's targets in place of the placeholder, exactly once", () => {
  const code = sourceFor([{ host: "a.example", url: "https://a.example/" }], 40_000, 3);
  assert.equal(code.includes("__INPUT__"), false);
  assert.match(code, /const __input = \{"targets":\[\{"host":"a\.example"/);
  // A host name cannot break out of the literal: the input is JSON.
  const odd = sourceFor([{ host: "a.example", url: "https://a.example/'`${x}" }], 1, 1);
  evaluate(odd);
});

test("the real bundle runs end to end against a browser that has nothing: each host gets an error, not a crash", async () => {
  const code = sourceFor([{ host: "a.example", url: "https://a.example/" }, { host: "b.example", url: "https://b.example/" }], 30_000, 2);
  const fn = evaluate(code);
  const out = await fn({
    browser: {
      newContext() {
        throw new Error("no browser here");
      },
    },
  });
  assert.deepEqual(out.map(o => [o.host, o.error]), [["a.example", "no browser here"], ["b.example", "no browser here"]]);
});

test("no visit starts after the window closes", async () => {
  const code = sourceFor([{ host: "a.example", url: "https://a.example/" }], -1, 1);
  const fn = evaluate(code);
  const out = await fn({ browser: { newContext: () => assert.fail("a page was opened") } });
  assert.deepEqual(out.map(o => o.skipped), [true]);
});
