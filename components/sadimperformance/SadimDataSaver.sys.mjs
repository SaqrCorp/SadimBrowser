/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Sadim's data saver: one switch in Settings, Performance, for a metered or
 * slow connection. While it is on, videos and sounds wait until the user
 * plays them and download nothing before, animated pictures play once, and Sadim downloads nothing and
 * connects to nothing before the user asks: no rel=prefetch pages, no DNS
 * lookups of linked hosts, no connections opened ahead of a click or a
 * server's Early Hints. Pages and their pictures load as before. Every value
 * is a live Gecko preference (SadimPerformanceRules.sys.mjs,
 * DATA_SAVER_PREFS), set on the default branch as the energy saver sets its
 * own, so the user's own about:config values still win.
 *
 * Pref: sadim.datasaver.enabled (settings/prefs.js), off by default.
 */

import {
  holdDefaults,
  releaseDefaults,
} from "moz-src:///browser/components/sadimperformance/SadimDefaultPrefs.sys.mjs";
import {
  DATA_SAVER_FALLBACKS,
  DATA_SAVER_PREFS,
} from "moz-src:///browser/components/sadimperformance/SadimPerformanceRules.sys.mjs";

export const DATA_SAVER_PREF = "sadim.datasaver.enabled";

export const SadimDataSaver = {
  active: false,
  _started: false,

  init() {
    if (this._started) {
      return;
    }
    this._started = true;
    Services.prefs.addObserver(DATA_SAVER_PREF, this);
    this._update();
  },

  uninit() {
    if (!this._started) {
      return;
    }
    this._started = false;
    Services.prefs.removeObserver(DATA_SAVER_PREF, this);
    this._apply(false);
  },

  observe() {
    this._update();
  },

  _update() {
    const on = Services.prefs.getBoolPref(DATA_SAVER_PREF, false);
    if (on != this.active) {
      this._apply(on);
    }
  },

  _apply(on) {
    const defaults = Services.prefs.getDefaultBranch("");
    if (on && !this.active) {
      // Held, not saved: the VPN turns some of these off too
      // (SadimDefaultPrefs.sys.mjs).
      holdDefaults(DATA_SAVER_PREF, DATA_SAVER_PREFS, defaults, DATA_SAVER_FALLBACKS);
    } else if (!on && this.active) {
      releaseDefaults(DATA_SAVER_PREF, defaults);
    }
    this.active = on;
  },

  QueryInterface: ChromeUtils.generateQI(["nsIObserver", "nsISupportsWeakReference"]),
};
