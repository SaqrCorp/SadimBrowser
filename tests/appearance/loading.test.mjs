/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The address bar's loading treatment, without a browser: the field's own background tints while the selected tab
// loads, the band under the field says where the load is going, and neither travels, stripes or claims a share of a
// total. Owner, 2026-12-21: the striped pass read as a macOS loading state (أ2, أ3, أ4); 2026-12-20: the loading
// belongs to the field and must not drop into the results panel (أ3).
//   node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CSS = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/urlbar.css"), "utf8");
const JS = readFileSync(join(REPO, "features/SadimUrlbar.sys.mjs"), "utf8");
const BARE = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

// The loading treatment's own section: from the field's tint to the end of the file, where the band lives.
const FIELD = CSS.slice(CSS.indexOf("#urlbar > .urlbar-background {"), CSS.indexOf("#urlbar-loading-band {"));
const BAND = CSS.slice(CSS.indexOf("#urlbar-loading-band {"));
const TRIGGER = ":root:has(#reload-button[displaystop], #tabbrowser-tabs .tabbrowser-tab[selected][busy])";

function block(selector) {
  const at = CSS.indexOf(selector);
  assert.notEqual(at, -1, `urlbar.css has no rule for ${selector}`);
  return CSS.slice(at, CSS.indexOf("}", CSS.indexOf("{", at)) + 1);
}

test("the field's own background is the state, and it cannot leave the field", () => {
  assert.match(block("#urlbar > .urlbar-background {"), /transition:\s*background-color 200ms/);
  const loading = block(`${TRIGGER} #urlbar > .urlbar-background {`);
  assert.match(loading, /background-color:\s*color-mix\(in srgb, var\(--sadim-on-room-muted\) 22%, var\(--sadim-room-island\)\)/);
  // The tint is painted on the element that draws the field, so it cannot reach the results panel
  assert.doesNotMatch(loading, /position:\s*absolute|inset:/);
});

test("nothing stripes, travels or claims a share of a total", () => {
  // The travelling striped pass was the macOS reading he named. No band element over the field, no keyframe, no travel.
  assert.doesNotMatch(FIELD, /\.urlbar-background::after/);
  assert.doesNotMatch(FIELD, /@keyframes/);
  assert.doesNotMatch(FIELD, /background-position|background-size/);
  assert.doesNotMatch(FIELD, /linear-gradient/);
  // Nor a progress node on the side that builds the band
  assert.doesNotMatch(JS, /"progress"|class="progress"|percent/i);
});

test("the band says where the load is going, and stays out of the results", () => {
  // The destination and the glyph are the whole of it (row أ7), and it is hidden while the reader is choosing
  // The band sits inside the field's own box (inset: 0), so it cannot hang over the page or the results
  assert.match(BAND, /#urlbar-loading-band \{[^}]*position: absolute;[^}]*inset: 0;/);
  assert.match(BAND, /#urlbar-loading-band\[loading\] \{\s*display: flex;/);
  assert.match(BAND, /#urlbar\[breakout-extend\] > #urlbar-loading-band \{\s*display: none;/);
  assert.match(BAND, /#urlbar-loading-band > \.info \{[^}]*info\.svg/);
  assert.match(BAND, /#urlbar-loading-band > \.destination \{[^}]*text-overflow: ellipsis;/);
});

test("both read the tab's own load state, never the network", () => {
  assert.match(block(`${TRIGGER} #urlbar > .urlbar-background {`), /#reload-button\[displaystop\]/);
  assert.match(block(`${TRIGGER} #urlbar > .urlbar-background {`), /\.tabbrowser-tab\[selected\]\[busy\]/);
  assert.doesNotMatch(BARE, /#stop-button/);
  // The band's own state comes from webProgress.isLoadingDocument, the same one that puts the stop on the reload button
  assert.match(JS, /isLoadingDocument/);
});

test("no motion is left to gate on reduced motion", () => {
  // The state is a colour and two facts, so there is nothing to turn off
  assert.doesNotMatch(FIELD, /prefers-reduced-motion/);
});
