// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The side panels (Karim's feedback of 2026-12-19; tabs/SadimPanels.sys.mjs): every panel resizes by its splitter,
// with the keyboard too, and opens and closes on critically damped springs, translate and clip only, the page and the
// panel on one curve, exits faster than entrances, a fade under reduced motion.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PANEL_SPRINGS, SPRING_REST, springAt, springCurve, springSettles } from '../SadimTabsModel.sys.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const panels = read('tabs/SadimPanels.sys.mjs');
const patch = read('patches/0195-sadim-sidebar-motion.patch');

test('the springs are critically damped: they rise to their rest and never pass it', () => {
  assert.deepEqual({ ...PANEL_SPRINGS }, { SMOOTH: 0.5, MICRO: 0.25 });
  assert.equal(SPRING_REST, 0.001);
  for (const perceptual of Object.values(PANEL_SPRINGS)) {
    let last = 0;
    for (let ms = 0; ms <= 2000; ms++) {
      const x = springAt(perceptual, ms / 1000);
      assert.ok(x >= last - 1e-12 && x <= 1, `${perceptual} s at ${ms} ms: ${x}`);
      last = x;
    }
  }
});

test('in on the smooth spring, 735 ms, and out on the micro one, 368 ms; each within 1% well before its end', () => {
  const smooth = springCurve(PANEL_SPRINGS.SMOOTH);
  const micro = springCurve(PANEL_SPRINGS.MICRO);
  assert.equal(smooth.duration, 735);
  assert.equal(micro.duration, 368);
  const nearly = (perceptual) => springSettles(perceptual, 0.01) * 1000;
  assert.ok(nearly(PANEL_SPRINGS.SMOOTH) > 520 && nearly(PANEL_SPRINGS.SMOOTH) < 540, String(nearly(PANEL_SPRINGS.SMOOTH)));
  assert.ok(nearly(PANEL_SPRINGS.MICRO) > 260 && nearly(PANEL_SPRINGS.MICRO) < 270, String(nearly(PANEL_SPRINGS.MICRO)));
  for (const { easing } of [smooth, micro]) {
    const points = easing.match(/^linear\((.*)\)$/)[1].split(', ').map(Number);
    assert.equal(points.length, 51);
    assert.equal(points[0], 0);
    assert.equal(points.at(-1), 1);
    for (let i = 1; i < points.length; i++) {
      assert.ok(points[i] >= points[i - 1] && points[i] <= 1, easing);
    }
  }
});

test('only translate and clip move, the page keeps its width until the end, and reduced motion fades in place', () => {
  // Every keyframe in the file
  const properties = new Set([...panels.matchAll(/(?:\[|\}, )\{ (\w+): /g)].map((m) => m[1]));
  assert.deepEqual([...properties].sort(), ['clipPath', 'opacity', 'translate']);
  assert.match(panels, /const fade = move\.is \? \[\{ opacity: 0 \}, \{ opacity: 1 \}\] : \[\{ opacity: 1 \}, \{ opacity: 0 \}\];/);
  assert.match(panels, /const FADE = Object\.freeze\(\{ IN: 200, OUT: 150 \}\);/);
  // The energy saver's override too (gReduceMotion), since patch 0195 drops Firefox's own gReduceMotion guards
  assert.match(panels, /const reduced = win\.gReduceMotion \|\| win\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches;/);
  // More room for the panels is an entrance, on the smooth spring; less an exit, on the micro one
  assert.match(panels, /const curve = room > 0 \? SMOOTH : MICRO;/);
  // A part that gets narrower keeps its old width under a clip until the move ends, so nothing is laid out mid-move
  assert.match(panels, /hold\(state, el, \{ minWidth: width, maxWidth: width, \[side\]: `\$\{margin - shrink\}px` \}\);/);
  // The move puts back only what it still holds, so Firefox's limits on the launcher and the panel, set meanwhile,
  // stay; nothing else in the file writes an inline style but the splitter's width
  assert.match(panels, /if \(el\.style\[name\] === ours\) \{\s*el\.style\[name\] = before;/);
  assert.equal([...panels.matchAll(/\bstyle\.(?:minWidth|maxWidth|margin\w*|position|display|left|top|height|zIndex)\s*=/g)].length, 0);
  // A second click turns the move round from where things are drawn
  assert.match(panels, /const from = parts\.map\(el => drawn\(win, el\)\);/);
  assert.match(panels, /for \(const animation of state\.running\) \{\s*animation\.cancel\(\);/);
  // Firefox waits for the move before it hides the launcher
  assert.match(panels, /controller\._ongoingAnimations = animations;/);
});

test("the launcher's tools come in with it, where Firefox would hide them until the move ends", () => {
  assert.match(panels, /const TOOLS_WHILE_MOVING = ":host\(\[sadim-panels-moving\]\) moz-button\[view\] \{ visibility: visible !important; \}";/);
  assert.match(panels, /const sheet = new win\.CSSStyleSheet\(\);\s*sheet\.replaceSync\(TOOLS_WHILE_MOVING\);/);
  assert.match(panels, /markMoving\(win, state, true\);\n\s*await Promise\.allSettled/);
  // Off before each move measures where things land, and off when it ends
  assert.equal(panels.match(/markMoving\(win, state, false\);/g).length, 2);
});

test('each splitter is a focusable separator: arrows move its edge 16 px, 64 px with Shift, Home and End go to the ends', () => {
  assert.match(panels, /const STEP = 16;/);
  assert.match(panels, /const BIG_STEP = 64;/);
  assert.match(panels, /splitter\.setAttribute\("tabindex", "0"\);\s*splitter\.setAttribute\("role", "separator"\);/);
  for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
    assert.match(panels, new RegExp(`case "${key}":`));
  }
  // The width goes where Firefox's own drag puts it, so the session and the next window keep it
  assert.match(panels, /state\.expandedLauncherWidth = width;/);
  assert.match(panels, /target\.style\.width = `\$\{width\}px`;/);
  for (const locale of ['en-US', 'ar']) {
    const ftl = read(`tabs/locales/${locale}/tabs.ftl`);
    for (const id of ['sadim-panel-splitter', 'sadim-sidebar-splitter']) {
      assert.match(ftl, new RegExp(`^${id} =\\n    \\.aria-label = \\S`, 'm'), `${locale} ${id}`);
    }
  }
});

test('patch 0195 hands every panel move to SadimPanels, and unloads a closed panel only once it has gone', () => {
  assert.match(patch, /^\+  "moz-src:\/\/\/browser\/components\/sadimtabs\/SadimPanels\.sys\.mjs"$/m);
  assert.match(patch, /^\+    if \(!document\.documentElement\.hasAttribute\("sidebar-expand-on-hover"\)\) \{\n\+      return SadimPanels\.animate\(window\);/m);
  assert.equal(patch.match(/^-.*!window\.gReduceMotion/gm).length, 2);
  assert.match(patch, /^\+    if \(this\.sidebarRevampEnabled && this\._animationEnabled\) \{\n\+      SadimPanels\.animate\(window\);/m);
  assert.match(patch, /^\+    if \(motion\) \{\n\+      motion\.then\(unload\);/m);
  assert.match(read('patches/README.md'), /^\| `0195-sadim-sidebar-motion\.patch` \| /m);
  assert.match(read('tabs/moz.build'), /"SadimPanels\.sys\.mjs"/);
});

test("the side panel button shows only where the tabs are in the sidebar", () => {
  // Owner, 2026-12-21: the side panel button appears only in vertical mode. Firefox's panel and its splitter stay in
  // SadimPanels' parts, so History, Bookmarks and an add-on with a sidebar_action keep somewhere to draw and Ctrl+H
  // keeps working; what goes is the invitation to open them from the toolbar in the horizontal layout.
  const css = read('tabs/tabs.css');
  const at = css.indexOf('@media not -moz-pref("sidebar.verticalTabs") {');
  const rule = css.slice(at, css.indexOf("}", css.indexOf("#sidebar-button {", at)) + 1);
  assert.match(rule, /#sidebar-button \{\s*display: none;/);
  assert.match(panels, /"sidebar-box",\s*"sidebar-splitter"/);
});
