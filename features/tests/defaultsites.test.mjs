// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/defaultsites.test.mjs
// The new tab's default shortcuts, by region (row ص5; features/SadimDefaultSites.mjs). The pattern is Brave's
// (brave-core 741ace1248, FavoritesPreloadedData.swift): a list keyed by region with a fallback for everyone else, and
// Firefox's TopSitesFeed lets the person's most visited sites take the slots from the defaults.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SITES_PREF, SITE_LABELS_PREF, defaultSites, wikipediaEdition } from '../SadimDefaultSites.mjs';
import { MENA } from '../SadimRegion.sys.mjs';

const repo = new URL('../../', import.meta.url);
const PORTAL = 'https://www.wikipedia.org/';

test('every region gets the same four sites, and the Wikipedia tile follows the country', () => {
  const everywhere = defaultSites(null);
  assert.deepEqual(everywhere.list.split(','), [
    'https://www.youtube.com/',
    PORTAL,
    'https://www.facebook.com/',
    'https://sadim.saqrcorp.tech/update-log/',
  ]);
  // The Arabic-speaking countries read the Arabic Wikipedia; Iran and Turkey their own; everyone else the portal.
  assert.equal(wikipediaEdition('EG'), 'https://ar.wikipedia.org/');
  assert.equal(wikipediaEdition('SA'), 'https://ar.wikipedia.org/');
  assert.equal(wikipediaEdition('IR'), 'https://fa.wikipedia.org/');
  assert.equal(wikipediaEdition('TR'), 'https://tr.wikipedia.org/');
  for (const region of ['US', 'FR', 'DE', '', null, 'XX']) {
    assert.equal(wikipediaEdition(region), null, String(region));
    assert.equal(defaultSites(region).list, everywhere.list);
  }
  // A country's list is its own entry, not a second list to keep in step.
  assert.notEqual(defaultSites('EG').list, everywhere.list);
  assert.equal(defaultSites('EG').list.split(',').length, 4);
});

test('the Arabic list is MENA without Iran and Turkey, so the two lists cannot drift', () => {
  const arabic = [...MENA].filter(code => wikipediaEdition(code) === 'https://ar.wikipedia.org/').sort();
  assert.deepEqual(arabic, [...MENA].filter(code => !['IR', 'TR'].includes(code)).sort());
  assert.equal(arabic.length, 22);
});

test('the addresses are a pref Firefox can read, and every one of them has both names', () => {
  const sites = defaultSites('EG');
  // TopSitesFeed splits the pref on "," and trims nothing: no spaces, no empty entries, no duplicates.
  assert.doesNotMatch(sites.list, / /);
  assert.equal(sites.list.split(',').filter(Boolean).length, 4);
  assert.equal(new Set(sites.list.split(',')).size, 4);
  for (const url of sites.list.split(',')) {
    assert.match(url, /^https:\/\/[^/]+\//, url);
    const names = sites.labels[url];
    assert.ok(names, `a name for ${url}`);
    assert.ok(names.en && names.ar, `both languages for ${url}`);
    assert.notEqual(names.en, names.ar, `Arabic is not a copy of the English for ${url}`);
  }
  assert.deepEqual(Object.keys(sites.labels), sites.list.split(','));
});

test('the names are ours: no default shortcut shows its host name', () => {
  const labels = defaultSites('EG').labels;
  assert.deepEqual(labels['https://ar.wikipedia.org/'], { en: 'Wikipedia', ar: 'ويكيبيديا' });
  assert.deepEqual(labels['https://sadim.saqrcorp.tech/update-log/'], { en: "What's new in Sadim", ar: 'الجديد في سديم' });
  // patches/0047 reads this pref as {url: {en, ar}} and picks the interface language, so the shape is the contract.
  assert.equal(labels['https://www.youtube.com/'].ar, 'يوتيوب');
});

test('settings/prefs.js ships both prefs empty, and the region step fills them', () => {
  const prefs = readFileSync(new URL('settings/prefs.js', repo), 'utf8');
  assert.match(prefs, /^pref\("browser\.newtabpage\.activity-stream\.default\.sites", ""\);$/m);
  assert.match(prefs, /^pref\("sadim\.newtab\.siteLabels", "\{\}"\);$/m);
  // The pref names are the ones Firefox and patches/0047 read.
  assert.equal(DEFAULT_SITES_PREF, 'browser.newtabpage.activity-stream.default.sites');
  assert.equal(SITE_LABELS_PREF, 'sadim.newtab.siteLabels');
  // No pinned tile: the defaults are defaults, and a pin would be ours in the person's own list for good.
  assert.doesNotMatch(prefs, /^pref\("browser\.newtabpage\.pinned"/m);
});
