/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The region Sadim's regional features follow (owner, 2026-12-18): they turn
 * on and show only for people in MENA, and everything else suits people
 * everywhere. The region is the one the system's regional format names, or
 * the country picked in Settings, Region, which wins in both directions. It
 * never comes from the connection, the interface language or a request.
 *
 * MENA is the owner's list, the same in all three products (2026-12-18): the
 * members of the Arab League, then Iran and Turkey. Israel is not in it, so a
 * person there is elsewhere and can still pick a country in Settings, Region.
 * Nour's copy is SaqrCorp/NourSearch worker/src/home/regional.ts.
 *
 * beforeUIStartup (browser-before-ui-startup, patches/0090) sets MENA_PREF on
 * the default branch before the first window, and again when the choice in
 * Settings changes. The new tab's default shortcuts are set there too, from the same country
 * (features/SadimDefaultSites.mjs). Firefox reads the system's regional format once a session,
 * so a change there applies from the next start. Each regional feature is on
 * only while its own preference and MENA_PREF are both true, and Settings and
 * the new tab show the regional rows only while MENA_PREF is true. In MENA,
 * MENA_DEFAULTS go on the default branch the same way, at each start and each
 * change, never into the profile: a user value is only ever the person's
 * choice and wins, an older build reads its own defaults, and a policy lock
 * keeps its value (Firefox leaves a locked pref's default alone).
 * settings/prefs.js makes them sticky, so a choice equal to the default of the
 * moment is still saved, as SadimDates does for the digits.
 *
 * Nothing is read from Firefox when the module loads, so Node can test it
 * (features/tests/region.test.mjs).
 */

import { DEFAULT_SITES_PREF, SITE_LABELS_PREF, defaultSites } from "./SadimDefaultSites.mjs";

/** The country picked in Settings, Region, as an ISO 3166-1 code; "" follows the system. */
export const REGION_PREF = "sadim.region.choice";
/** Whether the region is in MENA, set on the default branch by SadimRegion.update(). */
export const MENA_PREF = "sadim.region.mena";

/** The Middle East and North Africa, as the owner defines it for every product. */
export const MENA = new Set([
  // The Arab League
  "DZ", "BH", "KM", "DJ", "EG", "IQ", "JO", "KW", "LB", "LY", "MR",
  "MA", "OM", "PS", "QA", "SA", "SO", "SD", "SY", "TN", "AE", "YE",
  // Then Iran and Turkey; not Israel (owner, 2026-12-18)
  "IR", "TR",
]);

/**
 * The defaults while the region is in MENA: Franco-Arabic help, which adds a
 * row only when the address bar holds Arabic typed in Latin letters. Outside
 * MENA it goes back to false, its value in settings/prefs.js. The Hijri date
 * was a MENA default from 2026-12-15 to 2026-12-19 and is not one now
 * (owner): the Gregorian date is the default everywhere and the Hijri one is
 * a switch in Settings, Regional. Prayer times, Ramadan times and regional
 * sponsored shortcuts show in MENA and stay off until the person turns them
 * on.
 */
export const MENA_DEFAULTS = {
  "sadim.regional.francoArabic.enabled": true,
};

/**
 * Every ISO 3166-1 country code, for the list in Settings, Region. Firefox's
 * own region list leaves some out (Palestine among them), so it is written
 * here.
 */
export const COUNTRIES = (
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI " +
  "BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN " +
  "CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK " +
  "FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM " +
  "HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN " +
  "KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK " +
  "ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP " +
  "NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW " +
  "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF " +
  "TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI " +
  "VN VU WF WS YE YT ZA ZM ZW"
).split(" ");

/**
 * The first country a list of locales names ("ar-SA" names SA). A locale
 * without one ("ar") or with a wider area ("es-419") names none: the region is
 * never guessed from a language.
 *
 * @param {string[]} locales
 * @returns {?string}
 */
export function regionOf(locales) {
  for (let tag of locales ?? []) {
    try {
      let { region } = new Intl.Locale(tag);
      if (region && /^[A-Z]{2}$/.test(region)) {
        return region;
      }
    } catch {
      // Not a locale ("C"): try the next one.
    }
  }
  return null;
}

/**
 * The region regional features follow: the country picked in Settings, or
 * the one the system's regional format names.
 *
 * @param {string} choice REGION_PREF's value.
 * @param {string[]} osLocales The system's regional format locales.
 * @returns {?string}
 */
export function effectiveRegion(choice, osLocales) {
  return COUNTRIES.includes(choice) ? choice : regionOf(osLocales);
}

export function inMena(region) {
  return MENA.has(region);
}

/**
 * A country's name in the given language. Palestine is named as Nour names
 * it (worker/src/home/cities.ts), in the short style.
 */
export function countryName(code, locale) {
  return new Intl.DisplayNames([locale], {
    type: "region",
    style: code == "PS" ? "short" : "long",
  }).of(code);
}

/** Every country for a select, by name in the given language. */
export function countryOptions(locale) {
  let collator = new Intl.Collator(locale);
  return COUNTRIES.map(value => ({ value, label: countryName(value, locale) })).sort(
    (a, b) => collator.compare(a.label, b.label)
  );
}

function osLocales() {
  try {
    return Cc["@mozilla.org/intl/ospreferences;1"].getService(Ci.mozIOSPreferences)
      .regionalPrefsLocales;
  } catch (e) {
    console.error(e);
    return [];
  }
}

export const SadimRegion = {
  /** The country the system's regional format names, or null. */
  get osRegion() {
    return regionOf(osLocales());
  },

  /** The country regional features follow, or null. */
  get region() {
    return effectiveRegion(Services.prefs.getStringPref(REGION_PREF, ""), osLocales());
  },

  /** Called before the first window opens (browser-before-ui-startup, patches/0090). */
  beforeUIStartup() {
    this.update();
    Services.prefs.addObserver(REGION_PREF, () => this.update());
  },

  update() {
    let mena = inMena(this.region);
    let defaults = Services.prefs.getDefaultBranch("");
    defaults.setBoolPref(MENA_PREF, mena);
    for (let [name, value] of Object.entries(MENA_DEFAULTS)) {
      defaults.setBoolPref(name, mena && value);
    }
    // The new tab's default shortcuts follow the same country (row ص5, features/SadimDefaultSites.mjs): a profile
    // with no history shows its country's list, and the sites the person visits most take the slots from them.
    let sites = defaultSites(this.region);
    defaults.setStringPref(DEFAULT_SITES_PREF, sites.list);
    defaults.setStringPref(SITE_LABELS_PREF, JSON.stringify(sites.labels));
  },
};
