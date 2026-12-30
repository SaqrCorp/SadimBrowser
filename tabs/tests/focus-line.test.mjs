// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Focus mode's compact line (owner, 2026-12-17, second round; the internal focus-mode decision): 24 px, no field at rest,
// the host and its shield centred, back and reload within reach, a load that tints the line, the field unfolding from the host.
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
  // The field and the host cross-fade: the field is out of sight until the line has grown or the field unfolds
  assert.match(section, /#sadim-focus-host \{\s*display: flex;\s*\}/);
  assert.match(section, /&:not\(\[sadim-focus-grown="true"\], \[sadim-focus-unfolded\]\) #urlbar \{\s*opacity: 0;\s*pointer-events: none;/);
  assert.match(section, /&:is\(\[sadim-focus-grown="true"\], \[sadim-focus-unfolded\]\) #sadim-focus-host \{\s*opacity: 0;\s*visibility: hidden;\s*pointer-events: none;/);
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

test('a load tints the line instead of drawing a bar along its bottom edge, in place of reload and stop', () => {
  // The bar is gone rather than restyled (owner, 2026-12-21: it read as a Chrome loading bar from 2015): no 1 px
  // load element, no drawn fraction, and no progress listener feeding either.
  assert.doesNotMatch(css, /#sadim-focus-load\b/);
  assert.doesNotMatch(focus, /sadim-focus-load"|drawLoad|--sadim-focus-load|onProgressChange/);
  // The line's own surface takes the accent mixed into the room, and only while the line is folded
  assert.match(section, /&\[sadim-focus-loading\]:not\(\[sadim-focus-grown\]\) #nav-bar \{\s*background-color: color-mix\(in srgb, var\(--sadim-accent\) 26%, transparent\);/);
  assert.match(section, /#nav-bar \{\s*transition: background-color 200ms cubic-bezier\(0, 0, 0\.58, 1\);/);
  assert.match(section, /&\[sadim-focus-loading\] #stop-reload-button \{\s*display: none;/);
  assert.match(focus, /root\.setAttribute\("sadim-focus-loading", "true"\);/);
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
  assert.ok(section.includes('transition: background-color 200ms'));
  // No width or height moves: back and reload slide by opacity and translate
  assert.match(section, /transition: opacity 150ms cubic-bezier\(0\.3, 0, 1, 1\), translate 150ms/);
  assert.doesNotMatch(section, /transition: [^;]*(max-inline-size|inline-size|block-size|width|height)/);
  assert.doesNotMatch(rest, /transition/);
  // The window's move as focus mode turns on or off is skipped too
  assert.match(focus, /const before = changed && animate && !reduced\.matches \? measure\(\) : null;/);
});

test('every motion in focus mode lasts 150 to 250 ms and none starts with a jump', () => {
  // A curve's starting speed as a multiple of its average: cubic-bezier(0, 0, 0, 1) starts infinitely fast and
  // covers 40% of a 200 ms move in its first frame (docs/research/2026-12-18-focus-mode-motion.md).
  const startSpeed = ([x1, y1, x2, y2]) => (x1 || y1 ? y1 / x1 : y2 / x2);
  const curves = [...`${section}\n${focus}`.matchAll(/cubic-bezier\(([^)]+)\)/g)].map((m) => m[1].split(',').map(Number));
  assert.ok(curves.length >= 10);
  for (const curve of curves) {
    assert.ok(startSpeed(curve) < 2, `cubic-bezier(${curve.join(', ')})`);
  }
  for (const [, value] of section.matchAll(/transition: ([^;]+);/g)) {
    if (value == 'none') {
      continue;
    }
    // Split between transitions, not inside a cubic-bezier()
    for (const part of value.split(/,\s*(?![^()]*\))/)) {
      if (part.startsWith('visibility')) {
        continue;
      }
      const ms = Number(part.match(/(\d+)ms/)[1]);
      assert.ok(ms >= 150 && ms <= 250, part);
    }
  }
  // The unfold and the window's move take focus mode's own curve
  assert.match(focus, /easing: FOCUS_MOTION\.ENTER/);
  assert.match(focus, /const options = \{ duration: FOCUS_MOTION\.MOVE, easing: FOCUS_MOTION\.ENTER \};/);
});

test("turning focus mode on or off moves the window's parts by transform and opacity only, and the page never leaves a gap", () => {
  const flip = focus.slice(focus.indexOf('const flip = '), focus.indexOf('let wasActive'));
  const frames = [...flip.matchAll(/^.*\{ transform: .*$/gm)].map((m) => m[0]);
  assert.ok(frames.length >= 5);
  const properties = new Set(frames.flatMap((frame) => [...frame.matchAll(/(\w+): /g)].map((m) => m[1])));
  assert.deepEqual([...properties].sort(), ['opacity', 'transform']);
  // The page keeps its old size past its end edge until the move ends, the right one or the left in Arabic, so the
  // side its lines start from stays put; settle gives both sides back
  assert.match(flip, /const end = win\.RTL_UI \? "marginLeft" : "marginRight";\s*page\.style\[end\] = `\$\{parseFloat\(style\[end\]\) - wider\}px`;/);
  assert.match(focus, /for \(const side of \["margin-left", "margin-right", "margin-bottom"\]\) \{\s*page\.style\.removeProperty\(side\);/);
  // The frame stays over the page while it moves, and the sidebar leaves in the same move as the page
  assert.match(css, /:root\[sadim-focus-moving\] :is\(#navigator-toolbox, #sidebar-container\) \{\s*position: relative;\s*z-index: var\(--browser-area-z-index-toolbox-while-animating\);/);
  assert.match(section, /&\[sadim-focus-moving\] #sidebar-container \{\s*transition: none;/);
});

test('the shield sits in the host group, beside the host whatever the title, and gives way with it', () => {
  assert.match(focus, /site\.append\(shield, name\);/);
  assert.match(focus, /words\.append\(site, title\);/);
  assert.match(css, /&\[sadim-focus-title\] \{[^}]*\.sadim-focus-title \{\s*opacity: 1;\s*\}\s*\.sadim-focus-site \{\s*opacity: 0;/);
});

test('the page takes the window: the line floats over it, and the line at rest is the host alone', () => {
  // Owner, 2026-12-21: a focus mode that reserves a strip is a slightly shorter normal window. The page's card reaches
  // the window's edge, the room gives up its top inset, and the line is laid over the page rather than above it.
  assert.match(
    section,
    /#navigator-toolbox \{\s*position: absolute;\s*inset-block-start: 0;\s*[\s\S]*?inset-inline: var\(--sadim-inset, 0px\);[\s\S]*?border-start-start-radius: var\(--sadim-panel-radius, 0px\);\s*border-start-end-radius: var\(--sadim-panel-radius, 0px\);\s*z-index: 5;/,
    'the line is laid over the page instead of holding a strip of the window'
  );
  assert.match(
    read('theme/browser/themes/shared/sadim/browser.css'),
    /&\[sadim-focus\] #browser \{\s*padding-block-start: 0;\s*\}/,
    "the room's top inset goes with the strip, in the file that sets the room's padding"
  );
  assert.match(
    section,
    /#sadim-focus-leave,\s*#PanelUI-button \{\s*display: none;\s*\}/,
    'at rest the line carries the host and nothing else; the leave button and the menu come in with the line'
  );
});

test('at rest the chip stays, dimmed: the mode has something to recognise it by, and a way back in', () => {
  // Owner, 2026-12-30: a mode that leaves nothing on screen can only be remembered. The chip is the tab count, dimmed
  // at the line's start, and a press on it brings the line out.
  assert.match(
    section,
    /#sadim-focus-tabs \{\s*display: flex;\s*opacity: 0\.5;/,
    'the chip is drawn at rest, dimmed'
  );
  assert.match(
    section,
    /#sadim-focus-tabs \{[\s\S]{0,400}?&:is\(:hover, :focus-visible\) \{\s*opacity: 1;/,
    'and comes up to full strength under the pointer or the keyboard'
  );
  assert.match(
    focus,
    /if \(!doc\.documentElement\.hasAttribute\(GROWN\)\) \{\s*this\.revealLine\(win\);\s*return;/,
    'a press on the chip brings the line out instead of opening the tab list'
  );
  assert.match(
    focus,
    /revealLine\(win\) \{[\s\S]{0,300}?root\.setAttribute\(GROWN, "true"\);/,
    'and the line it brings out is the line the pointer would have brought'
  );
});

test('Escape leaves the mode, and the fields and menus keep their own Escape', () => {
  // Owner, 2026-12-30: the line folding back left a person in a mode with no visible way out - the leave control lives
  // inside the line that had just gone. One press of Escape leaves; a menu, a panel or a text field keeps its Escape.
  assert.match(
    focus,
    /event\.key == "Escape" && !popupOpen\(\) && !fieldHasKey\(doc\.activeElement\)/,
    'Escape leaves when nothing else has it'
  );
  assert.match(
    focus,
    /fieldHasKey\(doc\.activeElement\)\) \{[\s\S]{0,1400}?this\.toggle\(\);/,
    'and the mode goes off'
  );
  assert.match(
    focus,
    /const fieldHasKey = node =>[\s\S]{0,200}?closest\?\.\("input, textarea, \[contenteditable\]/,
    'a text field keeps Escape: the address puts the address back, a search empties'
  );
});

test('entering shows the line for a moment, then it folds to the chip', () => {
  // Owner, 2026-12-30: being shown nothing on entry is the part that reads as broken.
  assert.match(focus, /const ENTER_REVEAL = 2000;/, "the moment is the line's own 2 s");
  assert.match(
    focus,
    /if \(active\) \{[\s\S]{0,400}?root\.setAttribute\(GROWN, "true"\);\s*enterTimer = win\.setTimeout\(\(\) => \{\s*enterTimer = null;\s*if \(!busy\(\)\) \{\s*hide\(\);/,
    'entering brings the line out, and it folds again unless the pointer is on it'
  );
});
