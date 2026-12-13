// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prefs } from './shim.mjs';

const {
  ARABIC_TO_LATIN,
  LATIN_TO_ARABIC,
  LAYOUT_PREF,
  looksLikeArabicOnLatinKeys,
  looksLikeEnglish,
  preview,
  readsArabic,
  retype,
  suggest,
  toArabic,
  toEnglish,
} = await import('../SadimLayout.sys.mjs');

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Arabic typed on the US layout comes back as Arabic', () => {
  assert.equal(toArabic('lvpfh'), 'مرحبا');
  assert.equal(toArabic('hgsghl ugd;l'), 'السلام عليكم');
  assert.equal(toArabic(';dt phg;?'), 'كيف حالك؟');
  assert.equal(toArabic('afvm hgYkjvkj'), 'شبرة الإنترنت');
  // One key types lam-alef.
  assert.equal(toArabic('b'), 'لا');
  assert.equal(toArabic('Hogh, 2026'), 'أخلاو 2026');
});

test('English typed on the Arabic layout comes back as English', () => {
  assert.equal(toEnglish('اثممخ صخقمي'), 'hello world');
  assert.equal(toEnglish('أثممخ'), 'Hello');
  assert.equal(toEnglish('ًخقمي'), 'World');
  assert.equal(toEnglish('ىخف ٢٠٢٦'), 'not 2026');
});

test('lam-alef is b, or gh where English spells gh', () => {
  for (const [ar, en] of [
    ['شلاخعف', 'about'],
    ['صثلا', 'web'],
    ['حعلامهؤ', 'public'],
    ['حخسسهلامث', 'possible'],
    ['ىهلاف', 'night'],
    ['اهلا', 'high'],
    ['فاخعلا', 'though'],
    ['فاخعلاف', 'thought'],
  ]) {
    assert.equal(toEnglish(ar), en, ar);
  }
});

test('the two maps are each other\'s reverse for every Arabic character', () => {
  for (const [ar, key] of Object.entries(ARABIC_TO_LATIN)) {
    if (/^\d$/.test(key)) continue;
    assert.equal(LATIN_TO_ARABIC[key], ar, ar);
  }
  // Characters an English keyboard types too stay out of the reverse map.
  for (const ch of ['[', ']', '/', '~', '{', '}']) assert.equal(ARABIC_TO_LATIN[ch], undefined, ch);
  for (const ch of 'abcdefghijklmnopqrstuvwxyz') assert.ok(LATIN_TO_ARABIC[ch], ch);
});

test('converting there and back gives the same English letters', () => {
  const words = 'the quick brown fox jumps over the lazy dog';
  assert.equal(toEnglish(toArabic(words)), words);
});

test('real English and real Arabic are left alone', () => {
  for (const text of ['hello world', 'HTML and CSS', 'mp3 player', 'user@example.com', 'e.g. this']) {
    assert.equal(looksLikeArabicOnLatinKeys(text), false, text);
    assert.equal(suggest(text, { readsArabic: true }), null, text);
  }
  for (const text of ['مرحبا بكم', 'شكرا جزيلا', 'كيف حالك', 'السلام عليكم ورحمة الله']) {
    assert.equal(looksLikeEnglish(toEnglish(text)), false, text);
    assert.equal(suggest(text), null, text);
  }
});

test('wrong-layout text is offered in the other script', () => {
  assert.deepEqual(suggest('lvpfh', { readsArabic: true }), { to: 'ar', text: 'مرحبا' });
  assert.deepEqual(suggest('hgsghl ugd;l', { readsArabic: true }), { to: 'ar', text: 'السلام عليكم' });
  assert.deepEqual(suggest('اثممخ صخقمي'), { to: 'en', text: 'hello world' });
  assert.deepEqual(suggest('اخص شقث غخع؟'), { to: 'en', text: 'how are you?' });
});

test('Latin to Arabic only for people who read Arabic', () => {
  assert.equal(suggest('lvpfh', { readsArabic: false }), null);
  assert.equal(suggest('lvpfh', { selected: true, readsArabic: false }), null);
});

test('selected text is converted even when it reads like a real word', () => {
  assert.deepEqual(suggest('hello', { selected: true, readsArabic: true }), { to: 'ar', text: 'اثممخ' });
  assert.deepEqual(suggest('مرحبا', { selected: true }), { to: 'en', text: 'lvpfh' });
});

test('mixed scripts, Persian letters and empty fields get nothing', () => {
  assert.equal(suggest('hello مرحبا', { selected: true, readsArabic: true }), null);
  assert.equal(suggest('سلام دنیا', { selected: true }), null, 'Persian ی');
  assert.equal(suggest('یک', { selected: true }), null);
  for (const empty of ['', '   ', null, undefined]) assert.equal(suggest(empty), null);
  assert.equal(suggest('2026 12', { selected: true, readsArabic: true }), null);
});

test('retype follows the offered direction', () => {
  assert.equal(retype('lvpfh', 'ar'), 'مرحبا');
  assert.equal(retype('اثممخ', 'en'), 'hello');
});

test('the menu preview is one short line', () => {
  assert.equal(preview('  hello\n world  '), 'hello world');
  const long = preview('a'.repeat(100));
  assert.equal(long.length, 32);
  assert.ok(long.endsWith('…'));
  assert.doesNotMatch(long, /[\u2013\u2014]/);
});

test('who reads Arabic: interface, system region or page languages', () => {
  prefs.set('intl.accept_languages', 'en-US, en');
  assert.equal(readsArabic(), false);
  prefs.set('intl.accept_languages', 'en-US, ar-SA');
  assert.equal(readsArabic(), true);
  prefs.set('intl.accept_languages', 'en-US, arn');
  assert.equal(readsArabic(), false, 'Mapudungun is not Arabic');
  Services.locale.regionalPrefsLocales = ['ar-EG'];
  assert.equal(readsArabic(), true);
  Services.locale.regionalPrefsLocales = ['en-US'];
  prefs.delete('intl.accept_languages');
});

test('a regional preference, off by default, with a Settings row', () => {
  assert.equal(LAYOUT_PREF, 'sadim.regional.layoutFix.enabled');
  assert.match(read('../../settings/prefs.js'), /pref\("sadim\.regional\.layoutFix\.enabled", false\);/);
  const regional = read('../sadim-regional.mjs');
  assert.match(regional, /id: "sadimLayoutFix",\s*pref: LAYOUT_PREF/);
  assert.match(regional, /l10nId: "sadim-regional-layout-fix"/);
});

test('strings exist in English and Arabic, with access keys and no dashes', () => {
  for (const locale of ['en-US', 'ar']) {
    const ftl = read(`../locales/${locale}/features.ftl`);
    for (const id of ['sadim-regional-layout-fix', 'sadim-layout-retype-arabic', 'sadim-layout-retype-english']) {
      assert.match(ftl, new RegExp(`^${id} =$`, 'm'), `${locale} ${id}`);
    }
    for (const id of ['sadim-layout-retype-arabic', 'sadim-layout-retype-english']) {
      const block = ftl.split(`${id} =\n`)[1].split('\n\n')[0];
      assert.match(block, /\.label = .*\{ \$text \}/, `${locale} ${id}`);
      assert.match(block, /\.accesskey = \S/, `${locale} ${id}`);
    }
    assert.doesNotMatch(ftl, /[\u2013\u2014]/, locale);
  }
  assert.doesNotMatch(read('../locales/ar/features.ftl'), /لسان/);
});

test('the actor is registered, built, and edits with insertText so Undo works', () => {
  const build = read('../moz.build');
  for (const file of ['SadimLayout.sys.mjs', 'SadimLayoutChild.sys.mjs', 'SadimLayoutParent.sys.mjs']) {
    assert.match(build, new RegExp(`"${file.replace('.', '\\.')}"`), file);
  }
  const child = read('../SadimLayoutChild.sys.mjs');
  assert.match(child, /execCommand\("insertText", false, text\)/);
  assert.doesNotMatch(child, /\.value\s*=/, 'setting .value would lose Undo');
  assert.match(child, /mozIsTextField\(true\)/, 'never a password field');
  const layout = read('../SadimLayout.sys.mjs');
  assert.match(layout, /menu\.onPassword/);
  assert.match(layout, /getBoolPref\(LAYOUT_PREF, false\)/);
  assert.match(read('../SadimFeatures.sys.mjs'), /lazy\.SadimLayout\.init\(win\)/);
});
