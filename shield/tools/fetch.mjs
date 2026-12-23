#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Download the lists of sources.json into a folder, as <id>.txt, for
// tools/build.mjs. Node only; no packages.
//
//   node tools/fetch.mjs <dir> [sources.json]
//
// One server job fetches each list, never each browser (docs/SHIELD.md 6.1).
// It sends the last ETag of each list (<dir>/etags.json), so an unchanged
// list costs its host a 304, and keeps the old file when a download fails.
// A source may name `tokenEnv` (an environment variable holding a bearer
// token) and `optional: true` (an unreadable list is empty, not fatal).
// SShield's own lists live in this repository's filters/ folder: such a
// source names `file` instead of `url` and is copied, never downloaded.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LIMITS } from "../lib/rules.mjs";

const USER_AGENT = "SShieldBundler/1 (+https://github.com/SaqrCorp/SShield-Extended)";

// Hosts whose lists SShield never ships, matched on the list address's host
// (docs/SHIELD.md 4.2 and 12.1): abuse.ch's feeds (URLhaus and the rest) are
// free for not-for-profit use only, OpenPhish's free feed is not for
// commercial use, and Google Safe Browsing's lists come only through its API
// under Google's terms. A mirror of such data on another host is not caught by
// a host match, so a new list's origin is checked by a person before it is
// added (docs/SHIELD.md 4.3).
export const REFUSED_HOSTS = Object.freeze([
  { host: "abuse.ch", under: true },
  { host: "openphish.com", under: true },
  { host: "safebrowsing.googleapis.com", under: false },
]);

/** The refused host a list address names, or null. */
export function refusedHost(url) {
  let host;
  try {
    host = new URL(url).hostname.replace(/\.$/, "");
  } catch {
    return null;
  }
  for (const r of REFUSED_HOSTS) {
    if (host == r.host || (r.under && host.endsWith(`.${r.host}`))) {
      return r.host;
    }
  }
  return null;
}

/**
 * One HTTP GET for a list or a shard manifest, with the source's token and
 * ETag. Returns {status, text, etag}; a 304 comes back as status 304.
 */
async function get(url, source, { etag = "", fetchImpl = fetch, env = process.env } = {}) {
  if (!url.startsWith("https://")) {
    throw new Error(`${source.id}: the address must be https`);
  }
  if (refusedHost(url)) {
    throw new Error(`${source.id}: lists from ${refusedHost(url)} are not shipped`);
  }
  const token = source.tokenEnv ? (env[source.tokenEnv] ?? "") : "";
  if (source.tokenEnv && !token) {
    throw new Error(`${source.id}: ${source.tokenEnv} is not set`);
  }
  const response = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(etag ? { "If-None-Match": etag } : {}) },
    signal: AbortSignal.timeout(60_000),
  });
  if (response.status == 304) {
    return { status: 304, text: "", etag: "" };
  }
  if (!response.ok) {
    const error = new Error(`${source.id}: HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return { status: response.status, text: await response.text(), etag: response.headers.get("etag") ?? "" };
}

/** The text of a fetched list, checked as a list rather than as a web page. */
function asList(source, text) {
  // A dangerous source is cleaned and hashed before it ships, so it may be
  // larger as downloaded (tools/dangerous.mjs).
  const limit = source.category == "dangerous" ? LIMITS.dangerousSourceBytes : LIMITS.listBytes;
  if (Buffer.byteLength(text) > limit) {
    throw new Error(`${source.id}: over ${limit} bytes`);
  }
  // An HTML error page served with 200 is not a list.
  if (/^\s*<(!doctype|html)/i.test(text)) {
    throw new Error(`${source.id}: the server sent a web page`);
  }
  return text;
}

/**
 * The parts a shard manifest names, in the order it names them, once each.
 * Upstream splits a list into parts when it outgrows one file and writes a
 * manifest beside them; the manifest repeats a part when a run wrote it twice,
 * so the order is kept and the repeats are dropped (2026-12-23).
 */
export function shardParts(manifestText) {
  return [...new Set(manifestText.split(/\s+/).filter(Boolean))];
}

/**
 * A list split into parts: the manifest's parts fetched in its own order and
 * joined, so the list reads as the one file it used to be.
 */
export async function fetchShards(source, options = {}) {
  const manifestUrl = source.manifest;
  const base = new URL(".", manifestUrl);
  const manifest = await get(manifestUrl, source, options);
  const parts = shardParts(manifest.text);
  if (!parts.length) {
    throw new Error(`${source.id}: the manifest names no parts`);
  }
  const texts = [];
  for (const part of parts) {
    texts.push((await get(new URL(part, base).href, source, options)).text);
  }
  return asList(source, texts.join("\n"));
}

export async function fetchList(source, etag = "", fetchImpl = fetch, env = process.env) {
  if (!source.url.startsWith("https://")) {
    throw new Error(`${source.id}: the address must be https`);
  }
  if (refusedHost(source.url)) {
    throw new Error(`${source.id}: lists from ${refusedHost(source.url)} are not shipped`);
  }
  const response = await get(source.url, source, { etag, fetchImpl, env });
  if (response.status == 304) {
    return { unchanged: true };
  }
  return { text: asList(source, response.text), etag: response.etag };
}

/**
 * The text of a list kept in this repository (`file`, relative to the folder
 * of sources.json). Only files under filters/ are read.
 */
export function readLocalList(source, root) {
  const path = resolve(root, source.file);
  const inside = relative(resolve(root, "filters"), path);
  if (!inside || inside.startsWith("..") || isAbsolute(inside)) {
    throw new Error(`${source.id}: ${source.file} is not under filters/`);
  }
  const text = readFileSync(path, "utf8");
  if (Buffer.byteLength(text) > LIMITS.listBytes) {
    throw new Error(`${source.id}: over ${LIMITS.listBytes} bytes`);
  }
  return text;
}

async function main([dir, sourcesFile = "sources.json"]) {
  if (!dir) {
    throw new Error("fetch.mjs <dir> [sources.json]");
  }
  mkdirSync(dir, { recursive: true });
  const etagsFile = join(dir, "etags.json");
  const etags = existsSync(etagsFile) ? JSON.parse(readFileSync(etagsFile, "utf8")) : {};
  const sources = JSON.parse(readFileSync(sourcesFile, "utf8")).lists;
  // A list that could not be read this time: published without it, and named
  // in the bundle's own metadata so the gap is written down where the release
  // gate reads it (2026-12-23, when two dead addresses cost two days of a
  // complete but stale bundle).
  const omitted = [];
  const fetched = new Set();
  for (const source of sources) {
    const file = join(dir, `${source.id}.txt`);
    if (source.file) {
      const text = readLocalList(source, dirname(resolve(sourcesFile)));
      writeFileSync(file, text);
      fetched.add(source.id);
      console.log(`${source.id}: ${Buffer.byteLength(text)} bytes, from ${source.file}`);
      continue;
    }
    // A list behind a token that this job does not hold, already fetched by
    // the job that does (shield-publish.yml's crawler job), is kept as is.
    if (source.tokenEnv && !process.env[source.tokenEnv] && existsSync(file)) {
      fetched.add(source.id);
      console.log(`${source.id}: kept, fetched with its token by an earlier job`);
      continue;
    }
    try {
      // A list upstream has split into parts names its manifest: the parts are
      // fetched in the manifest's order and joined. When the manifest itself is
      // gone, upstream has un-split the list again, so the single address is
      // tried before the source counts as failed.
      let result;
      if (source.manifest) {
        try {
          result = { text: await fetchShards(source) };
        } catch (e) {
          if (e.status != 404) {
            throw e;
          }
          console.error(`warning: ${e.message}; no manifest at ${source.manifest}, trying the single file at ${source.url}`);
          result = await fetchList(source, existsSync(file) ? etags[source.id] : "");
        }
      } else {
        result = await fetchList(source, existsSync(file) ? etags[source.id] : "");
      }
      if (result.unchanged) {
        fetched.add(source.id);
        console.log(`${source.id}: unchanged`);
        continue;
      }
      writeFileSync(file, result.text);
      if (result.etag !== undefined) {
        etags[source.id] = result.etag;
      }
      fetched.add(source.id);
      console.log(`${source.id}: ${Buffer.byteLength(result.text)} bytes`);
    } catch (e) {
      // An optional source (a list that only adds to the others) that cannot
      // be read is an empty list for this build: the build still runs, and the
      // log says why. Any other source is left out of the bundle and named in
      // it, or keeps the copy this job already had.
      if (source.optional && !existsSync(file)) {
        writeFileSync(file, "");
        console.error(`warning: ${e.message}; ${source.id} is empty for this build`);
        continue;
      }
      omitted.push({ id: source.id, reason: e.message, kept: existsSync(file) });
      console.error(`error: ${e.message}${existsSync(file) ? " (kept the last copy)" : ""}`);
    }
  }
  writeFileSync(etagsFile, `${JSON.stringify(etags, null, 1)}\n`);
  writeFileSync(join(dir, "omitted.json"), `${JSON.stringify(omitted, null, 1)}\n`);
  // A whole category that came back empty is not a degraded bundle, it is no
  // protection at all: the publish stops. One dead list out of a category
  // publishes without it and says so.
  for (const category of new Set(sources.map(s => s.category))) {
    const inCategory = sources.filter(s => s.category == category);
    if (inCategory.length && !inCategory.some(s => fetched.has(s.id))) {
      console.error(`error: every list in the ${category} category failed; nothing to publish`);
      process.exit(1);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`error: ${e.message}`);
    process.exit(1);
  });
}
