/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The first run's welcome, once per profile (N1). Firefox opens startup.homepage_welcome_url when its own first-run
 * check answers NEW_PROFILE, but the page the first window opens on is chosen from the whole startup state, and in
 * the builds of 20-21 December a profile that had never started opened on a new tab with none of the seven screens
 * seen. The start page is "start where the user left off" (browser.startup.page = 3, settings/prefs.js:454), and a
 * profile that has never started has no session for Firefox to restore in the welcome's place. Sadim answers for
 * itself instead of leaving the first start to Firefox: on a first run it opens the welcome, records that it did,
 * and on every later start of that profile it opens nothing of its own.
 *
 * The record is a user pref written once at that first start, and it is deliberately not declared in
 * settings/prefs.js: a default there would be a name Firefox never reads, which scripts/check-prefs.py refuses.
 *
 * No browser objects here, so tests/update/firstrun.test.mjs runs it in Node; SadimPostUpdate.sys.mjs calls it from
 * Firefox's startup (patches/0032).
 */

// Set the first time the welcome opens in a profile, by firstRunPage's caller. Sadim never clears it.
export const WELCOME_FLAG = "sadim.firstrun.welcomeShown";

/**
 * The page to open first on a start, when the start is the first of a profile.
 *
 * @param {object} p
 * @param {boolean} p.firstRun - whether Firefox's own first-run check answered NEW_PROFILE
 * @param {string} p.firefoxPage - the page Firefox chose for the first window
 * @param {string} p.url - the startup.homepage_welcome_url pref, not yet formatted
 * @param {boolean} p.shown - whether this profile has already had its welcome (WELCOME_FLAG)
 * @param {(url: string) => string} p.format - Firefox's URL formatter (Services.urlFormatter.formatURL)
 * @param {() => void} p.markShown - writes WELCOME_FLAG
 * @returns {{page: string, welcome: boolean}} The page to open first, and whether it is the welcome: then the first
 *   window opens on it alone and no session is restored beside it.
 */
export function firstRunPage({ firstRun, firefoxPage, url, shown, format, markShown }) {
  if (!firstRun || shown) {
    return { page: firefoxPage, welcome: false };
  }
  if (!url || url === "about:blank") {
    // The welcome address emptied, by the OverridePostUpdatePage policy or by hand: nothing opens, and the profile
    // keeps the page Firefox chose.
    return { page: firefoxPage, welcome: false };
  }
  markShown();
  return { page: format(url), welcome: true };
}
