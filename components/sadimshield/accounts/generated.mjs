/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The rule for a password a product generated for someone rather than one they
// chose: it is offered only if password.mjs accepts it, and a product that
// cannot meet the floor offers nothing instead of something weaker it still
// calls generated.
//
// A product's generator can produce a short password when the site caps the
// length. That cap is the site's rule and this folder does not argue with it,
// but a password below the floor is one SShield would tell the person to
// change, so it is not presented as generated. The same rule applies to a
// password the product chooses on its own behalf: a generated password that
// fails the rules is a bug in the generator, not a password.

import { checkPasswordRules, minimumLength } from "./password.mjs";

/** The shortest password the rules accept without a second factor. */
export const GENERATED_FLOOR = minimumLength();

/**
 * The password when the rules accept it, and null when they do not.
 *
 * `context` is what the password is for, as in checkPasswordRules: a generated
 * password built from the site's own name is refused there and so is refused
 * here.
 */
export function acceptGenerated(password, { context = [], secondFactor = false } = {}) {
  if (typeof password != "string" || !password) {
    return null;
  }
  return checkPasswordRules(password, { context, secondFactor }).ok ? password : null;
}

/** Why a generated password was refused, for a product that says why: the
 * reason checkPasswordRules gave, or "missing" for nothing to check. */
export function generatedRefusal(password, { context = [], secondFactor = false } = {}) {
  if (typeof password != "string" || !password) {
    return "missing";
  }
  const verdict = checkPasswordRules(password, { context, secondFactor });
  return verdict.ok ? null : verdict.reason;
}
