// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { isAdult, refine, sadimSuggestions } = await import('../SadimSuggestions.sys.mjs');

test('adult terms are dropped from the engine list, order kept', () => {
  // Nour's answer for "face" on 2026-12-13.
  const nour = ['Facebook', 'Facebook Messenger', 'Facesitting', 'FaceTime', 'Face', 'Face/Off'];
  assert.deepEqual(refine('face', nour), ['Facebook', 'Facebook Messenger', 'FaceTime', 'Face', 'Face/Off']);
  assert.ok(isAdult('free porn videos'));
  assert.ok(isAdult('Sex Pistols') === true, 'a whole word matches');
  assert.ok(isAdult('افلام سكس'));
  assert.ok(!isAdult('Sussex'), 'a word inside a word does not');
  assert.ok(!isAdult('Essex county'));
  assert.ok(!isAdult('Weather forecasting'));
  assert.ok(!isAdult('جنس الكلمة'), 'grammatical gender stays');
});

test('typing Sadim\'s name offers Sadim searches first', () => {
  assert.deepEqual(refine('sadim', []), ['sadim browser', 'sadim browser download', 'sadim sshield', 'sadim wasl']);
  assert.deepEqual(sadimSuggestions('Sad'), ['sadim browser', 'sadim browser download', 'sadim sshield', 'sadim wasl']);
  assert.deepEqual(sadimSuggestions('sa'), [], 'two letters is too short');
  assert.deepEqual(sadimSuggestions('sadim b'), ['sadim browser', 'sadim browser download']);
  assert.deepEqual(sadimSuggestions('sadim browser'), ['sadim browser download'], 'never the typed text again');
  assert.deepEqual(sadimSuggestions('سدي'), ['متصفح سديم', 'تنزيل متصفح سديم', 'سديم وصل']);
  assert.deepEqual(sadimSuggestions('weather'), []);
  // The engine's own still follow, without repeats.
  assert.deepEqual(refine('sad', ['Saddam Hussein', 'Sadim Browser']),
    ['sadim browser', 'sadim browser download', 'sadim sshield', 'sadim wasl', 'Saddam Hussein']);
});

test('the patch feeds the remote list through refine and the module is built', () => {
  const patch = readFileSync(new URL('../../patches/0167-sadim-search-suggestions.patch', import.meta.url), 'utf8');
  assert.match(patch, /\+\s+let refined = lazy\.SadimSuggestions\.refine\(\s*\+?\s*context\.searchString,\s*\+?\s*engineList\s*\+?\s*\);/);
  const build = readFileSync(new URL('../moz.build', import.meta.url), 'utf8');
  assert.match(build, /"SadimSuggestions\.sys\.mjs"/);
});
