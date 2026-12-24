/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The first page of a start: the welcome on a profile's first start (SadimFirstRunRules.sys.mjs) and the update log
 * once after each update of Sadim (SadimPostUpdateRules.sys.mjs). patches/0032 calls firstWindowPage() from
 * BrowserContentHandler.sys.mjs getFirstWindowArgs(), once per start, right after Firefox has chosen its own first
 * page. It answers the two questions Firefox asks of itself there: which page the first window opens on, and whether
 * a session is restored beside it.
 */

import {
  WHATS_NEW_ENABLED,
  isAfterUpdate,
  isFirstRun,
  postUpdatePage,
} from "moz-src:///browser/components/sadimupdate/SadimPostUpdateRules.sys.mjs";
import {
  WELCOME_FLAG,
  firstRunPage,
} from "moz-src:///browser/components/sadimupdate/SadimFirstRunRules.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  SessionStartup: "resource:///modules/sessionstore/SessionStartup.sys.mjs",
  UpdateUtils: "resource://gre/modules/UpdateUtils.sys.mjs",
});

export const SadimPostUpdate = {
  /**
   * @param {number} override - needHomepageOverride()'s answer for this start
   * @param {string} firefoxPage - the page Firefox chose
   * @param {boolean} firefoxRestoreSession - whether Firefox will restore the session beside that page
   * @returns {{page: string, restoreSession: boolean}} The page to open first, and whether the session will be
   *   restored beside it: then Firefox opens the page alone, with the restored tabs, and no home page with them, as
   *   it does for its own post-update page.
   */
  firstWindowPage(override, firefoxPage, firefoxRestoreSession) {
    const first = firstRunPage({
      firstRun: isFirstRun(override),
      firefoxPage,
      url: Services.prefs.getStringPref("startup.homepage_welcome_url", ""),
      shown: Services.prefs.getBoolPref(WELCOME_FLAG, false),
      format: u => Services.urlFormatter.formatURL(u),
      markShown: () => Services.prefs.setBoolPref(WELCOME_FLAG, true),
    });
    if (first.welcome) {
      // A profile that has never started has no session, and a restore in its place is what opens a new tab instead
      // of the welcome: the first window opens on the welcome alone.
      return { page: first.page, restoreSession: false };
    }
    const page = postUpdatePage({
      override,
      firefoxPage,
      channel: lazy.UpdateUtils.UpdateChannel,
      version: Services.appinfo.version,
      lastVersion: Services.appinfo.lastAppVersion,
      url: Services.prefs.getStringPref("startup.homepage_override_url", ""),
      compare: (a, b) => Services.vc.compare(a, b),
      format: u => Services.urlFormatter.formatURL(u),
      // The person's switch, read with its default here rather than declared in settings/prefs.js: a name Firefox
      // never reads in that file fails scripts/check-prefs.py, as with sadim.firstrun.welcomeShown.
      enabled: Services.prefs.getBoolPref(WHATS_NEW_ENABLED, true),
    });
    const restoreSession =
      firefoxRestoreSession ||
      (isAfterUpdate(override) && !!page && lazy.SessionStartup.isAutomaticRestoreEnabled());
    return { page, restoreSession };
  },
};
