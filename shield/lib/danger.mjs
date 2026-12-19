/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// How a dangerous list names a page (docs/SHIELD.md section 12): the URL
// expressions of an address, a link's key, and the parsed form of a list's
// lines. Plain module with no Node or browser objects, so tools/dangerous.mjs
// (Node, synchronous hashes) and edge/danger.mjs (Workers, WebCrypto) share
// one copy; engine/src/danger.rs is the same logic in Rust.

/** Each parent of a host, nearest first, down to its last label. */
export function* parents(host) {
  let at = host.indexOf(".");
  while (at != -1) {
    yield host.slice(at + 1);
    at = host.indexOf(".", at + 1);
  }
}

/** The most expressions one address makes: five hosts by six paths. */
export const MAX_EXPRESSIONS = 30;
const MAX_HOST_SUFFIXES = 4;
const MAX_PATH_PREFIXES = 4;

export const lowerAscii = text => text.replace(/[A-Z]/g, c => c.toLowerCase());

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
export function parseUrl(url) {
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
 * danger.rs url_expressions; test/vectors/url-expressions.json holds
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

/**
 * The entries of dangerous lists, as danger.rs DangerSet reads them: a host
 * line names the host and every host under it; a "=" line is the first 16 hex
 * digits of SHA-256 of a URL expression. The first list to name an entry gets
 * the credit. Returns { ids, hosts: Map<host, list index>, links: Map<hash,
 * list index> }.
 *
 * @param {Iterable<{id: string, text: string}>} lists
 */
export function parseDangerLists(lists) {
  const ids = [];
  const hosts = new Map();
  const links = new Map();
  for (const { id, text } of lists) {
    const index = ids.push(id) - 1;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#") || line.startsWith("!")) {
        continue;
      }
      if (line.startsWith("=")) {
        if (/^[0-9a-fA-F]{16}$/.test(line.slice(1))) {
          const hash = line.slice(1).toLowerCase();
          links.has(hash) || links.set(hash, index);
        }
        continue;
      }
      const host = lowerAscii(line.replace(/\.+$/, ""));
      if (/^[a-z0-9_.-]+$/.test(host) && host.includes(".") && !host.startsWith(".") && !host.includes("..")) {
        hosts.has(host) || hosts.set(host, index);
      }
    }
  }
  return { ids, hosts, links };
}

/** The list and host entry that names this host or a parent of it, or null. */
export function findHost(parsed, host) {
  let rest = lowerAscii(host.replace(/\.+$/, ""));
  for (;;) {
    if (parsed.hosts.has(rest)) {
      return { list: parsed.ids[parsed.hosts.get(rest)], entry: rest };
    }
    const dot = rest.indexOf(".");
    if (dot == -1) {
      return null;
    }
    rest = rest.slice(dot + 1);
  }
}
