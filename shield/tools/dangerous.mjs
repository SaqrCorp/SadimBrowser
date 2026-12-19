#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Clean SShield's dangerous sources into the lists Sadim compiles
// (docs/SHIELD.md section 12). Node only; no packages. tools/build.mjs
// calls cleanDangerous for every source of category "dangerous"; run alone,
// it prints what it would keep and drop:
//
//   node tools/dangerous.mjs <hosts.txt> [<links.txt>] [--allowlist allowlist.txt]
//
// A cleaned list has one entry a line, as engine/src/danger.rs reads it: a host (that host and every host under it), or "="
// and 16 hex digits, the first 8 bytes of SHA-256 of one link's key
// (linkKey). Links travel as hashes: the browser hashes the page it opens
// and compares, so the list never carries the addresses themselves and is
// about a third of their size. The browser hashes every URL expression of
// the page (urlExpressions: host suffixes by path prefixes, as Safe
// Browsing's URL hashing document sets out), so a listed link also names the
// same page under another query, and a listed directory what is under it.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MAX_EXPRESSIONS, findHost, linkKey, parents, parseDangerLists, parseUrl, urlExpressions } from "../lib/danger.mjs";

// The address logic lives in lib/danger.mjs, shared with edge/danger.mjs.
export { MAX_EXPRESSIONS, linkKey, parents, urlExpressions };

/** Why a host line was left out. */
export const HOST_DROPS = Object.freeze(["invalid", "ip", "topDomain", "allowlisted", "duplicate", "coveredByParent"]);
/** Why a link line was left out. */
export const LINK_DROPS = Object.freeze(["invalid", "coveredByHost", "allowlistedRoot", "duplicate"]);

/**
 * allowlist.txt: `whole` hosts are never blocked whole, nor anything
 * under them, nor their parents; `shared` hosts and their parents are never
 * blocked whole, but their users' subdomains may be. `above` holds the
 * parents of both.
 */
export function parseAllowlist(text) {
  const whole = new Set();
  const shared = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const host = cleanHost(line.replace(/^\./, ""));
    if (!host) {
      throw new Error(`allowlist: bad line ${raw}`);
    }
    (line.startsWith(".") ? shared : whole).add(host);
  }
  // Every parent of a kept host: blocking one would block the kept host.
  const above = new Set();
  for (const host of [...whole, ...shared]) {
    for (const parent of parents(host)) {
      above.add(parent);
    }
  }
  return { whole, shared, above };
}

/**
 * A host as a list line names it: lower case, punycode, no trailing dot,
 * letters, digits, "-", "_" and "." only (danger.rs clean_host), or null.
 * A hosts-file line ("0.0.0.0 host") gives its host.
 */
export function cleanHost(line) {
  let host = line.trim().toLowerCase();
  const hostsFile = /^(?:0\.0\.0\.0|127\.0\.0\.1)\s+(\S+)$/.exec(host);
  if (hostsFile) {
    host = hostsFile[1];
  }
  host = host.replace(/\.$/, "");
  if (!host || host.startsWith(".") || host.includes("..") || /[\s/:@?#\\]/.test(host)) {
    return null;
  }
  if (!/^[a-z0-9._-]+$/.test(host)) {
    try {
      host = new URL(`http://${host}/`).hostname;
    } catch {
      return null;
    }
    if (!/^[a-z0-9._-]+$/.test(host)) {
      return null;
    }
  }
  return host;
}

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** Is the host an address rather than a name? Lists drop those: IPs move. */
export function isIp(host) {
  return IPV4.test(host) || host.includes(":") || host.startsWith("[");
}

/** Does the allowlist keep this host from being blocked whole? */
export function allowlisted(host, allow) {
  if (allow.whole.has(host) || allow.shared.has(host)) {
    return true;
  }
  for (const parent of parents(host)) {
    if (allow.whole.has(parent)) {
      return true;
    }
  }
  // A parent of an allowlisted host would block it too.
  return allow.above.has(host);
}

/** The line a list writes for a link key: "=" and 16 hex digits. */
export function linkHash(key) {
  return `=${createHash("sha256").update(key).digest("hex").slice(0, 16)}`;
}

/**
 * A source line as the browser would write the address: the WHATWG parser
 * puts the host in punycode, drops a default port and escapes the path as
 * Gecko does. null when it is not an http or https link.
 */
export function normalLink(line) {
  let url;
  try {
    url = new URL(line.trim());
  } catch {
    return null;
  }
  if (url.protocol != "http:" && url.protocol != "https:") {
    return null;
  }
  return { href: url.href, host: url.hostname.replace(/\.$/, "") };
}

/**
 * The lookup in the browser, in JavaScript, so the tests can run it: danger.rs
 * DangerSet over lib/danger.mjs's parsed lists, with Node's synchronous hash.
 */
export class DangerSet {
  #parsed;

  /** @param {Iterable<{id: string, text: string}>} lists */
  constructor(lists) {
    this.#parsed = parseDangerLists(lists);
  }

  /** The list and entry a page load matches: its host and each parent, then its URL expressions. */
  find(host, url) {
    const named = findHost(this.#parsed, host);
    if (named) {
      return named;
    }
    for (const key of urlExpressions(url)) {
      const index = this.#parsed.links.get(linkHash(key).slice(1));
      if (index !== undefined) {
        return { list: this.#parsed.ids[index], entry: "link" };
      }
    }
    return null;
  }
}

function counts(reasons) {
  return Object.fromEntries(reasons.map(r => [r, 0]));
}

function sourceLines(text) {
  return text.split(/\r?\n/).filter(l => l.trim() && !/^\s*[#!]/.test(l));
}

/**
 * Clean host lines. Returns the kept hosts in order and the count of each
 * drop reason. `listed` is the set every kept host is added to, so a later
 * list sees the earlier lists' hosts as duplicates.
 */
export function cleanHosts(text, allow, listed = new Set()) {
  const dropped = counts(HOST_DROPS);
  const fresh = [];
  for (const line of sourceLines(text)) {
    const host = cleanHost(line);
    if (!host) {
      dropped.invalid++;
    } else if (isIp(host)) {
      dropped.ip++;
    } else if (!host.includes(".")) {
      dropped.topDomain++;
    } else if (allowlisted(host, allow)) {
      dropped.allowlisted++;
    } else if (listed.has(host)) {
      dropped.duplicate++;
    } else {
      listed.add(host);
      fresh.push(host);
    }
  }
  // A host under another listed host adds nothing: the parent covers it.
  const kept = [];
  for (const host of fresh) {
    if ([...parents(host)].some(p => listed.has(p))) {
      listed.delete(host);
      dropped.coveredByParent++;
    } else {
      kept.push(host);
    }
  }
  return { entries: kept, dropped };
}

/**
 * Would listing this link name more than one page of its host? The browser
 * matches a listed directory for everything under it, so the root of a host
 * and a top-level directory (a.b/view/) do, a page or a deeper directory does
 * not. A link with a query names one page.
 */
export function isBroadLink(href) {
  const page = parseUrl(href);
  if (!page || page.query !== null) {
    return false;
  }
  return page.path == "/" || (page.path.endsWith("/") && page.path.split("/").length <= 3);
}

/**
 * Clean link lines against the listed hosts: a link on a listed host (or
 * under one) is already covered, and on an allowlisted host the root or a
 * top-level directory is not kept, since the browser would match everything
 * under it (reason allowlistedRoot). Returns "=" hash lines.
 */
export function cleanLinks(text, allow, listed = new Set(), seen = new Set()) {
  const dropped = counts(LINK_DROPS);
  const entries = [];
  for (const line of sourceLines(text)) {
    const link = normalLink(line);
    const key = link && linkKey(link.href);
    if (!key) {
      dropped.invalid++;
      continue;
    }
    if (listed.has(link.host) || [...parents(link.host)].some(p => listed.has(p))) {
      dropped.coveredByHost++;
      continue;
    }
    if (allowlisted(link.host, allow) && isBroadLink(link.href)) {
      dropped.allowlistedRoot++;
      continue;
    }
    const hash = linkHash(key);
    if (seen.has(hash)) {
      dropped.duplicate++;
      continue;
    }
    seen.add(hash);
    entries.push(hash);
  }
  return { entries, dropped };
}

/** The header every cleaned list starts with: where it came from, its notice. */
export function listHeader(source, stats) {
  const lines = [
    `Sadim SShield dangerous list ${source.id}: ${source.title}`,
    `Source: ${source.source}`,
    `Licence: ${source.licence} (${source.licenceUrl})`,
    ...(source.notice ?? "").split("\n").filter(Boolean),
    `Kept ${stats.kept}; dropped ${Object.entries(stats.dropped)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ")}`,
  ];
  return lines.map(l => `# ${l}`.trimEnd()).join("\n");
}

/**
 * Clean every dangerous source of a bundle. Host sources go first, so link
 * sources are checked against every listed host.
 *
 * @param {object[]} sources sources.json entries with category "dangerous".
 * @param {Map<string, string>} texts id to downloaded text.
 * @param {{whole: Set, shared: Set, above: Set}} allow
 * @returns {Map<string, {text: string, kept: number, dropped: object}>}
 */
export function cleanDangerous(sources, texts, allow) {
  const out = new Map();
  const listed = new Set();
  const seen = new Set();
  const ordered = [...sources].sort((a, b) => (a.entries == "links") - (b.entries == "links"));
  for (const source of ordered) {
    if (source.entries != "hosts" && source.entries != "links") {
      throw new Error(`${source.id}: entries must be "hosts" or "links"`);
    }
    const text = texts.get(source.id);
    if (text === undefined) {
      throw new Error(`list ${source.id} was not downloaded`);
    }
    const { entries, dropped } =
      source.entries == "hosts" ? cleanHosts(text, allow, listed) : cleanLinks(text, allow, listed, seen);
    const stats = { kept: entries.length, dropped };
    out.set(source.id, { text: `${listHeader(source, stats)}\n${entries.join("\n")}\n`, ...stats });
  }
  return out;
}

function main(argv) {
  let allowFile = "allowlist.txt";
  const files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] == "--allowlist") {
      allowFile = argv[++i];
    } else {
      files.push(argv[i]);
    }
  }
  if (!files.length || files.length > 2) {
    throw new Error("dangerous.mjs <hosts.txt> [<links.txt>] [--allowlist allowlist.txt]");
  }
  const allow = parseAllowlist(readFileSync(allowFile, "utf8"));
  const sources = files.map((file, i) => ({
    id: i ? "links" : "hosts",
    title: file,
    entries: i ? "links" : "hosts",
    source: file,
    licence: "",
    licenceUrl: "",
  }));
  const texts = new Map(sources.map((s, i) => [s.id, readFileSync(files[i], "utf8")]));
  for (const [id, list] of cleanDangerous(sources, texts, allow)) {
    console.log(`${id}: kept ${list.kept}, ${Buffer.byteLength(list.text)} bytes; dropped ${JSON.stringify(list.dropped)}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
