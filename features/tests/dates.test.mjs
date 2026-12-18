// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultPrefs, observers, prefs } from './shim.mjs';

const { DIGITS_PREF, HIJRI_CALENDAR, HIJRI_PREF, SadimDates, formatDate, isArabicLocale, parsePublished, readerDate, readerTime } =
  await import('../SadimDates.sys.mjs');
const { MENA_PREF } = await import('../SadimRegion.sys.mjs');

test('publication times parse; anything else is no date', () => {
  assert.equal(parsePublished('2026-12-10').dateOnly, true);
  assert.equal(parsePublished('2026-12-10T20:29:00Z').dateOnly, false);
  for (const bad of [null, undefined, '', '  ', 'yesterday', 42]) assert.equal(parsePublished(bad), null);
});

test('Hijri dates are a regional preference, on only while the region is in MENA too (owner, 2026-12-18)', () => {
  assert.equal(HIJRI_PREF, 'sadim.regional.hijri.enabled');
  prefs.delete(HIJRI_PREF);
  assert.equal(SadimDates.hijriEnabled(), false);
  // Outside MENA the preference does nothing, as its switches are not shown there.
  prefs.set(HIJRI_PREF, true);
  assert.equal(SadimDates.hijriEnabled(), false);
  prefs.set(MENA_PREF, true);
  assert.equal(SadimDates.hijriEnabled(), true);
  prefs.delete(HIJRI_PREF);
  assert.equal(SadimDates.hijriEnabled(), false);
  prefs.delete(MENA_PREF);
  // An Arabic interface gets no Hijri dates either: that is localisation, not a regional feature.
  const ar = readerDate('2026-12-10', { locales: ['ar'], hijriPref: false });
  assert.equal(ar.hijri, null);
});

test('digits default to Arabic-Indic in an Arabic interface and Western in every other (owner, 2026-12-15)', () => {
  assert.equal(DIGITS_PREF, 'sadim.regional.arabicIndicDigits');
  for (const [locale, arabic] of [['ar', true], ['ar-EG', true], ['en-US', false], ['fr', false], ['arn', false]]) {
    assert.equal(isArabicLocale(locale), arabic, locale);
  }
  const before = Services.locale.appLocaleAsBCP47;
  try {
    SadimDates.beforeUIStartup();
    assert.equal(defaultPrefs.get(DIGITS_PREF), false);
    // The default follows a change of interface language; a user value is never written.
    Services.locale.appLocaleAsBCP47 = 'ar';
    observers.find(o => o.topic === 'intl:app-locales-changed').fn();
    assert.equal(defaultPrefs.get(DIGITS_PREF), true);
    assert.equal(prefs.has(DIGITS_PREF), false);
  } finally {
    Services.locale.appLocaleAsBCP47 = before;
  }
});

test('10 December 2026 is 1 Rajab 1448 in Umm al-Qura', () => {
  const day = new Date('2026-12-10T12:00:00Z');
  assert.equal(formatDate(day, ['ar'], HIJRI_CALENDAR, true), '1 رجب 1448 هـ');
  assert.equal(formatDate(day, ['en-US'], HIJRI_CALENDAR, true), 'Rajab 1, 1448 AH');
  assert.equal(formatDate(day, ['ar-SA'], HIJRI_CALENDAR, true), '١ رجب ١٤٤٨ هـ', 'Saudi digits follow the region');
  assert.equal(formatDate(day, ['ar'], 'gregory', true), '10 ديسمبر 2026');
});

test('the reader date line', () => {
  const ar = readerDate('2026-12-10', { locales: ['ar'], hijriPref: true });
  assert.deepEqual(ar, { iso: '2026-12-10', gregorian: '10 ديسمبر 2026', hijri: '1 رجب 1448 هـ' });
  const en = readerDate('2026-12-10T08:00:00Z', { locales: ['en-US'], hijriPref: false });
  assert.equal(en.hijri, null);
  assert.equal(en.iso, '2026-12-10T08:00:00.000Z');
  assert.equal(readerDate('not a date', { locales: ['en-US'], hijriPref: true }), null);
});

test('a date without a time keeps the day the site wrote, in any time zone', () => {
  // Midnight UTC is still 9 December west of Greenwich; the line must say the 10th.
  const line = readerDate('2026-12-10', { locales: ['en-US'], hijriPref: true });
  assert.equal(line.gregorian, 'December 10, 2026');
  assert.equal(line.hijri, 'Rajab 1, 1448 AH');
});

test('showReaderDate adds one <time> before the reading time, and never throws', () => {
  const made = [];
  const meta = { prepend: (el) => made.push(el) };
  const doc = {
    querySelector: (sel) => (sel == '.reader-header .meta-data' ? meta : null),
    createElement: () => ({}),
    l10n: {
      resources: [],
      addResourceIds(ids) { this.resources.push(...ids); },
      setAttributes: (el, id, args) => Object.assign(el, { l10nId: id, l10nArgs: args }),
    },
  };
  prefs.set(HIJRI_PREF, false);
  SadimDates.showReaderDate(doc, { publishedTime: '2026-12-10', lang: 'ar' });
  assert.equal(made.length, 1);
  assert.deepEqual(doc.l10n.resources, [{ path: 'browser/sadim/features.ftl', optional: true }],
    'optional, so a language pack without Sadim strings keeps the page in its language');
  assert.equal(made[0].className, 'sadim-reader-date');
  assert.equal(made[0].dateTime, '2026-12-10');
  assert.equal(made[0].l10nId, 'sadim-reader-published', 'an Arabic article alone adds no Hijri date');
  assert.deepEqual(made[0].l10nArgs, { date: 'December 10, 2026', hijri: '' });

  prefs.set(HIJRI_PREF, true);
  prefs.set(MENA_PREF, true);
  SadimDates.showReaderDate(doc, { publishedTime: '2026-12-10', lang: 'en' });
  assert.equal(made.length, 2);
  assert.equal(made[1].l10nId, 'sadim-reader-published-hijri');
  assert.equal(doc.l10n.resources.length, 1, 'added once per document');
  assert.deepEqual(made[1].l10nArgs, { date: 'December 10, 2026', hijri: 'Rajab 1, 1448 AH' });
  prefs.set(HIJRI_PREF, false);
  prefs.delete(MENA_PREF);

  SadimDates.showReaderDate(doc, { publishedTime: null, lang: 'ar' });
  assert.equal(made.length, 2, 'no date, no line');
  const logged = [];
  const { error } = console;
  console.error = (e) => logged.push(e);
  try {
    SadimDates.showReaderDate({}, { publishedTime: '2026-12-10' });
  } finally {
    console.error = error;
  }
  assert.equal(made.length, 2);
  assert.equal(logged.length, 1, 'a broken document is logged, not thrown');
});

test('an open reader view drops its Hijri date when the region leaves MENA', () => {
  let line = null;
  let unload = null;
  const meta = { prepend: (el) => { line = el; } };
  const doc = {
    defaultView: { addEventListener: (type, fn) => { if (type == 'unload') unload = fn; } },
    querySelector: (sel) => (sel == '.reader-header .meta-data' ? meta : sel == '.sadim-reader-date' ? line : null),
    createElement: () => ({ remove() { line = null; } }),
    l10n: { addResourceIds() {}, setAttributes: (el, id) => Object.assign(el, { l10nId: id }) },
  };
  prefs.set(HIJRI_PREF, true);
  prefs.set(MENA_PREF, true);
  SadimDates.showReaderDate(doc, { publishedTime: '2026-12-10' });
  assert.equal(line.l10nId, 'sadim-reader-published-hijri');
  prefs.delete(MENA_PREF);
  observers.filter(o => o.topic === MENA_PREF).forEach(o => o.fn());
  assert.equal(line.l10nId, 'sadim-reader-published');
  unload();
  assert.equal(observers.some(o => o.topic === MENA_PREF || o.topic === HIJRI_PREF), false, 'observers go with the page');
  prefs.delete(HIJRI_PREF);
});

test('readerTime words the reading time with no en dash', () => {
  assert.deepEqual(readerTime(7, 9), { id: 'sadim-reader-time-minutes', args: { fast: 7, slow: 9 } });
  assert.deepEqual(readerTime(4, 4), { id: 'sadim-reader-time-minutes-about', args: { fast: 4, slow: 4 } });
  // Two hours or more: whole hours, as Firefox measures it.
  assert.deepEqual(readerTime(100, 130), { id: 'sadim-reader-time-hours-about', args: { fast: 2, slow: 2 } });
  assert.deepEqual(readerTime(130, 250), { id: 'sadim-reader-time-hours', args: { fast: 2, slow: 4 } });
  assert.equal(readerTime(undefined, 9), null);
});

test('showReaderTime sets Sadim strings on the reading time, and never throws', () => {
  const el = {};
  const doc = {
    querySelector: (sel) => (sel == '.reader-estimated-time' ? el : null),
    l10n: {
      resources: [],
      addResourceIds(ids) { this.resources.push(...ids); },
      setAttributes: (e, id, args) => Object.assign(e, { l10nId: id, l10nArgs: args }),
    },
  };
  SadimDates.showReaderTime(doc, { readingTimeMinsFast: 13, readingTimeMinsSlow: 17 });
  assert.equal(el.l10nId, 'sadim-reader-time-minutes');
  assert.deepEqual(el.l10nArgs, { fast: 13, slow: 17 });
  assert.deepEqual(doc.l10n.resources, [{ path: 'browser/sadim/features.ftl', optional: true }]);
  const logged = [];
  const { error } = console;
  console.error = (e) => logged.push(e);
  try {
    SadimDates.showReaderTime({}, { readingTimeMinsFast: 1, readingTimeMinsSlow: 2 });
  } finally {
    console.error = error;
  }
  assert.equal(logged.length, 1, 'a broken document is logged, not thrown');
});

test('the reading time strings exist in both languages and use no dash', async () => {
  const { readFileSync } = await import('node:fs');
  for (const locale of ['en-US', 'ar']) {
    const ftl = readFileSync(new URL(`../locales/${locale}/features.ftl`, import.meta.url), 'utf8');
    for (const id of ['minutes', 'minutes-about', 'hours', 'hours-about']) {
      assert.match(ftl, new RegExp(`^sadim-reader-time-${id} =`, 'm'), `${locale} ${id}`);
    }
    assert.doesNotMatch(ftl, /[\u2013\u2014]/, locale);
  }
});
