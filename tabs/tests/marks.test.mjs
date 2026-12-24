// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test tabs/tests/*.test.mjs
// A tab's own marks (SadimTabMarks.sys.mjs): the names, icons and colours it can carry, and the interface strings for
// them. The window half is not tested here; nothing in this file needs a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  SPACE_COLOR_VALUES,
  TAB_ICONS,
  TAB_NAME_MAX,
  parseTabName,
  tabColorOf,
  tabIconOf,
  tabNameShown,
} from '../SadimTabsModel.sys.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const read = path => readFileSync(join(REPO, path), 'utf8');

test('a name given to a tab is one line, and never longer than a tab can show', () => {
  assert.equal(parseTabName('  Inbox  '), 'Inbox');
  assert.equal(parseTabName('Work\n\tmail'), 'Work mail');
  assert.equal(parseTabName('a'.repeat(TAB_NAME_MAX + 20)).length, TAB_NAME_MAX);
  // Counted as characters are drawn: an emoji is never cut in half.
  const emoji = '🙂'.repeat(TAB_NAME_MAX);
  assert.equal([...parseTabName(emoji)].length, TAB_NAME_MAX);
  // Empty, or only spaces, means the page's own title again.
  assert.equal(parseTabName(''), null);
  assert.equal(parseTabName('   '), null);
  assert.equal(parseTabName(undefined), null);
  assert.equal(parseTabName(null), null);
});

test('a tab shows the name it was given, else its page title', () => {
  assert.equal(tabNameShown({ name: 'Inbox', title: 'Gmail' }), 'Inbox');
  assert.equal(tabNameShown({ name: null, title: 'Gmail' }), 'Gmail');
  assert.equal(tabNameShown({ name: '', title: '' }), '');
  assert.equal(tabNameShown({}), '');
});

test('a colour is one the theme knows, and anything else is dropped rather than painted', () => {
  for (const color of Object.keys(SPACE_COLOR_VALUES)) {
    assert.equal(tabColorOf(color), color);
  }
  assert.equal(tabColorOf('blue'), 'blue');
  assert.equal(tabColorOf('chartreuse'), null);
  assert.equal(tabColorOf(''), null);
  assert.equal(tabColorOf(undefined), null);
  // A colour from an older profile that this build no longer knows is not drawn.
  assert.equal(tabColorOf('#7bb2ff'), null);
});

test('every icon a tab can be given is a file the build actually carries', () => {
  const jar = read('tabs/jar.mn');
  const carried = new Set([...jar.matchAll(/content\/browser\/sadim\/tabs\/icons\/([a-z0-9-]+)\.svg/g)].map(([, name]) => name));
  assert.ok(carried.size > 10, `the tab icon set is ${carried.size} icons`);
  for (const icon of TAB_ICONS) {
    assert.ok(carried.has(icon), `${icon}.svg is in tabs/jar.mn`);
  }
  assert.equal(tabIconOf(TAB_ICONS[0]), TAB_ICONS[0]);
  assert.equal(tabIconOf('not-an-icon'), null);
  assert.equal(tabIconOf(''), null);
});

test("the Spaces panel's add button uses a packaged Saqr plus icon", () => {
  const spaces = read('tabs/SadimSpaces.sys.mjs');
  const jar = read('tabs/jar.mn');
  assert.match(spaces, /ICON_URL\("plus"\)/);
  assert.match(
    jar,
    /content\/browser\/sadim\/tabs\/icons\/plus\.svg\s+\(\.\.\/\.\.\/themes\/shared\/sadim\/icons\/plus\.svg\)/
  );
  assert.ok(existsSync(join(REPO, 'theme/browser/themes/shared/sadim/icons/plus.svg')));
});

test('the tab menu has a word in both languages for every icon and colour it offers', () => {
  const ids = locale =>
    new Set([...read(`tabs/locales/${locale}/tabs.ftl`).matchAll(/^([a-z][a-z0-9-]*)\s*=/gm)].map(([, id]) => id));
  const en = ids('en-US');
  const ar = ids('ar');
  const wanted = [
    'sadim-tab-marks',
    'sadim-tab-rename',
    'sadim-tab-rename-title',
    'sadim-tab-rename-text',
    'sadim-tab-icon-menu',
    'sadim-tab-icon-none',
    'sadim-tab-color-menu',
    'sadim-tab-color-none',
    ...TAB_ICONS.map(icon => `sadim-tab-icon-${icon}`),
    ...Object.keys(SPACE_COLOR_VALUES).map(color => `sadim-tab-color-${color}`),
  ];
  for (const id of wanted) {
    assert.ok(en.has(id), `en-US has ${id}`);
    assert.ok(ar.has(id), `ar has ${id}`);
  }
  // And nothing on one side that the other is missing, so a menu cannot come out half translated.
  const onlyEn = [...en].filter(id => id.startsWith('sadim-tab-') && !ar.has(id));
  const onlyAr = [...ar].filter(id => id.startsWith('sadim-tab-') && !en.has(id));
  assert.deepEqual(onlyEn, []);
  assert.deepEqual(onlyAr, []);
});

test('a tab is never given an empty icon or an empty name when it has neither yet', () => {
  const src = read('tabs/SadimTabMarks.sys.mjs');
  // Owner, 2026-12-21: "sometimes the tab names disappear entirely, and sometimes the icons do". Both came from the
  // same shape: apply() and setName() wrote an empty value onto a tab whose page had not reported a title or a
  // favicon yet (a restored tab, a tab still loading), and nothing re-applied them when the page's own arrived.
  assert.doesNotMatch(src, /image\.src = icon \? ICON_URL\(icon\) : tab\.linkedBrowser\?\.mIconURL \|\| ""/);
  assert.match(src, /if \(icon\) \{\s*image\.src = ICON_URL\(icon\);\s*\} else if \(tab\.linkedBrowser\?\.mIconURL\) \{\s*image\.src = tab\.linkedBrowser\.mIconURL;\s*\} else \{/);
  assert.match(src, /image\.removeAttribute\("src"\)/);
  assert.doesNotMatch(src, /tab\.label = browser\?\.contentTitle \|\| browser\?\.currentURI\?\.displaySpec \|\| "";/);
  assert.match(src, /tab\.label = browser\?\.contentTitle \|\| tab\.label \|\| browser\?\.currentURI\?\.displaySpec \|\| "";/);
});

test("Firefox's side panel goes, Ctrl+Alt+W opens Wasl, and the strip's box stays", () => {
  const src = read('tabs/SadimTabs.sys.mjs');
  // Owner, 2026-12-21: Firefox's panel goes completely, accepting that Ctrl+H and Ctrl+Shift+B go with it; Ctrl+Alt+W
  // opens Wasl's panel, the binding he settled on himself, so nothing loses a shortcut.
  assert.match(src, /removeSidePanel\(win\) \{/);
  for (const id of ['showAllHistoryKb', 'viewBookmarksSidebarKb', 'menu_bookmarksSidebar']) {
    assert.match(src, new RegExp(`"${id}"`), id);
  }
  assert.match(src, /key\.setAttribute\("key", "W"\);/);
  assert.match(src, /key\.setAttribute\("modifiers", "accel,alt"\);/);
  assert.match(src, /key\.addEventListener\("command", \(\) => SadimWaslPanel\.toggle\(win\)\);/);
  // Reached as a module: this build sets no window global for it (measured: window.gSadimWaslPanel is undefined)
  assert.match(src, /import \{ SadimWaslPanel \} from "moz-src:\/\/\/browser\/components\/sadimfeatures\/SadimWaslPanel\.sys\.mjs";/);
  // Nothing else gives up its binding: Ctrl+W still closes the tab and Ctrl+Shift+W still closes the window
  assert.doesNotMatch(src, /key_closeWindow/);
  // The strip lives in #sidebar-box (55vw ceiling, 18em floor), so the removal must never name it
  const fn = src.slice(src.indexOf('removeSidePanel(win) {'));
  const body = fn.slice(0, fn.indexOf('\n  },'));
  assert.doesNotMatch(body, /sidebar-box|getElementById\("sidebar"\)|viewTabsSidebar/);
});

test('an unloaded tab is grey, not gone, and a name is cut by its container', () => {
  const css = read('tabs/tabs.css');
  // Firefox's fade leaves a pending tab's icon at half opacity with a greyscale filter; Sadim kills the transition, so
  // the half stayed and the icon read as missing (owner, 2026-12-21: "sometimes the icons disappear").
  assert.match(css, /\.tab-icon-image\[pending\] \{\s*transition: none;\s*\/\*[^]*?\*\/\s*opacity: 1;\s*\}/);
  // The label measured wider than its container and started outside it (243 px in 186 px, x=-5): keep it inside, so
  // the container's overflow and the ellipsis do the cutting instead of the row's edge.
  assert.match(css, /#tabbrowser-tabs\[orient="vertical"\][^]*?\.tab-label \{\s*max-inline-size: 100%;\s*\}/);
});
