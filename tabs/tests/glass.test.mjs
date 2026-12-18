// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The glass frame of the sidebar layout (owner, 2026-12-16; internal design-system notes section 1.4): a translucent tone over
// the blurred picture, a thin light line, no shadow, and text that keeps 4.5:1 over a black and a white picture.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('theme/toolkit/themes/shared/sadim/tokens.css'));
const tabs = strip(read('tabs/tabs.css'));

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const over = (top, alpha, bottom) => top.map((c, i) => c * alpha + bottom[i] * (1 - alpha));
const pair = (name) => {
  const m = tokens.match(new RegExp(`--${name}: light-dark\\(([^;]+)\\);`));
  assert.ok(m, name);
  return m[1].split(/,\s*(?=(?:#|rgb))/).map((s) => s.trim());
};
const rgba = (s) => {
  const m = s.match(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/);
  assert.ok(m, s);
  return { color: m.slice(1, 4).map(Number), alpha: Number(m[4]) };
};

test('text on the frame glass keeps 4.5:1 over a black and a white picture, light and dark', () => {
  const [glassLight, glassDark] = pair('sadim-glass').map(rgba);
  const [textLight, textDark] = pair('sadim-text').map(hex);
  const [mutedLight, mutedDark] = pair('sadim-glass-text-muted').map(hex);
  for (const picture of [[0, 0, 0], [255, 255, 255]]) {
    const light = over(glassLight.color, glassLight.alpha, picture);
    const dark = over(glassDark.color, glassDark.alpha, picture);
    for (const [text, surface, label] of [
      [textLight, light, 'light text'],
      [mutedLight, light, 'light muted'],
      [textDark, dark, 'dark text'],
      [mutedDark, dark, 'dark muted'],
    ]) {
      assert.ok(contrast(text, surface) >= 4.5, `${label} on ${picture}: ${contrast(text, surface).toFixed(2)}`);
    }
  }
});

test('glass is translucent with a thin light line, and no shadow anywhere in the tab layouts', () => {
  for (const { alpha } of pair('sadim-glass').map(rgba)) {
    assert.ok(alpha > 0.5 && alpha < 0.9, String(alpha));
  }
  for (const { color } of pair('sadim-glass-line').map(rgba)) {
    assert.deepEqual(color, [255, 255, 255]);
  }
  assert.match(tokens, /--sadim-glass-blur: \d+px;/);
  assert.doesNotMatch(tabs.replace('--tab-box-shadow: none;', ''), /box-shadow|text-shadow|gradient\(|@keyframes/);
});

test('the picture layer is the only blur, and it goes flat without transparency', () => {
  // Focus mode's sidebar over the page is opaque: Gecko does not blur a content process's page under a backdrop-filter.
  const blurs = [...tabs.matchAll(/(backdrop-filter|filter): blur\(([^)]+)\)/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(blurs, ['filter var(--sadim-glass-blur']);
  const guards = tabs.match(/@media not \(\(forced-colors\) or \(prefers-contrast\) or \(prefers-reduced-transparency: reduce\)\)/g) || [];
  assert.equal(guards.length, 1);
  assert.match(tabs, /#sadim-frame-picture \{\s*display: none;\s*\}/);
  // The glass frame makes the sidebar transparent and outranks focus mode's opaque fill, so it stays out of focus mode
  const glass = tabs.match(/:root\[sadim-frame-picture\]:not\(([^)]*)\)/);
  assert.ok(glass && glass[1].split(',').map((s) => s.trim()).includes('[sadim-focus]'), 'glass excludes focus mode');
  assert.match(tabs, /:root\[sadim-focus\]:has\(#sidebar-container:not\(\[hidden\]\)\) \{\s*#sidebar-container \{[^}]*background-color: var\(--toolbox-background-color\);/);
  // Logical properties only
  assert.doesNotMatch(tabs, /(margin|padding|border)-(left|right)\b|\b(left|right):/);
});

test('the frame picture follows the new tab, nothing remote, and never in a private window', () => {
  const code = read('tabs/SadimTabs.sys.mjs');
  assert.match(code, /PrivateBrowsingUtils\.isWindowPrivate\(win\)/);
  assert.match(code, /framePictureOf\(/);
  assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest/);
});
