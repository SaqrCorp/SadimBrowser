// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prefs } from './shim.mjs';

const { HIJRI_CALENDAR, HIJRI_PREF, SadimDates, formatDate, parsePublished, readerDate } = await import(
  '../SadimDates.sys.mjs'
);

test('publication times parse; anything else is no date', () => {
  assert.equal(parsePublished('2026-12-10').dateOnly, true);
  assert.equal(parsePublished('2026-12-10T20:29:00Z').dateOnly, false);
  for (const bad of [null, undefined, '', '  ', 'yesterday', 42]) assert.equal(parsePublished(bad), null);
});

test('Hijri dates are a regional preference, off unless the user turns them on', () => {
  assert.equal(HIJRI_PREF, 'sadim.regional.hijri.enabled');
  prefs.delete(HIJRI_PREF);
  assert.equal(SadimDates.hijriEnabled(), false);
  // An Arabic interface gets no Hijri dates either: that is localisation, not a regional feature.
  const ar = readerDate('2026-12-10', { locales: ['ar'], hijriPref: false });
  assert.equal(ar.hijri, null);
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
  SadimDates.showReaderDate(doc, { publishedTime: '2026-12-10', lang: 'en' });
  assert.equal(made.length, 2);
  assert.equal(made[1].l10nId, 'sadim-reader-published-hijri');
  assert.equal(doc.l10n.resources.length, 1, 'added once per document');
  assert.deepEqual(made[1].l10nArgs, { date: 'December 10, 2026', hijri: 'Rajab 1, 1448 AH' });
  prefs.set(HIJRI_PREF, false);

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
