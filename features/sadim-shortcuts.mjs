/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, General: shortcuts to the two pages a person keeps coming back to
 * (owner, 2026-12-20: «في الاعدادات ضيف في general settings اختصارات… زي ال
 * cache وحجات الكوكيز في زرار واحد يوديك في الصفحة بتاعتهم. وزرار ال passwords
 * مهم برضوا»). A card of two rows, each opening the page that already holds
 * the thing:
 *
 * - Cookies and cache: Privacy and security, scrolled to its Cookies and Site
 *   Data group, which has the size, the per-site list, the exceptions and
 *   Clear Data (the cache is cleared there, with the cookies).
 * - Passwords: the saved logins page, about:logins.
 *
 * Both open the page instead of doing the work: clearing data is a decision
 * with a dialog behind it, and a password is edited in a list, not toggled.
 *
 * The rows are one moz-box-group of moz-box-button, as the Saqr ID card's are,
 * so each is a row that opens a page, with Firefox's chevron at its end.
 *
 * Imported by Firefox's account-sync.mjs, and listed after "Built into Sadim"
 * in the General pane's groups (patches/0185-sadim-settings-pages.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const ICONS = "chrome://browser/skin/sadim/icons/";

// A control with no setting is not drawn, so the box needs one too.
Preferences.addSetting({ id: "sadimShortcutsBox" });

Preferences.addSetting({
  id: "sadimShortcutsSitedata",
  onUserClick(e) {
    e?.preventDefault();
    // "pane-subcategory" scrolls to the group whose data-subcategory is
    // "sitedata" (preferences.js, gotoPref), which is Firefox's Cookies and
    // Site Data group in Privacy and security.
    window.gotoPref("panePrivacy-sitedata");
  },
});

Preferences.addSetting({
  id: "sadimShortcutsPasswords",
  onUserClick(e) {
    e?.preventDefault();
    // Firefox's own "Saved passwords" row opens the list the same way,
    // through the LoginManager actor rather than about:logins by hand, so the
    // page knows where it was opened from (config/passwords-autofill.mjs,
    // PasswordSettingHelpers.showPasswords).
    window.windowGlobalChild
      .getActor("LoginManager")
      .sendAsyncMessage("PasswordManager:OpenPreferences", { entryPoint: "Preferences" });
  },
});

SettingGroupManager.registerGroups({
  sadimShortcuts: {
    l10nId: "sadim-shortcuts-group",
    headingLevel: 2,
    items: [
      {
        id: "sadimShortcutsBox",
        control: "moz-box-group",
        items: [
          {
            id: "sadimShortcutsSitedata",
            l10nId: "sadim-shortcuts-sitedata",
            control: "moz-box-button",
            iconSrc: ICONS + "trash.svg",
          },
          {
            id: "sadimShortcutsPasswords",
            l10nId: "sadim-shortcuts-passwords",
            control: "moz-box-button",
            iconSrc: ICONS + "key-round.svg",
          },
        ],
      },
    ],
  },
});
