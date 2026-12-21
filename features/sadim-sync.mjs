/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, General: what sync gives this account (owner, 2026-12-21, 00:20:
 * «ببلاش مع طبقة مدفوعة»). One card, after the shortcuts, two rows: whether
 * the browser is signed in to Saqr ID, and what that account may hold.
 *
 * The second row says only what is known. The entitlement is the grant the sync
 * server reads (`ent`, sync/docs/SYNC-TOKEN.md), and it reaches the browser with
 * the sync assertion, which the browser's half of sync does not mint yet
 * (SadimSaqrId.entitlement returns null). So an account with no grant and an
 * account whose grant has not been read look the same here, and the row says the
 * entitlement is not known instead of naming the free tier: one of those two
 * would be a state we are inventing (owner, 2026-12-21). When the grant arrives,
 * the row shows the three numbers it carries, and nothing else.
 *
 * Imported by Firefox's account-sync.mjs, and listed after the shortcuts card in
 * the General pane's groups (patches/0185-sadim-settings-pages.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";
import "chrome://browser/content/preferences/config/sadim-saqrid.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  SadimSaqrId: "moz-src:///browser/components/sadimfeatures/SadimSaqrId.sys.mjs",
});

const ICONS = "chrome://browser/skin/sadim/icons/";

/** A number as the interface writes numbers: Arabic-Indic digits in an Arabic interface (patches/0132). */
function number(value, options = {}) {
  return new Intl.NumberFormat(Services.locale.regionalPrefsLocales, options).format(value);
}

/** Re-render when the account or the entitlement changes. */
function watchAccount(emitChange) {
  let observer = { observe: () => emitChange() };
  Services.obs.addObserver(observer, lazy.SadimSaqrId.CHANGED);
  return () => Services.obs.removeObserver(observer, lazy.SadimSaqrId.CHANGED);
}

Preferences.addSetting({ id: "sadimSyncBox" });

Preferences.addSetting({
  id: "sadimSyncAccount",
  setup: watchAccount,
  getControlConfig(config) {
    let account = lazy.SadimSaqrId.account;
    if (!account) {
      return { ...config, l10nId: "sadim-sync-no-account" };
    }
    return {
      ...config,
      l10nId: account.name ? "sadim-sync-account" : "sadim-sync-account-email",
      l10nArgs: { name: account.name, email: account.email },
    };
  },
});

Preferences.addSetting({
  id: "sadimSyncEntitlement",
  setup: watchAccount,
  getControlConfig(config) {
    // Three states, and the third is "we cannot see it", never a default
    if (!lazy.SadimSaqrId.account) {
      return { ...config, l10nId: "sadim-sync-entitlement-no-account" };
    }
    let grant = lazy.SadimSaqrId.entitlement;
    if (!grant) {
      return { ...config, l10nId: "sadim-sync-entitlement-unknown" };
    }
    return {
      ...config,
      l10nId: "sadim-sync-entitlement-granted",
      // Written with the regional prefs locales, which carry the digits choice: an Arabic interface appends
      // "-u-nu-arab" (patches/0132), so these read in Arabic-Indic digits and every other interface keeps
      // Western ones. Same source of truth as SadimDates' dates, not a second rule.
      l10nArgs: {
        gigabytes: number(grant.maxBytes / (1024 * 1024 * 1024), { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
        records: number(grant.maxRecords),
        devices: number(grant.maxDevices),
      },
    };
  },
});

SettingGroupManager.registerGroups({
  sadimSync: {
    l10nId: "sadim-sync-group",
    headingLevel: 2,
    items: [
      {
        id: "sadimSyncBox",
        control: "moz-box-group",
        items: [
          { id: "sadimSyncAccount", control: "moz-box-item", iconSrc: ICONS + "circle-user-round.svg" },
          { id: "sadimSyncEntitlement", control: "moz-box-item", iconSrc: ICONS + "layers.svg" },
        ],
      },
    ],
  },
});
