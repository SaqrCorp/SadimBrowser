/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, Languages: the Region group («المنطقة») and the Regional group
 * («إقليمي»). Region lists every country after Automatic, which follows the
 * system's regional format (SadimRegion.sys.mjs); a country picked here wins
 * in both directions. Regional shows only while that region is in MENA
 * (owner, 2026-12-18). This file adds the Hijri dates checkbox
 * (sadim.regional.hijri.enabled), off until the person ticks it (owner,
 * 2026-12-19: Gregorian is the default, Hijri beside it), with today's Hijri
 * date under it, so the user sees what it does, and Retype in
 * Arabic and English (sadim.regional.layoutFix.enabled, SadimLayout.sys.mjs),
 * on since it shows only for text typed in the wrong layout (owner,
 * 2026-12-13), with an example of what it does. Other regional features join
 * the Regional group (group id sadimRegional) with their own sadim.regional.*
 * preferences, and the Arabic-Indic digits switch joins Region
 * (international/.../regional.mjs). Imported by Firefox's languages.mjs and
 * listed in the pane's groups (patches/0093-sadim-settings-regional.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const { SadimDates, HIJRI_PREF, FEATURES_FTL } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimfeatures/SadimDates.sys.mjs"
);
const { LAYOUT_PREF } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimfeatures/SadimLayout.sys.mjs"
);
const { MENA_PREF, REGION_PREF, SadimRegion, countryName, countryOptions } =
  ChromeUtils.importESModule(
    "moz-src:///browser/components/sadimfeatures/SadimRegion.sys.mjs"
  );

document.l10n.addResourceIds([FEATURES_FTL]);

// Settings, Home (patches/0122) or the Regional switches may have added it first; adding it twice throws.
for (let [pref, type] of [
  [HIJRI_PREF, "bool"],
  [LAYOUT_PREF, "bool"],
  [MENA_PREF, "bool"],
  [REGION_PREF, "string"],
]) {
  if (!Preferences.get(pref)) {
    Preferences.addAll([{ id: pref, type }]);
  }
}

Preferences.addSetting({ id: "sadimRegion", pref: REGION_PREF });

// The regional rows' dep: they show while the region is in MENA, and hide or
// show again as soon as the choice above changes it.
Preferences.addSetting({ id: "sadimMena", pref: MENA_PREF });
const inMena = ({ sadimMena }) => !!sadimMena?.value;

Preferences.addSetting({
  id: "sadimHijriDates",
  pref: HIJRI_PREF,
  deps: ["sadimMena"],
  visible: inMena,
});

Preferences.addSetting({
  id: "sadimLayoutFix",
  pref: LAYOUT_PREF,
  deps: ["sadimMena"],
  visible: inMena,
});

SettingGroupManager.registerGroups({
  sadimRegional: {
    // The scroll target of the Hijri dates action (languages-sadimRegional); Built into Sadim has no Regional tile
    // (owner, 2026-12-18)
    subcategory: "sadimRegional",
    l10nId: "sadim-regional-header",
    iconSrc: "chrome://browser/skin/sadim/icons/globe.svg",
    headingLevel: 2,
    items: [
      {
        id: "sadimHijriDates",
        l10nId: "sadim-regional-hijri",
        get l10nArgs() {
          return { today: SadimDates.todayHijri() };
        },
      },
      {
        id: "sadimLayoutFix",
        l10nId: "sadim-regional-layout-fix",
      },
    ],
  },
});

const locale = Services.locale.appLocaleAsBCP47;
const osRegion = SadimRegion.osRegion;

SettingGroupManager.registerGroups({
  sadimRegion: {
    l10nId: "sadim-region-header",
    iconSrc: "chrome://browser/skin/sadim/icons/flag.svg",
    headingLevel: 2,
    items: [
      {
        id: "sadimRegion",
        l10nId: "sadim-region-choice",
        control: "moz-select",
        options: [
          osRegion
            ? {
                value: "",
                l10nId: "sadim-region-automatic",
                l10nArgs: { region: countryName(osRegion, locale) },
              }
            : { value: "", l10nId: "sadim-region-automatic-none" },
          ...countryOptions(locale).map(({ value, label }) => ({
            value,
            controlAttrs: { label },
          })),
        ],
      },
    ],
  },
});
