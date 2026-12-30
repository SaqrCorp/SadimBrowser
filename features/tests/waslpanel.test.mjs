/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The Wasl panel's room: docked or floating is decided by the room left beside the page card, measured on #browser's
// row, not by the window's own width. A 1280-wide window with the sidebar open has less room than 840 and the panel
// floats; a room too small for the page card clamps the docked width at the 360 floor, and never above 360 when the
// preference is at its default. A resize that keeps the mode still re-caps the width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prefs } from './shim.mjs';

// The shim carries the boolean and string prefs the other features read; the panel reads and writes integers.
globalThis.Services.prefs.getIntPref = (name, fallback) => (prefs.has(name) ? prefs.get(name) : fallback);
globalThis.Services.prefs.setIntPref = (name, value) => prefs.set(name, value);

const { SadimWaslPanel } = await import('../SadimWaslPanel.sys.mjs');

// The ids the module builds and measures: PANEL_ID, SPLITTER_ID, the row the window lays out, and the page card.
const PANEL = 'sadim-wasl-panel';
const SPLITTER = 'sadim-wasl-splitter';
const ROW = 'browser';
const PAGE = 'tabbrowser-tabbox';
const WIDTH_PREF = 'sadim.wasl.panel.width';
const FLOAT_WIDTH_PREF = 'sadim.wasl.panel.floatWidth';
// The panel's own numbers, restated here so a change to them shows up as a failing test rather than a quiet drift.
const NARROW_AT = 840;
const MIN_WIDTH = 360;
const FLOAT_MAX = 480;

/** A child of the row: the sidebar, the tabs strip, or the page card. */
const child = (id, width, hidden = false) => ({ id, hidden, getBoundingClientRect: () => ({ width }) });

const fakePanel = () => ({
  hidden: false,
  style: {},
  attributes: new Set(),
  hasAttribute(name) {
    return this.attributes.has(name);
  },
  toggleAttribute(name, on) {
    if (on) this.attributes.add(name);
    else this.attributes.delete(name);
  },
});

// The splitter is shown when the panel opens (open() unhides it beside the box); layout() hides it when the
// panel floats, since a floating panel has no column to share.
const fakeSplitter = () => ({ hidden: false, toggleAttribute() {} });

/**
 * A window whose row is `rowWidth` wide and holds these children, with the window itself `innerWidth` wide: the two
 * differ exactly when the sidebar or the tabs strip is open, which is the defect this test holds shut.
 */
function fakeWin({ innerWidth = 1280, rowWidth = null, children = [], panel = fakePanel(), splitter = fakeSplitter() } = {}) {
  const row = { clientWidth: rowWidth ?? innerWidth, children, attributes: new Set(), toggleAttribute() {} };
  const byId = new Map([
    [PANEL, panel],
    [SPLITTER, splitter],
    [ROW, row],
    [PAGE, { id: PAGE }],
  ]);
  return { innerWidth, document: { getElementById: id => byId.get(id) ?? null }, panel, splitter, row };
}

const setPrefs = (width = MIN_WIDTH, floatWidth = MIN_WIDTH) => {
  prefs.clear();
  prefs.set(WIDTH_PREF, width);
  prefs.set(FLOAT_WIDTH_PREF, floatWidth);
};

test('the room is measured on the row, not the window: a sidebar takes its width from it', () => {
  setPrefs();
  const win = fakeWin({ innerWidth: 1280, rowWidth: 1280, children: [child('vertical-tabs', 300), { id: PAGE }] });
  assert.equal(win.innerWidth, 1280);
  assert.equal(SadimWaslPanel.roomFor(win), 980);

  // A child drawn at no width, or hidden, takes nothing.
  const zero = fakeWin({ rowWidth: 1280, children: [child('vertical-tabs', 0), child('hidden-box', 300, true), { id: PAGE }] });
  assert.equal(SadimWaslPanel.roomFor(zero), 1280);

  // The panel's own box, its splitter and the page card are not counted: the page takes what is left.
  const own = fakeWin({ rowWidth: 1280, children: [child(PANEL, 360), child(SPLITTER, 8), child(PAGE, 900)] });
  assert.equal(SadimWaslPanel.roomFor(own), 1280);

  // A window with no row at all falls back to its own width rather than to zero.
  const bare = { innerWidth: 700, document: { getElementById: () => null } };
  assert.equal(SadimWaslPanel.roomFor(bare), 700);

  // Never negative, however much the row's children claim.
  const over = fakeWin({ rowWidth: 400, children: [child('vertical-tabs', 900)] });
  assert.equal(SadimWaslPanel.roomFor(over), 0);
});

test('a window wide enough that the room is not: the panel floats', () => {
  setPrefs(360, 420);
  // 1280 wide, and the sidebar leaves 780: the window alone would have said docked.
  const win = fakeWin({ innerWidth: 1280, rowWidth: 1280, children: [child('vertical-tabs', 500), { id: PAGE }] });
  assert.equal(SadimWaslPanel.roomFor(win), 780);
  assert.ok(win.innerWidth >= NARROW_AT && SadimWaslPanel.roomFor(win) < NARROW_AT);

  SadimWaslPanel.layout(win);
  assert.equal(win.panel.hasAttribute('sadim-wasl-floating'), true);
  // Floating, the width is the panel's own, up to FLOAT_MAX.
  assert.equal(win.panel.style.width, '420px');
  // The splitter belongs to the docked column only.
  assert.equal(win.splitter.hidden, true);

  // The same window with no sidebar is docked.
  const docked = fakeWin({ innerWidth: 1280, rowWidth: 1280, children: [{ id: PAGE }] });
  SadimWaslPanel.layout(docked);
  assert.equal(docked.panel.hasAttribute('sadim-wasl-floating'), false);
  assert.equal(docked.splitter.hidden, false);
});

test('a sidebar that shrinks the room below 840 floats a window that would otherwise dock', () => {
  setPrefs(360, 480);
  const roomy = fakeWin({ innerWidth: 1440, rowWidth: 1440, children: [child('vertical-tabs', 240), { id: PAGE }] });
  assert.equal(SadimWaslPanel.roomFor(roomy), 1200);
  SadimWaslPanel.layout(roomy);
  assert.equal(roomy.panel.hasAttribute('sadim-wasl-floating'), false);

  // The same window, the sidebar open wide: the room drops under NARROW_AT and the mode changes with it.
  const tight = fakeWin({ innerWidth: 1440, rowWidth: 1440, children: [child('vertical-tabs', 640), { id: PAGE }] });
  assert.equal(SadimWaslPanel.roomFor(tight), 800);
  SadimWaslPanel.layout(tight);
  assert.equal(tight.panel.hasAttribute('sadim-wasl-floating'), true);
  assert.equal(tight.panel.style.width, '480px');
});

test('a docked width is capped by the room the page card leaves, and clamped at the floor', () => {
  // The page card keeps 480 of the room: 1000 - 480 = 520, under a preference of 600.
  setPrefs(600, 480);
  const wide = fakeWin({ innerWidth: 1280, rowWidth: 1280, children: [child('vertical-tabs', 280), { id: PAGE }] });
  assert.equal(SadimWaslPanel.roomFor(wide), 1000);
  assert.equal(SadimWaslPanel.widthFor(wide, false), 520);

  // The preference is never exceeded either: a room of 1400 leaves 920, and the panel still takes 600.
  const huge = fakeWin({ innerWidth: 1400, rowWidth: 1400, children: [{ id: PAGE }] });
  assert.equal(SadimWaslPanel.widthFor(huge, false), 600);

  // A room so small that the cap would go under the floor clamps at 360 instead: 700 - 480 = 220. A docked panel
  // never meets that room by itself (layout floats below 840, where the cap is already 360), so this holds the floor
  // for the width the docked mode would take rather than for a mode the row would choose.
  const small = fakeWin({ innerWidth: 1000, rowWidth: 1000, children: [child('vertical-tabs', 300), { id: PAGE }] });
  assert.equal(SadimWaslPanel.roomFor(small), 700);
  assert.equal(SadimWaslPanel.widthFor(small, false), MIN_WIDTH);

  // Floating, the width is the preference up to FLOAT_MAX, whatever the room is.
  assert.equal(SadimWaslPanel.widthFor(small, true), 480);
  setPrefs(600, 300);
  assert.equal(SadimWaslPanel.widthFor(small, true), 300);
});

test('a resize that keeps the mode still re-caps the width', () => {
  setPrefs(600, 480);
  // Docked at 1000 of room: 520 wide.
  const win = fakeWin({ innerWidth: 1280, rowWidth: 1280, children: [child('vertical-tabs', 280), { id: PAGE }] });
  SadimWaslPanel.layout(win);
  assert.equal(win.panel.hasAttribute('sadim-wasl-floating'), false);
  assert.equal(win.panel.style.width, '520px');

  // The sidebar opens further but the panel stays docked: the width follows the room down rather than staying at 520.
  win.row.children = [child('vertical-tabs', 380), { id: PAGE }];
  assert.equal(SadimWaslPanel.roomFor(win), 900);
  SadimWaslPanel.layout(win);
  assert.equal(win.panel.hasAttribute('sadim-wasl-floating'), false);
  assert.equal(win.panel.style.width, '420px');

  // One step further down and it is still docked, at the floor the room allows: 850 - 480 = 370.
  win.row.children = [child('vertical-tabs', 430), { id: PAGE }];
  SadimWaslPanel.layout(win);
  assert.equal(win.panel.hasAttribute('sadim-wasl-floating'), false);
  assert.equal(win.panel.style.width, '370px');

  // Under 840 of room the same call changes the mode and the width with it.
  win.row.children = [child('vertical-tabs', 600), { id: PAGE }];
  SadimWaslPanel.layout(win);
  assert.equal(win.panel.hasAttribute('sadim-wasl-floating'), true);
  assert.equal(win.panel.style.width, '480px');
});
