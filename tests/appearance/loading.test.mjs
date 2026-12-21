/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The address bar's loading treatment (theme/browser/themes/shared/sadim/urlbar.css), without a browser: it must be
// indeterminate, driven by the field's own background, tied to the tab's load state, and still without movement when
// the system asks for reduced motion.
//   node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CSS = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/urlbar.css"), "utf8");

// the rule block whose selector ends with the given text, up to its closing brace
function block(selector) {
  const at = CSS.indexOf(selector);
  assert.notEqual(at, -1, `urlbar.css has no rule for ${selector}`);
  return CSS.slice(at, CSS.indexOf("}", CSS.indexOf("{", at)) + 1);
}

test("the field carries the load, on its own background", () => {
  const rule = block("#urlbar > .urlbar-background::after {");
  assert.match(rule, /position:\s*absolute/);
  assert.match(rule, /inset:\s*0/);
  assert.match(rule, /background-image:\s*linear-gradient\(/);
  assert.match(rule, /opacity:\s*0/, "the band waits invisible");
});

test("the band never claims a share of a total", () => {
  const rule = block("#urlbar > .urlbar-background::after {");
  // travel comes from the background's position, never from the band's size: a growing width is a progress bar
  assert.doesNotMatch(rule, /(^|\n)\s*width:/, "no width on the band");
  const frames = block("@keyframes sadim-field-loading {");
  assert.match(frames, /background-position/, "the pass is a background-position travel");
  assert.doesNotMatch(frames, /\bwidth\b/, "the pass never grows a width");
});

test("the tile is wider than the field, or the travel is zero", () => {
  const rule = block("#urlbar > .urlbar-background::after {");
  const m = rule.match(/background-size:\s*([\d.]+)%/);
  assert.ok(m, "background-size is a percentage");
  assert.ok(Number(m[1]) > 100, `background-size ${m[1]}% leaves no room to travel: percentage background-position ` +
    "resolves against the field minus the image, so at 100% every position is the same place");
  assert.match(rule, /background-repeat:\s*repeat-x/, "the tile repeats so the travel loops without a seam");
});

test("it follows the tab's load state, not the network", () => {
  const rule = block(":root:has(#reload-button[displaystop], #tabbrowser-tabs .tabbrowser-tab[selected][busy]) #urlbar > .urlbar-background::after {");
  assert.match(rule, /opacity:\s*1/);
  assert.match(rule, /animation:\s*sadim-field-loading\s+1\.6s\s+linear\s+infinite/);
});

test("the arrival is faster than the settle, deliberately", () => {
  const idle = block("#urlbar > .urlbar-background::after {");
  assert.match(idle, /transition:\s*opacity\s+200ms/, "out over 200 ms");
  const loading = block(":root:has(#reload-button[displaystop], #tabbrowser-tabs .tabbrowser-tab[selected][busy]) #urlbar > .urlbar-background::after {");
  assert.match(loading, /transition-duration:\s*120ms/, "in over 120 ms: a 300 ms load must show a legible band");
});

test("nothing in the block can drive a share of a total", () => {
  const all = block("#urlbar > .urlbar-background::after {") +
    block(":root:has(#reload-button[displaystop], #tabbrowser-tabs .tabbrowser-tab[selected][busy]) #urlbar > .urlbar-background::after {");
  assert.doesNotMatch(all, /(^|[^-])width:/, "no width");
  assert.doesNotMatch(all, /scaleX/, "no scaleX");
  assert.doesNotMatch(all, /--progress/, "no progress variable");
});

test("it travels inline start to inline end, and Arabic the other way", () => {
  // percentage background-position is measured from the right edge in RTL, so the base rule runs the keyframes
  // backwards to travel left to right, and RTL runs them forwards to travel right to left
  // it must sit on the rule that sets the animation shorthand, which resets the direction
  assert.match(block(":root:has(#reload-button[displaystop], #tabbrowser-tabs .tabbrowser-tab[selected][busy]) #urlbar > .urlbar-background::after {"), /animation-direction:\s*reverse/);
  // the two must differ, and the RTL one must key off the field's own direction rather than the locale, because a
  // locale selector can silently match nothing. Presence is not behaviour: this suite has no browser, so the
  // direction itself was verified in the built browser by measuring the band's centre across the field.
  const rtl = block("#urlbar:dir(rtl) > .urlbar-background::after {");
  assert.match(rtl, /animation-direction:\s*normal/);
  assert.match(block(":root:has(#reload-button[displaystop], #tabbrowser-tabs .tabbrowser-tab[selected][busy]) #urlbar > .urlbar-background::after {"), /animation-direction:\s*reverse/);
});

test("reduced motion keeps the information and drops the movement", () => {
  const rule = block("@media (prefers-reduced-motion: reduce)");
  assert.match(rule, /animation:\s*none/);
  assert.match(rule, /background-color:/, "a still wash instead of travel");
});

test("the field's background keeps Firefox's own box, so the panel has a surface under the results", () => {
  // Firefox positions .urlbar-background itself (absolute, inset 0) and grows it with the results panel. A position
  // here puts it back in flow: on 2026-12-21 the audit measured it 610 by 2 px with "cairo" typed, the list at 51 px
  // with a transparent background, and the page's own text read through the suggestion rows. The band's ::after is
  // absolute, so it needs no positioned ancestor of ours.
  assert.doesNotMatch(CSS, /#urlbar\s*>\s*\.urlbar-background\s*\{[^}]*\bposition\s*:/);
});

test("the field's surface is ours focused too, not only at rest", () => {
  // Firefox swaps to --urlbar-background-background-color-focused on .urlbar:is([focused], [open]) > .urlbar-background
  // (browser/themes/shared/urlbar-searchbar.css), so a theme that sets only the at-rest token gets Firefox's white
  // panel on the room's rows: measured on 2026-12-21, a focused field at rgb(255,255,255) in a dark window.
  const browser = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/browser.css"), "utf8");
  const rule = browser.slice(browser.indexOf(":root:not([lwtheme]) #urlbar {"));
  const block = rule.slice(0, rule.indexOf("}"));
  assert.match(block, /--urlbar-background-background-color: var\(--sadim-room-island\);/);
  assert.match(block, /--urlbar-background-background-color-focused: var\(--sadim-room-island\);/);
});

test("the field's words are ours focused too, and the rows inherit them", () => {
  // Same shape as the surface: Firefox swaps --toolbar-field-text-color for --toolbar-field-text-color-focus on
  // .urlbar:is([focused], [open]) (browser/themes/shared/urlbar/urlbar-searchbar.css), and the input inherits from
  // .urlbar, so an unset focused token left near-black text on the room's island: measured 1.51:1 on 2026-12-21.
  const browser = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/browser.css"), "utf8");
  const rule = browser.slice(browser.indexOf(":root:not([lwtheme]) #urlbar {"));
  const block = rule.slice(0, rule.indexOf("}"));
  assert.match(block, /--toolbar-field-text-color: var\(--sadim-on-room\);/);
  assert.match(block, /--toolbar-field-text-color-focus: var\(--sadim-on-room\);/);
});

test("the chosen row's word is ours, not Firefox's near-black", () => {
  // .urlbarView-row[selected] takes --urlbarview-text-color-selected (browser/themes/shared/urlbar/view-nova.css:148,
  // view-proton.css), and the first row is chosen before the pointer moves, so an unset token put near-black on the
  // room's island on every panel. Measured on 2026-12-21: #urlbar and .urlbarView at rgb(241,237,248), the row at
  // rgb(20,21,27). The rows that are not chosen take no colour of their own and inherit from .urlbarView, which is read
  // from the source rather than measured - the profile had no history, so the only row was the chosen one.
  const browser = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/browser.css"), "utf8");
  const rule = browser.slice(browser.indexOf(":root:not([lwtheme]) #urlbar {"));
  const block = rule.slice(0, rule.indexOf("}"));
  assert.match(block, /--urlbarview-text-color-selected: var\(--sadim-on-room\);/);
});

test("the words on the panel are the room's muted colour, not the light surfaces' one", () => {
  // --sadim-text-muted is light-dark(#535b68, #a8adb6): a pair for the light surfaces. The panel is the room's island,
  // dark in both schemes, so in a light scheme its light half measured 1.75:1 on it (2026-12-21). The host line and the
  // group label - Firefox's own ::before with content: attr(label) - take the room's muted colour instead, which is
  // light in both schemes: 5.65:1 and 4.74:1.
  const css = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/urlbar.css"), "utf8");
  const url = css.slice(css.indexOf(".urlbarView-row:not([selected]) .urlbarView-url {"));
  assert.match(url.slice(0, url.indexOf("}")), /color: var\(--sadim-on-room-muted\);/);
  const label = css.slice(css.indexOf(".urlbarView-row[label]::before {"));
  assert.match(label.slice(0, label.indexOf("}")), /color: var\(--sadim-on-room-muted\);/);
});

test("the browser window says which half of every pair it is", () => {
  // The room is dark in both halves, so the window declares color-scheme dark and every light-dark() inside it resolves
  // to the room's half. Scoped to the browser window: documents in tabs and the picker's own document keep theirs.
  const tokens = readFileSync(join(REPO, "theme/toolkit/themes/shared/sadim/tokens.css"), "utf8");
  assert.match(tokens, /:root\[windowtype="navigator:browser"\]:not\(\[lwtheme\]\) \{\s*color-scheme: dark;/);
});

test("the band is grey, from the room's own palette", () => {
  // The owner asked for grey rather than the brand tone on 2026-12-21. The neutral this theme already draws on the room
  // is --sadim-on-room-muted; the accent is the brand tone he turned down.
  const rule = block("#urlbar > .urlbar-background::after {");
  assert.match(rule, /var\(--sadim-on-room-muted\)/);
  assert.doesNotMatch(rule, /var\(--sadim-accent\)/);
});

// The state that shows the band has to be one that actually flips. #stop-button is hidden with display: none and
// never carries the hidden attribute (measured on a loaded page in the artifact), so :not([hidden]) on it was true
// forever and the band was painted on every page; #reload-button[displaystop] is true only while loading.
test("the band's trigger is a state that actually changes", () => {
  const css = readFileSync(join(REPO, "theme/browser/themes/shared/sadim/urlbar.css"), "utf8");
  assert.doesNotMatch(css, /^:root:has\(#stop-button/m, "the stop button never carries [hidden], so it cannot be the trigger");
  assert.match(css, /:root:has\(#reload-button\[displaystop\]/, "the reload button's displaystop is the loading state");
});
