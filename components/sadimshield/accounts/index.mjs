/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's account protection: password rules, breached passwords,
// failed-attempt limits and takeover signals. Plain ES modules with
// WebCrypto and fetch only, no packages, so the folder runs unchanged on
// Cloudflare Workers, Node and Deno and can be copied into a product as is.
// Types are in index.d.mts. How to use it: docs/ACCOUNTS.md.

export { PASSWORD_RULES, checkPasswordRules, minimumLength, passwordLength } from "./password.mjs";
export { GENERATED_FLOOR, acceptGenerated, generatedRefusal } from "./generated.mjs";
export { PWNED_RANGE_URL, PWNED_TIMEOUT_MS, checkBreached, rangeCount, sha1Hex } from "./breach.mjs";
export {
  ACCOUNT_BACKOFF,
  ATTEMPT_LIMITS,
  DAY_MS,
  accountCounterKey,
  accountGate,
  addressBucket,
  backoffMs,
  chargeAccount,
  chargeCounters,
  failureCounters,
  memoryStore,
  network48,
} from "./attempts.mjs";
export { CHANGES, RESPONSES, TAKEOVER_POLICY, assessChange, assessSignIn, seenState, signalTag } from "./signals.mjs";

/** Bumped with every change a product copying this folder must read about (CHANGELOG in docs/ACCOUNTS.md). */
export const ACCOUNTS_VERSION = 1;
