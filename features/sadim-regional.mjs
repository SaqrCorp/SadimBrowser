/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, Languages: the Regional group («إقليمي»). Every regional feature
 * is optional and off by default, for every user and every interface
 * language (owner, 2026-12-11). This file adds the Hijri dates checkbox
 * (sadim.regional.hijri.enabled) with today's Hijri date under it, so the
 * user sees what they turn on. Other regional features join this group
 * (group id sadimRegional) with their own sadim.regional.* preferences.
 * Imported by Firefox's languages.mjs and listed in the pane's groups
 * (patches/0093-sadim-settings-regional.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const { SadimDates, HIJRI_PREF, FEATURES_FTL } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimfeatures/SadimDates.sys.mjs"
);

document.l10n.addResourceIds([FEATURES_FTL]);

// Settings, Home (patches/0122) or the Regional switches may have added it first; adding it twice throws.
if (!Preferences.get(HIJRI_PREF)) {
  Preferences.addAll([{ id: HIJRI_PREF, type: "bool" }]);
}

Preferences.addSetting({
  id: "sadimHijriDates",
  pref: HIJRI_PREF,
});

SettingGroupManager.registerGroups({
  sadimRegional: {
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
    ],
  },
});
