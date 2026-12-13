/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The decisions behind Sadim's memory saver and energy saver, as plain
 * functions of plain values. No Gecko service is used here, so
 * tests/performance/rules.test.mjs runs these under Node, and the browser
 * modules (SadimMemorySaver.sys.mjs, SadimEnergySaver.sys.mjs) only gather
 * the values and act on the answer. SadimBrowser-internal/docs/research/performance.md explains
 * each choice.
 */

/**
 * Minutes a tab may stay unused before the memory saver unloads it, as
 * offered in Settings. 2, 4 and 6 hours are Chrome's three memory saver
 * modes; 15 minutes to 12 hours is the range Edge offers.
 */
export const MEMORY_SAVER_TIMEOUTS = [15, 30, 60, 120, 240, 360, 720];

/** How often the memory saver looks for tabs to unload. */
export const MEMORY_SAVER_CHECK_MS = 60 * 1000;

/** The permission type of a site whose tabs are never unloaded (stored as DENY, "deny unloading"). */
export const KEEP_ACTIVE_PERMISSION = "sadim-unload";

/**
 * Whether the memory saver may unload a tab now. `tab` is a snapshot:
 * {loaded, selected, pinned, busy, soundPlaying, splitViewVisible, remote,
 * keepActive, notificationsAllowed, refusedSinceAccess, lastAccessed}. Firefox's TabUnloader has
 * already ruled out tabs that are selected, playing media, in picture in
 * picture, using the camera, microphone or screen sharing, or private; these
 * are the rules Sadim adds for a timed unload, which runs while the user is
 * browsing rather than when memory is short.
 */
export function mayUnloadTab(tab, now, timeoutMinutes) {
  if (!MEMORY_SAVER_TIMEOUTS.includes(timeoutMinutes)) {
    return false;
  }
  return (
    tab.loaded &&
    tab.remote &&
    !tab.selected &&
    // Pinned tabs hold mail and chat that must keep running to notify.
    !tab.pinned &&
    !tab.busy &&
    !tab.soundPlaying &&
    // The other page of a split view is on screen.
    !tab.splitViewVisible &&
    !tab.keepActive &&
    // A site allowed to show notifications can only show them while its page
    // runs (Chrome keeps these tabs too).
    !tab.notificationsAllowed &&
    // The page refused once (unsaved input or an open dialog); ask again only
    // after the user has been back to it.
    !tab.refusedSinceAccess &&
    now - tab.lastAccessed >= timeoutMinutes * 60 * 1000
  );
}

/**
 * Whether the energy saver should be on. `battery` is what Gecko's battery
 * API reports: {charging, level} with level from 0 to 1. A computer without a
 * battery reports charging and full, so the saver stays off there.
 */
export function energySaverActive({ enabled, mode, lowBatteryPercent }, battery) {
  if (!enabled || !battery || battery.charging) {
    return false;
  }
  if (mode == "unplugged") {
    return true;
  }
  if (mode == "lowbattery") {
    return Math.round(battery.level * 100) <= lowBatteryPercent;
  }
  return false;
}

/**
 * The default values the energy saver puts in place while it is on. They are
 * set on the default branch, so a value the user set in about:config still
 * wins, and the originals come back when the saver turns off.
 *
 * layout.frame_rate: 30 frames a second instead of the display's rate
 * (gfxPlatform::ReInitFrameRate applies it without a restart).
 * dom.timeout.throttling_delay: background tabs are throttled 10 s after
 * they load instead of 30 s.
 * dom.timeout.background_budget_regeneration_rate: a background tab earns
 * 1 ms of timer time every 200 ms instead of every 100 ms.
 */
export const ENERGY_SAVER_PREFS = {
  "layout.frame_rate": 30,
  "dom.timeout.throttling_delay": 10000,
  "dom.timeout.background_budget_regeneration_rate": 200,
};

/**
 * Which line Settings shows under the energy saver: the Fluent id and its
 * arguments. `state` is SadimEnergySaver.state.
 */
export function energySaverStatus(state) {
  const percent = state.battery ? Math.round(state.battery.level * 100) : null;
  if (state.active) {
    return { l10nId: "sadim-energy-saver-status-on", l10nArgs: { percent } };
  }
  if (!state.battery || state.battery.charging) {
    return { l10nId: "sadim-energy-saver-status-plugged-in", l10nArgs: {} };
  }
  return {
    l10nId: "sadim-energy-saver-status-waiting",
    l10nArgs: { percent, threshold: state.lowBatteryPercent },
  };
}
