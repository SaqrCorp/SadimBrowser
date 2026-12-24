/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Which hosts the Worker may open at all (SaqrCorp/SShield-Extended's docs/DETECTION.md sections 4 and
// 8.1). The command line resolves every request host and refuses a private
// answer (crawler/src/browser.mjs, makeNetworkPolicy). A Worker has no
// resolver of its own, so this asks Cloudflare's DNS-over-HTTPS service the
// same two questions a browser would ask (A and AAAA) and applies the same
// rule to the answers.
//
// The rule is the answer, never the name. A wildcard-DNS service hands out a
// public-looking name that answers with a private address (127.0.0.1.nip.io,
// localtest.me, 10.0.0.1.sslip.io), so a list of their names would only chase
// the next one. A name that answers with any private address, or that cannot
// be resolved at all, is not public: nothing is fetched for it and no browser
// is sent to it.

import { isPrivateAddress } from "../../crawler/src/guard.mjs";

// The Worker has no dns module, so the resolver is a request like any other.
const RESOLVER = "https://cloudflare-dns.com/dns-query";
const TIMEOUT_MS = 3_000;
// What a browser would connect to, and so what decides whether the name is public.
const TYPES = [
  ["A", 1],
  ["AAAA", 28],
];

/**
 * Every address a name answers with, or null when the resolver could not say.
 *
 * @param {string} host
 * @param {Function} [fetchImpl]
 * @returns {Promise<string[] | null>}
 */
export async function resolveHost(host, fetchImpl = fetch) {
  const addresses = [];
  for (const [type, code] of TYPES) {
    let answer;
    try {
      const res = await fetchImpl(`${RESOLVER}?name=${encodeURIComponent(host)}&type=${type}`, {
        headers: { accept: "application/dns-json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        return null;
      }
      answer = await res.json();
    } catch {
      return null;
    }
    // Status 0 is NOERROR. NXDOMAIN, SERVFAIL or a refused query is not an
    // answer anything may be opened on.
    if (answer?.Status !== 0) {
      return null;
    }
    for (const record of answer.Answer ?? []) {
      if (record?.type == code && typeof record.data == "string") {
        addresses.push(record.data);
      }
    }
  }
  return addresses;
}

/**
 * What may be done with a host: "public" (fetch it, visit it), "private" (a
 * private or local address answered: never), or "unknown" (no answer: not
 * now, and a later run may ask again). A verdict is kept for the run, so a
 * host costs one resolution however often it is asked about.
 *
 * @param {(host: string) => Promise<string[] | null>} [resolve]
 * @returns {(host: string) => Promise<"public" | "private" | "unknown">}
 */
export function makeHostPolicy(resolve = host => resolveHost(host)) {
  const verdicts = new Map();
  return host => {
    if (!host) {
      return Promise.resolve("private");
    }
    if (!verdicts.has(host)) {
      verdicts.set(
        host,
        (async () => {
          if (/^[\d.]+$/.test(host) || host.includes(":")) {
            return isPrivateAddress(host) ? "private" : "public";
          }
          if (/\.(local|localhost|internal|lan|home|corp|invalid)$/.test(host) || !host.includes(".")) {
            return "private";
          }
          const addresses = await resolve(host);
          if (!addresses || !addresses.length) {
            return "unknown";
          }
          return addresses.every(a => !isPrivateAddress(a)) ? "public" : "private";
        })()
      );
    }
    return verdicts.get(host);
  };
}
