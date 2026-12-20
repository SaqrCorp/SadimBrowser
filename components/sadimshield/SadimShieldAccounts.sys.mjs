/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield's account protection, as the browser reaches it.
 *
 * The rules are SShield-Extended's accounts/ (docs/ACCOUNTS.md there), copied
 * unchanged by scripts/sync-sshield.mjs and listed in moz.build's
 * MOZ_SRC_FILES so they load from moz-src:///browser/components/sadimshield/
 * accounts/. Sadim does not change them; a change belongs upstream and arrives
 * with a pin.
 *
 * This module is the browser's side: one place that loads the copy, and the
 * three questions a caller inside the browser can honestly ask. It is what
 * makes the account protection reachable rather than merely present in the
 * tree.
 *
 * What it never does: keep, log or send a password. The rules read the string
 * the caller already holds and answer about it; the breached-password check
 * sends the first five characters of its SHA-1, which is all the range API
 * answers to (k-anonymity), and the password stays in this process. No error
 * thrown here carries the password either: a caller that logs an exception
 * must not log a password with it.
 */

const ACCOUNTS = "moz-src:///browser/components/sadimshield/accounts/index.mjs";

let loaded = null;

/** The copy, loaded once. A failure is reported, never thrown at a caller: a
 * missing module must not stop the browser from starting or a page from
 * working. */
function accounts() {
  if (loaded) {
    return loaded;
  }
  try {
    loaded = ChromeUtils.importESModule(ACCOUNTS);
  } catch (e) {
    loaded = { error: String(e?.message ?? e) };
  }
  return loaded;
}

const GENERATED = "moz-src:///browser/components/sadimshield/accounts/generated.mjs";

let generatedLoaded = null;

/** The generated-password rule, loaded once, failing the same quiet way. */
function generated() {
  if (generatedLoaded) {
    return generatedLoaded;
  }
  try {
    generatedLoaded = ChromeUtils.importESModule(GENERATED);
  } catch (e) {
    generatedLoaded = { error: String(e?.message ?? e) };
  }
  return generatedLoaded;
}

/** Whether the rules are there at all, for a caller that wants to hide a
 * control rather than offer one that cannot answer. */
export function available() {
  return !accounts().error;
}

/**
 * What is wrong with a password, if anything: the module's own verdict
 * (`{ ok: true }` or `{ ok: false, reason, min|max }`), or an explicit
 * "unavailable" when the copy did not load.
 *
 * `context` is what the password is for - the site's name, the account's
 * address - because a password built from them is the first thing anyone
 * guesses. Nothing in it is stored.
 */
export function checkPassword(password, { context = [], secondFactor = false, min } = {}) {
  const rules = accounts();
  if (rules.error) {
    return { ok: false, reason: "unavailable" };
  }
  return rules.checkPasswordRules(password, { context, secondFactor, min });
}

/** The shortest password these rules allow, given whether a second factor
 * protects the account. */
export function minimumLength(options = {}) {
  const rules = accounts();
  return rules.error ? null : rules.minimumLength(options);
}

/**
 * Whether a password has appeared in a breach, over the range API.
 *
 * The answer is one of `breached`, `clean` or `unchecked` with a reason, and
 * "unchecked" is never reported as clean: a check that could not run has not
 * found the password safe. Callers must say the same thing to the user.
 *
 * `onUnchecked` is called with the reason, for a caller that keeps a count of
 * failed checks; the module swallows its errors so a broken logger cannot turn
 * an outage into a refused password.
 */
export async function checkBreached(password, { fetch: fetchImpl, onUnchecked, timeoutMs } = {}) {
  const rules = accounts();
  if (rules.error) {
    return { status: "unchecked", reason: "unavailable" };
  }
  return rules.checkBreached(password, { fetch: fetchImpl, onUnchecked, timeoutMs });
}

/**
 * How unusual a sign-in looks, from what the browser itself knows about it.
 *
 * The inputs are the module's own (docs/ACCOUNTS.md upstream): `device`,
 * `country` and `network` are each "new", "known" or "unknown",
 * `addressAccounts` is how many accounts have been tried from this address,
 * and `breached` is whether the password in hand is a breached one. This module
 * does not invent any of them: a caller that does not know a value leaves it
 * out, and the module scores "unknown" as the weaker signal it is.
 *
 * It is not a verdict on a person: a high score is a reason to ask for a second
 * factor, which is what the module's suggestions say.
 */
export function signInSignals(input = {}) {
  const rules = accounts();
  if (rules.error) {
    return { score: 0, level: "unknown", signals: [], suggest: [] };
  }
  return rules.assessSignIn(input);
}

/**
 * Whether a password the browser itself generated is one SShield's rules
 * accept: the password when it is, and null when it is not, so a caller offers
 * nothing rather than something weaker it still calls generated.
 *
 * The rule itself is accounts/generated.mjs, SShield-Extended's like the rest
 * of accounts/, so the browser runs the same function the upstream suite and
 * tests/shield/generated.test.mjs assert over thousands of generated passwords.
 * Only generated passwords come through here; nothing a person typed does.
 */
export function acceptGenerated(password, { context = [] } = {}) {
  const rules = generated();
  if (rules.error) {
    // No rules in the build: keep the browser's behaviour rather than take
    // generated passwords away over a copy that did not load.
    return password;
  }
  return rules.acceptGenerated(password, { context });
}

/** The reason a generated password was refused, or null when it was accepted. */
export function generatedRefusal(password, { context = [] } = {}) {
  const rules = generated();
  return rules.error ? null : rules.refusal(password, { context });
}

/** The copy's version, for a caller that reports what it is running against. */
export function version() {
  return accounts().ACCOUNTS_VERSION ?? 0;
}

/**
 * The same functions as one object, for a caller that imports the module once
 * and hands it around: SShield's settings panel does.
 */
export const SadimShieldAccounts = Object.freeze({
  available,
  version,
  minimumLength,
  checkPassword,
  checkBreached,
  signInSignals,
  acceptGenerated,
  generatedRefusal,
});
