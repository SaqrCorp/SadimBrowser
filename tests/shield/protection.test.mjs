/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The release gate for dangerous-site protection (scripts/check-protection.mjs,
// docs/SECURITY.md H1). Run: node --test tests/shield/

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { TEST_PUBLIC_KEY } from "../../components/sadimshield/SadimShieldRules.sys.mjs";
import {
  MAX_LIST_AGE_DAYS,
  checkProtection,
  prefValue,
  safeBrowsingBuiltIn,
} from "../../scripts/check-protection.mjs";
import { buildManifest } from "../../shield/tools/build.mjs";
import { signPayload, testPrivateKey } from "../../shield/tools/sign.mjs";
import { generateKeyPairSync } from "node:crypto";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const DAY = 86400e3;
const KEYS = [TEST_PUBLIC_KEY];
const PREFS = 'pref("sadim.shield.enabled", true);\npref("sadim.shield.dangerous", true);\n';
const MOZCONFIG = 'ac_add_options --with-google-safebrowsing-api-keyfile="$SADIM_SAFEBROWSING_KEYFILE"\n';
const ALLOW = { whole: new Set(), shared: new Set(), above: new Set() };

const phish = text => ({
  id: "phish",
  title: "Phish",
  category: "dangerous",
  trusted: false,
  entries: "hosts",
  source: "https://lists.example/",
  licence: "MIT",
  licenceUrl: "https://lists.example/LICENSE",
  text,
});
const ads = { ...phish("||ads.example^\n"), id: "ads", category: "ads" };

/**
 * A server's files: the signed manifest and the lists, as read() sees them.
 * `days` is the bundle's life: a published bundle lives 7 days, and a longer
 * one (up to the 45 a client accepts) is what the gate's age check can see
 * still valid and too old.
 */
function server(lists, { issued = NOW, key = testPrivateKey(), tamper, days = 7 } = {}) {
  const { manifest, files } = buildManifest({
    sources: lists,
    texts: new Map(lists.map(l => [l.id, l.text])),
    canaries: { block: [], allow: [] },
    now: issued,
    days,
    allowlist: ALLOW,
  });
  const byPath = new Map(manifest.lists.map(l => [l.path, files.get(l.sha256)]));
  if (tamper) {
    for (const [path, text] of byPath) {
      byPath.set(path, tamper(text));
    }
  }
  byPath.set("manifest.json", signPayload(key, manifest));
  return async path => {
    if (!byPath.has(path)) {
      throw new Error(`404 ${path}`);
    }
    return byPath.get(path);
  };
}

const run = (o = {}) =>
  checkProtection({
    key: "",
    mozconfig: MOZCONFIG,
    prefsText: PREFS,
    read: server([ads, phish("bad.example\n")]),
    keys: KEYS,
    now: NOW + DAY,
    ...o,
  });

test("the key alone passes when the build reads it", async () => {
  const r = await run({ key: "k", read: async () => assert.fail("not needed") });
  assert.ok(r.ok && r.google.ok);
  assert.equal(safeBrowsingBuiltIn({ key: "k", mozconfig: "" }).ok, false);
  const unread = await run({ key: "k", mozconfig: "", read: async () => "" });
  assert.equal(unread.ok, false);
  assert.match(unread.google.reason, /does not pass --with-google-safebrowsing-api-keyfile/);
});

test("with no key, a fresh signed dangerous list passes", async () => {
  const r = await run();
  assert.ok(r.ok, r.sshield.reason);
  assert.equal(r.google.ok, false);
  assert.match(r.sshield.note, /phish 1/);
});

test("a stale, expired, empty, unsigned or altered list fails with no key", async () => {
  const cases = [
    // A bundle that lives a month is still valid 8 days on, and the gate
    // refuses it for its age alone.
    [{ now: NOW + (MAX_LIST_AGE_DAYS + 1) * DAY, read: server([ads], { days: 30 }) }, /issued 8 days ago/],
    [{ now: NOW + 31 * DAY }, /expired/],
    [{ read: server([ads]) }, /no dangerous list with entries/],
    [{ read: server([ads, phish("bad.example\n")], { key: generateKeyPairSync("ed25519").privateKey }) }, /not signed by a pinned key/],
    [{ keys: [] }, /PINNED_KEYS .* is empty/],
    [{ read: server([ads, phish("bad.example\n")], { tamper: t => t.replace("bad", "bed") }) }, /does not match/],
    [{ read: async () => Promise.reject(new Error("offline")) }, /could not be read: offline/],
    [{ prefsText: PREFS.replace('dangerous", true', 'dangerous", false') }, /sadim\.shield\.dangerous to true/],
    [{ prefsText: PREFS.replace('enabled", true', 'enabled", false') }, /sadim\.shield\.enabled to true/],
  ];
  // A dangerous source that cleans to nothing never becomes a bundle.
  assert.throws(() => server([ads, phish("# only a comment\n1.2.3.4\n")]), /phish has no rule count/);
  for (const [o, reason] of cases) {
    const r = await run(o);
    assert.equal(r.ok, false, String(reason));
    assert.match(r.sshield.reason, reason);
    assert.match(r.google.reason, /SADIM_SAFEBROWSING_KEY repository secret is not set/);
  }
});

test("the shipped preferences turn SShield and its warning on, and the gate needs the pinned key's signature", async () => {
  const prefs = readFileSync(new URL("../../settings/prefs.js", import.meta.url), "utf8");
  assert.equal(prefValue(prefs, "sadim.shield.enabled"), true);
  assert.equal(prefValue(prefs, "sadim.shield.dangerous"), true);
  assert.match(prefValue(prefs, "sadim.shield.server"), /^https:\/\//);
  // With the shipped PINNED_KEYS (the production key, pinned 2026-12-12) an
  // unsigned manifest never passes.
  const r = await checkProtection({ key: "", mozconfig: MOZCONFIG, prefsText: prefs, read: async () => "" });
  assert.equal(r.ok, false);
  assert.match(r.sshield.reason, /PINNED_KEYS|not signed by a pinned key/);
});
