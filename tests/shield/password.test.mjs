/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A weak password on a sign-up form gets one bar, and the password stays in
// the page's process: the child runs accounts/password.mjs and sends the
// reason, nothing else (components/sadimshield/SadimShieldLoginChild.sys.mjs,
// SadimShieldLoginParent.sys.mjs). This is the account half of هـ1 that needs
// no third party.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const child = read("components/sadimshield/SadimShieldLoginChild.sys.mjs");
const parent = read("components/sadimshield/SadimShieldLoginParent.sys.mjs");
const rules = read("components/sadimshield/accounts/password.mjs");

test("the rules run in the page's process and only the reason crosses", () => {
  // The module the product already ships and tests, not a second copy of it.
  assert.match(child, /checkPasswordRules: "moz-src:\/\/\/browser\/components\/sadimshield\/accounts\/password\.mjs"/);
  assert.match(rules, /export function checkPasswordRules/);
  assert.match(child, /const verdict = lazy\.checkPasswordRules\(value, \{ context: \[host\] \}\)/);
  // What crosses is the reason. Nothing else goes in the message.
  assert.match(child, /this\.sendAsyncMessage\("Password", \{ reason: verdict\.reason \}\)/);
  const message = /sendAsyncMessage\("Password", (\{[^}]*\})\)/.exec(child)?.[1];
  assert.equal(message, "{ reason: verdict.reason }", "the password itself never leaves the process");
  assert.doesNotMatch(child, /sendAsyncMessage\("Password"[^)]*value/);
});

test("only a sign-up form is judged, never a sign-in", () => {
  // A person signing in cannot act on "that password is weak"; a person
  // choosing one can. Two password fields, or one that says it is new.
  assert.match(child, /const fields = \[\.\.\.form\.querySelectorAll\('input\[type="password" i\]'\)\]/);
  assert.match(child, /const asksForNew = fields\.length > 1 \|\| !!form\.querySelector\(NEW_PASSWORD\)/);
  assert.match(child, /if \(!asksForNew\) \{\s*return;/);
  assert.match(child, /const NEW_PASSWORD = 'input\[type="password" i\]\[autocomplete~="new-password" i\]'/);
});

test("every reason the rules give has a bar, in both languages", () => {
  for (const reason of ["too_short", "too_long", "predictable", "context"]) {
    assert.match(parent, new RegExp(`\\["${reason}", "sadim-shield-password-${reason}"\\]`), reason);
  }
  assert.match(parent, /const l10nId = WEAK_BARS\.get\(reason\);/);
  assert.match(parent, /box\.appendNotification\(\s*BAR_PASSWORD/);
  assert.match(parent, /box\.getNotificationWithValue\(BAR_PASSWORD\)/, "one bar, not a stack");
  for (const locale of ["en-US", "ar"]) {
    const ftl = read(`components/sadimshield/locales/${locale}/shield.ftl`);
    for (const reason of ["too_short", "too_long", "predictable", "context"]) {
      assert.match(ftl, new RegExp(`^sadim-shield-password-${reason} =`, "m"), `${locale} ${reason}`);
    }
    assert.match(ftl, /^sadim-shield-password-ok =$/m, locale);
  }
});

test("the rules themselves are the shipped ones: length and patterns, no forced character classes", () => {
  // A guard against someone "improving" this into a composition rule.
  assert.match(rules, /if \(length < min\) return \{ ok: false, reason: "too_short", min \}/);
  assert.match(rules, /if \(repeated\(points\) \|\| straightRun\(points\)\) return \{ ok: false, reason: "predictable" \}/);
  // The module's own tests hold the composition-rule absence
  // (tests/shield/accounts.test.mjs); this file holds the wiring.
});

test("reuse is judged on a hash, never the password, and only against other sites", () => {
  // The child sends a SHA-256 when the rules pass; the parent hashes each
  // saved login the same way. The password itself never leaves the page's
  // process, and the comparison never sees the saved plaintext leave either.
  assert.match(child, /crypto\.subtle\s*\.digest\("SHA-256", new TextEncoder\(\)\.encode\(value\)\)/);
  assert.match(child, /this\.sendAsyncMessage\("Password", \{ hash \}\)/);
  assert.match(parent, /const REUSED_HASH = \/\^\[0-9a-f\]\{64\}\$\//);
  assert.match(parent, /if \(!REUSED_HASH\.test\(hash\)\) \{/);
  // Other sites only: a password reused on the site it belongs to is not news.
  assert.match(parent, /const others = logins\.filter\(l => l\.host && l\.host != here\)\.slice\(0, REUSED_MAX\)/);
  assert.match(parent, /const REUSED_MAX = 200;/);
  // A primary password the person has not entered must not turn into an error.
  assert.match(parent, /catch \{\s*return; \/\/ A primary password the person has not entered/);
  // One bar, and it is dismissable like the others.
  assert.match(parent, /box\.getNotificationWithValue\(BAR_REUSED\)/);
  for (const locale of ["en-US", "ar"]) {
    assert.match(read(`components/sadimshield/locales/${locale}/shield.ftl`), /^sadim-shield-password-reused =/m, locale);
  }
});
