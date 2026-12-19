/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The update log once after each update of Sadim (SadimPostUpdateRules.sys.mjs). patches/0032 calls
 * firstWindowPage() from BrowserContentHandler.sys.mjs getFirstWindowArgs(), once per start, right after Firefox has
 * chosen its own first page.
 */

import {
  isAfterUpdate,
  postUpdatePage,
} from "moz-src:///browser/components/sadimupdate/SadimPostUpdateRules.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  SessionStartup: "resource:///modules/sessionstore/SessionStartup.sys.mjs",
  UpdateUtils: "resource://gre/modules/UpdateUtils.sys.mjs",
});

export const SadimPostUpdate = {
  /**
   * @param {number} override - needHomepageOverride()'s answer for this start
   * @param {string} firefoxPage - the page Firefox chose
   * @returns {{page: string, restoreSession: boolean}} The page to open first, and whether the session will be
   *   restored beside it: then Firefox opens the page alone, with the restored tabs, and no home page with them, as
   *   it does for its own post-update page.
   */
  firstWindowPage(override, firefoxPage) {
    const page = postUpdatePage({
      override,
      firefoxPage,
      channel: lazy.UpdateUtils.UpdateChannel,
      version: Services.appinfo.version,
      lastVersion: Services.appinfo.lastAppVersion,
      url: Services.prefs.getStringPref("startup.homepage_override_url", ""),
      compare: (a, b) => Services.vc.compare(a, b),
      format: u => Services.urlFormatter.formatURL(u),
    });
    const restoreSession =
      isAfterUpdate(override) && !!page && lazy.SessionStartup.isAutomaticRestoreEnabled();
    return { page, restoreSession };
  },
};
