// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Settings, General: the sync card (features/sadim-sync.mjs): the account, and what the account may
// hold (owner, 2026-12-21, 00:20: free with a paid tier). The second row has three states and the
// third of them is "not known", never a default.
// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const LOCALES = ['en-US', 'ar'];
const sync = read('../sadim-sync.mjs');
const saqrid = read('../SadimSaqrId.sys.mjs');
const patch = read('../../patches/0185-sadim-settings-pages.patch');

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

test('the pane lists the card after the shortcuts, and account-sync.mjs imports it', () => {
  const pane = patch.split(/^(?=--- a\/)/m).find((chunk) => chunk.startsWith('--- a/browser/components/preferences/preferences.js'));
  const listed = [...pane.matchAll(/^\+\s+"(sadimSaqrId|sadimOverview|sadimShortcuts|sadimSync)",$/gm)].map((m) => m[1]);
  assert.deepEqual(listed, ['sadimSaqrId', 'sadimOverview', 'sadimShortcuts', 'sadimSync']);
  assert.match(sync, /^  sadimSync: \{$/m);
  assert.match(
    patch.split(/^(?=--- a\/)/m).find((chunk) => chunk.startsWith('--- a/browser/components/preferences/config/account-sync.mjs')),
    /^\+import "chrome:\/\/browser\/content\/preferences\/config\/sadim-sync\.mjs";$/m,
  );
});

test('every control the card draws has a setting behind it', () => {
  const registered = sync
    .split('Preferences.addSetting({')
    .slice(1)
    .map((block) => block.match(/id: "(sadimSync\w+)"/)?.[1])
    .filter(Boolean)
    .sort();
  const drawn = [...new Set([...sync.matchAll(/^\s+id: "(sadimSync\w+)",$/gm)].map((m) => m[1]))].sort();
  assert.deepEqual(drawn, ['sadimSyncAccount', 'sadimSyncBox', 'sadimSyncEntitlement']);
  assert.deepEqual(registered, drawn);
});

test('the entitlement row has three states, and unknown is one of them, not a default', () => {
  // No account: sign in. Account but no grant read: say so. Grant: the numbers it carries.
  for (const id of ['sadim-sync-entitlement-no-account', 'sadim-sync-entitlement-unknown', 'sadim-sync-entitlement-granted']) {
    assert.ok(sync.includes(`l10nId: "${id}"`), id);
  }
  // The unknown branch comes before the grant branch, so an unreadable grant cannot fall through to numbers
  const body = sync.slice(sync.indexOf('id: "sadimSyncEntitlement"'));
  assert.ok(body.indexOf('sadim-sync-entitlement-unknown') < body.indexOf('sadim-sync-entitlement-granted'));
  // And nothing in the module names the free tier's numbers: they are the server's, not the surface's
  assert.doesNotMatch(sync, /100\s*MB|10_?000|maxBytes:\s*\d/);
});

test('the browser has no grant source yet, and the module says so rather than assuming one', () => {
  // The accessor returns null, with the reason beside it, so the card cannot show the free tier as if it were known
  assert.match(saqrid, /get entitlement\(\) \{\s*\n\s*return null;/);
  assert.match(sync, /SadimSaqrId\.entitlement/);
});

test('the card ships and has its strings in English and Arabic, with the same attributes', () => {
  assert.match(read('../jar.mn'), /^  content\/browser\/preferences\/config\/sadim-sync\.mjs\s+\(sadim-sync\.mjs\)$/m);
  const strings = Object.fromEntries(LOCALES.map((locale) => [locale, messages(locale, 'sadim-sync-')]));
  // Every string the module names, including the two the account row picks between
  const used = [...new Set([...sync.matchAll(/"(sadim-sync-[a-z-]+)"/g)].map((m) => m[1]))].sort();
  assert.deepEqual(used, [
    'sadim-sync-account',
    'sadim-sync-account-email',
    'sadim-sync-entitlement-granted',
    'sadim-sync-entitlement-no-account',
    'sadim-sync-entitlement-unknown',
    'sadim-sync-group',
    'sadim-sync-no-account',
  ]);
  for (const locale of LOCALES) {
    assert.deepEqual(Object.keys(strings[locale]).sort(), used, locale);
  }
  for (const id of used) {
    assert.deepEqual(Object.keys(strings.ar[id]).sort(), Object.keys(strings['en-US'][id]).sort(), id);
  }
  for (const id of used) {
    // A label that is only a variable ("{ $email }") is the same in both, as the Saqr ID card's is
    if (/[A-Za-z]/.test(strings['en-US'][id].label.replace(/\{[^}]*\}/g, ''))) {
      assert.notEqual(strings.ar[id].label, strings['en-US'][id].label, id);
    }
  }
});

test('the card strings have no dashes and name no keys', () => {
  for (const locale of LOCALES) {
    for (const [id, attributes] of Object.entries(messages(locale, 'sadim-sync-'))) {
      for (const [name, text] of Object.entries(attributes)) {
        assert.doesNotMatch(text, /[\u2013\u2014]/, `${locale}: ${id}.${name}`);
        assert.doesNotMatch(text, /\b(Ctrl|Control|Alt|Shift|Cmd|Command)\b|\$shortcut/, `${locale}: ${id}.${name}`);
      }
    }
  }
});
