// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The rules behind Sadim's tab group keys, "Group tabs from this site" and
// the split key (tabs/SadimTabsModel.sys.mjs, tabs/SadimTabGroups.sys.mjs).
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUP_KEYS,
  GROUP_KEY_MODIFIERS,
  SITE_GROUP_MIN,
  TAKEN_ALT_SHIFT_KEYS,
  stepGroup,
  closeGroupAction,
  siteGroupSuggestion,
  siteOf,
  splitKeyAction,
} from '../SadimTabsModel.sys.mjs';

const tab = (id, url, fields = {}) => ({ id, url, pinned: false, grouped: false, hidden: false, splitId: null, ...fields });

test('each group key is Alt+Shift and one free letter, used once', () => {
  assert.equal(GROUP_KEY_MODIFIERS, 'alt,shift');
  const letters = GROUP_KEYS.map(k => k.key);
  assert.equal(new Set(letters).size, letters.length);
  assert.equal(new Set(GROUP_KEYS.map(k => k.id)).size, GROUP_KEYS.length);
  for (const letter of letters) {
    assert.match(letter, /^[A-Z]$/);
    assert.ok(!TAKEN_ALT_SHIFT_KEYS.includes(letter), letter);
  }
  // Brave's group keys keep their letters, so a Brave user's hands already know them.
  const byAction = Object.fromEntries(GROUP_KEYS.map(k => [k.action, k.key]));
  assert.equal(byAction.newTabInGroup, 'C');
  assert.equal(byAction.closeGroup, 'W');
  assert.equal(byAction.nextGroup, 'X');
  assert.equal(byAction.previousGroup, 'Z');
});

test('the menu bar letters count as taken: Alt+Shift and one opens its menu', () => {
  for (const letter of ['F', 'E', 'V', 'S', 'B', 'P', 'T', 'H', 'N']) {
    assert.ok(TAKEN_ALT_SHIFT_KEYS.includes(letter), letter);
  }
});

test('next and previous group wrap around and start from a loose tab', () => {
  const groups = [{ id: 'a', index: 0 }, { id: 'b', index: 4 }, { id: 'c', index: 9 }];
  assert.equal(stepGroup(groups, { group: 'a', index: 1 }, 1), 'b');
  assert.equal(stepGroup(groups, { group: 'c', index: 9 }, 1), 'a');
  assert.equal(stepGroup(groups, { group: 'a', index: 0 }, -1), 'c');
  // From a tab in no group: the first group after it, or before it going back.
  assert.equal(stepGroup(groups, { group: null, index: 6 }, 1), 'c');
  assert.equal(stepGroup(groups, { group: null, index: 6 }, -1), 'b');
  assert.equal(stepGroup(groups, { group: null, index: 12 }, 1), 'a');
  assert.equal(stepGroup(groups.slice(1), { group: null, index: 2 }, -1), 'c');
  // Nowhere else to go.
  assert.equal(stepGroup([{ id: 'a', index: 0 }], { group: 'a', index: 0 }, 1), null);
  assert.equal(stepGroup([], { group: null, index: 0 }, 1), null);
});

test('a site is the host of a web address, without www', () => {
  assert.equal(siteOf('https://www.example.com/a?b'), 'example.com');
  assert.equal(siteOf('http://docs.example.com:8080/'), 'docs.example.com');
  assert.equal(siteOf('https://127.0.0.1/x'), '127.0.0.1');
  for (const url of ['about:newtab', 'about:home', 'file:///tmp/a.html', 'moz-extension://x/y', 'data:text/html,a', '', 'not a url']) {
    assert.equal(siteOf(url), null, url);
  }
});

test('group tabs from this site: three tabs or more from the site the menu opened on', () => {
  const tabs = [
    tab(1, 'https://mail.example/inbox'),
    tab(2, 'https://news.example/'),
    tab(3, 'https://mail.example/sent'),
    tab(4, 'https://www.mail.example/drafts'),
  ];
  assert.deepEqual(siteGroupSuggestion(tabs, 3), { site: 'mail.example', tabs: [1, 3, 4] });
  // Only two from news.example and one tab cannot make a group.
  assert.equal(siteGroupSuggestion(tabs, 2), null);
  assert.equal(siteGroupSuggestion(tabs.slice(0, 3), 1), null);
  assert.equal(SITE_GROUP_MIN, 3);
  assert.deepEqual(siteGroupSuggestion(tabs.slice(0, 3), 1, 2), { site: 'mail.example', tabs: [1, 3] });
});

test('pinned, grouped and hidden tabs are never taken', () => {
  const tabs = [
    tab(1, 'https://a.example/1'),
    tab(2, 'https://a.example/2', { pinned: true }),
    tab(3, 'https://a.example/3', { grouped: true }),
    tab(4, 'https://a.example/4', { hidden: true }),
    tab(5, 'https://a.example/5'),
    tab(6, 'https://a.example/6'),
  ];
  assert.deepEqual(siteGroupSuggestion(tabs, 1).tabs, [1, 5, 6]);
  // The menu opened on a tab that cannot join offers nothing.
  for (const id of [2, 3, 4]) {
    assert.equal(siteGroupSuggestion(tabs, id), null, id);
  }
  // A page that is not a site offers nothing.
  assert.equal(siteGroupSuggestion([tab(1, 'about:newtab'), tab(2, 'about:newtab'), tab(3, 'about:newtab')], 1), null);
  assert.equal(siteGroupSuggestion(tabs, 99), null);
});

test('a split view joins a site group only as a pair', () => {
  const tabs = [
    tab(1, 'https://a.example/1'),
    tab(2, 'https://a.example/2', { splitId: 's1' }),
    tab(3, 'https://b.example/', { splitId: 's1' }),
    tab(4, 'https://a.example/4', { splitId: 's2' }),
    tab(5, 'https://a.example/5', { splitId: 's2' }),
  ];
  // s1 has a tab from another site, so it stays whole and out; s2 joins whole.
  assert.deepEqual(siteGroupSuggestion(tabs, 1).tabs, [1, 4, 5]);
  assert.equal(siteGroupSuggestion(tabs, 2), null);
});

test('the split key splits two tabs, picks a side for one, and separates a split', () => {
  assert.equal(splitKeyAction([tab(1, ''), tab(2, '')]), 'split');
  assert.equal(splitKeyAction([tab(1, '')]), 'pick');
  assert.equal(splitKeyAction([tab(1, '', { splitId: 7 })]), 'separate');
  assert.equal(splitKeyAction([tab(1, '', { splitId: 7 }), tab(2, '')]), 'separate');
  assert.equal(splitKeyAction([tab(1, ''), tab(2, ''), tab(3, '')]), null);
  assert.equal(splitKeyAction([tab(1, ''), tab(2, '', { pinned: true })]), null);
  assert.equal(splitKeyAction([tab(1, ''), tab(2, '', { splitId: 7 })]), null);
  assert.equal(splitKeyAction([tab(1, '', { pinned: true })]), null);
  assert.equal(splitKeyAction([]), null);
});

test('closing a group by key keeps it saved whenever it can be saved', () => {
  assert.equal(closeGroupAction({ privateWindow: false, saveable: true }), 'save');
  assert.equal(closeGroupAction({ privateWindow: false, saveable: false }), 'close');
  assert.equal(closeGroupAction({ privateWindow: true, saveable: true }), 'close');
});
