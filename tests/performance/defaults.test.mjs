/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Shared default preferences: the data saver and the VPN both turn
// speculative connections off, and neither may undo the other.
// Run: node --test tests/performance/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { holdDefaults, releaseDefaults } from "../../components/sadimperformance/SadimDefaultPrefs.sys.mjs";

function branch(values) {
  const get = pref => {
    if (!(pref in values)) {
      throw new Error(`no default: ${pref}`);
    }
    return values[pref];
  };
  const put = (pref, value) => {
    values[pref] = value;
  };
  return { values, getIntPref: get, getBoolPref: get, getStringPref: get, setIntPref: put, setBoolPref: put, setStringPref: put };
}

const LIMIT = "network.http.speculative-parallel-limit";
const PLACES = "browser.places.speculativeConnect.enabled";
const URLBAR = "browser.urlbar.speculativeConnect.enabled";
const DATA = { [LIMIT]: 0, [PLACES]: false, "network.prefetch-next": false };
const VPN = { [LIMIT]: 0, [PLACES]: false, [URLBAR]: false };
const ORIGINAL = { [LIMIT]: 20, [PLACES]: true, [URLBAR]: true, "network.prefetch-next": true };

for (const [first, second] of [["data", "vpn"], ["vpn", "data"]]) {
  for (const releasedFirst of [first, second]) {
    test(`${first} then ${second} on, ${releasedFirst} off first: speculation stays off until both let go`, () => {
      const b = branch({ ...ORIGINAL });
      const prefs = { data: DATA, vpn: VPN };
      holdDefaults(first, prefs[first], b);
      holdDefaults(second, prefs[second], b);
      releaseDefaults(releasedFirst, b);
      assert.equal(b.values[LIMIT], 0);
      assert.equal(b.values[PLACES], false);
      const left = releasedFirst == first ? second : first;
      assert.equal(b.values[URLBAR], left == "vpn" ? false : true);
      assert.equal(b.values["network.prefetch-next"], left == "data" ? false : true);
      releaseDefaults(left, b);
      assert.deepEqual(b.values, ORIGINAL);
    });
  }
}

test("a preference with no default takes its fallback, or is left alone", () => {
  const b = branch({});
  holdDefaults("data", { "media.preload.auto": 2, "no.such.pref": 1 }, b, { "media.preload.auto": 3 });
  assert.deepEqual(b.values, { "media.preload.auto": 2 });
  releaseDefaults("data", b);
  assert.deepEqual(b.values, { "media.preload.auto": 3 });
});

test("releasing what is not held changes nothing", () => {
  const b = branch({ ...ORIGINAL });
  releaseDefaults("nobody", b);
  assert.deepEqual(b.values, ORIGINAL);
});
