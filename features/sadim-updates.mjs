/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, Updates: "What's new after an update" («الجديد بعد التحديث»), the
 * one switch Sadim's update log has. On unless turned off: the page opens once
 * after an update, says what changed in the version the person is now running,
 * and never opens again for that version (components/sadimupdate, row ص6).
 *
 * The preference is read and honoured by the browser today; this file is only
 * its door in Settings, so a person who wants the page gone can turn it off
 * without about:config. The default lives in the module that reads it
 * (SadimPostUpdateRules.sys.mjs, WHATS_NEW_ENABLED), not here: a default
 * declared in settings/prefs.js would be a name Firefox never reads, which
 * scripts/check-prefs.py refuses.
 *
 * Imported by Firefox's about-firefox.mjs, the Updates pane's module, and listed
 * after its own "updates" group (patches/0203-sadim-updates-settings.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const { WHATS_NEW_ENABLED } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimupdate/SadimPostUpdateRules.sys.mjs"
);

const FEATURES_FTL = { path: "browser/sadim/features.ftl", optional: true };
document.l10n.addResourceIds([FEATURES_FTL]);

if (!Preferences.get(WHATS_NEW_ENABLED)) {
  Preferences.addAll([{ id: WHATS_NEW_ENABLED, type: "bool" }]);
}

Preferences.addSetting({ id: "sadimWhatsNew", pref: WHATS_NEW_ENABLED });

SettingGroupManager.registerGroups({
  sadimUpdates: {
    l10nId: "sadim-updates-header",
    iconSrc: "chrome://browser/skin/sadim/icons/circle-question-mark.svg",
    headingLevel: 2,
    items: [
      {
        id: "sadimWhatsNew",
        l10nId: "sadim-updates-whatsnew",
      },
    ],
  },
});
