/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The memory saver's, energy saver's and data saver's decisions, with no browser.
// Run: node --test tests/performance/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DATA_SAVER_FALLBACKS,
  DATA_SAVER_PREFS,
  ENERGY_SAVER_PREFS,
  MEMORY_SAVER_TIMEOUTS,
  energySaverActive,
  energySaverStatus,
  mayUnloadTab,
  prefKind,
} from "../../components/sadimperformance/SadimPerformanceRules.sys.mjs";

const MINUTE = 60 * 1000;
const NOW = 1_000_000_000_000;

function tab(overrides = {}) {
  return {
    loaded: true,
    remote: true,
    selected: false,
    pinned: false,
    busy: false,
    soundPlaying: false,
    splitViewVisible: false,
    keepActive: false,
    notificationsAllowed: false,
    refusedSinceAccess: false,
    lastAccessed: NOW - 121 * MINUTE,
    ...overrides,
  };
}

test("a tab unused for longer than the timeout is unloaded", () => {
  assert.equal(mayUnloadTab(tab(), NOW, 120), true);
});

test("a tab used within the timeout stays", () => {
  assert.equal(mayUnloadTab(tab({ lastAccessed: NOW - 119 * MINUTE }), NOW, 120), false);
  assert.equal(mayUnloadTab(tab({ lastAccessed: NOW - 120 * MINUTE }), NOW, 120), true);
});

test("protected tabs stay", () => {
  for (const key of [
    "selected",
    "pinned",
    "busy",
    "soundPlaying",
    "splitViewVisible",
    "keepActive",
    "notificationsAllowed",
    "refusedSinceAccess",
  ]) {
    assert.equal(mayUnloadTab(tab({ [key]: true }), NOW, 120), false, key);
  }
});

test("a tab that is already unloaded or not in a content process is left alone", () => {
  assert.equal(mayUnloadTab(tab({ loaded: false }), NOW, 120), false);
  assert.equal(mayUnloadTab(tab({ remote: false }), NOW, 120), false);
});

test("a timeout Settings does not offer unloads nothing", () => {
  assert.equal(mayUnloadTab(tab({ lastAccessed: 0 }), NOW, 0), false);
  assert.equal(mayUnloadTab(tab({ lastAccessed: 0 }), NOW, 1), false);
  for (const minutes of MEMORY_SAVER_TIMEOUTS) {
    assert.equal(mayUnloadTab(tab({ lastAccessed: 0 }), NOW, minutes), true, minutes);
  }
});

test("energy saver: off, charging or no battery information means off", () => {
  const on = { enabled: true, mode: "unplugged", lowBatteryPercent: 20 };
  assert.equal(energySaverActive({ ...on, enabled: false }, { charging: false, level: 0.1 }), false);
  assert.equal(energySaverActive(on, { charging: true, level: 0.1 }), false);
  assert.equal(energySaverActive(on, null), false);
  assert.equal(energySaverActive(on, { charging: false, level: 0.9 }), true);
});

test("energy saver: low battery mode starts at the threshold", () => {
  const low = { enabled: true, mode: "lowbattery", lowBatteryPercent: 20 };
  assert.equal(energySaverActive(low, { charging: false, level: 0.21 }), false);
  assert.equal(energySaverActive(low, { charging: false, level: 0.2 }), true);
  assert.equal(energySaverActive(low, { charging: false, level: 0.05 }), true);
  assert.equal(energySaverActive({ ...low, mode: "other" }, { charging: false, level: 0.05 }), false);
});

test("energy saver status lines", () => {
  const base = { enabled: true, mode: "lowbattery", lowBatteryPercent: 20 };
  assert.deepEqual(energySaverStatus({ ...base, active: true, battery: { charging: false, level: 0.14 } }), {
    l10nId: "sadim-energy-saver-status-on",
    l10nArgs: { percent: 14 },
  });
  assert.equal(
    energySaverStatus({ ...base, active: false, battery: { charging: true, level: 1 } }).l10nId,
    "sadim-energy-saver-status-plugged-in"
  );
  assert.deepEqual(energySaverStatus({ ...base, active: false, battery: { charging: false, level: 0.64 } }), {
    l10nId: "sadim-energy-saver-status-waiting",
    l10nArgs: { percent: 64, threshold: 20 },
  });
});

test("energy saver only lowers rates", () => {
  assert.equal(ENERGY_SAVER_PREFS["layout.frame_rate"], 30);
  assert.ok(ENERGY_SAVER_PREFS["dom.timeout.throttling_delay"] < 30000);
  assert.ok(ENERGY_SAVER_PREFS["dom.timeout.background_budget_regeneration_rate"] > 100);
});

test("data saver only stops what the user did not ask for", () => {
  assert.deepEqual(DATA_SAVER_PREFS, {
    "media.autoplay.default": 5,
    "media.preload.default": 1,
    "media.preload.auto": 2,
    "image.animation_mode": "once",
    "network.prefetch-next": false,
    "network.dns.disablePrefetch": true,
    "network.http.speculative-parallel-limit": 0,
    "browser.places.speculativeConnect.enabled": false,
    "network.early-hints.preconnect.enabled": false,
  });
  // Nothing that would stop a page or its pictures from loading.
  for (const pref of Object.keys(DATA_SAVER_PREFS)) {
    assert.ok(!/^(permissions\.default\.image|network\.http\.max|browser\.display\.use_document_fonts)/.test(pref), pref);
  }
});

test("data saver puts back Gecko's own preload fallbacks", () => {
  // HTMLMediaElement::GetPreloadDefault and GetPreloadDefaultAuto: metadata (2) and enough (3).
  assert.deepEqual(DATA_SAVER_FALLBACKS, { "media.preload.default": 2, "media.preload.auto": 3 });
  for (const pref of Object.keys(DATA_SAVER_FALLBACKS)) assert.ok(pref in DATA_SAVER_PREFS, pref);
});

test("prefKind picks the preference type of each value", () => {
  assert.equal(prefKind(true), "Bool");
  assert.equal(prefKind(5), "Int");
  assert.equal(prefKind("once"), "String");
  assert.throws(() => prefKind(1.5));
  assert.throws(() => prefKind(null));
  for (const value of Object.values(DATA_SAVER_PREFS)) assert.ok(prefKind(value));
});
