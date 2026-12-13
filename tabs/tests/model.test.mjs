// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The rules behind the tab layouts and spaces (tabs/SadimTabsModel.sys.mjs).
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HIDDEN_BY,
  MAIN_SPACE,
  SPACE_COLORS,
  SPACE_ICONS,
  atRevealEdge,
  iconFor,
  layoutOf,
  tidyNavbar,
  nextColor,
  parseSpaceIds,
  planSwitch,
  serializeSpaceIds,
  showsIn,
  spaceOf,
  stepSpace,
} from '../SadimTabsModel.sys.mjs';

const tab = (id, fields = {}) => ({
  id,
  userContextId: 0,
  recordedSpace: null,
  pinned: false,
  selected: false,
  hidden: false,
  hiddenBy: null,
  lastAccessed: 0,
  ...fields,
});

test('the space list keeps positive whole ids, in order, once', () => {
  assert.deepEqual(parseSpaceIds('3, 5,3,,x,0,-2,1.5, 7'), [3, 5, 7]);
  assert.deepEqual(parseSpaceIds(''), []);
  assert.deepEqual(parseSpaceIds(undefined), []);
  assert.equal(serializeSpaceIds([5, 3, 5]), '5,3');
});

test('a tab is in its container space first, then its recorded space, else main', () => {
  const ids = [4, 9];
  assert.equal(spaceOf(tab(1, { userContextId: 4 }), ids), 4);
  assert.equal(spaceOf(tab(1, { userContextId: 4, recordedSpace: '9' }), ids), 4);
  assert.equal(spaceOf(tab(1, { recordedSpace: '9' }), ids), 9);
  // A space that was removed, or a container that is not a space.
  assert.equal(spaceOf(tab(1, { recordedSpace: '6' }), ids), MAIN_SPACE);
  assert.equal(spaceOf(tab(1, { userContextId: 6 }), ids), MAIN_SPACE);
  assert.equal(spaceOf(tab(1), ids), MAIN_SPACE);
});

test("the main space's pinned tabs show in every space; a space's pinned tabs only in it", () => {
  const ids = [4];
  assert.equal(showsIn(tab(1, { pinned: true }), 4, ids), true);
  assert.equal(showsIn(tab(1, { pinned: true, userContextId: 4 }), MAIN_SPACE, ids), false);
  assert.equal(showsIn(tab(1, { userContextId: 4 }), 4, ids), true);
  assert.equal(showsIn(tab(1), 4, ids), false);
});

test('switching hides the other spaces and selects the space’s most recent tab', () => {
  const ids = [4];
  const tabs = [
    tab('pin', { pinned: true, lastAccessed: 99 }),
    tab('main', { selected: true, lastAccessed: 50 }),
    tab('work-old', { userContextId: 4, hidden: true, hiddenBy: HIDDEN_BY, lastAccessed: 10 }),
    tab('work-new', { userContextId: 4, hidden: true, hiddenBy: HIDDEN_BY, lastAccessed: 20 }),
    tab('extension', { userContextId: 4, hidden: true, hiddenBy: 'some-extension' }),
  ];
  const plan = planSwitch(tabs, 4, ids);
  assert.deepEqual(plan.show, ['work-old', 'work-new']);
  assert.deepEqual(plan.hide, ['main']);
  // Not the borrowed pinned tab, though it is newer.
  assert.equal(plan.select, 'work-new');
  assert.equal(plan.needsNewTab, false);
});

test('switching to an empty space asks for a new tab in it', () => {
  const plan = planSwitch([tab('main', { selected: true }), tab('pin', { pinned: true })], 4, [4]);
  assert.deepEqual(plan.hide, ['main']);
  assert.equal(plan.select, null);
  assert.equal(plan.needsNewTab, true);
});

test('switching to the space already shown changes nothing', () => {
  const plan = planSwitch([tab('a', { selected: true }), tab('b')], MAIN_SPACE, []);
  assert.deepEqual(plan, { show: [], hide: [], select: null, needsNewTab: false });
});

test('the space keys go round the list, main first', () => {
  assert.equal(stepSpace([4, 9], MAIN_SPACE, 1), 4);
  assert.equal(stepSpace([4, 9], 9, 1), MAIN_SPACE);
  assert.equal(stepSpace([4, 9], MAIN_SPACE, -1), 9);
  assert.equal(stepSpace([], MAIN_SPACE, 1), MAIN_SPACE);
  // A space that is gone counts as the main space.
  assert.equal(stepSpace([4], 7, 1), 4);
});

test('a new space takes a colour no space uses', () => {
  assert.equal(nextColor([]), SPACE_COLORS[0]);
  assert.equal(nextColor(['blue', 'green']), 'orange');
  assert.ok(SPACE_COLORS.includes(nextColor(SPACE_COLORS)));
});

test('every Firefox container icon has a Saqr Icon', () => {
  for (const icon of ['fingerprint', 'briefcase', 'dollar', 'cart', 'vacation', 'gift', 'food', 'fruit', 'pet', 'tree', 'chill', 'circle', 'fence']) {
    assert.ok(SPACE_ICONS[icon], icon);
  }
  assert.equal(iconFor('something-new'), 'circle');
});

test('the layout follows the switches', () => {
  assert.equal(layoutOf({ verticalTabs: false, compact: true }), 'horizontal');
  assert.equal(layoutOf({ verticalTabs: true }), 'sidebar');
  assert.equal(layoutOf({ verticalTabs: true, compact: true }), 'sidebar-compact');
  assert.equal(layoutOf({ verticalTabs: true, visibility: 'expand-on-hover' }), 'vertical');
});

test('the compact sidebar comes back from its own edge', () => {
  // English, sidebar on the left.
  assert.equal(atRevealEdge(0, 1440, { rtl: false, positionEnd: false }), true);
  assert.equal(atRevealEdge(1439, 1440, { rtl: false, positionEnd: false }), false);
  // Arabic, sidebar on the right.
  assert.equal(atRevealEdge(1439, 1440, { rtl: true, positionEnd: false }), true);
  assert.equal(atRevealEdge(0, 1440, { rtl: true, positionEnd: false }), false);
  // Moved to the other side in Firefox's sidebar settings.
  assert.equal(atRevealEdge(1439, 1440, { rtl: false, positionEnd: true }), true);
  assert.equal(atRevealEdge(2, 1440, { rtl: true, positionEnd: true }), true);
  assert.equal(atRevealEdge(10, 1440, { rtl: false, positionEnd: false }), false);
});

test('Back, Forward and Reload stand alone in the toolbar', () => {
  const fresh = ['sidebar-button', 'back-button', 'forward-button', 'stop-reload-button', 'customizableui-special-spring1', 'vertical-spacer', 'urlbar-container', 'customizableui-special-spring2', 'downloads-button', 'unified-extensions-button'];
  assert.equal(tidyNavbar(fresh), fresh);
  // A button next to Reload, as the first beta's sidebar layout showed, moves after the address bar.
  assert.deepEqual(
    tidyNavbar(['sidebar-button', 'back-button', 'forward-button', 'stop-reload-button', 'wasl_sadim-browser-action', 'tab-groups-button', 'customizableui-special-spring1', 'urlbar-container', 'customizableui-special-spring2', 'downloads-button']),
    ['sidebar-button', 'back-button', 'forward-button', 'stop-reload-button', 'customizableui-special-spring1', 'urlbar-container', 'customizableui-special-spring2', 'wasl_sadim-browser-action', 'tab-groups-button', 'downloads-button']
  );
  // Home, before Back, moves too; the sidebar button stays first.
  assert.deepEqual(
    tidyNavbar(['home-button', 'sidebar-button', 'back-button', 'urlbar-container']),
    ['sidebar-button', 'back-button', 'urlbar-container', 'home-button']
  );
  // No address bar in the toolbar: nothing to order against.
  const none = ['back-button', 'home-button'];
  assert.equal(tidyNavbar(none), none);
});
