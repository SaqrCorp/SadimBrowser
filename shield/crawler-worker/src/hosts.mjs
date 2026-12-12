/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { isIp, normalizeHost } from "../../crawler/src/domain.mjs";

/**
 * A bare host, or null. Strict on purpose: lower-case letters, digits, dots
 * and hyphens (punycode for other scripts), at least one dot, not an address.
 * A path, a query, a port, a user name, a scheme or a space is refused, never
 * trimmed: what a caller did not send as a host is not guessed at.
 */
export function bareHost(input) {
  if (typeof input != "string" || input.length > 254) {
    return null;
  }
  const raw = input.toLowerCase().replace(/\.$/, "");
  if (/[^a-z0-9.-]/.test(raw)) {
    return null;
  }
  const host = normalizeHost(raw);
  return host && host == raw && !isIp(host) && host.includes(".") ? host : null;
}
