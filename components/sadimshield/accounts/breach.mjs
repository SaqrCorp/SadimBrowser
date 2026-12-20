/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Breached passwords through Have I Been Pwned's Pwned Passwords range API
// (https://haveibeenpwned.com/API/v3#PwnedPasswords; no key, no rate limit,
// no licensing or attribution requirement). ASVS 5.0 6.2.12; NIST SP
// 800-63B-4 asks for new passwords to be checked against breach corpuses.
//
// k-anonymity: the password's SHA-1 is made here and only its first five hex
// characters leave the server. The API answers every suffix it holds for
// that prefix; the match is made here. With `Add-Padding: true` the answer
// is padded to 800 to 1,000 lines with made-up suffixes counted 0, so its
// size does not tell an observer of the connection which prefix was asked.
//
// Fails open: when the API is slow, down or answers something odd, the
// result is "unchecked" with a reason, the reason is logged (never the
// password or any of its hash), and the caller lets the password through.
// An outage there must never stop people signing up here.
//
// WebCrypto and fetch only, so it runs on Workers, Node 18+ and Deno.

export const PWNED_RANGE_URL = "https://api.pwnedpasswords.com/range/";
/** Long enough for the API from anywhere (it answers from Cloudflare's cache); short enough for a sign-up form. */
export const PWNED_TIMEOUT_MS = 2500;
/** A padded answer is about 40 KB; anything far past that is not the API. */
const MAX_ANSWER_BYTES = 1024 * 1024;
const LINE = /^([0-9A-F]{35}):(\d+)$/;

/** Upper-case hex SHA-1 of the UTF-8 text, as the API writes it. */
export async function sha1Hex(text) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * The count the answer gives `suffix` (35 hex characters), 0 when absent or padding, or null when no line of
 * the answer has the API's shape.
 */
export function rangeCount(answer, suffix) {
  let lines = 0;
  let count = 0;
  for (const raw of answer.split("\n")) {
    const match = LINE.exec(raw.trim());
    if (!match) continue;
    lines++;
    if (match[1] === suffix) count = Number(match[2]);
  }
  return lines === 0 ? null : count;
}

function defaultUnchecked(reason) {
  console.warn(JSON.stringify({ level: "warn", event: "sshield_breach_unchecked", detail: reason }));
}

/**
 * Asks Pwned Passwords whether the password is in a breach.
 *
 *   options.fetch        the fetch to use (default globalThis.fetch); tests and proxies pass their own
 *   options.timeoutMs    PWNED_TIMEOUT_MS by default
 *   options.userAgent    sent as User-Agent, which the API asks for
 *   options.onUnchecked  called with the reason when the check could not be made; logs a JSON line by default
 *
 * Returns { status: "breached", count }, { status: "clean" }, or { status: "unchecked", reason } with reason
 * "timeout", "network", "http_<status>", "too_large" or "bad_answer". Never throws for the API's sake.
 */
export async function checkBreached(password, options = {}) {
  const get = options.fetch ?? globalThis.fetch.bind(globalThis);
  const onUnchecked = options.onUnchecked ?? defaultUnchecked;
  const unchecked = (reason) => {
    try {
      onUnchecked(reason);
    } catch {
      // A logger that throws must not turn an outage into a refused password.
    }
    return { status: "unchecked", reason };
  };
  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  let response;
  try {
    response = await get(PWNED_RANGE_URL + prefix, {
      headers: { "Add-Padding": "true", "User-Agent": options.userAgent ?? "SShield-accounts" },
      signal: AbortSignal.timeout(options.timeoutMs ?? PWNED_TIMEOUT_MS),
    });
  } catch (e) {
    return unchecked(e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : "network");
  }
  if (!response.ok) return unchecked(`http_${response.status}`);
  let answer;
  try {
    answer = await response.text();
  } catch (e) {
    return unchecked(e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : "network");
  }
  if (answer.length > MAX_ANSWER_BYTES) return unchecked("too_large");
  const count = rangeCount(answer, suffix);
  if (count === null) return unchecked("bad_answer");
  return count > 0 ? { status: "breached", count } : { status: "clean" };
}
