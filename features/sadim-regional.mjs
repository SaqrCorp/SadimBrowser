/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, Languages: the Regional group («إقليمي»). Every regional feature
 * is optional and off by default, for every user and every interface
 * language (owner, 2026-12-11), except Retype, on since it shows only for
 * text typed in the wrong layout (owner, 2026-12-13), and Arabic-Indic digits, on by default in an Arabic
 * interface only (owner, 2026-12-15; SadimDates.sys.mjs). This file adds the Hijri dates checkbox
 * (sadim.regional.hijri.enabled) with today's Hijri date under it, so the
 * user sees what they turn on, and Retype in Arabic and English
 * (sadim.regional.layoutFix.enabled, SadimLayout.sys.mjs) with an example
 * of what it does. Other regional features join this group
 * (group id sadimRegional) with their own sadim.regional.* preferences.
 * Imported by Firefox's languages.mjs and listed in the pane's groups
 * (patches/0093-sadim-settings-regional.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const { SadimDates, HIJRI_PREF, FEATURES_FTL } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimfeatures/SadimDates.sys.mjs"
);
const { LAYOUT_PREF } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimfeatures/SadimLayout.sys.mjs"
);

document.l10n.addResourceIds([FEATURES_FTL]);

// Settings, Home (patches/0122) or the Regional switches may have added it first; adding it twice throws.
for (let pref of [HIJRI_PREF, LAYOUT_PREF]) {
  if (!Preferences.get(pref)) {
    Preferences.addAll([{ id: pref, type: "bool" }]);
  }
}

Preferences.addSetting({
  id: "sadimHijriDates",
  pref: HIJRI_PREF,
});

Preferences.addSetting({
  id: "sadimLayoutFix",
  pref: LAYOUT_PREF,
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
