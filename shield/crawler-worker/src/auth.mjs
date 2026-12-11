/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The bearer token of the endpoints the daily GitHub jobs use. Compared in
// constant time (both sides hashed first, so the length does not leak), and
// refused when no token is set: an unconfigured Worker answers 401, never 200.

async function digest(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export async function authorized(request, token) {
  if (typeof token != "string" || token.length < 24) {
    return false;
  }
  const header = request.headers.get("authorization") ?? "";
  const given = /^Bearer (\S+)$/.exec(header)?.[1];
  if (!given) {
    return false;
  }
  const [a, b] = await Promise.all([digest(given), digest(token)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff == 0;
}
