/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The lists' state under Settings, Privacy, SShield
// (components/sadimshield/SadimShieldStatus.sys.mjs, docs/SHIELD.md section 12).
// The case that matters is a bundle published without one of its lists, and
// the reader being able to see it: on 2026-12-24 the live bundle left out
// phishing-links and nothing in the browser said so.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";

import { missingLists, statusLine } from "../../components/sadimshield/SadimShieldStatus.sys.mjs";

const ISSUED = "2026-12-24T13:56:54.194Z";

/** A status() object for a bundle in use, overridden per test. */
function state(overrides = {}) {
  return {
    enabled: true,
    level: "standard",
    serial: 1798120614,
    issued: ISSUED,
    expired: false,
    emergencySerial: 0,
    lists: ["ads", "trackers", "phishing-domains"],
    omitted: [],
    lastCheck: ISSUED,
    lastError: null,
    stats: null,
    ...overrides,
  };
}

test("a list the publisher left out is missing, a list it kept from the saved copy is not", () => {
  assert.deepEqual(
    missingLists({
      omitted: [
        { id: "phishing-links", reason: "shrank", kept: false },
        { id: "ads", reason: "shrank", kept: true },
      ],
    }),
    ["phishing-links"]
  );
  assert.deepEqual(missingLists({ lists: ["ads"] }), [], "a manifest with nothing left out");
  assert.deepEqual(missingLists(null), [], "no bundle yet");
  assert.deepEqual(missingLists(undefined), []);
});

test("the status line names the lists a bundle is without", () => {
  const line = statusLine(state({ omitted: ["phishing-links"] }), false, "en");
  assert.equal(line.l10nId, "sadim-shield-status-missing");
  assert.equal(line.l10nArgs.lists, 3);
  assert.equal(line.l10nArgs.names, "phishing-links");
  assert.equal(line.l10nArgs.date, Date.parse(ISSUED));
});

test("more than one name reads as a list in the reader's language", () => {
  const ids = ["malware", "phishing-links"];
  assert.equal(statusLine(state({ omitted: ids }), false, "en").l10nArgs.names, "malware, phishing-links");
  const ar = statusLine(state({ omitted: ids }), false, "ar").l10nArgs.names;
  assert.match(ar, /[\u0600-\u06FF]/, "Arabic joins with an Arabic word");
  assert.match(ar, /malware/, "and keeps the names as they are");
});

test("a wrong date is said before a missing list, and a missing list before a failed check", () => {
  const both = { omitted: ["phishing-links"], lastError: "network" };
  assert.equal(statusLine(state({ ...both, expired: true }), false, "en").l10nId, "sadim-shield-status-expired");
  assert.equal(statusLine(state(both), false, "en").l10nId, "sadim-shield-status-missing");
  assert.equal(statusLine(state({ lastError: "network" }), false, "en").l10nId, "sadim-shield-status-stale");
  assert.equal(statusLine(state(), false, "en").l10nId, "sadim-shield-status-current");
});

test("the other states say what they said before", () => {
  assert.equal(statusLine(null, true, "en").l10nId, "sadim-shield-status-checking");
  assert.equal(statusLine(state(), true, "en").l10nId, "sadim-shield-status-checking");
  assert.equal(statusLine(null, false, "en").l10nId, "sadim-shield-status-none");
  assert.equal(statusLine(state({ enabled: false }), false, "en").l10nId, "sadim-shield-status-off");
  assert.equal(statusLine(state({ serial: 0 }), false, "en").l10nId, "sadim-shield-status-none");
  assert.equal(
    statusLine(state({ serial: 0, lastError: "network" }), false, "en").l10nId,
    "sadim-shield-status-failed"
  );
});
