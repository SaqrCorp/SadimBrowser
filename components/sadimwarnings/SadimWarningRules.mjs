/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * When Settings, Privacy and Security warns a user (owner, 2026-12-11): a warning shows only when it is true for
 * this user, never because Sadim ships without a service yet. No browser objects here, so tests/warnings runs it
 * in Node; patches/0161-sadim-true-warnings.patch calls it from Firefox's Settings as
 * chrome://browser/content/sadimwarnings/rules.mjs.
 */

// What Firefox's URL formatter returns for %GOOGLE_SAFEBROWSING_API_KEY% in a build made without a key
// (toolkit/components/url-classifier/SafeBrowsing.sys.mjs checks the same string).
export const NO_SAFE_BROWSING_KEY = "no-google-safebrowsing-api-key";

// Set to true by the update service (patches/0161) when Sadim's update server has answered this profile with a
// valid update file at least once.
export const UPDATE_ANSWERED_PREF = "sadim.update.serverAnswered";

/**
 * Whether this build can do Safe Browsing at all: it was built with a key.
 *
 * @param {string} key - Services.urlFormatter.formatURL("%GOOGLE_SAFEBROWSING_API_KEY%")
 */
export function hasSafeBrowsingKey(key) {
  const k = (key ?? "").trim();
  return k !== "" && k !== NO_SAFE_BROWSING_KEY;
}

/**
 * The Safe Browsing warning ("turn it back on") is true only where turning it on would protect the user: in a build
 * with a key, after Safe Browsing was turned off. A build without a key has nothing to turn on.
 *
 * @param {boolean} firefoxSaysWarn - Firefox's own rule: a Safe Browsing preference is off and not locked
 * @param {string} key - as for hasSafeBrowsingKey
 */
export function safeBrowsingWarningApplies(firefoxSaysWarn, key) {
  return Boolean(firefoxSaysWarn) && hasSafeBrowsingKey(key);
}

// The kinds of line Settings' status card draws for the update state.
export const UPDATE_LINE = Object.freeze({
  NONE: "none",
  OK: "ok",
  CHECKING: "checking",
  NEEDED: "needed",
  ERROR: "error",
});

/**
 * The update line for an AppUpdater status. A failed check or download is an error only after Sadim's update
 * server has answered this profile before: until then the failure says the server is not there yet (it is not
 * deployed, or this build's channel has none), which the user cannot fix. Never having checked is not a failure.
 *
 * @param {number|undefined} status - AppUpdater.STATUS value, or undefined before any
 * @param {{[name: string]: number}} STATUS - AppUpdater.STATUS
 * @param {boolean} serverAnswered - the UPDATE_ANSWERED_PREF value
 * @returns {string} one of UPDATE_LINE
 */
export function updateLine(status, STATUS, serverAnswered) {
  switch (status) {
    case STATUS.NO_UPDATES_FOUND:
      return UPDATE_LINE.OK;
    case STATUS.CHECKING:
      return UPDATE_LINE.CHECKING;
    case STATUS.MANUAL_UPDATE:
    case STATUS.DOWNLOADING:
    case STATUS.DOWNLOAD_AND_INSTALL:
    case STATUS.STAGING:
    case STATUS.READY_FOR_RESTART:
      return UPDATE_LINE.NEEDED;
    case STATUS.UNSUPPORTED_SYSTEM:
      return UPDATE_LINE.ERROR;
    case STATUS.CHECKING_FAILED:
    case STATUS.DOWNLOAD_FAILED:
    case STATUS.INTERNAL_ERROR:
      return serverAnswered ? UPDATE_LINE.ERROR : UPDATE_LINE.NONE;
    default:
      // NEVER_CHECKED, NO_UPDATER, UPDATE_DISABLED_BY_POLICY, OTHER_INSTANCE_HANDLING_UPDATES, undefined
      return UPDATE_LINE.NONE;
  }
}

/**
 * Whether the update line counts as a problem in the card's header.
 *
 * @param {string} line - from updateLine
 */
export function updateLineIsProblem(line) {
  return line === UPDATE_LINE.NEEDED || line === UPDATE_LINE.ERROR;
}
