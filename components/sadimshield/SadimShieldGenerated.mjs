/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The one rule about a password the browser generated for someone: it is
 * offered only if SShield's own password rules accept it (accounts/password.mjs
 * in this folder, SShield-Extended's copy).
 *
 * Plain ESM with no chrome APIs on purpose: tests/shield/generated.test.mjs
 * imports this file and the rules in Node, so the property is asserted over
 * thousands of generated passwords on every pull request, not hoped for. The
 * browser reaches it through SadimShieldAccounts.sys.mjs, which is the same
 * function behind a moz-src import.
 *
 * What it is not: a check on a password a person typed. Nothing a person types
 * reaches this; the caller is the browser's own generator.
 */

import { checkPasswordRules, minimumLength } from "./accounts/index.mjs";

/** The shortest password the rules accept without a second factor. */
export const GENERATED_FLOOR = minimumLength();

/**
 * The password when SShield's rules accept it, and null when they do not.
 *
 * A site that caps a password below the floor gets no generated password: the
 * cap is the site's rule, and a password shorter than the floor is one this
 * product would tell the user to change. A caller that gets null offers
 * nothing, rather than something weaker it still calls generated.
 */
export function acceptGenerated(password, { context = [] } = {}) {
  if (typeof password != "string" || !password) {
    return null;
  }
  return checkPasswordRules(password, { context }).ok ? password : null;
}

/** The reason a generated password was refused, for a caller that says why. */
export function refusal(password, { context = [] } = {}) {
  if (typeof password != "string" || !password) {
    return "missing";
  }
  const verdict = checkPasswordRules(password, { context });
  return verdict.ok ? null : verdict.reason;
}
