#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Clean SShield's dangerous sources into the lists Sadim compiles
// (docs/SHIELD.md section 12). Node only; no packages. shield/tools/build.mjs
// calls cleanDangerous for every source of category "dangerous"; run alone,
// it prints what it would keep and drop:
//
//   node shield/tools/dangerous.mjs <hosts.txt> [<links.txt>] [--allowlist shield/allowlist.txt]
//
// A cleaned list has one entry a line, as components/sadimshield/rust/core/
// src/danger.rs reads it: a host (that host and every host under it), or "="
// and 16 hex digits, the first 8 bytes of SHA-256 of one link's key
// (linkKey). Links travel as hashes: the browser hashes the page it opens
// and compares, so the list never carries the addresses themselves and is
// about a third of their size. The browser hashes every URL expression of
// the page (urlExpressions: host suffixes by path prefixes, as Safe
// Browsing's URL hashing document sets out), so a listed link also names the
// same page under another query, and a listed directory what is under it.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** Why a host line was left out. */
export const HOST_DROPS = Object.freeze(["invalid", "ip", "topDomain", "allowlisted", "duplicate", "coveredByParent"]);
/** Why a link line was left out. */
export const LINK_DROPS = Object.freeze(["invalid", "coveredByHost", "allowlistedRoot", "duplicate"]);

/**
 * shield/allowlist.txt: `whole` hosts are never blocked whole, nor anything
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

/** Each parent of a host, nearest first, down to its last label. */
export function* parents(host) {
  let at = host.indexOf(".");
  while (at != -1) {
    yield host.slice(at + 1);
    at = host.indexOf(".", at + 1);
  }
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

/** The most expressions one address makes: five hosts by six paths. */
export const MAX_EXPRESSIONS = 30;
const MAX_HOST_SUFFIXES = 4;
const MAX_PATH_PREFIXES = 4;

const lowerAscii = text => text.replace(/[A-Z]/g, c => c.toLowerCase());

/** The host of an authority: lower case, no user, port or stray dots; "[v6]" as written. */
function authorityHost(authority) {
  const bare = authority.slice(authority.lastIndexOf("@") + 1);
  if (bare.startsWith("[")) {
    const end = bare.indexOf("]");
    return end == -1 ? null : lowerAscii(bare.slice(0, end + 1));
  }
  const host = lowerAscii(bare.split(":")[0]).replace(/\.{2,}/g, ".").replace(/^\.|\.$/g, "");
  return host || null;
}

/** An address cut into host, path (runs of "/" made one) and query, or null for anything but http and https. */
function parseUrl(url) {
  const text = url.replace(/[\t\r\n]/g, "");
  const at = text.indexOf("://");
  if (at == -1) {
    return null;
  }
  const scheme = lowerAscii(text.slice(0, at));
  if (scheme != "http" && scheme != "https") {
    return null;
  }
  const rest = text.slice(at + 3).split("#")[0];
  let split = rest.search(/[/?]/);
  if (split == -1) {
    split = rest.length;
  }
  const host = authorityHost(rest.slice(0, split));
  if (!host) {
    return null;
  }
  const tail = rest.slice(split);
  const q = tail.indexOf("?");
  const path = (q == -1 ? tail : tail.slice(0, q)).replace(/\/{2,}/g, "/") || "/";
  return { host, path, query: q == -1 ? null : tail.slice(q + 1) };
}

function expression(host, path, query) {
  return host + (path != "/" || query !== null ? path : "") + (query !== null ? `?${query}` : "");
}

function isAddress(host) {
  return host.startsWith("[") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
}

/** The exact host, then up to four suffixes of it from its last five labels, never one label alone. */
function hostStrings(host) {
  const out = [host];
  if (isAddress(host)) {
    return out;
  }
  const labels = host.split(".");
  const first = Math.max(0, labels.length - (MAX_HOST_SUFFIXES + 1));
  for (let i = Math.max(first, 1); i < labels.length - 1; i++) {
    out.push(labels.slice(i).join("."));
  }
  return out;
}

/** The exact path with its query, the exact path alone, then the paths from the root down to a "/". */
function pathStrings(path, query) {
  const out = [];
  if (query !== null) {
    out.push([path, query]);
  }
  out.push([path, null]);
  let taken = 0;
  for (let i = path.indexOf("/"); i != -1 && taken < MAX_PATH_PREFIXES; i = path.indexOf("/", i + 1)) {
    taken++;
    const prefix = path.slice(0, i + 1);
    if (prefix != path) {
      out.push([prefix, null]);
    }
  }
  return out;
}

/**
 * The expressions Safe Browsing's URL hashing document sets out for an
 * address (developers.google.com/safe-browsing/v4/urls-hashing), in its
 * order: each host string, the exact host first, with each path string, the
 * exact path and query first; at most MAX_EXPRESSIONS. A bare "/" path with
 * no query is dropped, so the root of a.b is "a.b". Scheme, user, port and
 * fragment are left out. Empty for anything but http and https. This is
 * danger.rs url_expressions; tests/shield/vectors/url-expressions.json holds
 * the cases both suites run. Not done: the repeated percent-unescape.
 */
export function urlExpressions(url) {
  const page = parseUrl(url);
  if (!page) {
    return [];
  }
  const paths = pathStrings(page.path, page.query);
  return hostStrings(page.host).flatMap(host => paths.map(([path, query]) => expression(host, path, query)));
}

/**
 * A link's key, as danger.rs link_key makes it from the address the browser
 * opens: its first expression, the exact host with the path and query. null
 * for anything but http and https.
 */
export function linkKey(url) {
  const page = parseUrl(url);
  return page ? expression(page.host, page.path, page.query) : null;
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
 * DangerSet. A host line names the host and every host under it; a "=" line
 * names a URL expression of the page. The first list to name an entry gets
 * the credit.
 */
export class DangerSet {
  #ids = [];
  #hosts = new Map();
  #links = new Map();

  /** @param {Iterable<{id: string, text: string}>} lists */
  constructor(lists) {
    for (const { id, text } of lists) {
      const index = this.#ids.push(id) - 1;
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#") || line.startsWith("!")) {
          continue;
        }
        if (line.startsWith("=")) {
          if (/^[0-9a-fA-F]{16}$/.test(line.slice(1))) {
            const hash = line.slice(1).toLowerCase();
            this.#links.has(hash) || this.#links.set(hash, index);
          }
          continue;
        }
        const host = lowerAscii(line.replace(/\.+$/, ""));
        if (/^[a-z0-9_.-]+$/.test(host) && host.includes(".") && !host.startsWith(".") && !host.includes("..")) {
          this.#hosts.has(host) || this.#hosts.set(host, index);
        }
      }
    }
  }

  /** The list and entry a page load matches: its host and each parent, then its URL expressions. */
  find(host, url) {
    let rest = lowerAscii(host.replace(/\.+$/, ""));
    for (;;) {
      if (this.#hosts.has(rest)) {
        return { list: this.#ids[this.#hosts.get(rest)], entry: rest };
      }
      const dot = rest.indexOf(".");
      if (dot == -1) {
        break;
      }
      rest = rest.slice(dot + 1);
    }
    for (const key of urlExpressions(url)) {
      const index = this.#links.get(linkHash(key).slice(1));
      if (index !== undefined) {
        return { list: this.#ids[index], entry: "link" };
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
  let allowFile = "shield/allowlist.txt";
  const files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] == "--allowlist") {
      allowFile = argv[++i];
    } else {
      files.push(argv[i]);
    }
  }
  if (!files.length || files.length > 2) {
    throw new Error("dangerous.mjs <hosts.txt> [<links.txt>] [--allowlist shield/allowlist.txt]");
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

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
