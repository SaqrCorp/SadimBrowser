// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The toolbar's tidy: the sidebar button's place in the vertical layout's row (owner, 2026-12-30: it sat at the row's
// end beside Wasl instead of the side the strip opens from), and the order of operations that let that happen.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const tabsModule = read('tabs/SadimTabs.sys.mjs');

/** The source of one method, from its name to the next member. */
function method(source, name) {
  const start = source.indexOf(`\n  ${name}(`);
  assert.ok(start >= 0, `no method ${name}`);
  return source.slice(start, source.indexOf('\n  /**', start));
}

test('the toolbar is ordered before the profile is stamped as tidied', () => {
  // Written first, a throw between the stamp and the moves left the profile stamped with an order it never got, which
  // is how the sidebar button stayed at the row's end beside Wasl (owner, 2026-12-30).
  const body = method(tabsModule, 'tidyToolbar');
  const moved = body.indexOf('moveWidgetWithinArea');
  const stamped = body.indexOf('setIntPref(TOOLBAR_TIDY_VERSION');
  assert.ok(moved > 0 && stamped > 0, 'the tidy moves widgets and stamps the version');
  assert.ok(moved < stamped, 'the version is stamped after the row is ordered');
  // And a step that throws does not take the ordering with it.
  assert.ok(body.includes('catch (e)'), 'each step of the tidy is guarded');
});

test('a profile stamped by the tidy that never ran gets the row ordered again', () => {
  // 5 could stamp itself without ordering the row, so the version moves on and every profile is tidied once more.
  assert.match(tabsModule, /export const TIDY_VERSION = 6;/);
});

test('the sidebar button is only placed when the build has the widget', () => {
  const body = method(tabsModule, 'placeSidebarButton');
  const guarded = body.indexOf('CustomizableUI.getWidget("sidebar-button")');
  const moved = body.indexOf('addWidgetToArea("sidebar-button"');
  assert.ok(guarded > 0 && moved > 0, 'the button is checked for, then moved');
  assert.ok(guarded < moved, 'the check comes before the move');
});
