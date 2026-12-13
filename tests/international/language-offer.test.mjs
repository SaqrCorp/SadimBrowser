// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// The language pack offer (LanguageOffer.sys.mjs) with Firefox stubbed: when
// the pack cannot be fetched the bar says so, the button works again, and no
// promise is left rejected (docs/AUDIT-STABILITY-2026-12.md S-L4).
// Run: node --test tests/international/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";

const prefs = new Map();
const matcher = {
  info: { matchType: "language-mismatch", systemLocale: { baseName: "fr-FR", language: "fr", region: "FR" }, canLiveReload: true },
  getAppAndSystemLocaleInfo: () => matcher.info,
  negotiateLangPackForLanguageMismatch: async () => ({ langPack: { target_locale: "fr" } }),
  ensureLangPackInstalled: async () => true,
};

function notificationBox() {
  const box = {
    PRIORITY_INFO_MEDIUM: 2,
    PRIORITY_WARNING_LOW: 4,
    bars: [],
    async appendNotification(value, info, buttons) {
      box.bars.push({ value, ...info, buttons });
    },
    getNotificationWithValue: value => box.bars.find(b => b.value == value) ?? null,
    removeNotification(bar) {
      box.bars = box.bars.filter(b => b != bar);
    },
  };
  return box;
}

const win = { gNotificationBox: notificationBox() };
const lazyModules = {
  BrowserWindowTracker: { getTopWindow: () => win },
  LangPackMatcher: matcher,
};
globalThis.ChromeUtils = {
  defineESModuleGetters(target, map) {
    for (const name of Object.keys(map)) {
      Object.defineProperty(target, name, { get: () => lazyModules[name] });
    }
  },
  defineLazyGetter(target, name, get) {
    Object.defineProperty(target, name, { get });
  },
};
globalThis.Localization = class {
  async formatValues(ids) {
    return ids.map(({ id }) => id);
  }
};
globalThis.Services = {
  prefs: {
    getCharPref: (k, d) => prefs.get(k) ?? d,
    getBoolPref: (k, d) => prefs.get(k) ?? d,
    setCharPref: (k, v) => prefs.set(k, v),
  },
  intl: { getLocaleDisplayNames: (_a, locales) => locales },
};
prefs.set("intl.multilingual.enabled", true);
prefs.set("intl.multilingual.downloadEnabled", true);

const { LanguageOffer } = await import(
  "../../international/browser/components/preferences/sadim/LanguageOffer.sys.mjs"
);

const settle = () => new Promise(r => setTimeout(r, 0));

test("an offline install says it failed and can be tried again", async () => {
  win.gNotificationBox = notificationBox();
  const box = win.gNotificationBox;
  await LanguageOffer.maybeOffer();
  assert.equal(box.bars.length, 1);
  assert.equal(box.bars[0].label, "sadim-intl-language-offer");

  let calls = 0;
  matcher.negotiateLangPackForLanguageMismatch = async () => {
    calls++;
    throw new Error("NetworkError when attempting to fetch resource.");
  };
  const keep = box.bars[0].buttons[0].callback();
  assert.equal(keep, true, "the bar stays while the pack installs");
  await settle();
  await settle();
  assert.equal(box.bars.length, 1);
  assert.equal(box.bars[0].label, "sadim-intl-language-offer-failed");
  assert.equal(box.bars[0].priority, box.PRIORITY_WARNING_LOW);

  // Not stuck as "installing": a second try runs.
  await LanguageOffer.install(box, { ...matcher.info, locale: "fr" }, "fr");
  assert.equal(calls, 2);
});

test("a failing offer does not reject", async () => {
  win.gNotificationBox = notificationBox();
  const getTopWindow = lazyModules.BrowserWindowTracker.getTopWindow;
  lazyModules.BrowserWindowTracker.getTopWindow = () => {
    throw new Error("no window");
  };
  await LanguageOffer.maybeOffer();
  lazyModules.BrowserWindowTracker.getTopWindow = getTopWindow;
});

test("an installed pack that reloads live leaves no bar", async () => {
  win.gNotificationBox = notificationBox();
  const box = win.gNotificationBox;
  matcher.negotiateLangPackForLanguageMismatch = async () => ({ langPack: { target_locale: "fr" } });
  await LanguageOffer.maybeOffer();
  box.bars[0].buttons[0].callback();
  await settle();
  await settle();
  assert.equal(box.bars.length, 0);
});
