/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The two safety nets (docs/SHIELD-DETECTION.md section 8): the list of hosts
// that may never be blocked, and the check that keeps the crawler's own
// browser away from the runner's network.

import { isIp, normalizeHost, splitHost } from "./domain.mjs";

/**
 * Build the "never block" check from the allowlist and the brand list.
 *
 * @param {{domains: string[], neverBlockSuffixes: string[]}} allowlist
 * @param {{brands: {domains: string[]}[]}} brands
 * @returns {((host: string) => string | null) & {allowlisted: (host: string) => boolean}} The reason a host may not be listed, or null.
 */
export function makeGuard(allowlist, brands) {
  const safe = new Set();
  for (const d of allowlist.domains) {
    const r = splitHost(d)?.registrable;
    if (r) {
      safe.add(r);
    }
  }
  for (const b of brands.brands) {
    for (const d of b.domains) {
      const r = splitHost(d)?.registrable;
      if (r) {
        safe.add(r);
      }
    }
  }
  const suffixes = allowlist.neverBlockSuffixes.map(s => s.toLowerCase());

  const guard = host => {
    const h = normalizeHost(host);
    if (!h) {
      return "not a usable host name";
    }
    if (isIp(h)) {
      return isPrivateAddress(h) ? "a private or local address" : null;
    }
    // .test and .example never resolve on the public internet; the tests use them.
    if (!h.includes(".") || /\.(local|localhost|internal|lan|home|corp|invalid)$/.test(h)) {
      return "a local or reserved name";
    }
    const s = splitHost(h);
    if (s.host == s.suffix) {
      // pages.dev or com.eg itself: one rule would name every site under it.
      return "a public or shared hosting suffix, which would name every site under it";
    }
    if (safe.has(s.registrable)) {
      return `${s.registrable} is on the allowlist or is a protected brand's own site`;
    }
    if (suffixes.some(x => h == x || h.endsWith(`.${x}`))) {
      return "a government, education or military suffix, which only a person may list";
    }
    return null;
  };
  /** Is the host on the allowlist, or a protected brand's own site? */
  guard.allowlisted = host => {
    const s = splitHost(host ?? "");
    return Boolean(s && !s.ip && safe.has(s.registrable));
  };
  return guard;
}

/** Private, loopback, link-local, shared, multicast and reserved addresses (v4 and v6). */
export function isPrivateAddress(address) {
  const a = String(address).toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = a.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) {
    return isPrivateAddress(mapped[1]);
  }
  if (a.includes(":")) {
    return (
      a == "::" ||
      a == "::1" ||
      /^f[cd][0-9a-f]{2}:/.test(a) ||
      /^fe[89ab][0-9a-f]:/.test(a) ||
      /^ff[0-9a-f]{2}:/.test(a) ||
      a.startsWith("2001:db8")
    );
  }
  const p = a.split(".").map(Number);
  if (p.length != 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [x, y] = p;
  return (
    x == 0 ||
    x == 10 ||
    x == 127 ||
    (x == 100 && y >= 64 && y <= 127) ||
    (x == 169 && y == 254) ||
    (x == 172 && y >= 16 && y <= 31) ||
    (x == 192 && y == 168) ||
    (x == 192 && y == 0) ||
    (x == 198 && (y == 18 || y == 19)) ||
    x >= 224
  );
}
