/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Account protection: the password rules, the breached-password check and the
// sign-in score, exercised through the copy the browser loads.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";

import {
  ACCOUNTS_VERSION,
  PASSWORD_RULES,
  sha1Hex,
  checkPasswordRules,
  checkBreached,
  assessSignIn,
} from "../../components/sadimshield/accounts/index.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const answer = (body, status = 200) => async () => ({ ok: status === 200, status, text: async () => body });

test("the copy the browser loads is the contract's version", () => {
  assert.equal(ACCOUNTS_VERSION, 1);
  assert.equal(PASSWORD_RULES.minAlone, 15);
  assert.equal(PASSWORD_RULES.minWithSecondFactor, 8);
});

test("every accounts module is in the build", () => {
  // A file that exists and is not listed in MOZ_SRC_FILES never ships, and the
  // module that imports it fails at load. The directory grows; the build file
  // has to keep up, so the test reads both.
  const build = read("components/sadimshield/moz.build");
  const files = readdirSync(new URL("../../components/sadimshield/accounts/", import.meta.url))
    .filter(name => name.endsWith(".mjs"))
    .sort();
  assert.ok(files.length >= 5, `expected the accounts modules, found ${files.join(", ")}`);
  for (const name of files) {
    assert.match(build, new RegExp(`"accounts/${name.replace(/\./g, "\\.")}"`), `${name} is not in MOZ_SRC_FILES`);
  }
});

test("a password is refused for the reason the person can act on", () => {
  assert.deepEqual(checkPasswordRules("vT7#kq2LmZ9!pWx"), { ok: true });
  assert.equal(checkPasswordRules("vT7#kq2LmZ9!pW").reason, "too_short");
  assert.equal(checkPasswordRules("vT7#kq2LmZ9!pW", { secondFactor: true }).ok, true);
  assert.equal(checkPasswordRules("aaaaaaaaaaaaaaaa").reason, "predictable");
  assert.equal(checkPasswordRules("abcdefghijklmnop").reason, "predictable");
  assert.equal(checkPasswordRules("vT7#kq2LmZ9!pWx", { context: ["saqrcorp"] }).ok, true);
  assert.equal(checkPasswordRules("saqrcorpsaqrcorp1", { context: ["saqrcorp"] }).reason, "context");
  assert.equal(checkPasswordRules("saqrcorp2026!ok", { context: ["saqrcorp"] }).reason, "context");
});

test("a breached password comes back with its count, from the prefix only", async () => {
  const password = "correct horse battery staple";
  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  const body = `${suffix}:42\r\n${"0".repeat(35)}:7\r\n`;
  const seen = [];
  const result = await checkBreached(password, {
    fetch: async (url, init) => {
      seen.push({ url, init });
      return { ok: true, status: 200, text: async () => body };
    },
  });
  assert.equal(result.status, "breached");
  assert.equal(result.count, 42);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].url.endsWith(`/range/${prefix}`), `asked for ${seen[0].url}`);
  assert.ok(!seen[0].url.includes(suffix), "the suffix stays on this side");
  assert.equal(seen[0].init.headers["Add-Padding"], "true");
});

test("a password the answer does not contain is not breached", async () => {
  const result = await checkBreached("correct horse battery staple", { fetch: answer(`${"1".repeat(35)}:3\r\n`) });
  assert.equal(result.status, "clean");
});

test("a check that could not run says so, and never says clear", async () => {
  const offline = await checkBreached("correct horse battery staple", {
    fetch: async () => {
      throw new Error("offline");
    },
  });
  assert.equal(offline.status, "unchecked");
  assert.equal(offline.reason, "network");

  const refused = await checkBreached("correct horse battery staple", { fetch: answer("", 503) });
  assert.equal(refused.status, "unchecked");
  assert.equal(refused.reason, "http_503");

  const nonsense = await checkBreached("correct horse battery staple", { fetch: answer("<html>nope</html>") });
  assert.equal(nonsense.status, "unchecked");
  assert.equal(nonsense.reason, "bad_answer");
});

test("a familiar sign-in scores low and a new device in a new country scores high", () => {
  const familiar = assessSignIn({ device: "known", country: "known", network: "known", addressAccounts: 1 });
  assert.equal(familiar.level, "low");
  assert.deepEqual(familiar.signals, []);
  assert.deepEqual(familiar.suggest, []);

  const strange = assessSignIn({ device: "new", country: "new", breached: true, addressAccounts: 25 });
  assert.equal(strange.level, "high");
  assert.ok(strange.signals.includes("new_country_new_device"));
  assert.ok(strange.signals.includes("breached_password"));
  assert.ok(strange.suggest.length > 0);

  const addressWide = assessSignIn({ addressAccounts: 6 });
  assert.equal(addressWide.level, "medium");
  assert.ok(addressWide.signals.includes("many_accounts"));
});
