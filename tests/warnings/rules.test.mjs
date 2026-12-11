/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Settings' security warnings show only when they are true for this user.
// Run: node --test tests/warnings/*.test.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  NO_SAFE_BROWSING_KEY,
  UPDATE_ANSWERED_PREF,
  UPDATE_LINE,
  hasSafeBrowsingKey,
  safeBrowsingWarningApplies,
  updateLine,
  updateLineIsProblem,
} from "../../components/sadimwarnings/SadimWarningRules.mjs";

// toolkit/mozapps/update/AppUpdater.sys.mjs, Firefox ESR 153.9.0.
const STATUS = {
  NEVER_CHECKED: 0,
  NO_UPDATER: 1,
  UPDATE_DISABLED_BY_POLICY: 2,
  OTHER_INSTANCE_HANDLING_UPDATES: 3,
  UNSUPPORTED_SYSTEM: 4,
  MANUAL_UPDATE: 5,
  CHECKING: 6,
  NO_UPDATES_FOUND: 7,
  DOWNLOADING: 8,
  DOWNLOAD_FAILED: 9,
  DOWNLOAD_AND_INSTALL: 10,
  STAGING: 11,
  READY_FOR_RESTART: 12,
  INTERNAL_ERROR: 13,
  CHECKING_FAILED: 14,
};

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");

// Firefox's own rule for the Safe Browsing warning with Sadim's defaults (settings/prefs.js turns it off).
function firefoxSafeBrowsingRule(prefs) {
  const off = name => !/^pref\("[^"]+", true\);/.test(prefs.find(l => l.startsWith(`pref("${name}"`)) ?? "");
  return [
    "browser.safebrowsing.malware.enabled",
    "browser.safebrowsing.phishing.enabled",
    "browser.safebrowsing.downloads.enabled",
  ].some(off);
}

test("a fresh profile shows no warning", () => {
  const prefs = read("settings/prefs.js").split("\n");
  // Sadim's defaults do turn Safe Browsing off, which Firefox would warn about...
  assert.equal(firefoxSafeBrowsingRule(prefs), true);
  // ...but a build without a key has nothing to turn on, so no item.
  assert.equal(safeBrowsingWarningApplies(firefoxSafeBrowsingRule(prefs), NO_SAFE_BROWSING_KEY), false);
  // A new profile has never checked, or its first check failed against a server that is not there yet.
  for (const status of [undefined, STATUS.NEVER_CHECKED, STATUS.CHECKING_FAILED, STATUS.DOWNLOAD_FAILED,
    STATUS.INTERNAL_ERROR]) {
    const line = updateLine(status, STATUS, false);
    assert.equal(line, UPDATE_LINE.NONE, `status ${status}`);
    assert.equal(updateLineIsProblem(line), false);
  }
});

test("a real failure still shows a warning", () => {
  // The update server answered this profile before, and now a check or download fails.
  for (const status of [STATUS.CHECKING_FAILED, STATUS.DOWNLOAD_FAILED, STATUS.INTERNAL_ERROR]) {
    const line = updateLine(status, STATUS, true);
    assert.equal(line, UPDATE_LINE.ERROR, `status ${status}`);
    assert.equal(updateLineIsProblem(line), true);
  }
  // A system updates no longer support is true from day one.
  assert.equal(updateLine(STATUS.UNSUPPORTED_SYSTEM, STATUS, false), UPDATE_LINE.ERROR);
  // An update waiting to install is true whether or not the server answered before.
  for (const status of [STATUS.MANUAL_UPDATE, STATUS.DOWNLOADING, STATUS.DOWNLOAD_AND_INSTALL, STATUS.STAGING,
    STATUS.READY_FOR_RESTART]) {
    assert.equal(updateLine(status, STATUS, false), UPDATE_LINE.NEEDED);
    assert.equal(updateLineIsProblem(UPDATE_LINE.NEEDED), true);
  }
  // A build with a key, where the user turned Safe Browsing off, says so.
  assert.equal(safeBrowsingWarningApplies(true, "AIzaSyExampleKey"), true);
});

test("nothing to warn about is not a warning", () => {
  assert.equal(safeBrowsingWarningApplies(false, "AIzaSyExampleKey"), false);
  assert.equal(updateLine(STATUS.NO_UPDATES_FOUND, STATUS, true), UPDATE_LINE.OK);
  assert.equal(updateLine(STATUS.CHECKING, STATUS, false), UPDATE_LINE.CHECKING);
  for (const status of [STATUS.NO_UPDATER, STATUS.UPDATE_DISABLED_BY_POLICY, STATUS.OTHER_INSTANCE_HANDLING_UPDATES]) {
    assert.equal(updateLine(status, STATUS, true), UPDATE_LINE.NONE);
  }
  for (const line of [UPDATE_LINE.NONE, UPDATE_LINE.OK, UPDATE_LINE.CHECKING]) {
    assert.equal(updateLineIsProblem(line), false);
  }
});

test("the key test matches Firefox's", () => {
  // toolkit/components/url-classifier/SafeBrowsing.sys.mjs: a trimmed key, not empty and not the placeholder.
  assert.equal(hasSafeBrowsingKey(NO_SAFE_BROWSING_KEY), false);
  assert.equal(hasSafeBrowsingKey(` ${NO_SAFE_BROWSING_KEY}\n`), false);
  assert.equal(hasSafeBrowsingKey(""), false);
  assert.equal(hasSafeBrowsingKey(undefined), false);
  assert.equal(hasSafeBrowsingKey("AIzaSyExampleKey"), true);
});

test("the patch wires the rules into Settings and the update service", () => {
  const patch = read("patches/0161-sadim-true-warnings.patch");
  const added = patch.split("\n").filter(l => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  assert.match(added, /DIRS \+= \["sadimwarnings"\]/);
  assert.match(added, /safeBrowsingWarningApplies\(/);
  assert.match(added, /formatURL\("%GOOGLE_SAFEBROWSING_API_KEY%"\)/);
  assert.match(added, /updateLine\(/);
  assert.match(added, /UPDATE_LINE\.NONE/);
  assert.ok(added.includes(`setBoolPref("${UPDATE_ANSWERED_PREF}", true)`));
  assert.match(read("components/sadimwarnings/jar.mn"), /content\/browser\/sadimwarnings\/rules\.mjs\s+\(SadimWarningRules\.mjs\)/);
  // Every file the patch imports from is the one jar.mn ships.
  for (const m of added.matchAll(/chrome:\/\/browser\/content\/sadimwarnings\/([\w.]+)/g)) {
    assert.equal(m[1], "rules.mjs");
  }
});
