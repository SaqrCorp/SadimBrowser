/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Sadim's energy saver. When the computer runs on battery (always, or below
 * a threshold, as the user chooses), it lowers the frame rate to 30 a second,
 * throttles timers in background tabs sooner and harder, and turns off the
 * frame's own motion (tab open and close, drag and zoom animations). It
 * changes nothing a page can read: no media query or API reports it.
 *
 * Gecko already has every hook this needs: the battery state through
 * navigator.getBattery(), which only privileged code can call
 * (dom/webidl/Navigator.webidl), and live preferences for the refresh rate
 * (layout.frame_rate) and background timer budgets (dom.timeout.*). On Linux
 * the battery comes from UPower over D-Bus (hal/linux/UPowerClient.cpp).
 *
 * Prefs: sadim.energysaver.enabled, sadim.energysaver.mode ("lowbattery" or
 * "unplugged"), sadim.energysaver.lowBatteryPercent (settings/prefs.js).
 */

import {
  ENERGY_SAVER_PREFS,
  energySaverActive,
} from "moz-src:///browser/components/sadimperformance/SadimPerformanceRules.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  HiddenFrame: "resource://gre/modules/HiddenFrame.sys.mjs",
});

const PREFS = ["sadim.energysaver.enabled", "sadim.energysaver.mode", "sadim.energysaver.lowBatteryPercent"];

export const SadimEnergySaver = {
  active: false,
  battery: null,
  _frame: null,
  _manager: null,
  _saved: null,

  get settings() {
    return {
      enabled: Services.prefs.getBoolPref("sadim.energysaver.enabled", false),
      mode: Services.prefs.getStringPref("sadim.energysaver.mode", "lowbattery"),
      lowBatteryPercent: Services.prefs.getIntPref("sadim.energysaver.lowBatteryPercent", 20),
    };
  },

  /** What Settings shows: whether the saver is on and the battery it read. */
  get state() {
    return { ...this.settings, active: this.active, battery: this.battery };
  },

  async init() {
    for (const pref of PREFS) {
      Services.prefs.addObserver(pref, this);
    }
    try {
      // getBattery() is for privileged windows only. A windowless chrome
      // frame holds the battery manager for the app's lifetime; Firefox has
      // no hidden window on Windows and Linux.
      this._frame = new lazy.HiddenFrame();
      const frameWindow = await this._frame.get();
      this._manager = await frameWindow.navigator.getBattery();
      this._manager.addEventListener("chargingchange", this);
      this._manager.addEventListener("levelchange", this);
      this._readBattery();
    } catch (e) {
      // No battery API on this build: the saver never turns on.
      console.error("Sadim energy saver: no battery information", e);
    }
    this._update();
  },

  uninit() {
    for (const pref of PREFS) {
      Services.prefs.removeObserver(pref, this);
    }
    this._manager?.removeEventListener("chargingchange", this);
    this._manager?.removeEventListener("levelchange", this);
    this._manager = null;
    this._frame?.destroy();
    this._frame = null;
    this._apply(false);
  },

  /** For tests: report this battery instead of the system's. */
  setBatteryForTesting(battery) {
    this._testBattery = battery;
    this._readBattery();
    this._update();
  },

  _readBattery() {
    const source = this._testBattery ?? this._manager;
    this.battery = source ? { charging: source.charging, level: source.level } : null;
  },

  handleEvent() {
    this._readBattery();
    this._update();
  },

  observe() {
    this._update();
  },

  _update() {
    const active = energySaverActive(this.settings, this.battery);
    if (active != this.active) {
      this._apply(active);
    }
    Services.obs.notifyObservers(null, "sadim-energy-saver-changed");
  },

  _apply(active) {
    const defaults = Services.prefs.getDefaultBranch("");
    if (active && !this._saved) {
      this._saved = {};
      for (const [pref, value] of Object.entries(ENERGY_SAVER_PREFS)) {
        this._saved[pref] = defaults.getIntPref(pref);
        defaults.setIntPref(pref, value);
      }
    } else if (!active && this._saved) {
      for (const [pref, value] of Object.entries(this._saved)) {
        defaults.setIntPref(pref, value);
      }
      this._saved = null;
    }
    this.active = active;
    for (const win of lazy.BrowserWindowTracker.orderedWindows) {
      this.applyToWindow(win);
    }
  },

  /** The frame's own animations check gReduceMotion (browser.js). */
  applyToWindow(win) {
    win.gReduceMotionOverride = this.active ? true : undefined;
    win.document.documentElement.toggleAttribute("sadim-energy-saver", this.active);
  },

  QueryInterface: ChromeUtils.generateQI(["nsIObserver", "nsISupportsWeakReference"]),
};
