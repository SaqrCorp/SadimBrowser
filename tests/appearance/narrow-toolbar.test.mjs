/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The toolbar at a narrow width (row ف7): the field's host label keeps a readable width instead of collapsing to
// nothing. Without a browser, on the declaration itself, with the arithmetic that failed on 2026-12-21:
//   node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BROWSER = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/browser.css"), "utf8");

// The rule that sizes it, not the one in focus mode that hides it.
const at = BROWSER.indexOf("max-inline-size: min(100%");
assert.notEqual(at, -1, "browser.css has no floored max-inline-size for the host label");
const rule = BROWSER.slice(BROWSER.lastIndexOf("#sadim-urlbar-host {", at));
const block = rule.slice(0, rule.indexOf("}"));
const maxInline = block.match(/max-inline-size:\s*([^;]+);/)[1].trim();

// The one expression this rule is allowed to be: a floor in em, and never more than the field.
function width(declaration, field, em = 14) {
  const m = declaration.match(
    /^min\(\s*100%\s*,\s*max\(\s*([\d.]+)em\s*,\s*calc\(\s*100%\s*-\s*([\d.]+)em\s*\)\s*\)\s*\)$/
  );
  if (!m) {
    return null;
  }
  return Math.min(field, Math.max(Number(m[1]) * em, field - Number(m[2]) * em));
}

test("the host label cannot collapse to nothing", () => {
  // Measured in a real engine on 2026-12-21 with `calc(100% - 12em)`: a 480 px window gives a 164 px field, and
  // 164 - 168 is less than nothing, so the label came out 0 px wide - the address bar said nothing at all, with no
  // ellipsis to say there was more. The floor is what this test holds.
  assert.notEqual(width(maxInline, 164), null, `max-inline-size is ${maxInline}: not a floor with a ceiling`);
  assert.ok(width(maxInline, 164) > 0, `at a 164 px field the label is ${width(maxInline, 164)} px`);
  assert.ok(width(maxInline, 164) >= 84, `at a 164 px field the label is ${width(maxInline, 164)} px, under 6 em`);
});

test("a wide field is unchanged", () => {
  // 1440 px window, 1124 px field, the field's icons 12 em: the label may use everything the icons leave, and its
  // natural width (143 px for sadim.saqrcorp.tech) is far under that, so nothing about a wide window moves.
  assert.equal(width(maxInline, 1124), 956);
});

test("it never leaves the field", () => {
  for (const field of [74, 100, 164, 400, 1124]) {
    assert.ok(width(maxInline, field) <= field, `at a ${field} px field the label is ${width(maxInline, field)} px`);
  }
});

test("a cut host says it was cut", () => {
  assert.match(block, /overflow:\s*hidden/);
  assert.match(block, /text-overflow:\s*ellipsis/, "an ellipsis is the indication that there is more");
  assert.match(block, /white-space:\s*nowrap/);
});
