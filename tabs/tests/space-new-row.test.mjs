// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Adding a space from the strip (owner, 2026-12-21: the chip did not say it held one, so adding a space was one guess
// deep in its panel; then "الترتيب الطبيعي يعم": the natural order). The panel carries the add card itself, beside the
// rail of spaces, and it calls the same addSpace the sidebar's New space row and the space menu's item call: one
// command, three ways in. Every one of them goes through run(), so a failure says which command failed instead of
// ending in a log (source audit, 2026-12-21).
//
// This file described the branch's own button in the chip's row until 2026-12-22. Main's panel replaced that row with
// the add card inside the panel's content box, and the owner chose main's design on 2026-12-22, so the assertions here
// follow the panel that is in the tree: the coverage is the same, the shape is the one that shipped.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const module = readFileSync(new URL('../SadimSpaces.sys.mjs', import.meta.url), 'utf8');
const code = module.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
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


/** The text from `marker` to the first `{` after it: one rule's selector. */
function selectorAfter(text, marker) {
  const at = text.indexOf(marker);
  if (at < 0) {
    return null;
  }
  const open = text.indexOf('{', at);
  const close = text.indexOf('}', at);
  if (open < 0 || (close >= 0 && close < open)) {
    return null;
  }
  return text.slice(at, open);
}

test("the add card is built in the panel's own row, with the plus the panel card carries", () => {
  const panel = method('openChipMenu');
  assert.ok(panel, 'SadimSpaces opens the panel');
  assert.match(panel, /add\.id = "sadim-space-panel-new"/, 'the card has its own id');
  assert.match(panel, /ICON_URL\("plus"\)/, 'the card carries the plus the rail of spaces does not');
  assert.match(panel, /setAttributes\(addName, "sadim-spaces-new"\)/, 'the card has a name for a screen reader');
  assert.match(panel, /content\.append\(add\)/, "the card goes in the panel's content row");
});

test('the natural order: the rail of spaces first, the add card after it, and nothing of the space inside the list', () => {
  const panel = method('openChipMenu');
  const rail = panel.indexOf('content.append(rail)');
  const add = panel.indexOf('content.append(add)');
  assert.ok(rail > 0 && add > rail, 'the spaces come before the card that adds one');
  assert.match(panel, /rail\.replaceChildren\(\.\.\.cards\);/, 'the list holds the spaces and nothing else');
  assert.doesNotMatch(panel, /rail\.append\(add\)/, 'the add card is not a row of the list');
});

test('the add card runs the command the sidebar row and the menu item run', () => {
  const ways = module.split('this.run(win, "New space", () => this.addSpace(win))').length - 1;
  assert.equal(ways, 3, "the panel's add card, the tab menu's item and the space menu's item");
  assert.doesNotMatch(code, /\.catch\(console\.error\)/, 'no spaces command ends in a log nobody reads');
});

test('every spaces command goes through run, so a failure can name it', () => {
  for (const what of ['Spaces', 'New space', 'Move to Space', 'Edit space', 'Remove space']) {
    assert.match(module, new RegExp(`this\\.run\\(win, "${what}"`), `${what} is reported when it fails`);
  }
  assert.match(module, /async run\(win, what, task\) \{/, 'one place does the reporting');
  assert.match(module, /async showFailure\(win\) \{/, 'and one place shows it');
});

test('one switcher per layout: the chip is built for the layout the window is in, and the other one goes', () => {
  const chips = method('buildChips');
  assert.match(
    chips,
    /const vertical = Services\.prefs\.getBoolPref\(PREFS\.verticalTabs, false\);/,
    'the layout decides which chip the window carries'
  );
  assert.match(
    chips,
    /\["sadim-space-chip-row", doc\.querySelector\("#TabsToolbar > \.toolbar-items"\), !vertical\]/,
    'the tab row chip is wanted only with horizontal tabs'
  );
  assert.match(
    chips,
    /\["sadim-space-chip-side", doc\.getElementById\("sidebar-container"\), vertical\]/,
    'the sidebar chip only with vertical tabs'
  );
  assert.match(
    chips,
    /const existing = doc\.getElementById\(id\);\s*if \(!wanted \|\| !parent\) \{\s*existing\?\.remove\(\);\s*continue;/,
    'a chip the layout does not want is taken away, not left behind'
  );
  // And the window is given the chip for the layout it is now in, because the pref has a handler that rebuilds them
  assert.match(module, /const onLayout = \(\) => this\.buildChips\(win\);/, 'the layout pref has a handler');
  assert.match(
    module,
    /Services\.prefs\.addObserver\(PREFS\.verticalTabs, onLayout\);/,
    'the handler is registered on the layout pref'
  );
  assert.match(
    module,
    /Services\.prefs\.removeObserver\(PREFS\.verticalTabs, onLayout\);/,
    'and taken off when the window goes'
  );
  // The switcher stays the sidebar's: off by default, on only where the sidebar is a column
  assert.match(css, /#sadim-spaces \{ display: none; \}/, 'the switcher is off by default');
  assert.match(
    css,
    /@media -moz-pref\("sidebar\.verticalTabs"\) \{ #sidebar-container \{ flex-direction: column;/,
    'and on only where the sidebar is a column'
  );
});

test("the strip's head row is real: the chip and the tab's plus live in it", () => {
  const chips = method('buildChips');
  assert.match(chips, /head\.id = "sadim-space-head"/, 'the row the CSS describes is built');
  assert.match(
    chips,
    /head\.append\(this\.buildNewTabButton\(win\), chip\)/,
    "the row holds the tab's plus and the chip"
  );
  assert.match(chips, /parent\.prepend\(head\)/, "the row is what goes at the top of the sidebar");
  assert.doesNotMatch(
    chips,
    /buildNewSpaceButton/,
    "adding a space stays in the chip's panel (the owner's choice, 2026-12-22), not a button beside the chip"
  );
  assert.match(
    chips,
    /const head = doc\.getElementById\("sadim-space-head"\);\s*if \(head && !head\.querySelector\("#sadim-space-chip-side"\)\) \{\s*head\.remove\(\);/,
    'the row goes with the chip, so the other layout leaves no empty head behind'
  );

  const tab = method('buildNewTabButton');
  assert.ok(tab, 'SadimSpaces builds the tab\'s plus');
  assert.match(tab, /button\.id = "sadim-space-head-newtab"/, 'the tab\'s plus has its own id');
  assert.match(tab, /ICON_URL\("plus"\)/, "the tab's plus carries the same plus as the space's");
  assert.match(tab, /"sadim-spaces-newtab-button"/, 'it carries a name for a screen reader');
  assert.match(tab, /this\.openNewTab\(win\)/, "it runs the one new-tab method, not a second copy of what it does");
  assert.match(method('openNewTab'), /cmd_newNavigatorTab/, "the command is the one Firefox's own row runs");
});

test('one new tab button in the sidebar, and it is at the top', () => {
  // The head's plus is drawn while the sidebar is expanded, at the chip's size and corner
  assert.match(
    css,
    /#sidebar-container\[sidebar-launcher-expanded\] > #sadim-space-head > #sadim-space-head-newtab:not\(\[hidden\]\) \{ display: flex; \}/,
    'the head draws both buttons while the sidebar is expanded'
  );
  // Firefox's "+ New Tab" row at the end of the list goes while the head is drawn, keyed on the same state
  const hide = selectorAfter(
    css,
    ':root:not([customizing]):has(#sidebar-container[sidebar-launcher-expanded]:not([hidden])) :has(#tabbrowser-tabs[orient="vertical"][expanded]) :is(#vertical-tabs-newtab-button'
  );
  assert.ok(hide, "the list's own row is hidden while the head is drawn");
  assert.ok(hide.includes('#vertical-tabs-newtab-button'), "the rule names the list's row");
});
