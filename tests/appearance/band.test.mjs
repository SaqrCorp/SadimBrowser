/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The loading band's element (row أ7), as features/SadimUrlbar.sys.mjs builds it. This file holds the module's half
// only - the element, what it carries, where its two states come from - because theme/browser/themes/shared/sadim/
// urlbar.css belongs to another agent: the field's own tint carries the loading state there, and this element rides
// inside it with the destination host and the info glyph. The travelling striped block is gone on both sides (he read
// it as macOS, أ2, أ3, أ4), and this file says so from the side that can see it: no progress node is built.
//   node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const JS = readFileSync(join(REPO, "features/SadimUrlbar.sys.mjs"), "utf8");
const band = JS.slice(JS.indexOf("class LoadingBand"));
const body = band.slice(0, band.indexOf("\n}\n"));

test("the element is the address bar's, appended inside the field", () => {
  assert.match(body, /band\.id = "urlbar-loading-band"/);
  assert.match(body, /urlbar\.append\(band\)/, "inside #urlbar, which is its containing block");
  assert.match(body, /if \(!urlbar \|\| doc\.getElementById\("urlbar-loading-band"\)\)/, "one per window");
});

test("it carries the destination and the glyph, and no progress block", () => {
  const classes = [...body.matchAll(/html\("span",\s*"([a-z]+)"\)/g)].map(m => m[1]);
  assert.deepEqual(classes.sort(), ["destination", "info"], "the striped block's node is gone with the stripe");
  assert.doesNotMatch(JS, /"progress"/);
});

test("the destination is the host the load goes to, with its port", () => {
  // displayHost drops the port, and a page on 127.0.0.1:8765 then names a host that is not where the load goes.
  const name = body.slice(body.indexOf("  name() {"));
  const inner = name.slice(0, name.indexOf("\n  }"));
  assert.match(inner, /host = this\.win\.gBrowser\.currentURI\.host;/);
  assert.doesNotMatch(inner, /displayHost/);
  assert.match(body, /destination\.dir = "ltr"/, "a host is Latin, left to right in both languages");
});

test("its state is the one that flips, and it says so to the field", () => {
  // webProgress.isLoadingDocument is the same state that puts the stop on the reload button, so the tint, this element
  // and the stop cannot disagree about whether a load is running.
  const state = body.slice(body.indexOf("  onStateChange(webProgress)"));
  assert.match(state, /webProgress\.isLoadingDocument/);
  assert.match(state, /isTopLevel/, "a subframe's load is not the tab's");
  assert.match(state, /toggleAttribute\("loading", loading\)/);
  // The field's at-rest host label sits where this sits, so one of them has to give way; urlbar.css reads this.
  assert.match(state, /toggleAttribute\("sadim-loading", loading\)/);
  assert.match(body, /addProgressListener\(this\)/);
  assert.match(body, /removeProgressListener\(this\)/, "and it lets go of the window on unload");
});

test("no animation and no total: the element is two facts and a state", () => {
  assert.doesNotMatch(body, /animation|keyframe|inline-size:\s*0/, "nothing here moves");
  // Not the word: addProgressListener is the window's progress listener, which is how the state arrives.
  assert.doesNotMatch(body, /class="progress"|"progress"|\.progress|percent/i,
    "a load has no total to be a share of (owner, 2026-12-20)");
});
