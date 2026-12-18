// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
// The region regional features follow (owner, 2026-12-18): the system's regional format or the choice in Settings,
// Region, never the connection or the interface language; MENA as Nour defines it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultPrefs, locked, observers, osPrefs, prefs } from './shim.mjs';

const {
  APPLIED_PREF,
  COUNTRIES,
  MENA,
  MENA_DEFAULTS,
  MENA_PREF,
  REGION_PREF,
  SadimRegion,
  countryName,
  countryOptions,
  effectiveRegion,
  inMena,
  regionOf,
} = await import('../SadimRegion.sys.mjs');

const HIJRI = 'sadim.regional.hijri.enabled';
const FRANCO = 'sadim.regional.francoArabic.enabled';

function fresh(osLocales) {
  for (const name of [REGION_PREF, APPLIED_PREF, HIJRI, FRANCO]) {
    prefs.delete(name);
  }
  locked.clear();
  defaultPrefs.delete(MENA_PREF);
  osPrefs.regionalPrefsLocales = osLocales;
}

test("MENA is Nour's list: the Arab League, then Iran, Israel and Turkey", () => {
  assert.deepEqual([...MENA], 'DZ BH KM DJ EG IQ JO KW LB LY MR MA OM PS QA SA SO SD SY TN AE YE IR IL TR'.split(' '));
  assert.equal(COUNTRIES.length, 249);
  assert.equal(new Set(COUNTRIES).size, COUNTRIES.length);
  assert.deepEqual([...COUNTRIES].sort(), COUNTRIES);
  for (const code of MENA) {
    assert.ok(COUNTRIES.includes(code), code);
  }
});

test('the region is the country a locale names, never one guessed from its language', () => {
  assert.equal(regionOf(['ar-SA']), 'SA');
  assert.equal(regionOf(['en-GB', 'ar-EG']), 'GB');
  assert.equal(regionOf(['C', 'fr-MA']), 'MA');
  for (const locales of [['ar'], ['es-419'], ['C'], [], null]) {
    assert.equal(regionOf(locales), null, String(locales));
  }
  // A country picked in Settings wins in both directions; anything else follows the system.
  assert.equal(effectiveRegion('', ['ar-EG']), 'EG');
  assert.equal(effectiveRegion('DE', ['ar-EG']), 'DE');
  assert.equal(effectiveRegion('EG', ['de-DE']), 'EG');
  assert.equal(effectiveRegion('XX', ['de-DE']), 'DE');
  assert.equal(inMena('EG'), true);
  assert.equal(inMena('DE'), false);
  assert.equal(inMena(null), false);
});

test('update() sets MENA_PREF on the default branch from the system, or the choice in Settings', () => {
  fresh(['de-DE']);
  assert.equal(SadimRegion.osRegion, 'DE');
  SadimRegion.update();
  assert.equal(defaultPrefs.get(MENA_PREF), false);
  prefs.set(REGION_PREF, 'JO');
  SadimRegion.update();
  assert.equal(SadimRegion.region, 'JO');
  assert.equal(defaultPrefs.get(MENA_PREF), true);
  // Automatic again
  prefs.set(REGION_PREF, '');
  SadimRegion.update();
  assert.equal(defaultPrefs.get(MENA_PREF), false);
  // A system that names no country is outside MENA
  fresh(['ar']);
  SadimRegion.update();
  assert.equal(SadimRegion.osRegion, null);
  assert.equal(defaultPrefs.get(MENA_PREF), false);
});

test('the first time a profile is in MENA it gets the Hijri date and Franco-Arabic help, once', () => {
  assert.deepEqual(MENA_DEFAULTS, { [HIJRI]: true, [FRANCO]: true });
  fresh(['en-US']);
  SadimRegion.update();
  assert.equal(prefs.has(HIJRI), false, 'nothing is set outside MENA');
  assert.equal(prefs.has(APPLIED_PREF), false);
  osPrefs.regionalPrefsLocales = ['ar-SA'];
  SadimRegion.update();
  assert.equal(prefs.get(HIJRI), true);
  assert.equal(prefs.get(FRANCO), true);
  assert.equal(prefs.get(APPLIED_PREF), true);
  // A feature the person turned off stays off.
  prefs.set(HIJRI, false);
  SadimRegion.update();
  assert.equal(prefs.get(HIJRI), false);
});

test("the defaults never replace a person's value or a locked pref", () => {
  fresh(['ar-EG']);
  prefs.set(HIJRI, false);
  locked.add(FRANCO);
  SadimRegion.update();
  assert.equal(prefs.get(HIJRI), false);
  assert.equal(prefs.has(FRANCO), false);
  assert.equal(prefs.get(APPLIED_PREF), true);
});

test('a new choice in Settings, Region applies at once', () => {
  fresh(['fr-FR']);
  SadimRegion.beforeUIStartup();
  assert.equal(defaultPrefs.get(MENA_PREF), false);
  prefs.set(REGION_PREF, 'MA');
  observers.find(o => o.topic === REGION_PREF).fn();
  assert.equal(defaultPrefs.get(MENA_PREF), true);
});

test('Palestine is named as Nour names it, and the list is in name order', () => {
  assert.equal(countryName('PS', 'en-US'), 'Palestine');
  assert.equal(countryName('PS', 'ar'), 'فلسطين');
  for (const locale of ['en-US', 'ar']) {
    const options = countryOptions(locale);
    assert.equal(options.length, COUNTRIES.length);
    const names = options.map(o => o.label);
    assert.deepEqual([...names].sort(new Intl.Collator(locale).compare), names, locale);
  }
});
