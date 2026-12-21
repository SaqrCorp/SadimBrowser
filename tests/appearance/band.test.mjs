/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The loading band (row أ7): theme/browser/themes/shared/sadim/urlbar.css and the LoadingBand that builds it in
// features/SadimUrlbar.sys.mjs, without a browser. The built-browser numbers for the same row are
// tests/appearance/test_urlbar_built.py, checks 2.1 to 2.9; this file is what can fail in a second, on every pull
// request, and it holds the two things the numbers cannot see: that the band is built from the load state Firefox
// actually flips, and that its contrast comes from the tokens rather than from a hex someone liked.
//   node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CSS = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/urlbar.css"), "utf8");
const JS = readFileSync(join(REPO, "features/SadimUrlbar.sys.mjs"), "utf8");
const TOKENS = readFileSync(join(REPO, "theme/toolkit/themes/shared/sadim/tokens.css"), "utf8");

function block(selector, source = CSS) {
  const at = source.indexOf(selector);
  assert.notEqual(at, -1, `no rule for ${selector}`);
  return source.slice(at, source.indexOf("}", source.indexOf("{", at)) + 1);
}

// WCAG contrast from two resolved colours: the same maths the built-browser check does in Python.
function parse(hex) {
  const h = hex.trim().replace("#", "");
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}
function luminance([r, g, b]) {
  const f = c => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("the band is built by the address bar's own script, under the field", () => {
  assert.match(JS, /band\.id = "urlbar-loading-band"/);
  assert.match(JS, /urlbar\.append\(band\)/, "inside #urlbar: the field is its containing block");
  const band = block("#urlbar-loading-band {");
  assert.match(band, /position:\s*absolute/);
  assert.match(band, /inset-block-start:\s*calc\(100% \+ 2px\)/, "hangs from the field's bottom edge");
  assert.match(band, /block-size:\s*22px/, "a fixed height, so check 2.2's spread is 0");
});

test("it carries the destination, the glyph and the block, and nothing else", () => {
  const cls = [...JS.matchAll(/html\("span",\s*"([a-z]+)"\)/g)].map(m => m[1]);
  assert.deepEqual(cls.sort(), ["destination", "info", "progress"]);
  const glyph = block("#urlbar-loading-band > .info {");
  assert.match(glyph, /background-image:\s*url\("chrome:\/\/browser\/skin\/sadim\/icons\/info\.svg"\)/);
  // The file paints with context-fill (Saqr Icons' own drawing, unchanged), so it is a background image with the
  // fill handed to it, not a mask: a mask of this file paints nothing, in Firefox or anywhere else.
  assert.match(glyph, /-moz-context-properties:\s*fill/);
  assert.match(glyph, /fill:\s*currentColor/);
  assert.doesNotMatch(glyph, /mask-image/);
  assert.match(block("#urlbar-loading-band > .progress {"), /repeating-linear-gradient\(/, "the striped block");
});

test("the destination is the host the load goes to, with its port", () => {
  // displayHost drops the port, and a page on 127.0.0.1:8765 then names a host that is not where the load goes:
  // the built check looks for the port it served the fixture from.
  const name = JS.slice(JS.indexOf("  name() {"));
  const body = name.slice(0, name.indexOf("\n  }"));
  assert.match(body, /host = this\.win\.gBrowser\.currentURI\.host;/, "the port is part of it");
  assert.doesNotMatch(body, /displayHost/, "displayHost is not the destination");
  assert.match(block("#urlbar-loading-band > .destination {"), /text-overflow:\s*ellipsis/);
  assert.match(block("#urlbar-loading-band > .destination {"), /min-inline-size:\s*0/, "it gives way, not the block");
});

test("the state it reads is the one that flips", () => {
  // The band is not a timer and not the network: it is webProgress.isLoadingDocument, the same state that makes
  // #reload-button carry displaystop, so the band and the stop cannot disagree.
  const state = JS.slice(JS.indexOf("onStateChange(webProgress)"));
  assert.match(state.slice(0, 900), /webProgress\.isLoadingDocument/, "the load state, not a guess");
  assert.match(state.slice(0, 900), /toggleAttribute\("loading", true\)/);
  assert.match(state.slice(0, 900), /toggleAttribute\("loading", false\)/, "removed when the load ends, not faded");
  assert.match(state.slice(0, 900), /isTopLevel/, "a subframe's load is not the tab's");
  assert.match(block("#urlbar-loading-band {"), /display:\s*none/, "absent by default: check 2.9's instant page");
  assert.match(block("#urlbar-loading-band[loading] {"), /display:\s*flex/);
});

test("the panel wins while it is open", () => {
  assert.match(block("#urlbar[breakout-extend] > #urlbar-loading-band {"), /display:\s*none/);
});

test("the block creeps and never arrives", () => {
  const at = CSS.indexOf("@keyframes sadim-band-progress {");
  assert.notEqual(at, -1, "urlbar.css has no sadim-band-progress");
  const frames = CSS.slice(at, CSS.indexOf("\n}", at) + 2);
  assert.match(frames, /inline-size:\s*0/, "it starts at nothing");
  assert.match(frames, /inline-size:\s*90%/, "and stops short of the end, because a load has no total");
  assert.doesNotMatch(frames, /inline-size:\s*100%/, "a block that arrives claims a share of a total nobody knows");
  const rule = block("#urlbar-loading-band > .progress {");
  assert.match(rule, /animation:\s*sadim-band-progress\s+3s\s+linear\s+forwards/);
  assert.match(rule, /inline-size:\s*0/);
  assert.match(rule, /var\(--sadim-on-room-muted\)/, "grey, the room's muted text, not the brand tone");
  assert.doesNotMatch(rule, /--sadim-accent/);
});

test("its words are legible on its own ground, in both halves of the pair", () => {
  // Read from the tokens rather than from a hex here: --sadim-on-room and --sadim-room-island-ground are a
  // light-dark() pair, and the browser window declares color-scheme: dark, so the dark half is what a light scheme
  // gets too. Both are checked, so a change to either side fails here instead of in a screenshot nobody took.
  const onRoom = TOKENS.match(/--sadim-on-room:\s*light-dark\(([^)]+)\)/);
  const island = TOKENS.match(/--sadim-room-island-ground:\s*light-dark\(([^)]+)\)/);
  assert.ok(onRoom && island, "both tokens are still a light-dark() pair");
  const sides = value => value.split(",").map(s => s.trim());
  const [text, ground] = [sides(onRoom[1]), sides(island[1])];
  for (const i of [0, 1]) {
    const ratio = contrast(parse(text[i]), parse(ground[i]));
    assert.ok(ratio >= 4.5, `band text ${text[i]} on ${ground[i]} is ${ratio.toFixed(2)}:1, under 4.5`);
  }
});

test("the band is the treatment, and the field's own wash is still not a progress bar", () => {
  // The two are separate on purpose: the wash is the field's background and never has a width (owner, 2026-12-20),
  // and the block above is a band under the field that grows and stops short. A change that puts the width back on
  // the wash is a regression of that decision, not a fix of this row.
  const wash = block("#urlbar > .urlbar-background::after {");
  assert.doesNotMatch(wash, /(^|\n)\s*width:/);
  assert.match(CSS, /#urlbar-loading-band > \.progress \{/);
});
