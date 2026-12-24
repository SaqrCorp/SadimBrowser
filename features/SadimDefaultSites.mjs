/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The new tab's default shortcuts, by region (row ص5; owner, 2026-12-21: "حط مواقع default وخليها dynamic مش ثابته لكل
 * يوزر بتبقي علي حسب هو منين لما ثبت سديم").
 *
 * The pattern is Brave's (brave-core 741ace1248, ios/brave-ios/Sources/Brave/Frontend/Browser/TopSites/Favorites/
 * FavoritesPreloadedData.swift:48): a list keyed by region with a fallback for every other region, and the user's own
 * sites take the slots as they browse. The taking over is Firefox's, not ours: TopSitesFeed puts frecent sites before
 * default ones and drops a default that a frecent site duplicates (browser/extensions/newtab/lib/TopSitesFeed.sys.mjs,
 * "Remove any duplicates from frecent and default sites"), so a profile with no history shows these four and a profile
 * with history shows its own.
 *
 * The four are Brave's own fallback list for every region (that file's popularFavorites) with Sadim's update log in
 * place of Brave's "What's new in Brave" tile. Nothing else is chosen here: which local sites a country should see is
 * the owner's call, and one entry in EDITION_BY_LANGUAGE gives a country its own Wikipedia edition today, the way
 * Brave keeps its own per-region structure ready while shipping one list.
 *
 * SadimRegion writes both prefs on the default branch at each start and at each change of the country in Settings
 * (features/SadimRegion.sys.mjs), never into the profile: a user value is only ever the person's choice and wins, and
 * an older build reads its own list. settings/prefs.js ships both empty, so a build that never ran the region step
 * shows no tiles rather than a list from the wrong place.
 *
 * Nothing is read from Firefox when the module loads, so Node can test it (features/tests/defaultsites.test.mjs).
 */

/** Firefox's own default shortcuts, which it mixes with the user's most visited (TopSitesFeed). */
export const DEFAULT_SITES_PREF = "browser.newtabpage.activity-stream.default.sites";
/** The names a default shortcut shows instead of its host, in both interface languages (patches/0047). */
export const SITE_LABELS_PREF = "sadim.newtab.siteLabels";

/** The portal, for every country without an edition of its own. */
const WIKIPEDIA = "https://www.wikipedia.org/";

// Brave's fallback list, and Sadim's own "what's new" in place of Brave's (FavoritesPreloadedData.swift:20-29).
const SITES = Object.freeze([
  { url: "https://www.youtube.com/", en: "YouTube", ar: "يوتيوب" },
  { url: WIKIPEDIA, en: "Wikipedia", ar: "ويكيبيديا" },
  { url: "https://www.facebook.com/", en: "Facebook", ar: "فيسبوك" },
  { url: "https://sadim.saqrcorp.tech/update-log/", en: "What's new in Sadim", ar: "الجديد في سديم" },
]);

/**
 * The Wikipedia edition a country reads, as the language its people read it in. The Arabic list is the Arab League,
 * which is SadimRegion's MENA without Iran and Turkey; features/tests/defaultsites.test.mjs holds the two together so
 * neither list can drift.
 */
const EDITION_BY_LANGUAGE = Object.freeze({
  ar: "DZ BH KM DJ EG IQ JO KW LB LY MR MA OM PS QA SA SO SD SY TN AE YE",
  fa: "IR",
  tr: "TR",
});

const EDITION_OF_REGION = new Map();
for (const [language, countries] of Object.entries(EDITION_BY_LANGUAGE)) {
  for (const country of countries.split(" ")) {
    EDITION_OF_REGION.set(country, `https://${language}.wikipedia.org/`);
  }
}

/**
 * The sites a profile with no history shows on a new tab, for a country.
 *
 * @param {?string} region - the country's ISO 3166-1 code, or null when the system names none
 * @returns {{list: string, labels: Object<string, {en: string, ar: string}>}} The pref values: the addresses in the
 *   order they show, comma separated with no spaces (TopSitesFeed splits on ","), and their names per address.
 */
export function defaultSites(region) {
  const wikipedia = EDITION_OF_REGION.get(region) ?? WIKIPEDIA;
  const sites = SITES.map(site => (site.url === WIKIPEDIA ? { ...site, url: wikipedia } : site));
  return {
    list: sites.map(site => site.url).join(","),
    labels: Object.fromEntries(sites.map(site => [site.url, { en: site.en, ar: site.ar }])),
  };
}

/** The Wikipedia edition a country reads, for a test and for the report; null when it reads the portal. */
export function wikipediaEdition(region) {
  return EDITION_OF_REGION.get(region) ?? null;
}
