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
  PREFS,
  SPACE_COLORS,
  SPACE_SLIDE,
  SPACE_ICONS,
  TABS_FTL,
  atRevealEdge,
  clampDelay,
  focusActive,
  FOCUS_DELAYS,
  FOCUS_MOTION,
  iconFor,
  inSidebarColumn,
  sidebarAtLeft,
  spaceSlide,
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
  assert.equal(layoutOf({ verticalTabs: false }), 'horizontal');
  assert.equal(layoutOf({ verticalTabs: true }), 'sidebar');
  assert.equal(layoutOf({ verticalTabs: true, visibility: 'expand-on-hover' }), 'vertical');
  // Compact mode is gone: focus mode replaced it (the internal focus-mode decision).
  assert.equal(PREFS.compact, undefined);
});

test('focus mode: on only by choice, in windows with a toolbar, never while customizing or in full screen', () => {
  const on = { enabled: true, toolbar: true, customizing: false, fullscreen: false };
  assert.equal(focusActive(on), true);
  assert.equal(focusActive({ ...on, enabled: false }), false);
  assert.equal(focusActive({ ...on, toolbar: false }), false);
  assert.equal(focusActive({ ...on, customizing: true }), false);
  assert.equal(focusActive({ ...on, fullscreen: true }), false);
  assert.equal(PREFS.focus, 'sadim.focus.enabled');
});

test("focus mode's delays: a 50 ms reveal and a 150 ms hide, clamped to their ranges", () => {
  assert.equal(clampDelay(undefined, FOCUS_DELAYS.reveal), 50);
  assert.equal(clampDelay(NaN, FOCUS_DELAYS.hide), 150);
  assert.equal(clampDelay(-5, FOCUS_DELAYS.reveal), 0);
  assert.equal(clampDelay(9000, FOCUS_DELAYS.reveal), 500);
  assert.equal(clampDelay(10, FOCUS_DELAYS.hide), 150);
  assert.equal(clampDelay(5000, FOCUS_DELAYS.hide), 1000);
  assert.equal(clampDelay(250, FOCUS_DELAYS.hide), 250);
});

// The speed a cubic-bezier() starts at, as a multiple of its average: y1/x1, or y2/x2 when the first point is at the
// origin. cubic-bezier(0, 0, 0, 1) starts infinitely fast, so every move began with a jump. FOCUS_MOTION's curves are
// SadimBrowser #129's answer to the owner's ask of 2026-12-18, "the animations are not that smooth".
const startSpeed = (curve) => {
  const [x1, y1, x2, y2] = curve.match(/cubic-bezier\(([^)]+)\)/)[1].split(',').map(Number);
  return x1 || y1 ? y1 / x1 : y2 / x2;
};

test("focus mode's motion: 150 to 250 ms, coming in under twice the average speed, going from rest", () => {
  for (const name of ['IN', 'SIDE_IN', 'OUT', 'MOVE']) {
    assert.ok(FOCUS_MOTION[name] >= 150 && FOCUS_MOTION[name] <= 250, name);
  }
  assert.ok(FOCUS_MOTION.SIDE_IN > FOCUS_MOTION.IN, 'the sidebar comes further');
  assert.ok(FOCUS_MOTION.OUT < FOCUS_MOTION.IN, 'going is quicker than coming');
  assert.ok(startSpeed(FOCUS_MOTION.ENTER) < 2, FOCUS_MOTION.ENTER);
  assert.equal(startSpeed(FOCUS_MOTION.EXIT), 0);
  assert.equal(startSpeed('cubic-bezier(0, 0, 0, 1)'), Infinity);
  assert.equal(TABS_FTL, 'browser/sadim/tabs.ftl');
});

test('the edge brings the sidebar from its own side, within 8 px', () => {
  // English, sidebar on the left.
  assert.equal(atRevealEdge(0, 1440, { rtl: false, positionEnd: false }), true);
  assert.equal(atRevealEdge(8, 1440, { rtl: false, positionEnd: false }), true);
  assert.equal(atRevealEdge(9, 1440, { rtl: false, positionEnd: false }), false);
  assert.equal(atRevealEdge(1439, 1440, { rtl: false, positionEnd: false }), false);
  // Arabic, sidebar on the right.
  assert.equal(atRevealEdge(1439, 1440, { rtl: true, positionEnd: false }), true);
  assert.equal(atRevealEdge(1431, 1440, { rtl: true, positionEnd: false }), true);
  assert.equal(atRevealEdge(1430, 1440, { rtl: true, positionEnd: false }), false);
  assert.equal(atRevealEdge(0, 1440, { rtl: true, positionEnd: false }), false);
  // Moved to the other side in Firefox's sidebar settings.
  assert.equal(atRevealEdge(1439, 1440, { rtl: false, positionEnd: true }), true);
  assert.equal(atRevealEdge(2, 1440, { rtl: true, positionEnd: true }), true);
  assert.equal(atRevealEdge(10, 1440, { rtl: false, positionEnd: false }), false);
});

test("the sidebar's side, and its column from the window's edge to the panel's far side", () => {
  assert.equal(sidebarAtLeft({ rtl: false, positionEnd: false }), true);
  assert.equal(sidebarAtLeft({ rtl: true, positionEnd: false }), false);
  assert.equal(sidebarAtLeft({ rtl: false, positionEnd: true }), false);
  assert.equal(sidebarAtLeft({ rtl: true, positionEnd: true }), true);
  // English: a panel from 6 to 255, the gap at the edge included
  const left = { left: 6, right: 255 };
  assert.equal(inSidebarColumn(0, left, { rtl: false, positionEnd: false }), true);
  assert.equal(inSidebarColumn(255, left, { rtl: false, positionEnd: false }), true);
  assert.equal(inSidebarColumn(256, left, { rtl: false, positionEnd: false }), false);
  // Arabic: the same panel at the right of a 1440 px window
  const right = { left: 1185, right: 1434 };
  assert.equal(inSidebarColumn(1439, right, { rtl: true, positionEnd: false }), true);
  assert.equal(inSidebarColumn(1185, right, { rtl: true, positionEnd: false }), true);
  assert.equal(inSidebarColumn(1184, right, { rtl: true, positionEnd: false }), false);
});

test('Back, Forward and Reload stand alone in the toolbar', () => {
  const fresh = ['back-button', 'forward-button', 'stop-reload-button', 'customizableui-special-spring1', 'vertical-spacer', 'urlbar-container', 'customizableui-special-spring2', 'downloads-button', 'unified-extensions-button', 'sidebar-button'];
  // Vertical tabs off, the default: the sidebar button leaves the row. It opens
  // the container that hosts the vertical tab strip, and the widget behind it
  // has no implementation in this build, so it would stand there dead (owner,
  // 2026-12-30: "why does this button exist").
  assert.deepEqual(tidyNavbar(fresh), ['back-button', 'forward-button', 'stop-reload-button', 'customizableui-special-spring1', 'vertical-spacer', 'urlbar-container', 'customizableui-special-spring2', 'downloads-button', 'unified-extensions-button']);
  // Vertical tabs on: it is the vertical tabs toggle and stays where
  // browser.uiCustomization.state puts it, first in the row, ahead of Back
  // (owner, 2026-12-21; the move to the row's end of 2026-12-20 is withdrawn).
  assert.deepEqual(tidyNavbar(fresh, { vertical: true }), ['sidebar-button', 'back-button', 'forward-button', 'stop-reload-button', 'customizableui-special-spring1', 'vertical-spacer', 'urlbar-container', 'customizableui-special-spring2', 'downloads-button', 'unified-extensions-button']);
  // A button next to Reload, as the first beta's sidebar layout showed, moves after the address bar.
  const crowded = ['back-button', 'forward-button', 'stop-reload-button', 'wasl_sadim-browser-action', 'tab-groups-button', 'customizableui-special-spring1', 'urlbar-container', 'customizableui-special-spring2', 'downloads-button', 'sidebar-button'];
  // The add-on's own action is not in this build: Wasl's button is Sadim's (SadimWaslPanel.initButton), so a profile
  // that still lists the action drops it here rather than carrying a widget with nothing behind it.
  assert.deepEqual(
    tidyNavbar(crowded, { vertical: true }),
    ['sidebar-button', 'back-button', 'forward-button', 'stop-reload-button', 'customizableui-special-spring1', 'urlbar-container', 'customizableui-special-spring2', 'tab-groups-button', 'downloads-button']
  );
  assert.deepEqual(
    tidyNavbar(crowded),
    ['back-button', 'forward-button', 'stop-reload-button', 'customizableui-special-spring1', 'urlbar-container', 'customizableui-special-spring2', 'tab-groups-button', 'downloads-button']
  );
  // Wasl's own button ends the row, beside Sadim's menu, whichever order it was put in
  const withWasl = ['back-button', 'sadim-wasl-button', 'urlbar-container', 'downloads-button', 'tab-groups-button'];
  assert.deepEqual(tidyNavbar(withWasl), ['back-button', 'urlbar-container', 'downloads-button', 'tab-groups-button', 'sadim-wasl-button']);
  assert.deepEqual(tidyNavbar(withWasl, { vertical: true }), ['back-button', 'urlbar-container', 'downloads-button', 'tab-groups-button', 'sadim-wasl-button']);
  // Home, before Back, moves too; while vertical tabs are on the sidebar button starts the row after it.
  assert.deepEqual(
    tidyNavbar(['home-button', 'back-button', 'urlbar-container', 'sidebar-button'], { vertical: true }),
    ['sidebar-button', 'back-button', 'urlbar-container', 'home-button']
  );
  assert.deepEqual(
    tidyNavbar(['home-button', 'back-button', 'urlbar-container', 'sidebar-button']),
    ['back-button', 'urlbar-container', 'home-button']
  );
  // No address bar in the toolbar: nothing to order against, and the sidebar
  // button still leaves while vertical tabs are off.
  const none = ['back-button', 'home-button'];
  assert.equal(tidyNavbar(none), none);
  assert.deepEqual(tidyNavbar(['back-button', 'sidebar-button']), ['back-button']);
});

test("focus mode's compact line: the host only, the reach of back and reload", async () => {
  const { FOCUS_LINE, focusHost, nearLineStart } = await import('../SadimTabsModel.sys.mjs');
  assert.deepEqual({ ...FOCUS_LINE }, { HEIGHT: 24, REACH: 120, UNFOLD: 150, TITLE: 2000 });

  const web = (spec, host) => ({ spec, scheme: new URL(spec).protocol.slice(0, -1), host });
  assert.equal(focusHost(web('https://www.example.com/a?b#c', 'www.example.com')), 'example.com');
  assert.equal(focusHost(web('http://ar.wikipedia.org/wiki/x', 'ar.wikipedia.org')), 'ar.wikipedia.org');
  assert.equal(focusHost(web('https://wwwfoo.org/', 'wwwfoo.org')), 'wwwfoo.org');
  assert.equal(focusHost({ spec: 'about:newtab', scheme: 'about' }), '');
  assert.equal(focusHost({ spec: 'about:home', scheme: 'about' }), '');
  assert.equal(focusHost({ spec: 'about:preferences#general', scheme: 'about' }), 'about:preferences');
  assert.equal(focusHost({ spec: 'file:///home/a/My%20notes.html', scheme: 'file' }), 'My notes.html');
  assert.equal(focusHost({ spec: 'file:///home/a/bad%E0.html', scheme: 'file' }), 'bad%E0.html');

  const chip = { left: 10, right: 60, top: 0, bottom: 24 };
  assert.equal(nearLineStart({ x: 30, y: 12 }, chip), true);
  assert.equal(nearLineStart({ x: 180, y: 12 }, chip), true);
  assert.equal(nearLineStart({ x: 181, y: 12 }, chip), false);
  assert.equal(nearLineStart({ x: 60, y: 144 }, chip), true);
  assert.equal(nearLineStart({ x: 150, y: 120 }, chip), false);
  assert.equal(FOCUS_LINE.REACH, 120);
});

test("a space switch moves the page the way the row of spaces runs, and the arriving one comes from the far side", () => {
  const ids = [4, 6, 8];
  // The main space is first in the row (MAIN_SPACE, 0).
  assert.equal(PREFS.spacesMotion, 'sadim.spaces.motion');
  // Left to right, to the next space: the page goes left, the next one comes from the right.
  assert.deepEqual(spaceSlide({ from: MAIN_SPACE, to: 4, ids }), { out: -SPACE_SLIDE, in: SPACE_SLIDE });
  assert.deepEqual(spaceSlide({ from: 4, to: 6, ids }), { out: -SPACE_SLIDE, in: SPACE_SLIDE });
  // And back the other way.
  assert.deepEqual(spaceSlide({ from: 8, to: MAIN_SPACE, ids }), { out: SPACE_SLIDE, in: -SPACE_SLIDE });
  // A right-to-left window runs the other way, so the motion mirrors.
  assert.deepEqual(spaceSlide({ from: 4, to: 6, ids, rtl: true }), { out: SPACE_SLIDE, in: -SPACE_SLIDE });
  assert.deepEqual(spaceSlide({ from: 6, to: 4, ids, rtl: true }), { out: -SPACE_SLIDE, in: SPACE_SLIDE });
  // The same space moves nothing, and a space that is not in the row is not a place to move to.
  assert.equal(spaceSlide({ from: 4, to: 4, ids }), null);
  assert.equal(spaceSlide({ from: 4, to: 99, ids }), null);
  // A jump of two spaces travels as far as one step: the row is not a place the eye follows.
  assert.deepEqual(spaceSlide({ from: MAIN_SPACE, to: 8, ids }), { out: -SPACE_SLIDE, in: SPACE_SLIDE });
});

test('the spaces rail arrives as one object, and reduced motion gets it still', async () => {
  // Owner, 2026-12-20: the spaces panel is "still just a generic dropdown", and he wants motion and something organic.
  // The rail comes in 4 px down over 200 ms on focus mode's curve, and the cards fade their fills over 150 ms.
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../tabs.css', import.meta.url), 'utf8');
  assert.match(css, /#sadim-space-rail \{\s*transition:\s*opacity 200ms cubic-bezier\(0, 0, 0\.58, 1\),\s*transform 200ms cubic-bezier\(0, 0, 0\.58, 1\);/);
  assert.match(css, /@starting-style \{\s*#sadim-space-panel\[state="open"\] #sadim-space-rail \{\s*opacity: 0;\s*transform: translateY\(-4px\);/);
  assert.match(css, /\.sadim-space-card \{\s*transition: background-color 150ms cubic-bezier\(0, 0, 0\.58, 1\);/);
  // Transitions and @starting-style only: this file carries no keyframes at all (rooms.test.mjs holds that)
  assert.doesNotMatch(css, /@keyframes/);
});
