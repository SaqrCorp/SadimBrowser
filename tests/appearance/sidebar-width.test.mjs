/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The side panel's width on a narrow window (theme/browser/themes/shared/sadim/browser.css): ours is 360 px, Firefox's
// own is 18em with a 75vw cap, and at 500 px wide ours took 65% of the window and left the page 85 px. Under the 950 px
// breakpoint Firefox's preferences use, the panel goes back to Firefox's 18em.
//   node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CSS = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/browser.css"), "utf8");

/** The first block whose selector is exactly `selector`, up to its matching closing brace. */
function block(selector) {
  const start = CSS.indexOf(`${selector} {`);
  assert.ok(start >= 0, `${selector} is in browser.css`);
  let depth = 0;
  for (let i = start; i < CSS.length; i++) {
    if (CSS[i] === "{") {
      depth++;
    } else if (CSS[i] === "}" && --depth === 0) {
      return CSS.slice(start, i + 1);
    }
  }
  throw new Error(`${selector} never closes`);
}

test("the side panel gives a narrow window its room back", () => {
  const panel = block("#sidebar-box");
  assert.match(panel, /inline-size: 360px;/, "our width on a window with room for both");
  assert.match(
    panel,
    /@media \(max-width: 950px\) \{\s*inline-size: 18em;\s*\}/,
    "and Firefox's own 18em under the 950 px breakpoint, so the page is not left with a strip"
  );
});
