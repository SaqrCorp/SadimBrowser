// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// One new tab button with vertical tabs (SadimBrowser #128: the owner asked "why there is two '+' buttons?" on
// 2026-12-18). The sidebar's "+ New Tab" row is the window's new tab button, and the toolbar's + goes only while that
// row is drawn, which is while the tabs list is expanded. Keyed on the sidebar being shown alone, a sidebar collapsed
// to its launcher hid the + and drew no row, so the window had no new tab button at all. The two rules have to name
// the same state; tabs/tests/check_browser.py checks the collapsed window itself.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Whitespace is flattened first: a selector spans lines in tabs.css, and a marker has to find it either way.
const css = readFileSync(new URL('../tabs.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ');
const EXPANDED = '#tabbrowser-tabs[orient="vertical"][expanded]';
const SIDEBAR_SHOWN = ':has(#sidebar-container:not([hidden]))';
// The state the row and the toolbar's + are both keyed on (tabs.css, 1ed3875): the sidebar is shown and expanded.
// Keyed on SIDEBAR_SHOWN alone the + was hidden while a collapsed sidebar drew no row.
const SIDEBAR_OPEN = ':has(#sidebar-container[sidebar-launcher-expanded]:not([hidden]))';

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

test('the sidebar row and the toolbar + are keyed on the same state', () => {
  const row = selectorAfter(css, `${EXPANDED} :is(#vertical-tabs-newtab-button`);
  assert.ok(row, 'the sidebar draws its own "+ New Tab" row while the tabs list is expanded');

  const hide = selectorAfter(css, `${SIDEBAR_OPEN} :has(${EXPANDED})`);
  assert.ok(hide, "the toolbar's + is hidden by one rule keyed on the sidebar being shown and expanded");
  assert.ok(hide.includes('#nav-bar #new-tab-button'), "the rule hides the toolbar's +");

  const shownOnly = selectorAfter(css, `${SIDEBAR_SHOWN} #nav-bar #new-tab-button`);
  assert.equal(
    shownOnly,
    null,
    'no rule may hide the + on the sidebar being shown alone: a collapsed sidebar draws no row, so the window would have no new tab button'
  );
});
