// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stubs } from './shim.mjs';

const { GROUPS, SHORTCUT_KEYS, actionGroup, actionShortcut, groupLabel, orderActions } = await import(
  '../SadimActionsList.sys.mjs'
);
const { ACTIONS, REMOVED_ACTIONS } = await import('../SadimQuickActions.sys.mjs');
const { COPY_ADDRESS_KEY } = await import('../SadimFeatures.sys.mjs');
const { GROUP_KEYS, TAKEN_ALT_SHIFT_KEYS } = await import('../../tabs/SadimTabsModel.sys.mjs');

const repo = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(resolve(repo, path), 'utf8');

// Firefox ESR 153's actions (QuickActionsLoaderDefault.sys.mjs, DEFAULT_ACTIONS), less the two Sadim drops.
const FIREFOX_ACTIONS = [
  'addons', 'bookmarks', 'clear', 'downloads', 'extensions', 'help', 'firefoxview', 'inspect', 'colorpicker',
  'library', 'logins', 'mute', 'print', 'private', 'refresh', 'restart', 'savepdf', 'screenshot', 'settings',
  'themes', 'translate', 'update', 'viewsource', 'labs',
].filter((key) => !REMOVED_ACTIONS.includes(key));

test("every action, Firefox's and Sadim's, is listed in exactly one group", () => {
  const listed = GROUPS.flatMap(([, keys]) => keys);
  assert.equal(new Set(listed).size, listed.length, 'no action in two places');
  for (const key of [...FIREFOX_ACTIONS, ...Object.keys(ACTIONS)]) {
    assert.ok(listed.includes(key), `${key} has a group`);
  }
  for (const key of REMOVED_ACTIONS) assert.ok(!listed.includes(key), `${key} is dropped, not listed`);
  assert.deepEqual(GROUPS.map(([group]) => group), ['tabs', 'page', 'sadim', 'settings']);
});

test('orderActions sorts by group, then by place; unknown actions go last under Sadim, in their order', () => {
  const ordered = orderActions(new Set(['settings', 'zz-new', 'print', 'sadim-tabs', 'downloads', 'aa-new', 'mute']));
  assert.deepEqual(ordered, ['sadim-tabs', 'mute', 'print', 'downloads', 'zz-new', 'aa-new', 'settings']);
  assert.equal(actionGroup('zz-new'), 'sadim');
  assert.equal(actionGroup('sadim-split'), 'tabs');
  assert.equal(actionGroup('sadim-wasl-explain'), 'page');
  assert.equal(actionGroup('sadim-dates'), 'settings');
});

test('every group heading has a label in English and Arabic', () => {
  const en = read('features/locales/en-US/features.ftl');
  const ar = read('features/locales/ar/features.ftl');
  const expected = {
    tabs: ['Tabs', 'التبويبات'],
    page: ['Page', 'الصفحة'],
    sadim: ['Sadim', 'سديم'],
    settings: ['Settings', 'الإعدادات'],
  };
  for (const [group] of GROUPS) {
    const { id } = groupLabel(GROUPS.find(([g]) => g == group)[1][0]);
    assert.equal(id, `sadim-actions-group-${group}`);
    // The address bar shows a row label from the message's .label attribute.
    for (const [text, label] of [[en, expected[group][0]], [ar, expected[group][1]]]) {
      assert.match(text, new RegExp(`^${id} =\\n    \\.label = ${label}$`, 'm'));
    }
  }
});

/** A browser window whose document has the given <key> elements, by id, as attribute maps. */
function fakeWindow(keys) {
  return {
    document: {
      getElementById: (id) =>
        keys[id] ? { getAttribute: (name) => keys[id][name] ?? null } : null,
    },
  };
}

test("actionShortcut shows the first enabled key Firefox defines for the action's command", () => {
  stubs.ShortcutUtils = {
    prettifyShortcut: (el) => `${el.getAttribute('modifiers')}+${el.getAttribute('key') ?? el.getAttribute('keycode')}`,
  };
  const win = fakeWindow({
    key_openDownloads: { key: 'y', modifiers: 'accel,shift' },
    key_sanitize: { keycode: 'VK_DELETE', modifiers: 'accel,shift', disabled: 'true' },
    key_sanitize_mac: { keycode: 'VK_BACK', modifiers: 'accel,shift' },
    key_addTabSplitView: {},
  });
  assert.equal(actionShortcut('downloads', win), 'accel,shift+y');
  assert.equal(actionShortcut('clear', win), 'accel,shift+VK_BACK', 'a disabled key is skipped');
  assert.equal(actionShortcut('sadim-split', win), '', 'a key without a shortcut shows nothing');
  assert.equal(actionShortcut('settings', win), '', 'an action without a key shows nothing');
  assert.equal(actionShortcut('print', win), '', 'a key the window lacks shows nothing');
  assert.equal(actionShortcut('downloads', null), '');
});

test("shortcut keys are ids in Firefox's browser-sets.inc.xhtml or Sadim's keyset", () => {
  // The ids checked against Firefox ESR 153.9.0's browser/base/content/browser-sets.inc.xhtml.
  const known = new Set([
    'key_toggleReaderMode', 'key_addTabSplitView', 'key_separateTabSplitView', 'manBookmarkKb', 'key_sanitize',
    'key_sanitize_mac', 'key_openDownloads', 'key_openAddons', 'key_toggleMute', 'printKb', 'key_privatebrowsing',
    'key_screenshot', 'key_viewSource',
  ]);
  // Sadim's own keys, added by SadimFeatures.sys.mjs.
  known.add(COPY_ADDRESS_KEY.id);
  // Focus mode's key, added to every window by tabs/SadimFocus.sys.mjs.
  known.add(read('tabs/SadimFocus.sys.mjs').match(/FOCUS_KEY_ID = "([^"]+)"/)[1]);
  for (const [key, ids] of Object.entries(SHORTCUT_KEYS)) {
    assert.ok(GROUPS.some(([, keys]) => keys.includes(key)), `${key} is a listed action`);
    for (const id of ids) assert.ok(known.has(id), `${key}: ${id}`);
  }
});

test('the copy key is Alt+Shift+L, shown beside its action and kept from the tab group keys', () => {
  assert.deepEqual(COPY_ADDRESS_KEY, { id: 'key_sadimCopyAddress', key: 'L', modifiers: 'alt,shift' });
  assert.deepEqual(SHORTCUT_KEYS['sadim-copy-address'], [COPY_ADDRESS_KEY.id]);
  assert.ok(TAKEN_ALT_SHIFT_KEYS.includes('L'));
  assert.ok(!GROUP_KEYS.some(({ key }) => key == 'L'));
});

test('the patch asks this module for the order, the headings and the shortcuts', () => {
  const patch = read('patches/0095-sadim-actions-list.patch');
  for (const call of ['orderActions(', 'groupLabel(', 'actionShortcut(', 'onBeforeSelection(']) {
    assert.ok(patch.includes(call), call);
  }
  assert.match(read('features/moz.build'), /"SadimActionsList\.sys\.mjs"/);
});

test('fitRows keeps whole rows only', async () => {
  const { fitRows } = await import('../SadimActionsList.sys.mjs');
  const rows = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({ top: i * 36, bottom: (i + 1) * 36 }));
  assert.equal(fitRows(rows, 300), 288, 'eight 36 px Arabic rows, not eight and a third');
  assert.equal(fitRows(rows.slice(0, 3), 300), null, 'every row fits: no trim');
  assert.equal(fitRows([], 300), null);
  assert.equal(fitRows([{ top: 0, bottom: 400 }, { top: 400, bottom: 430 }], 300), null, 'a row taller than the budget');
});
