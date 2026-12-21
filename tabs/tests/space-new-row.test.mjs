// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Adding a space from the strip (owner, 2026-12-21: the chip did not say it held one, so adding a space was one guess
// deep in its panel; then "الترتيب الطبيعي يعم": the natural order). The button sits in the chip's own row, beside it,
// because a control that changes which space you are in lives with the space, and a row that adds a tab lives with the
// tabs. It calls the same addSpace the panel's card and the toolbar's menu item call: one command, three ways in.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const module = readFileSync(new URL('../SadimSpaces.sys.mjs', import.meta.url), 'utf8');
const css = readFileSync(new URL('../tabs.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ');

/** The body of a method: from its name to the next method at the same indent. */
function method(name) {
  const at = module.search(new RegExp(`\\n  (?:async )?${name}\\(`));
  if (at < 0) {
    return null;
  }
  const next = module.indexOf('\n\n  /**', at);
  return module.slice(at, next < 0 ? undefined : next);
}

test('the button is built in the chip\'s own row, with the plus the panel card carries', () => {
  const button = method('buildNewSpaceButton');
  assert.ok(button, 'SadimSpaces has the button');
  assert.match(button, /button\.id = "sadim-space-new"/, 'the button has its own id');
  assert.match(button, /ICON_URL\("plus"\)/, 'the button carries the plus the panel card carries');
  assert.match(button, /"sadim-spaces-new-button"/, 'the button carries its own name for a screen reader');

  const chips = method('buildChips');
  assert.ok(chips, 'SadimSpaces builds the chips');
  assert.match(
    chips,
    /id == "sadim-space-chip-side"[\s\S]*head\.append\(chip, this\.buildNewSpaceButton\(win\)\)[\s\S]*parent\.prepend\(head\)/,
    'the button stands in the chip\'s row, and the row is what goes at the top of the sidebar'
  );
});

test('the natural order: the switcher and its button above the list, and nothing of the space inside it', () => {
  const chips = method('buildChips');
  // The chip and the button are one row at the sidebar's head; the tab list follows it, and the "+ New Tab" row ends
  // the list. Nothing that changes the space is built into the list.
  assert.match(chips, /head\.id = "sadim-space-head"/, 'the switcher has a row of its own');
  assert.doesNotMatch(chips, /chip\.after\(/, 'nothing is inserted into the list beside the chip');
  assert.doesNotMatch(chips, /parent\.prepend\(this\.buildNewSpaceButton/, 'the button is not a sibling of the list');
});

test('the button runs the command the card and the menu item run', () => {
  const row = method('buildNewSpaceButton');
  assert.match(row, /this\.addSpace\(win\)/, 'the button calls addSpace, not a second way to add a space');
  const panel = method('openChipMenu');
  assert.match(panel, /this\.addSpace\(win\)/, "the panel's New space card calls addSpace");
});

test('the button goes with the spaces', () => {
  const render = method('render');
  assert.ok(render, 'SadimSpaces renders the chips');
  assert.match(
    render,
    /getElementById\("sadim-space-new"\)[\s\S]*hidden = !on/,
    'spaces off hides the row, as it hides the chip'
  );
});

test('the row is drawn in the sidebar alone, and not by its launcher', () => {
  assert.match(
    css,
    /\.sadim-space-new \{[^}]*display: none/,
    'the row is off until a layout with a column turns it on'
  );
  assert.match(
    css,
    /#sidebar-container\[sidebar-launcher-expanded\] > #sadim-space-head:not\(\[hidden\]\) \{ display: flex/,
    'the head is a row only in the expanded sidebar'
  );
  assert.match(
    css,
    /#sidebar-container:not\(\[sidebar-launcher-expanded\], \[hidden\]\) > #sadim-space-head > #sadim-space-new \{ display: none/,
    'a sidebar collapsed to its launcher has room for the chip and not for a second button'
  );
  assert.match(
    css,
    /\.sadim-space-new \{[^}]*color: var\(--sadim-on-room-muted/,
    'the row is in the muted tone the "+ New Tab" row speaks in'
  );
});

test('one switcher per layout: the row chip is not built while the strip is in the sidebar', () => {
  const chips = method('buildChips');
  assert.match(chips, /getBoolPref\("sidebar\.verticalTabs"/, 'the chips are built for the layout');
  assert.match(
    chips,
    /\["sadim-space-chip-row", doc\.querySelector\("#TabsToolbar > \.toolbar-items"\), !vertical\]/,
    'the row chip is asked for only in the horizontal layout'
  );
  assert.match(chips, /doc\.getElementById\(id\)\?\.remove\(\)/, 'a chip the layout no longer wants goes');
});
