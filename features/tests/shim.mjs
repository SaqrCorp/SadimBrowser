// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

/**
 * Just enough of Firefox's module globals (ChromeUtils, Services, Ci) for the
 * features' modules to load in Node. Lazy getters read from `stubs`, which a
 * test fills in. Node's ICU (78.3 in Node 24) is the version Firefox ESR 153
 * ships, so date formatting matches.
 */

export const stubs = {};
export const prefs = new Map();
// The default branch, as getDefaultBranch("") sets it, and the observers added (a pref observer's topic is its pref).
export const defaultPrefs = new Map();
export const observers = [];
// Prefs a policy locked, and the system's regional format as OSPreferences reports it (SadimRegion.sys.mjs).
export const locked = new Set();
export const osPrefs = { regionalPrefsLocales: ['en-US'] };

globalThis.ChromeUtils = {
  defineESModuleGetters(target, modules) {
    for (let name of Object.keys(modules)) {
      Object.defineProperty(target, name, { get: () => stubs[name], configurable: true });
    }
  },
  defineLazyGetter(target, name, make) {
    Object.defineProperty(target, name, { get: () => stubs[name] ?? make(), configurable: true });
  },
};

globalThis.Services = {
  prefs: {
    getBoolPref: (name, fallback) => (prefs.has(name) ? prefs.get(name) : fallback),
    getCharPref: (name, fallback) => (prefs.has(name) ? prefs.get(name) : fallback),
    getStringPref: (name, fallback) => (prefs.has(name) ? prefs.get(name) : fallback),
    getDefaultBranch: () => ({ setBoolPref: (name, value) => defaultPrefs.set(name, value) }),
    setBoolPref: (name, value) => prefs.set(name, value),
    setStringPref: (name, value) => prefs.set(name, value),
    prefHasUserValue: (name) => prefs.has(name),
    prefIsLocked: (name) => locked.has(name),
    addObserver: (name, fn) => observers.push({ fn, topic: name }),
    removeObserver: (name, fn) => {
      const i = observers.findIndex(o => o.topic === name && o.fn === fn);
      if (i >= 0) observers.splice(i, 1);
    },
  },
  obs: { addObserver: (fn, topic) => observers.push({ fn, topic }) },
  locale: {
    appLocalesAsBCP47: ['en-US'],
    regionalPrefsLocales: ['en-US'],
    appLocaleAsBCP47: 'en-US',
    isAppLocaleRTL: false,
  },
  tm: { dispatchToMainThread: (fn) => fn() },
};

globalThis.Cc = { '@mozilla.org/intl/ospreferences;1': { getService: () => osPrefs } };
globalThis.Ci = { nsIDOMWindowUtils: { AUTHOR_SHEET: 2 }, mozIOSPreferences: {} };
