/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The two safety nets (SaqrCorp/SShield-Extended's docs/DETECTION.md section 8): the list of hosts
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

/**
 * An IPv6 address as its eight 16-bit groups, or null when it does not parse.
 * A dotted IPv4 tail ("::ffff:10.0.0.1") counts as the last two groups.
 */
function ipv6Groups(address) {
  let a = address;
  const v4 = /(?:^|:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(a);
  if (v4) {
    const p = v4[1].split(".").map(Number);
    if (p.some(n => n > 255)) {
      return null;
    }
    a = `${a.slice(0, a.length - v4[1].length)}${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const halves = a.split("::");
  if (halves.length > 2) {
    return null;
  }
  const part = s => (s ? s.split(":") : []);
  const head = part(halves[0]);
  const tail = halves.length == 2 ? part(halves[1]) : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length == 1 ? fill != 0 : fill < 1) {
    return null;
  }
  const groups = [...head, ...Array(halves.length == 2 ? fill : 0).fill("0"), ...tail];
  return groups.every(g => /^[0-9a-f]{1,4}$/.test(g)) ? groups.map(g => Number.parseInt(g, 16)) : null;
}

/**
 * Private, loopback, link-local, shared, multicast and reserved addresses (v4 and v6).
 * IPv6 is read group by group, so an IPv4 address inside one counts as that
 * address in any spelling: "::ffff:7f00:1" (how a browser writes
 * [::ffff:127.0.0.1]), NAT64 (64:ff9b::/96) and 6to4 (2002::/16).
 */
export function isPrivateAddress(address) {
  const a = String(address).toLowerCase().replace(/^\[|\]$/g, "");
  if (a.includes(":")) {
    const w = ipv6Groups(a);
    if (!w) {
      return true;
    }
    const v4 = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
    const zeros = n => w.slice(0, n).every(g => g == 0);
    if (zeros(5) && w[5] == 0xffff) {
      return isPrivateAddress(v4(w[6], w[7]));
    }
    if (w[0] == 0x64 && w[1] == 0xff9b && w.slice(2, 6).every(g => g == 0)) {
      return isPrivateAddress(v4(w[6], w[7]));
    }
    if (w[0] == 0x2002) {
      return isPrivateAddress(v4(w[1], w[2]));
    }
    return (
      // ::, ::1 and the deprecated IPv4-compatible ::a.b.c.d
      zeros(6) ||
      // 64:ff9b:1::/48, NAT64 for local use
      (w[0] == 0x64 && w[1] == 0xff9b && w[2] == 1) ||
      // 100::/64, discard only
      (w[0] == 0x100 && w.slice(1, 4).every(g => g == 0)) ||
      // 2001::/32 Teredo, whose client address is hidden, 2001:2::/48
      // benchmarking, 2001:20::/28 ORCHIDv2, and 2001:db8::/32
      (w[0] == 0x2001 && (w[1] == 0 || w[1] == 0x2 || (w[1] & 0xfff0) == 0x20 || w[1] == 0xdb8)) ||
      // 3fff::/20, documentation
      (w[0] == 0x3fff && w[1] < 0x1000) ||
      // fc00::/7 unique local, fe80::/10 link-local, fec0::/10 site-local, ff00::/8 multicast
      (w[0] & 0xfe00) == 0xfc00 ||
      (w[0] & 0xffc0) == 0xfe80 ||
      (w[0] & 0xffc0) == 0xfec0 ||
      (w[0] & 0xff00) == 0xff00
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
    x >= 224 ||
    // Addresses that answer nothing on the public internet: the three
    // documentation ranges, and the 6to4 relay anycast prefix.
    (x == 198 && y == 51 && p[2] == 100) ||
    (x == 203 && y == 0 && p[2] == 113) ||
    (x == 192 && y == 88 && p[2] == 99)
  );
}
