// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Focus mode's compact line (owner, 2026-12-17, second round; the internal focus-mode decision): 24 px, no field at rest,
// the host and its shield centred, back and reload within reach, a 1 px load line, the field unfolding from the host.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('tabs/tabs.css'));
const focus = read('tabs/SadimFocus.sys.mjs');
const section = css.slice(css.indexOf(':root[sadim-focus] {'), css.indexOf('#sadim-focus-hint .sadim-focus-hint-box'));

test('the line is 24 px with a 22 px field', () => {
  assert.match(section, /--urlbar-min-height: 22px;/);
  assert.match(section, /#nav-bar \{[^}]*block-size: 24px;[^}]*padding-block: 0;/);
});

test('at rest: no field, the host in its place, 12 px, a soft fill on hover and no border', () => {
  assert.match(section, /&:not\(\[sadim-focus-grown\], \[sadim-focus-unfolded\]\) \{\s*#urlbar \{\s*opacity: 0;\s*pointer-events: none;\s*\}\s*#sadim-focus-host \{\s*display: flex;/);
  const host = section.slice(section.indexOf('  #sadim-focus-host {'));
  assert.match(host, /border: none;/);
  assert.match(host, /background: none;/);
  assert.match(host, /font-size: 12px;/);
  assert.match(host, /&:hover \{\s*background-color: var\(--toolbarbutton-hover-background\);/);
  // Centred with logical insets, so an Arabic window centres it the same way
  assert.match(host, /inset-inline: 0;\s*margin-inline: auto;/);
  assert.doesNotMatch(host.slice(0, host.indexOf('.sadim-focus-shield')), /\b(left|right):/);
  assert.match(section, /\.sadim-focus-name \{\s*unicode-bidi: isolate;/);
  assert.match(focus, /name\.dir = text \? "ltr" : "auto";/);
});

test('back and reload stay reachable by keyboard at rest and come in near the line start', () => {
  assert.match(section, /:is\(#back-button, #stop-reload-button\) \{\s*box-sizing: border-box;\s*max-inline-size: 1px;/);
  assert.match(section, /&\[sadim-focus-near\],\s*#nav-bar:has\(:is\(#back-button, #reload-button, #stop-button\):focus-visible\)/);
  assert.match(focus, /nearLineStart\(\{ x: event\.clientX, y: event\.clientY \}, box\)/);
});

test('a load is a 1 px accent line along the bottom edge, in place of reload and stop', () => {
  assert.match(section, /#sadim-focus-load \{[^}]*inset-block-end: 0;\s*block-size: 1px;\s*background-color: var\(--sadim-accent\);/);
  assert.match(section, /&\[sadim-focus-loading\] #stop-reload-button \{\s*display: none;/);
  assert.match(focus, /root\.style\.setProperty\("--sadim-focus-load", String\(fraction\)\)/);
  // A remote tab's progress comes with no webProgress, so the line must not ask for one
  assert.match(focus, /onProgressChange\(webProgress, request, curSelf, maxSelf, curTotal, maxTotal\) \{\s*if \(root\.hasAttribute\("sadim-focus-loading"\)\) \{/);
});

test('the field unfolds from the host in 150 ms, by clip only, and not at all under reduced motion', () => {
  assert.match(focus, /if \(reduced\.matches \|\| !from\.width\) \{\s*return;/);
  assert.match(focus, /duration: FOCUS_LINE\.UNFOLD/);
  assert.match(focus, /clipPath: `inset\(0 \$\{right\}px 0 \$\{left\}px round 4px\)`/);
  // A click, the focus keys and typing unfold; Escape and leaving the field fold
  assert.match(focus, /host\.addEventListener\("click", \(\) => \{\s*unfold\(\);\s*gURLBar\.focus\(\);\s*gURLBar\.select\(\);/);
  assert.match(focus, /input\.addEventListener\("input", unfold\);/);
  assert.match(focus, /input\.addEventListener\("blur", fold\);/);
  assert.match(focus, /event\.key == "Escape" && unfolded\(\)/);
});

test('every motion in focus mode is gated on reduced motion', () => {
  // Drop each reduced-motion block, braces balanced; no transition may be left outside one.
  const head = '@media (prefers-reduced-motion: no-preference) {';
  let rest = section;
  for (let at = rest.indexOf(head); at >= 0; at = rest.indexOf(head)) {
    let depth = 0;
    let end = at + head.length - 1;
    do {
      depth += rest[end] == '{' ? 1 : rest[end] == '}' ? -1 : 0;
      end++;
    } while (depth > 0);
    rest = rest.slice(0, at) + rest.slice(end);
  }
  assert.ok(section.includes('transition: scale 200ms'));
  // No width or height moves: back and reload slide by opacity and translate
  assert.match(section, /transition: opacity 150ms cubic-bezier\(0\.3, 0, 1, 1\), translate 150ms/);
  assert.doesNotMatch(section, /transition: [^;]*(max-inline-size|inline-size|block-size|width|height)/);
  assert.doesNotMatch(rest, /transition/);
});

test('the shield sits in the host group, beside the host whatever the title, and gives way with it', () => {
  assert.match(focus, /site\.append\(shield, name\);/);
  assert.match(focus, /words\.append\(site, title\);/);
  assert.match(css, /&\[sadim-focus-title\] \{[^}]*\.sadim-focus-title \{\s*opacity: 1;\s*\}\s*\.sadim-focus-site \{\s*opacity: 0;/);
});
