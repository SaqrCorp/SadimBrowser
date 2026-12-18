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
// The default branch, as getDefaultBranch("") sets it, and the observers added.
export const defaultPrefs = new Map();
export const observers = [];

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
    getDefaultBranch: () => ({ setBoolPref: (name, value) => defaultPrefs.set(name, value) }),
    setBoolPref: (name, value) => prefs.set(name, value),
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

globalThis.Ci = { nsIDOMWindowUtils: { AUTHOR_SHEET: 2 } };
