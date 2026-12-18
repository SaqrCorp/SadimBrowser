/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, Languages: the Regional group ("Regional", «إقليمي»). Regional
 * features turn on and show only while the region is in MENA (owner,
 * 2026-12-18; features/SadimRegion.sys.mjs), so every switch here shows only
 * then. There the Hijri dates and Franco-Arabic start on, Retype
 * (features/sadim-regional.mjs) is on (owner, 2026-12-13), and the others
 * stay off until the user turns them on. Arabic-Indic digits are on by
 * default in an Arabic interface only (owner, 2026-12-15;
 * features/SadimDates.sys.mjs): their switch goes in the Region group, shown
 * in MENA and in an Arabic interface anywhere.
 *
 * A switch shows only when its preference has a default, so a feature's
 * switch appears in the build that ships the feature. features/sadim-regional.mjs
 * registers both groups, Regional with its Hijri dates switch. When a group
 * exists, this file adds its switches to it; otherwise they go in a Regional
 * group of its own. Imported last in Firefox's languages.mjs, so it runs after
 * that file (patches/0134-sadim-settings-regional.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const { isArabicLocale } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimfeatures/SadimDates.sys.mjs"
);

// Optional, because a language pack from addons.mozilla.org has no Sadim
// strings, and a missing required file would put the whole page in English.
// Missing messages fall back to English one by one.
document.l10n.addResourceIds([
  { path: "browser/sadim/international.ftl", optional: true },
]);

const exists = pref =>
  Services.prefs.getPrefType(pref) != Ci.nsIPrefBranch.PREF_INVALID;

const GROUP_ID = "sadimRegional";
const REGION_GROUP_ID = "sadimRegion";

/** A registered group, or undefined. */
function registered(id) {
  try {
    return SettingGroupManager.get(id);
  } catch (e) {
    return undefined;
  }
}

// sadimMena is features/sadim-regional.mjs's setting for sadim.region.mena.
const inMena = ({ sadimMena }) => !!sadimMena?.value;

// Cards on the new tab; their switches live on the new tab's customise panel
// too, so the group links there.
const NEW_TAB_PREFS = [
  // The home page's prayer times block (homepage/) owns this pref.
  "sadim.regional.prayer.enabled",
  "sadim.regional.ramadan.enabled",
];

// Firefox's bidi.numeral: 0 shows digits as written, 2 shows Arabic-Indic
// digits after Arabic text and Western digits elsewhere.
const BIDI_NUMERAL_CONTEXTUAL = 2;
const BIDI_NUMERAL_NOMINAL = 0;

/**
 * One switch per regional feature, in the order the group shows them. Each
 * shows only in MENA unless it has its own `visible`, and goes in the
 * Regional group unless it names another. Each `onUserChange` runs after the
 * preference is set.
 */
const ALL_SWITCHES = [
  {
    id: "sadimRegionalHijri",
    // Defined by features/sadim-regional.mjs.
    pref: "sadim.regional.hijri.enabled",
    l10nId: "sadim-intl-regional-hijri",
    // Today's date in the Hijri calendar, so the user sees what they turn on.
    l10nArgs: {
      today: new Intl.DateTimeFormat(Services.locale.appLocaleAsBCP47, {
        calendar: "islamic-umalqura",
        dateStyle: "long",
      }).format(new Date()),
    },
  },
  {
    id: "sadimRegionalDigits",
    pref: "sadim.regional.arabicIndicDigits",
    l10nId: "sadim-intl-regional-digits",
    // A choice, never a region default: reachable wherever its default can be on.
    group: REGION_GROUP_ID,
    visible: deps =>
      inMena(deps) || isArabicLocale(Services.locale.appLocaleAsBCP47),
    onUserChange(value) {
      Services.prefs.setIntPref(
        "bidi.numeral",
        value ? BIDI_NUMERAL_CONTEXTUAL : BIDI_NUMERAL_NOMINAL
      );
    },
  },
  {
    id: "sadimRegionalFrancoArabic",
    pref: "sadim.regional.francoArabic.enabled",
    l10nId: "sadim-intl-regional-franco-arabic",
  },
  {
    id: "sadimRegionalPrayerTimes",
    pref: NEW_TAB_PREFS[0],
    l10nId: "sadim-intl-regional-prayer-times",
  },
  {
    id: "sadimRegionalRamadan",
    pref: NEW_TAB_PREFS[1],
    l10nId: "sadim-intl-regional-ramadan",
  },
  {
    id: "sadimRegionalSponsored",
    pref: "sadim.regional.sponsored.enabled",
    l10nId: "sadim-intl-regional-sponsored",
  },
].filter(s => exists(s.pref));

// Registered below when missing.
const group = registered(GROUP_ID);
const regionGroup = registered(REGION_GROUP_ID);

// A preference the existing group already has a switch for keeps that one.
const taken = new Set(
  (group?.items ?? []).map(item => Preferences.getSetting(item.id)?.pref?.id)
);
const SWITCHES = ALL_SWITCHES.filter(s => !taken.has(s.pref));

// Settings, Home (patches/0122) adds some of these prefs too, and adding one
// twice throws and stops the pane: add each only once, whichever runs first.
Preferences.addAll(
  SWITCHES.filter(s => !Preferences.get(s.pref)).map(s => ({
    id: s.pref,
    type: "bool",
  }))
);

for (let s of SWITCHES) {
  Preferences.addSetting({
    id: s.id,
    pref: s.pref,
    deps: ["sadimMena"],
    visible: s.visible ?? inMena,
    onUserChange: s.onUserChange,
  });
}

Preferences.addSetting({
  id: "sadimRegionalNewTab",
  deps: ["sadimMena"],
  visible: deps => inMena(deps) && NEW_TAB_PREFS.some(exists),
  onUserClick(event) {
    event.preventDefault();
    // The new tab with its customise panel open, as Settings, Home's link (patches/0122), not the bare page.
    window.browsingContext.topChromeWindow.openTrustedLinkIn(
      "about:home#sadim-customize",
      "tab"
    );
  },
});

const toItem = s => ({
  id: s.id,
  l10nId: s.l10nId,
  l10nArgs: s.l10nArgs,
  control: "moz-toggle",
});
const inRegionGroup = s => regionGroup && s.group == REGION_GROUP_ID;
regionGroup?.items.push(...SWITCHES.filter(inRegionGroup).map(toItem));

const items = [
  ...SWITCHES.filter(s => !inRegionGroup(s)).map(toItem),
  {
    id: "sadimRegionalNewTab",
    l10nId: "sadim-intl-regional-new-tab",
    control: "moz-box-link",
  },
];

if (group) {
  group.subcategory ??= "sadimRegional";
  // One switch style in the group.
  for (let item of group.items) {
    item.control ??= "moz-toggle";
  }
  group.items.push(...items);
} else {
  SettingGroupManager.registerGroups({
    [GROUP_ID]: {
      subcategory: "sadimRegional",
      l10nId: "sadim-intl-regional-header",
      iconSrc: "chrome://browser/content/preferences/sadim/globe.svg",
      headingLevel: 2,
      items,
    },
  });
}
