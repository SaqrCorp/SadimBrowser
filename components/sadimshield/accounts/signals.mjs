/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Account takeover signals as scores. This file never blocks anything: it
// says how unusual a sign-in or a change looks, why, and which responses
// fit, and the product decides what it does with that (asks for a second
// factor, tells the owner, holds a change, or only logs it).
//
// Signals (our own list, docs/ACCOUNTS.md section 4):
//   - a new device, worth more with a new country or a new network (ASN);
//   - many accounts tried from one address in a short window;
//   - the password chosen or used is in a breach;
//   - a password reset followed by a change to the second factor, the
//     recovery methods or the email.
//
// The product remembers what it has seen as tags (signalTag: an HMAC under
// its own secret), so neither a stored row nor a log line holds a country,
// network or device id. Runtime-neutral: WebCrypto only.
//
// Responses are a fixed vocabulary so a product can add one without this
// file changing shape: second_factor, notify ("Was this you?"),
// approve_on_known_device (a number-matching approval on a device already
// signed in), hold_change (a waiting period before a recovery or second
// factor change takes effect) and revoke_sessions (end the account's other
// sessions). A product uses those it has and ignores the rest.

const DAY_MS = 24 * 60 * 60 * 1000;

export const RESPONSES = Object.freeze({
  secondFactor: "second_factor",
  notify: "notify",
  approve: "approve_on_known_device",
  hold: "hold_change",
  revoke: "revoke_sessions",
});

export const TAKEOVER_POLICY = Object.freeze({
  weights: Object.freeze({
    new_device: 10,
    new_country_new_device: 40,
    new_network_new_device: 25,
    /** The device could not be told (a client without cookies): the place alone counts for less. */
    new_country: 15,
    new_network: 10,
    many_accounts: 30,
    very_many_accounts: 50,
    breached_password: 15,
    reset_then_change: 60,
  }),
  /** Accounts tried from one address in the product's window before it counts, and before it counts more. */
  manyAccounts: 5,
  veryManyAccounts: 20,
  /** How long after a reset a second-factor, recovery or email change counts as following it. */
  resetWindowMs: 7 * DAY_MS,
  /** Scores at or above these are "medium" and "high". */
  levels: Object.freeze({ medium: 30, high: 60 }),
});

/** The changes assessChange knows. */
export const CHANGES = Object.freeze(["second_factor", "recovery", "email", "password"]);

/** "known", "new", or "unknown" when there was nothing to compare (no tag): a sign-in from a client without cookies. */
export function seenState(knownTags, tag) {
  if (tag === null || tag === undefined || tag === "") return "unknown";
  for (const known of knownTags) if (known === tag) return "known";
  return "new";
}

/**
 * A tag for something the product remembers about sign-ins (a country, a network, a device id): HMAC-SHA256 under
 * the product's secret over "<kind>\n<value>", the first 16 bytes in hex. Comparable, not reversible without the
 * secret. Null for an empty value, which seenState reads as "unknown".
 */
export async function signalTag(secret, kind, value) {
  if (value === null || value === undefined || value === "") return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${kind}\n${value}`));
  return Array.from(new Uint8Array(mac).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

function levelOf(score, policy) {
  if (score >= policy.levels.high) return "high";
  if (score >= policy.levels.medium) return "medium";
  return "low";
}

function result(signals, policy, suggestions) {
  const score = Math.min(100, signals.reduce((sum, id) => sum + policy.weights[id], 0));
  const level = levelOf(score, policy);
  return { score, level, signals, suggest: suggestions[level] };
}

const SIGN_IN_SUGGEST = Object.freeze({
  low: Object.freeze([]),
  medium: Object.freeze([RESPONSES.secondFactor, RESPONSES.notify]),
  high: Object.freeze([RESPONSES.secondFactor, RESPONSES.approve, RESPONSES.notify]),
});

const CHANGE_SUGGEST = Object.freeze({
  low: Object.freeze([]),
  medium: Object.freeze([RESPONSES.notify]),
  high: Object.freeze([RESPONSES.hold, RESPONSES.notify, RESPONSES.revoke]),
});

/**
 * How unusual a sign-in looks, after the password (or other factor) was right.
 *
 *   device, country, network   seenState() of each against the account's recent sign-ins
 *   addressAccounts            accounts tried from this address in the product's window (an upper bound such as the
 *                              address's attempt count is fine)
 *   breached                   the password used is in a breach (checkBreached said "breached")
 *
 * Returns { score (0 to 100), level ("low", "medium", "high"), signals (ids), suggest (RESPONSES values) }.
 */
export function assessSignIn(input = {}, policy = TAKEOVER_POLICY) {
  const { device = "unknown", country = "unknown", network = "unknown", addressAccounts = 0, breached = false } = input;
  const signals = [];
  if (device === "new") {
    if (country === "new") signals.push("new_country_new_device");
    else if (network === "new") signals.push("new_network_new_device");
    else signals.push("new_device");
  } else if (device === "unknown") {
    if (country === "new") signals.push("new_country");
    else if (network === "new") signals.push("new_network");
  }
  if (addressAccounts >= policy.veryManyAccounts) signals.push("very_many_accounts");
  else if (addressAccounts >= policy.manyAccounts) signals.push("many_accounts");
  if (breached) signals.push("breached_password");
  return result(signals, policy, SIGN_IN_SUGGEST);
}

/**
 * How unusual a change to the account looks. `change` is one of CHANGES; `lastResetAt` is when the password was
 * last reset by email (null for never or forgotten), `now` the time of the change. A second-factor, recovery or
 * email change within `resetWindowMs` of a reset is the pattern of someone who took the inbox and now locks the
 * owner out; it scores high, and the suggested responses are a waiting period, a notice and ending other sessions.
 */
export function assessChange(input = {}, policy = TAKEOVER_POLICY) {
  const { change, lastResetAt = null, now = Date.now() } = input;
  const signals = [];
  if (change !== "password" && CHANGES.includes(change) && lastResetAt !== null && now - lastResetAt < policy.resetWindowMs) {
    signals.push("reset_then_change");
  }
  return result(signals, policy, CHANGE_SUGGEST);
}
