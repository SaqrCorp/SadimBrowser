/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Protection profiles: the settings a product keeps for the five surfaces,
// through the copy the browser loads. The schema and every setting are
// SShield-Extended's (docs/PROFILES.md there); this file holds the copy to
// what a browser needs from it: the tree is in the build, every surface has
// its three levels, a profile validates by path, and a digest is stable.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";

import {
  LEVELS,
  PROFILE_FORMAT,
  SURFACES,
  parseProfile,
  presetFor,
  profileDigest,
  profileFor,
  resolveSettings,
  settingsOf,
  summarizeProfile,
  validateProfile,
} from "../../components/sadimshield/profiles/index.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("every profiles module is in the build", () => {
  // A file that exists and is not listed in MOZ_SRC_FILES never ships, and the
  // module that imports it fails at load. The directory grows upstream; the
  // build file has to keep up, so the test reads both.
  const build = read("components/sadimshield/moz.build");
  const files = readdirSync(new URL("../../components/sadimshield/profiles/", import.meta.url))
    .filter(name => name.endsWith(".mjs"))
    .sort();
  assert.ok(files.length >= 2, `expected the profiles modules, found ${files.join(", ")}`);
  for (const name of files) {
    assert.match(build, new RegExp(`"profiles/${name.replace(/\./g, "\\.")}"`), `${name} is not in MOZ_SRC_FILES`);
  }
});

test("the five surfaces exist, each with three levels and settings of its own", () => {
  assert.equal(PROFILE_FORMAT, 1);
  assert.deepEqual(Object.keys(SURFACES).sort(), ["accounts", "apps", "services", "systems", "websites"]);
  assert.deepEqual(LEVELS, ["standard", "strict", "locked"]);
  for (const surface of Object.keys(SURFACES)) {
    const settings = settingsOf(surface);
    assert.ok(settings.length > 0, `${surface} has no settings`);
    for (const level of LEVELS) {
      const preset = presetFor(surface, level);
      for (const setting of settings) {
        assert.ok(Object.hasOwn(preset, setting.key), `${surface}.${setting.key} is missing at ${level}`);
        assert.deepEqual(preset[setting.key], setting[level], `${surface}.${setting.key} at ${level} is not the schema's`);
      }
    }
  }
});

test("a profile validates by path, and a contradiction is refused where it happens", () => {
  const good = parseProfile({ format: 1, name: "Office laptops", surfaces: { websites: { level: "strict" } } });
  assert.equal(resolveSettings(good, "websites").blockAds, true);
  assert.equal(validateProfile(good).length, 0);

  const wrongLevel = validateProfile({ format: 1, surfaces: { websites: { level: "stricter" } } });
  assert.equal(wrongLevel.length, 1);
  assert.equal(wrongLevel[0].path, "surfaces.websites.level");

  const unknownSurface = validateProfile({ format: 1, surfaces: { pages: { level: "strict" } } });
  assert.equal(unknownSurface.length, 1);
  assert.match(unknownSurface[0].path, /pages/);
});

test("a target's own settings win over its surface, and only for its name", () => {
  const profile = parseProfile({
    format: 1,
    surfaces: { websites: { level: "strict" } },
    targets: [{ surface: "websites", match: "*.example.com", settings: { scriptlets: false } }],
  });
  assert.equal(resolveSettings(profile, "websites", "shop.example.com").scriptlets, false);
  assert.equal(resolveSettings(profile, "websites", "example.org").scriptlets, true);
});

test("the digest of a profile is the same on two devices or it is not the same profile", async () => {
  const profile = parseProfile({ format: 1, name: "Home", surfaces: { accounts: { level: "locked" } } });
  const again = profileFor("accounts", "locked", "Home");
  assert.equal(await profileDigest(profile), await profileDigest(again));
  const summary = summarizeProfile(profile);
  assert.equal(typeof summary, "object");
});
