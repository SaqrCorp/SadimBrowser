// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
// The region regional features follow (owner, 2026-12-18): the system's regional format or the choice in Settings,
// Region, never the connection or the interface language; MENA is the Arab League, Iran and Turkey, not Israel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultPrefs, observers, osPrefs, prefs } from './shim.mjs';
import { DEFAULT_SITES_PREF, SITE_LABELS_PREF } from '../SadimDefaultSites.mjs';

const {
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
  for (const name of [REGION_PREF, HIJRI, FRANCO]) {
    prefs.delete(name);
  }
  for (const name of [MENA_PREF, HIJRI, FRANCO, DEFAULT_SITES_PREF, SITE_LABELS_PREF]) {
    defaultPrefs.delete(name);
  }
  osPrefs.regionalPrefsLocales = osLocales;
}

test("MENA is the owner's list: the Arab League, then Iran and Turkey, not Israel", () => {
  assert.deepEqual([...MENA], 'DZ BH KM DJ EG IQ JO KW LB LY MR MA OM PS QA SA SO SD SY TN AE YE IR TR'.split(' '));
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
  // Israel is not in MENA (owner, 2026-12-18): a person there is elsewhere and can pick a country in Settings.
  assert.equal(inMena(effectiveRegion('', ['he-IL'])), false);
  assert.equal(inMena(effectiveRegion('JO', ['he-IL'])), true);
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

test('in MENA Franco-Arabic help is on by default and the Hijri date stays off, never written into the profile', () => {
  assert.deepEqual(MENA_DEFAULTS, { [FRANCO]: true });
  fresh(['en-US']);
  SadimRegion.update();
  // The Hijri date is not a MENA default any more, so nothing sets it; settings/prefs.js holds its value.
  assert.equal(defaultPrefs.get(HIJRI), undefined);
  assert.equal(defaultPrefs.get(FRANCO), false);
  osPrefs.regionalPrefsLocales = ['ar-SA'];
  SadimRegion.update();
  // Owner, 2026-12-19: the Gregorian date is the default everywhere; the Hijri one is a switch.
  assert.equal(defaultPrefs.get(HIJRI), undefined);
  assert.equal(defaultPrefs.get(FRANCO), true);
  assert.equal(prefs.has(HIJRI), false);
  assert.equal(prefs.has(FRANCO), false);
  // Leaving MENA puts back the defaults of settings/prefs.js.
  prefs.set(REGION_PREF, 'DE');
  SadimRegion.update();
  assert.equal(defaultPrefs.get(HIJRI), undefined);
  assert.equal(defaultPrefs.get(FRANCO), false);
});

test("a person's choice wins, and stays saved when it equals the default", () => {
  fresh(['ar-EG']);
  prefs.set(FRANCO, false);
  SadimRegion.update();
  assert.equal(defaultPrefs.get(FRANCO), true);
  assert.equal(prefs.get(FRANCO), false);
  // Sticky: Firefox saves a user value equal to the default only for a sticky pref.
  const prefsJs = readFileSync(new URL('../../settings/prefs.js', import.meta.url), 'utf8');
  for (const name of [...Object.keys(MENA_DEFAULTS), HIJRI]) {
    assert.match(prefsJs, new RegExp(`^pref\\("${name.replaceAll('.', '\\.')}", false, sticky\\);$`, 'm'), name);
  }
});

test('a new choice in Settings, Region applies at once', () => {
  fresh(['fr-FR']);
  SadimRegion.beforeUIStartup();
  assert.equal(defaultPrefs.get(MENA_PREF), false);
  prefs.set(REGION_PREF, 'MA');
  observers.find(o => o.topic === REGION_PREF).fn();
  assert.equal(defaultPrefs.get(MENA_PREF), true);
  assert.equal(defaultPrefs.get(FRANCO), true);
  assert.equal(defaultPrefs.get(HIJRI), undefined);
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

test('the new tab default shortcuts are written on the default branch, from the same country', () => {
  fresh(['fr-FR']);
  SadimRegion.beforeUIStartup();
  // Outside the Arabic-speaking countries the Wikipedia tile is the portal.
  assert.match(defaultPrefs.get(DEFAULT_SITES_PREF), /,https:\/\/www\.wikipedia\.org\//);
  // A country chosen in Settings changes the list at once, the way the regional switches change.
  prefs.set(REGION_PREF, 'EG');
  observers.find(o => o.topic === REGION_PREF).fn();
  assert.match(defaultPrefs.get(DEFAULT_SITES_PREF), /,https:\/\/ar\.wikipedia\.org\//);
  assert.deepEqual(
    Object.keys(JSON.parse(defaultPrefs.get(SITE_LABELS_PREF))),
    defaultPrefs.get(DEFAULT_SITES_PREF).split(',')
  );
  // Never into the profile: the person's own value wins, which is why these are default-branch writes.
  assert.equal(prefs.get(DEFAULT_SITES_PREF), undefined);
  assert.equal(prefs.get(SITE_LABELS_PREF), undefined);
});
