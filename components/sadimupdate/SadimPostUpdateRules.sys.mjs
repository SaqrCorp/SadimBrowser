/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The update log after an update: SadimBrowser #130's answer to the owner's report of 2026-12-18, "it also does not
 * open whats new page after restart after update". Firefox opens its post-update page only when Gecko's version
 * changes: needHomepageOverride() in BrowserContentHandler.sys.mjs compares Services.appinfo.platformVersion, which
 * stays 153.9.0 through every Sadim release on Firefox ESR 153.9.0, so each Sadim update was a new build ID to
 * Firefox and opened nothing. Sadim decides from its own version instead: the first start after the version went up
 * opens the update log once, on the beta and release channels. No browser objects here, so
 * tests/update/postupdate.test.mjs runs it in Node; SadimPostUpdate.sys.mjs calls it from Firefox's startup
 * (patches/0032).
 */

// needHomepageOverride()'s answers (BrowserContentHandler.sys.mjs, Firefox ESR 153.9.0).
export const OVERRIDE = Object.freeze({ NONE: 0, NEW_PROFILE: 1, NEW_MSTONE: 2, NEW_BUILD_ID: 3 });

// The channels whose users see the update log. Dev and test builds (pull requests, hand builds) open nothing.
export const CHANNELS = Object.freeze(["beta", "release"]);

/**
 * The person's switch for the update log after an update, read with its default true. It is a user pref, so it is not
 * declared in settings/prefs.js: a default there would be a name Firefox never reads, which scripts/check-prefs.py
 * refuses. Zen ships the same switch for its own post-update notice (prefs/zen/updates.yaml,
 * zen.updates.show-update-notification).
 */
// build trigger probe: a real change on a built path, to start the labelled build (removed in the next commit).
export const WHATS_NEW_ENABLED = "sadim.updates.whatsnew.enabled";

/**
 * Whether Sadim decides the first page of this start instead of Firefox: after any update, whether Firefox saw a
 * new Gecko version or only a new build ID. A new profile is not an update: its first page is SadimFirstRunRules.
 *
 * @param {number} override - needHomepageOverride()'s answer
 */
export function isAfterUpdate(override) {
  return override === OVERRIDE.NEW_MSTONE || override === OVERRIDE.NEW_BUILD_ID;
}

/**
 * Whether this start is the first of a profile, which is when the welcome opens once (SadimFirstRunRules.sys.mjs).
 *
 * @param {number} override - needHomepageOverride()'s answer
 */
export function isFirstRun(override) {
  return override === OVERRIDE.NEW_PROFILE;
}

/**
 * The page to open first on this start, in place of Firefox's choice.
 *
 * After an update Sadim's answer replaces Firefox's, so its own post-update page never opens beside Sadim's. The
 * update log opens once: only when this build's version is higher than the one the profile last ran, so a rebuilt
 * build of the same version, a downgrade or a profile that never ran an older Sadim opens nothing. An empty or
 * missing pref (the OverridePostUpdatePage policy can empty it) opens nothing either.
 *
 * @param {object} p
 * @param {number} p.override - needHomepageOverride()'s answer
 * @param {string} p.firefoxPage - the page Firefox chose
 * @param {string} p.channel - the update channel (UpdateUtils.UpdateChannel)
 * @param {string} p.version - this build's version (Services.appinfo.version)
 * @param {?string} p.lastVersion - the version this profile last ran (Services.appinfo.lastAppVersion)
 * @param {string} p.url - the startup.homepage_override_url pref, not yet formatted
 * @param {(a: string, b: string) => number} p.compare - Firefox's version order (Services.vc.compare)
 * @param {(url: string) => string} p.format - Firefox's URL formatter (Services.urlFormatter.formatURL). It runs
 *   last, only for a page that opens, and never sees %OLD_VERSION%: it logs an error for every key it does not know,
 *   and patches/0032 asks on every start.
 * @param {boolean} [p.enabled] - the person's switch (sadim.updates.whatsnew.enabled, true unless turned off): off
 *   opens nothing at all, not Firefox's page either, which is Mozilla's and not ours to show.
 * @returns {string}
 */
export function postUpdatePage({ override, firefoxPage, channel, version, lastVersion, url, compare, format, enabled = true }) {
  if (!isAfterUpdate(override)) {
    return firefoxPage;
  }
  if (!enabled) {
    return "";
  }
  if (!CHANNELS.includes(channel) || !url || url === "about:blank") {
    return "";
  }
  if (!lastVersion || compare(version, lastVersion) <= 0) {
    return "";
  }
  return format(url.replaceAll("%OLD_VERSION%", encodeURIComponent(lastVersion)));
}
