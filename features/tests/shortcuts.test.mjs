// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Settings, General: "Shortcuts" (owner, 2026-12-20: "add shortcuts in general settings, the cache and the cookies in
// one button that takes you to their page, and a passwords button"). Two rows, each opening the Firefox page that owns
// the thing: the privacy pane for the cache and the site data, about:logins for the passwords.
// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const LOCALES = ['en-US', 'ar'];
const overview = read('../sadim-overview.mjs');

/** The messages of a Fluent file whose ids start with `prefix`, as { id: { attribute: text } }. */
function messages(text, prefix) {
  const out = {};
  let id = null;
  let attr = null;
  for (const line of text.split('\n')) {
    const start = line.match(/^([a-z][a-z0-9-]*) =\s*(.*)$/);
    if (start) {
      id = start[1].startsWith(prefix) ? start[1] : null;
      attr = 'value';
      if (id) {
        out[id] = { value: start[2] };
      }
      continue;
    }
    if (!/^\s/.test(line)) {
      id = null;
      continue;
    }
    if (!id || line.trim() === '') {
      continue;
    }
    const attribute = line.match(/^\s+\.([a-z][a-z0-9-]*) =\s*(.*)$/);
    if (attribute) {
      attr = attribute[1];
      out[id][attr] = attribute[2];
      continue;
    }
    out[id][attr] += '\n' + line.trim();
  }
  return out;
}

const strings = Object.fromEntries(
  LOCALES.map((locale) => [locale, messages(read(`../locales/${locale}/features.ftl`), 'sadim-shortcuts-')])
);

test('General has a Shortcuts group with the two rows the owner asked for', () => {
  assert.match(overview, /^\s+sadimShortcuts: \{$/m);
  assert.match(overview, /^\s+l10nId: "sadim-shortcuts-group",$/m);
  const items = [...overview.matchAll(/\{ id: "(sadimShortcut\w+)", l10nId: "(sadim-shortcuts-[a-z-]+)", control: "moz-box-button", iconSrc: ICONS \+ "([a-z0-9-]+\.svg)" \}/g)];
  assert.deepEqual(items.map((m) => m[1]), ['sadimShortcutSiteData', 'sadimShortcutPasswords']);
  assert.deepEqual(items.map((m) => m[2]), ['sadim-shortcuts-sitedata', 'sadim-shortcuts-passwords']);
  for (const [, , , icon] of items) {
    assert.ok(existsSync(new URL(`../../theme/browser/themes/shared/sadim/icons/${icon}`, import.meta.url)), icon);
  }
});

test('each row opens the page that owns the thing, and changes nothing itself', () => {
  const siteData = overview.slice(overview.indexOf('id: "sadimShortcutSiteData"'));
  assert.match(siteData.slice(0, 120), /onUserClick: openPane\("panePrivacy"\)/);
  const passwords = overview.slice(overview.indexOf('id: "sadimShortcutPasswords"'));
  assert.match(passwords.slice(0, 220), /openTrustedLinkIn\("about:logins", "tab"\)/);
  // No preference is set from here: the rows are doors, not switches
  for (const block of [siteData.slice(0, 220), passwords.slice(0, 220)]) {
    assert.doesNotMatch(block, /setBoolPref|setIntPref|setStringPref|setCharPref/);
  }
});

test('both rows and their group are in English and Arabic, with the same attributes', () => {
  const ids = ['sadim-shortcuts-group', 'sadim-shortcuts-sitedata', 'sadim-shortcuts-passwords'];
  for (const locale of LOCALES) {
    for (const id of ids) {
      assert.ok(strings[locale][id], `${locale}: ${id}`);
      assert.ok(strings[locale][id].label, `${locale}: ${id}.label`);
    }
  }
  for (const id of ids) {
    assert.deepEqual(
      Object.keys(strings.ar[id]).sort(),
      Object.keys(strings['en-US'][id]).sort(),
      id
    );
  }
  assert.deepEqual(Object.keys(strings.ar).sort(), Object.keys(strings['en-US']).sort());
});

test("the group is in the General pane's list, or the page never renders it", () => {
  // SettingGroupManager.registerGroup adds a group to the manager, but a pane renders only the group ids in its own
  // groupIds list (patches/0185-sadim-settings-pages.patch, CONFIG_PANES.general). A group registered and not listed
  // is invisible, with no error: measured in a repacked build, the group and its rows were in the document only after
  // this list named it.
  const patch = read('../../patches/0185-sadim-settings-pages.patch');
  const hunk = patch.slice(patch.indexOf('const CONFIG_PANES = Object.freeze({'));
  const groupIds = hunk.slice(hunk.indexOf('groupIds: ['));
  const list = groupIds.slice(0, groupIds.indexOf(']'));
  assert.match(list, /^\+\s+"sadimShortcuts",$/m);
  assert.match(list, /^\+\s+"sadimOverview",$/m);
  // Sadim's groups first, before the pane's own
  assert.ok(list.indexOf('"sadimShortcuts",') > list.indexOf('"sadimOverview",'));
  assert.ok(list.indexOf('"sadimShortcuts",') < list.indexOf('"defaultBrowserSync",'));
});
