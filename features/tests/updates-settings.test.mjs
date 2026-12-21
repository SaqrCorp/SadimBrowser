// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
// Settings, Updates has one Sadim switch: what's new after an update (row ص6). The pref and the page are the update
// module's; this is only the door, and these tests hold the door to it - the pref it binds, the group the pane draws,
// the two files that put it in the build, and the strings in both locales. None of them needs a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => readFileSync(join(REPO, p), 'utf8');

const MODULE = 'features/sadim-updates.mjs';
const PATCH = 'patches/0203-sadim-updates-settings.patch';

test('the switch binds the preference the update module reads, not a copy of its name', () => {
  const src = read(MODULE);
  assert.match(src, /WHATS_NEW_ENABLED\s*\}\s*=\s*ChromeUtils\.importESModule\(/);
  assert.match(src, /SadimPostUpdateRules\.sys\.mjs/);
  assert.match(src, /Preferences\.addSetting\(\{\s*id:\s*"sadimWhatsNew",\s*pref:\s*WHATS_NEW_ENABLED\s*\}\)/);
  // The name appears once, as the import's source; a second literal would be the copy this row exists to avoid.
  assert.equal((src.match(/"sadim\.updates\.whatsnew\.enabled"/g) || []).length, 0);
});

test('the group is Sadim\'s own and draws under Updates', () => {
  const src = read(MODULE);
  assert.match(src, /SettingGroupManager\.registerGroups\(\{\s*sadimUpdates:\s*\{/);
  assert.match(src, /l10nId:\s*"sadim-updates-header"/);
  assert.match(src, /id:\s*"sadimWhatsNew",\s*l10nId:\s*"sadim-updates-whatsnew"/);
  // A default declared here would be a name Firefox never reads; scripts/check-prefs.py refuses it.
  assert.doesNotMatch(src, /defaultPref|setDefaultPref|Preferences\.default/);
});

test('the module is in the jar and the patch puts it in the pane', () => {
  assert.match(read('features/jar.mn'), /content\/browser\/preferences\/config\/sadim-updates\.mjs\s+\(sadim-updates\.mjs\)/);
  const patch = read(PATCH);
  assert.match(patch, /^\+import "chrome:\/\/browser\/content\/preferences\/config\/sadim-updates\.mjs";$/m);
  assert.match(patch, /^-\s+groupIds: \["updates", "support"\],$/m);
  assert.match(patch, /^\+\s+groupIds: \["updates", "sadimUpdates", "support"\],$/m);
  // It is wired into the pane whose module is about-firefox.mjs, the Updates pane, and nowhere else.
  assert.match(patch, /config\/about-firefox\.mjs/);
  assert.equal((patch.match(/^\+import /gm) || []).length, 1);
});

test('both locales say it, and the Arabic is Arabic', () => {
  const en = read('features/locales/en-US/features.ftl');
  const ar = read('features/locales/ar/features.ftl');
  for (const [loc, text] of [['en-US', en], ['ar', ar]]) {
    assert.match(text, /^sadim-updates-header =$/m, loc);
    assert.match(text, /^sadim-updates-whatsnew =$/m, loc);
    assert.match(text, /^\s+\.label = .+$/m, loc);
    assert.match(text, /^\s+\.description = .+$/m, loc);
  }
  assert.match(ar, /الجديد بعد التحديث/);
  // The tree's voice rule: no Mozilla name in a string.
  assert.doesNotMatch(en.split('\n').filter(l => /^\s+\./.test(l)).join('\n'), /Firefox|Mozilla/);
});
