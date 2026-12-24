/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The password generator's one rule: a password the browser generated is
// offered only if SShield's rules accept it, and a site that caps a password
// below the floor gets none rather than a short one still called generated.
//
// The property is asserted over the generator's own alphabet and lengths, not
// argued: every sample that comes back from acceptGenerated must pass
// checkPasswordRules, and every sample it refuses must fail it.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

import {
  GENERATED_FLOOR,
  acceptGenerated,
  generatedRefusal as refusal,
} from "../../components/sadimshield/accounts/generated.mjs";
import { checkPasswordRules } from "../../components/sadimshield/accounts/index.mjs";

// The character classes the browser's generator draws from
// (toolkit/components/passwordmgr/shared/PasswordGenerator.sys.mjs), repeated
// here so the sample is shaped like real output: no l, o, I, O, 1 or 0.
const ALPHABET =
  "abcdefghijkmnpqrstuvwxyz" +
  "ABCDEFGHJKLMNPQRSTUVWXYZ" +
  "23456789" +
  "-~!@#$%^&*_+=)}:;\"'>,.?]";

/** A deterministic stream, so a failure names the same sample every run. */
function samples(count) {
  let seed = 0x2f6e2b1;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed;
  };
  const out = [];
  for (let i = 0; i < count; i++) {
    const length = 8 + (next() % 57); // 8 to 64, the range a site can cap to
    let password = "";
    for (let j = 0; j < length; j++) {
      password += ALPHABET[next() % ALPHABET.length];
    }
    out.push(password);
  }
  return out;
}

test("the floor is the rules' own, and it is 15", () => {
  assert.equal(GENERATED_FLOOR, 15);
});

test("everything the generator offers passes the rules, and nothing else is offered", () => {
  const all = samples(4000);
  let offered = 0;
  let declined = 0;
  for (const password of all) {
    const result = acceptGenerated(password);
    const verdict = checkPasswordRules(password);
    if (verdict.ok) {
      assert.equal(result, password, "a password the rules accept is offered as itself");
      offered++;
    } else {
      assert.equal(result, null, `offered a password the rules refuse (${verdict.reason})`);
      declined++;
    }
  }
  // Both branches are exercised, or this test proves nothing about the sample.
  assert.ok(offered > 3000, `only ${offered} of 4000 samples were long enough to offer`);
  assert.ok(declined > 0, "the sample never reached a length the rules refuse");
});

test("a site that caps below the floor gets no generated password", () => {
  // A 12-character password is what the browser would produce for a site with
  // maxlength=12. It is not offered, and the reason says why.
  const capped = samples(50)
    .map(p => p.slice(0, 12))
    .find(p => p.length == 12);
  assert.equal(acceptGenerated(capped), null);
  assert.equal(refusal(capped), "too_short");
});

test("a password built from the site's own name is not offered either", () => {
  const password = "saqrcorpsaqrcorp1";
  assert.equal(acceptGenerated(password, { context: ["saqrcorp"] }), null);
  assert.equal(refusal(password, { context: ["saqrcorp"] }), "context");
  // Without the context the same string is just a long password.
  assert.equal(acceptGenerated(password), password);
});

test("nothing empty or not a string is offered", () => {
  for (const value of [null, undefined, "", 42, {}]) {
    assert.equal(acceptGenerated(value), null);
  }
});

test("the rule the browser calls is the one tested here", () => {
  // The browser reaches the same file through moz-src
  // (SadimShieldAccounts.sys.mjs), and moz.build has to package it or the
  // import there fails in a built tree.
  const build = readFileSync(
    new URL("../../components/sadimshield/moz.build", import.meta.url),
    "utf8"
  );
  assert.match(build, /"accounts\/generated\.mjs"/);
});
