// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Settings, General: the shortcuts card (features/sadim-shortcuts.mjs): cookies and cache in one row that opens the
// page that holds them, and a passwords row (owner, 2026-12-20). The card is in the pane Firefox calls "sync", the
// one the rail shows as General (patches/0185), after Built into Sadim.
// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const LOCALES = ['en-US', 'ar'];
const shortcuts = read('../sadim-shortcuts.mjs');
const patch = read('../../patches/0185-sadim-settings-pages.patch');

/** The messages of a Fluent file whose ids start with `prefix`, as { id: { attribute: text } }. */
function messages(locale, prefix) {
  const out = {};
  let id = null;
  let attribute = null;
  for (const line of read(`../locales/${locale}/features.ftl`).split('\n')) {
    const start = line.match(/^([a-z][a-z0-9-]*) =\s*(.*)$/);
    if (start) {
      id = start[1].startsWith(prefix) ? start[1] : null;
      attribute = 'value';
      if (id) {
        // A message that is only attributes has no value line, as the card's do
        out[id] = start[2].trim() === '' ? {} : { value: start[2] };
      }
      continue;
    }
    if (!/^\s/.test(line)) {
      id = null;
      continue;
    }
    const named = id && line.match(/^\s+\.([a-z][a-z0-9-]*) =\s*(.*)$/);
    if (named) {
      attribute = named[1];
      out[id][attribute] = named[2];
      continue;
    }
    if (id && attribute && line.trim() !== '') {
      out[id][attribute] += '\n' + line.trim();
    }
  }
  return out;
}

/** The patch's part for one file, or undefined. */
function part(path) {
  return patch.split(/^(?=--- a\/)/m).find((chunk) => chunk.startsWith(`--- a/${path}`));
}

test('General lists the card, after Built into Sadim, and something loads it', () => {
  const pane = part('browser/components/preferences/preferences.js');
  assert.ok(pane, 'patch 0185 changes preferences.js');
  const listed = [...pane.matchAll(/^\+\s+"(sadimSaqrId|sadimOverview|sadimShortcuts)",$/gm)].map((m) => m[1]);
  // A pane draws a group it lists, in the order it lists them; a group it cannot find stops the pane
  assert.deepEqual(listed, ['sadimSaqrId', 'sadimOverview', 'sadimShortcuts']);
  assert.match(shortcuts, /^  sadimShortcuts: \{$/m);
  // Listed is not loaded: the pane's own module imports it
  assert.match(
    part('browser/components/preferences/config/account-sync.mjs'),
    /^\+import "chrome:\/\/browser\/content\/preferences\/config\/sadim-shortcuts\.mjs";$/m,
  );
});

test('every control the card draws has a setting behind it', () => {
  // A control with no setting is not drawn (sadim-saqrid.mjs), so the box and both rows need one
  const registered = shortcuts
    .split('Preferences.addSetting({')
    .slice(1)
    .map((block) => block.match(/id: "(sadimShortcuts\w+)"/)?.[1])
    .filter(Boolean)
    .sort();
  const drawn = [...new Set([...shortcuts.matchAll(/^\s+id: "(sadimShortcuts\w+)",$/gm)].map((m) => m[1]))].sort();
  assert.deepEqual(drawn, ['sadimShortcutsBox', 'sadimShortcutsPasswords', 'sadimShortcutsSitedata']);
  assert.deepEqual(registered, drawn);
});

test('the rows open the pages that hold the thing, not a copy of them', () => {
  // Cookies and cache: Privacy and security, scrolled to its Cookies and Site Data group, whose data-subcategory is
  // "sitedata" (Firefox's config/privacy.mjs); preferences.js gotoPref splits the pane from the subcategory
  assert.match(shortcuts, /window\.gotoPref\("panePrivacy-sitedata"\)/);
  // Passwords: the saved logins page, opened as Firefox's own row opens it (the LoginManager actor)
  assert.match(shortcuts, /getActor\("LoginManager"\)/);
  assert.match(shortcuts, /sendAsyncMessage\("PasswordManager:OpenPreferences", \{ entryPoint: "Preferences" \}\)/);
});

test('the card ships: jar.mn carries the module', () => {
  assert.match(read('../jar.mn'), /^  content\/browser\/preferences\/config\/sadim-shortcuts\.mjs \(sadim-shortcuts\.mjs\)$/m);
});

test('the card has its strings in English and Arabic, with the same attributes', () => {
  const strings = Object.fromEntries(LOCALES.map((locale) => [locale, messages(locale, 'sadim-shortcuts-')]));
  const used = [...new Set([...shortcuts.matchAll(/l10nId: "(sadim-shortcuts-[a-z-]+)"/g)].map((m) => m[1]))].sort();
  assert.deepEqual(used, ['sadim-shortcuts-group', 'sadim-shortcuts-passwords', 'sadim-shortcuts-sitedata']);
  for (const locale of LOCALES) {
    assert.deepEqual(Object.keys(strings[locale]).sort(), used, locale);
    for (const id of used) {
      assert.deepEqual(Object.keys(strings[locale][id]).sort(), ['description', 'label'], `${locale}: ${id}`);
      assert.notEqual(strings[locale][id].label.trim(), '', `${locale}: ${id}`);
    }
  }
  // Two languages, two texts: a copy of the English in the Arabic file is not a translation
  for (const id of used) {
    assert.notEqual(strings.ar[id].label, strings['en-US'][id].label, id);
  }
});

test('the card strings have no dashes and name no keys', () => {
  for (const locale of LOCALES) {
    for (const [id, attributes] of Object.entries(messages(locale, 'sadim-shortcuts-'))) {
      for (const [name, text] of Object.entries(attributes)) {
        assert.doesNotMatch(text, /[\u2013\u2014]/, `${locale}: ${id}.${name}`);
        assert.doesNotMatch(text, /\b(Ctrl|Control|Alt|Shift|Cmd|Command)\b|\$shortcut/, `${locale}: ${id}.${name}`);
      }
    }
  }
});
