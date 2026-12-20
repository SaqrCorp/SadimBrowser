/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Password rules from NIST SP 800-63B-4 (section 3.1.1.2) and OWASP ASVS 5.0
// (6.2.1 to 6.2.12): a length and a blocklist, nothing else. No mix of letter
// kinds, no forced changes, every character allowed (spaces and emoji
// included), each Unicode code point counted as one character.
//
// Lengths: at least 15 for a password used alone, at least 8 for one used
// with a second factor. A product may ask for more, never for less. The
// longest password must be at least 64 characters (NIST); 128 unless the
// product sets its own.
//
// The blocklist has two parts. Breached passwords are breach.mjs (Pwned
// Passwords). This file refuses the values a guesser tries first that no
// breach corpus holds: one character or a short group repeated, a straight
// run ("abcdefghijklmnop", "987654321098765"), and passwords made of the
// product's own words (its name, the email, the user's name) with little
// else. Runtime-neutral: no Node or Workers API.

export const PASSWORD_RULES = Object.freeze({
  minAlone: 15,
  minWithSecondFactor: 8,
  max: 128,
});

/** Code points, as NIST counts them: a grinning face (U+1F600) is one character, not two. */
export function passwordLength(password) {
  let n = 0;
  for (const _ of password) n++;
  return n;
}

/** The shortest password the account may choose: 8 with a second factor, else 15, or the product's own higher floor. */
export function minimumLength({ secondFactor = false, min } = {}) {
  const floor = secondFactor ? PASSWORD_RULES.minWithSecondFactor : PASSWORD_RULES.minAlone;
  return Math.max(floor, Number.isInteger(min) ? min : 0);
}

const REPEAT_UNIT_MAX = 4;

/** One character or a group of up to four repeated over the whole password ("aaaa...", "abcabc...", "1212..."). */
function repeated(points) {
  for (let unit = 1; unit <= REPEAT_UNIT_MAX && unit * 2 <= points.length; unit++) {
    if (points.every((p, i) => p === points[i % unit])) return true;
  }
  return false;
}

/** Digits wrap, so "7890123..." is a run as much as "0123456...". */
function step(a, b) {
  const digit = (p) => p >= 48 && p <= 57;
  if (digit(a) && digit(b)) return (((b - a) % 10) + 10) % 10 === 1 ? 1 : (((a - b) % 10) + 10) % 10 === 1 ? -1 : 0;
  return b - a === 1 ? 1 : a - b === 1 ? -1 : 0;
}

/** Every character one above (or every one below) the one before it. */
function straightRun(points) {
  if (points.length < 3) return false;
  const first = step(points[0], points[1]);
  if (first === 0) return false;
  for (let i = 2; i < points.length; i++) if (step(points[i - 1], points[i]) !== first) return false;
  return true;
}

/**
 * The words a product passes in `context` (its name, the account's email and the part before the @, the user's
 * name), each of three characters or more, taken out of the password; what is left must be at least half the
 * minimum. "karim@example.com!" and "waslwaslwaslwasl" are refused; "my wasl notes are private" is not.
 */
function mostlyContext(lower, context, min) {
  const words = context
    .filter((w) => typeof w === "string")
    .map((w) => w.toLowerCase().trim())
    .filter((w) => passwordLength(w) >= 3)
    .sort((a, b) => b.length - a.length);
  if (words.length === 0) return false;
  let rest = lower;
  for (const word of words) rest = rest.split(word).join("");
  return rest !== lower && passwordLength(rest.trim()) < Math.ceil(min / 2);
}

/**
 * Checks a password someone is choosing (sign-up, change, reset). Never call it on a sign-in: a password chosen
 * under older rules must keep working.
 *
 *   options.secondFactor  the account has a second factor (8 instead of 15)
 *   options.min           a product's higher floor
 *   options.max           a product's own ceiling (never below 64)
 *   options.context       the product's name, the email, the user's name
 *
 * Returns { ok: true } or { ok: false, reason, min?, max? }, reason one of "too_short", "too_long",
 * "predictable" (repeated or a straight run) and "context" (mostly the product's own words).
 */
export function checkPasswordRules(password, options = {}) {
  if (typeof password !== "string") return { ok: false, reason: "too_short", min: minimumLength(options) };
  const min = minimumLength(options);
  const max = Math.max(64, Number.isInteger(options.max) ? options.max : PASSWORD_RULES.max);
  const length = passwordLength(password);
  if (length < min) return { ok: false, reason: "too_short", min };
  if (length > max) return { ok: false, reason: "too_long", max };
  const lower = password.toLowerCase();
  const points = Array.from(lower, (c) => c.codePointAt(0));
  if (repeated(points) || straightRun(points)) return { ok: false, reason: "predictable" };
  if (mostlyContext(lower, options.context ?? [], min)) return { ok: false, reason: "context" };
  return { ok: true };
}
