/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The sponsored shortcut's strings, preferences and patches, read from the
// repository. Run: node --test sponsored/tests/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

function ftlIds(text) {
  return [...text.matchAll(/^(-?[a-z][a-z0-9-]*)\s*=/gm)].map(m => m[1]);
}

test("every string exists in English and Arabic, and Arabic is Arabic", () => {
  const en = read("sponsored/locales/en-US/newtab.ftl");
  const ar = read("sponsored/locales/ar/newtab.ftl");
  assert.deepEqual(ftlIds(ar), ftlIds(en));
  assert.ok(ftlIds(en).every(id => id.startsWith("sadim-sponsored-")));
  for (const id of ftlIds(ar)) {
    const block = ar.split(new RegExp(`^${id}\\s*=`, "m"))[1].split(/^\S/m)[0];
    assert.match(block, /[\u0600-\u06FF]/, `${id} has Arabic text`);
  }
  // Selectors and attributes match.
  for (const part of ["[both]", "[country]", "[language]", "*[none]", ".label", ".description"]) {
    assert.equal(ar.includes(part), en.includes(part), part);
  }
  // «لسان» is Mozilla's word for a tab; Sadim says «تبويب» (docs/DESIGN.md, Words).
  assert.doesNotMatch(ar, /لسان|ألسن/);
});

test("the label says «إعلان» in Arabic", () => {
  assert.match(read("l10n/ar/browser/browser/newtab/newtab.ftl"), /^newtab-topsite-sponsored = إعلان$/m);
});

test("no em or en dashes in what this feature adds", () => {
  const files = [
    "sponsored/SadimSponsored.sys.mjs",
    "sponsored/SadimSponsoredRules.mjs",
    "sponsored/locales/en-US/newtab.ftl",
    "sponsored/locales/ar/newtab.ftl",
    "theme/toolkit/themes/shared/sadim/sponsored.css",
    "scripts/sponsored-sign.mjs",
    ...readdirSync(new URL("../../patches/", import.meta.url))
      .filter(f => /^011\d-/.test(f))
      .map(f => `patches/${f}`),
  ];
  for (const file of files) {
    assert.doesNotMatch(read(file), /[\u2013\u2014]/, file);
  }
});

function prefs() {
  const values = {};
  // The VPN handler's prefs in the same file end in ", locked".
  for (const m of read("settings/prefs.js").matchAll(/^pref\("([^"]+)",\s*(.+?)(?:,\s*(?:locked|sticky))?\);/gm)) {
    values[m[1]] = JSON.parse(m[2]);
  }
  return values;
}

test("Sadim ships with no list address, so nothing is fetched or shown", () => {
  const p = prefs();
  assert.equal(p["browser.sadim.sponsored.listURL"], "");
  assert.ok(!("browser.sadim.sponsored.testFile" in p), "the test file is for test profiles only");
  assert.equal(p["browser.sadim.kids.enabled"], false);
  assert.equal(p["sadim.regional.sponsored.enabled"], false, "regional ads are off for everyone by default");
});

test("Mozilla's own ads and their reporting stay off", () => {
  const p = prefs();
  for (const name of [
    "browser.newtabpage.activity-stream.showSponsored",
    "browser.newtabpage.activity-stream.showSponsoredCheckboxes",
    "browser.newtabpage.activity-stream.system.showSponsored",
    "browser.newtabpage.activity-stream.telemetry",
    "browser.topsites.contile.enabled",
    "browser.topsites.useRemoteSetting",
    "browser.urlbar.suggest.quicksuggest.sponsored",
  ]) {
    assert.equal(p[name], false, name);
  }
});

test("the TEST-signed list file works only on the test update channel", () => {
  const module = read("sponsored/SadimSponsored.sys.mjs");
  assert.match(
    module,
    /get #testFile\(\) \{\s*(\/\/.*\s*)*if \(AppConstants\.MOZ_UPDATE_CHANNEL != "test"\) \{\s*return "";/
  );
  assert.equal((module.match(/PREFS\.testFile/g) || []).length, 1, "every read goes through the gated getter");
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  assert.match(feed, /\(TEST_CHANNEL && !!Services\.prefs\.getStringPref\("browser\.sadim\.sponsored\.testFile", ""\)\)/);
});

test("the patches keep the shortcut free of reporting", () => {
  const module = read("sponsored/SadimSponsored.sys.mjs");
  assert.match(module, /sponsored_impression_url: ""/);
  assert.match(module, /sponsored_click_url: ""/);
  assert.match(module, /credentials: "omit"/);
  assert.match(module, /cache: "no-store"/);
  assert.match(module, /referrerPolicy: "no-referrer"/);
  assert.doesNotMatch(module, /sponsored_tile_id/, "no tile id for Mozilla's telemetry");
  const feed = read("patches/0110-sadim-sponsored-topsites.patch");
  assert.match(feed, /lazy\.SadimSponsored\.topSite/);
  const menu = read("patches/0111-sadim-sponsored-newtab.patch");
  for (const id of ["sadim-sponsored-menu-why", "sadim-sponsored-menu-hide", "sadim-sponsored-menu-fewer", "sadim-sponsored-menu-off"]) {
    assert.ok(menu.includes(`"${id}"`), id);
  }
});
