/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The browser's side of SShield's account protection (SadimShieldAccounts.sys.mjs)
// in the harness the browser itself runs: moz-src resolution, the rules, and
// what a caller gets back.
//
//   ./mach xpcshell-test browser/components/sadimshield/tests/xpcshell
//
// Why here and not only in tests/shield/: the node suite reads the same files
// off disk, so it cannot prove that the modules are packaged where the browser
// looks for them. This runs against the built tree, which is the only place
// that question has an answer. The breached-password check over the network is
// covered with a stub in tests/shield/accounts.test.mjs; here it runs only if
// this harness has WebCrypto, and says so when it does not.

"use strict";

const { SadimShieldAccounts } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimshield/SadimShieldAccounts.sys.mjs"
);

const STRONG = "vT7#kq2LmZ9!pWx";

add_task(async function loads_from_the_package() {
  Assert.ok(SadimShieldAccounts, "the module loaded through moz-src");
  Assert.ok(SadimShieldAccounts.available(), "the accounts copy is beside it");
  Assert.equal(SadimShieldAccounts.version(), 1, "the copy's version");
  Assert.equal(SadimShieldAccounts.minimumLength(), 15, "alone, as the rules say");
  Assert.equal(SadimShieldAccounts.minimumLength({ secondFactor: true }), 8);
});

add_task(async function refuses_a_password_with_a_reason() {
  Assert.deepEqual(SadimShieldAccounts.checkPassword(STRONG), { ok: true });
  Assert.equal(SadimShieldAccounts.checkPassword("vT7#kq2LmZ9!pW").reason, "too_short");
  Assert.equal(SadimShieldAccounts.checkPassword("aaaaaaaaaaaaaaaa").reason, "predictable");
  Assert.equal(
    SadimShieldAccounts.checkPassword("saqrcorpsaqrcorp1", { context: ["saqrcorp"] }).reason,
    "context"
  );
});

add_task(async function never_hands_the_password_back() {
  // A caller logs what it gets. Nothing it gets may be the password, or a
  // crash report becomes a credential leak.
  const password = "correct horse battery staple";
  const answers = [
    SadimShieldAccounts.checkPassword(password),
    SadimShieldAccounts.checkPassword("short"),
    SadimShieldAccounts.signInSignals({ device: "new", country: "new" }),
  ];
  for (const answer of answers) {
    Assert.ok(!JSON.stringify(answer).includes(password), "no password in the answer");
  }
});

add_task(async function scores_a_sign_in_from_what_is_known() {
  const familiar = SadimShieldAccounts.signInSignals({ device: "known", country: "known" });
  Assert.equal(familiar.level, "low");
  Assert.deepEqual(familiar.signals, []);
  const strange = SadimShieldAccounts.signInSignals({ device: "new", country: "new", breached: true });
  Assert.ok(strange.signals.includes("new_country_new_device"));
  Assert.ok(strange.score > familiar.score);
  // An input nobody supplied is scored as unknown, not as new: the module
  // decides that, and this pins it.
  const bare = SadimShieldAccounts.signInSignals();
  Assert.equal(bare.score, 0);
});

add_task(async function a_check_that_could_not_run_is_never_clean() {
  if (!globalThis.crypto?.subtle) {
    // Without WebCrypto the check cannot run here at all. The node suite covers
    // this path with a stub (tests/shield/accounts.test.mjs); this harness says
    // it skipped rather than passing quietly.
    Assert.ok(true, "no WebCrypto in this harness: the range check runs in tests/shield/");
    return;
  }
  const offline = await SadimShieldAccounts.checkBreached(STRONG, {
    fetch: async () => {
      throw new Error("offline");
    },
  });
  Assert.equal(offline.status, "unchecked");
  Assert.equal(offline.reason, "network");
});
