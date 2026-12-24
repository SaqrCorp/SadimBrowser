/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Discovery from the lists SShield already ships (SaqrCorp/SShield-Extended's docs/DETECTION.md
// section 6.1): which hosts are new since the last run. The crawler treats a
// feed entry as a lead to render and score, never as a verdict.

import { createHash } from "node:crypto";
import { BOT_USER_AGENT } from "./config.mjs";
import { hostOf, normalizeHost } from "./domain.mjs";

// Sources whose terms keep Sadim from using them (docs/SHIELD.md section 4.3).
export const REFUSED_HOSTS = Object.freeze(["abuse.ch", "openphish.com"]);

/** The refused host a URL is on (itself or a sub-domain), or null. */
export function refusedHost(url) {
  const host = hostOf(url);
  return host ? (REFUSED_HOSTS.find(h => host == h || host.endsWith(`.${h}`)) ?? null) : null;
}

export async function fetchText(url, { timeoutMs = 60_000 } = {}) {
  const refused = refusedHost(url);
  if (refused) {
    throw new Error(`${url}: ${refused} is not a source SShield may use`);
  }
  const res = await fetch(url, {
    headers: { "user-agent": BOT_USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(`${url}: HTTP ${res.status}`);
  }
  return res.text();
}

/**
 * One feed's text as hosts. A "hosts" feed has a name (or a hosts-file line)
 * per line; a "urls" feed has an address per line.
 *
 * @returns {{host: string, url: string}[]}
 */
export function parseFeed(text, format) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[#!;]/.test(line)) {
      continue;
    }
    if (format == "urls") {
      const host = /^https?:\/\//i.test(line) ? hostOf(line) : null;
      if (host) {
        out.push({ host, url: line });
      }
      continue;
    }
    const host = normalizeHost(line.split(/\s+/).pop().replace(/^\*\./, ""));
    if (host) {
      out.push({ host, url: `https://${host}/` });
    }
  }
  return out;
}

/** A short, stable key for a host, so the state file stays small. */
export function seenKey(host) {
  return createHash("sha256").update(host).digest("hex").slice(0, 16);
}

/**
 * The entries not seen before. The first time a feed is read (no `seen` set),
 * everything becomes the baseline and only a small sample is returned, to
 * cross-check the feed against what the crawler sees.
 *
 * @param {{host: string, url: string}[]} entries
 * @param {Set<string> | undefined} seen Keys from seenKey.
 * @returns {{fresh: {host: string, url: string}[], seen: Set<string>}}
 */
export function newEntries(entries, seen, { sample = 10, seed = 0 } = {}) {
  const next = new Set(seen ?? []);
  const fresh = [];
  const unique = new Map(entries.map(e => [e.host, e]));
  for (const e of unique.values()) {
    const key = seenKey(e.host);
    if (!next.has(key)) {
      next.add(key);
      fresh.push(e);
    }
  }
  if (seen) {
    return { fresh, seen: next };
  }
  // A deterministic sample: sort by a seeded hash, take the first few.
  const ranked = fresh
    .map(e => [createHash("sha256").update(`${seed}:${e.host}`).digest("hex"), e])
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, sample)
    .map(([, e]) => e);
  return { fresh: ranked, seen: next };
}
