#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Build an unsigned SShield bundle from downloaded lists
// (docs/SHIELD.md section 6). Node only; no packages.
//
//   node tools/build.mjs --lists <dir> --out <dir>
//       [--sources sources.json] [--canaries canaries.json]
//       [--previous <dir>] [--resources <file>] [--serial <n>]
//       [--resources-source <url> --resources-licence <id>
//        --resources-licence-url <url>]
//       [--days <n>] [--rollout <percent>] [--allowlist allowlist.txt]
//
// <lists>/<id>.txt holds each list of sources.json (tools/fetch.mjs
// writes them). The output folder gets files/<sha256>.txt for every list, the
// resources file if given (tools/resources.mjs; its origin and licence go in
// the manifest beside it), and manifest.payload.json, which
// tools/sign.mjs signs. --previous is the last published output
// folder: the change counts and the drop guard compare against it, and the
// serial goes up by one from it.
//
// Sources of category "dangerous" are cleaned first by
// tools/dangerous.mjs against the allowlist; each such list's entry
// in the manifest says how many lines it dropped and why, and the build
// prints the same counts (docs/SHIELD.md section 12).
//
// It refuses a bundle Sadim would refuse: a list that lost more than 30% of
// its rules, a file over the size limits, a malformed manifest. It also refuses
// a list whose URL is on abuse.ch or OpenPhish (docs/SHIELD.md section 4.3),
// and, with --previous, a serial that is not above the previous bundle's or an
// issue time before it: clients would ignore the first, and the second means
// the clock is wrong (docs/SHIELD.md section 6.6).
//
// A bundle lives DEFAULT_DAYS (7) unless --days says otherwise. Sadim accepts
// up to 45 (LIMITS.maxAgeDays), but a long life is a long window in which a
// copied old bundle can be handed to a new install, or a server that stopped
// updating goes unnoticed. The release gate already wants a bundle issued in
// the last 7 days, and the job runs every 6 hours.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FORMAT,
  LIMITS,
  parseManifest,
  shrunkLists,
} from "../lib/rules.mjs";
import { cleanDangerous, parseAllowlist } from "./dangerous.mjs";
import { refusedHost } from "./fetch.mjs";

const DAY = 86400e3;

/** How long a bundle lives when --days is not given. */
export const DEFAULT_DAYS = 7;

/**
 * Throw unless `manifest` can follow the bundle published before it: a higher
 * serial, since clients ignore any other (isNewer in lib/rules.mjs), and an
 * issue time that is not earlier.
 */
export function assertFollows(before, manifest) {
  if (!before) {
    return;
  }
  if (!(manifest.serial > before.serial)) {
    throw new Error(
      `serial ${manifest.serial} is not above the published bundle's ${before.serial}: clients would ignore it (docs/SHIELD.md section 6.4)`
    );
  }
  if (Date.parse(manifest.issued) < Date.parse(before.issued)) {
    throw new Error(
      `issued ${manifest.issued} is before the published bundle's ${before.issued}: the clock of this machine is behind`
    );
  }
}

/**
 * Throw when a list URL is on a host Sadim does not use (the list is in
 * REFUSED_HOSTS of fetch.mjs: abuse.ch, openphish.com and Google Safe
 * Browsing's host, each with its subdomains).
 *
 * @param {string} id The list's id, for the message.
 * @param {string} url The list's URL.
 */
export function refuseListUrl(id, url) {
  const refused = refusedHost(url);
  if (refused) {
    throw new Error(`list ${id}: ${new URL(url).hostname} is not allowed (${refused}, docs/SHIELD.md section 4.3)`);
  }
}

/** A list's rules: its lines without comments, blank lines or headers. */
export function ruleLines(text) {
  const rules = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("!") || line.startsWith("[")) {
      continue;
    }
    // Hosts-file comments; cosmetic rules start with ## or #@# and stay.
    if (/^#(?![#@?$%])/.test(line)) {
      continue;
    }
    rules.add(line);
  }
  return rules;
}

/** The site a rule names, for the update log, or null. */
export function ruleDomain(rule) {
  let m = /^@?@?\|\|([a-z0-9.-]+\.[a-z]{2,})[\^/$]/i.exec(rule);
  if (m) {
    return m[1].toLowerCase();
  }
  m = /^([a-z0-9.-]+\.[a-z]{2,})(?:,[^#]*)?#[@?$%]?#/i.exec(rule);
  if (m) {
    return m[1].toLowerCase();
  }
  m = /^(?:(?:0\.0\.0\.0|127\.0\.0\.1)\s+)?([a-z0-9_.-]+\.[a-z]{2,})$/i.exec(rule);
  return m ? m[1].toLowerCase() : null;
}

/**
 * What changed in one list: rule counts, and the sites the new rules name
 * most often.
 */
export function diffRules(before, after, maxDomains = 10) {
  let removed = 0;
  for (const rule of before) {
    if (!after.has(rule)) {
      removed++;
    }
  }
  let added = 0;
  const domains = new Map();
  for (const rule of after) {
    if (!before.has(rule)) {
      added++;
      const domain = ruleDomain(rule);
      if (domain) {
        domains.set(domain, (domains.get(domain) ?? 0) + 1);
      }
    }
  }
  const top = [...domains].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { added, removed, domains: top.slice(0, maxDomains).map(([d]) => d) };
}

const sha256 = data => createHash("sha256").update(data).digest("hex");

/**
 * The canary that proves the phishing path works: the first host in each
 * dangerous list, loaded as a page. The canary is what fails when a dangerous
 * list stops being compiled, or a category mapping drops it, and it is derived
 * from the list rather than written by hand, so it cannot go stale against a
 * list that changes every few hours (docs/SHIELD.md section 6.6).
 *
 * A links list holds `=sha256` link hashes, which no URL can be derived from,
 * so it gets no canary of its own; the host list beside it covers the path.
 */
export function dangerousCanaries(lists, texts) {
  const out = [];
  for (const list of lists) {
    if (list.category != "dangerous") {
      continue;
    }
    const host = firstHost(texts.get(list.id));
    if (host) {
      out.push({ list: list.id, url: `https://${host}/`, source: "https://example.com/", type: "document" });
    }
  }
  return out;
}

/** The hand-written canaries plus one per dangerous list, without duplicates. */
function withDangerousCanaries(canaries, lists, textById) {
  const block = [...(canaries?.block ?? [])];
  for (const canary of dangerousCanaries(lists, textById)) {
    if (!block.some(c => c.url === canary.url)) {
      block.push(canary);
    }
  }
  return { block, allow: [...(canaries?.allow ?? [])] };
}

/** The first host in a dangerous list's text, skipping its header and links. */
export function firstHost(text) {
  for (const line of String(text ?? "").split("\n")) {
    const host = line.trim();
    if (!host || host.startsWith("#") || host.startsWith("=") || host.startsWith("!")) {
      continue;
    }
    if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(host)) {
      return host;
    }
  }
  return null;
}

/**
 * Make the manifest payload. Pure apart from the inputs given.
 *
 * @param {object} o
 * @param {object[]} o.sources Entries of sources.json.
 * @param {Map<string, string>} o.texts List id to its text.
 * @param {object|null} o.previous {manifest, texts: Map} of the last bundle.
 * @param {string|null} o.resources The resources file's text.
 * @param {object|null} o.resourcesOrigin {source, licence, licenceUrl} of it.
 * @param {object} o.canaries {block: [], allow: []}
 * @param {object} o.allowlist parseAllowlist's result, for dangerous sources.
 * @param {number} o.now
 * @returns {{manifest: object, files: Map<string, string>}} files: sha256 to text.
 */
export function buildManifest({
  sources,
  texts,
  previous = null,
  resources = null,
  resourcesOrigin = null,
  canaries,
  now = Date.now(),
  serial,
  days = DEFAULT_DAYS,
  rollout,
  allowlist = { whole: new Set(), shared: new Set(), above: new Set() },
}) {
  const files = new Map();
  const lists = [];
  const textById = new Map();
  const changes = [];
  const cleaned = cleanDangerous(
    sources.filter(s => s.category == "dangerous"),
    texts,
    allowlist
  );
  for (const source of sources) {
    if (source.url) {
      refuseListUrl(source.id, source.url);
    }
    const text = cleaned.get(source.id)?.text ?? texts.get(source.id);
    if (text === undefined) {
      throw new Error(`list ${source.id} was not downloaded`);
    }
    const bytes = Buffer.byteLength(text);
    const limit = source.category == "dangerous" ? LIMITS.dangerousListBytes : LIMITS.listBytes;
    if (bytes > limit) {
      throw new Error(`list ${source.id} is over ${limit} bytes`);
    }
    const hash = sha256(text);
    const rules = ruleLines(text);
    // An optional source (the crawler's list) that is empty this time, because
    // it could not be read or has nothing yet, is left out of the bundle:
    // the browser refuses a list with no rules.
    if (source.optional && !rules.size) {
      continue;
    }
    files.set(hash, text);
    textById.set(source.id, text);
    lists.push({
      id: source.id,
      title: source.title,
      category: source.category,
      trusted: source.trusted === true,
      path: `files/${hash}.txt`,
      sha256: hash,
      bytes,
      rules: rules.size,
      licence: source.licence,
      licenceUrl: source.licenceUrl,
      source: source.source,
      ...(source.upstreamVersion ? { upstreamVersion: source.upstreamVersion } : {}),
      ...(cleaned.has(source.id) ? { dropped: cleaned.get(source.id).dropped } : {}),
    });
    const before = previous?.texts.get(source.id);
    if (before !== undefined) {
      changes.push({ list: source.id, ...diffRules(ruleLines(before), rules) });
    } else {
      changes.push({ list: source.id, added: rules.size, removed: 0, domains: [] });
    }
  }
  const manifest = {
    format: FORMAT,
    serial: serial ?? (previous ? previous.manifest.serial + 1 : 1),
    issued: new Date(now).toISOString(),
    expires: new Date(now + days * DAY).toISOString(),
    lists,
    changes,
    canaries: withDangerousCanaries(canaries, lists, textById),
  };
  if (rollout !== undefined) {
    manifest.rollout = rollout;
  }
  if (resources !== null) {
    const hash = sha256(resources);
    files.set(hash, resources);
    manifest.resources = {
      path: `files/${hash}.json`,
      sha256: hash,
      bytes: Buffer.byteLength(resources),
      ...(resourcesOrigin ?? {}),
    };
  }
  parseManifest(manifest, { now });
  assertFollows(previous?.manifest, manifest);
  const shrunk = shrunkLists(previous?.manifest, manifest);
  if (shrunk.length) {
    throw new Error(`lost more than ${LIMITS.maxRuleDrop * 100}% of their rules: ${shrunk.join(", ")}`);
  }
  return { manifest, files };
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith("--") || argv[i + 1] === undefined) {
      throw new Error(`bad argument ${argv[i]}`);
    }
    out[argv[i].slice(2)] = argv[i + 1];
  }
  return out;
}

/** --resources-source and its licence, all three or none. */
export function resourcesOrigin(a) {
  const origin = { source: a["resources-source"], licence: a["resources-licence"], licenceUrl: a["resources-licence-url"] };
  const given = Object.values(origin).filter(v => v !== undefined).length;
  if (!given) {
    return null;
  }
  if (given != 3 || !a.resources) {
    throw new Error("--resources-source, --resources-licence and --resources-licence-url go together, with --resources");
  }
  for (const url of [origin.source, origin.licenceUrl]) {
    if (!url.startsWith("https://")) {
      throw new Error(`${url}: the address must be https`);
    }
  }
  return origin;
}

function readPrevious(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.payload.json"), "utf8"));
  const texts = new Map();
  for (const list of manifest.lists) {
    texts.set(list.id, readFileSync(join(dir, list.path), "utf8"));
  }
  return { manifest, texts };
}

function main(argv) {
  const a = args(argv);
  if (!a.lists || !a.out) {
    throw new Error("--lists <dir> --out <dir> are required");
  }
  const sources = JSON.parse(readFileSync(a.sources ?? "sources.json", "utf8")).lists;
  const texts = new Map(sources.map(s => [s.id, readFileSync(join(a.lists, `${s.id}.txt`), "utf8")]));
  const { manifest, files } = buildManifest({
    sources,
    texts,
    previous: a.previous ? readPrevious(a.previous) : null,
    resources: a.resources ? readFileSync(a.resources, "utf8") : null,
    resourcesOrigin: resourcesOrigin(a),
    canaries: JSON.parse(readFileSync(a.canaries ?? "canaries.json", "utf8")),
    serial: a.serial ? Number(a.serial) : undefined,
    days: a.days ? Number(a.days) : DEFAULT_DAYS,
    rollout: a.rollout ? Number(a.rollout) : undefined,
    allowlist: parseAllowlist(readFileSync(a.allowlist ?? "allowlist.txt", "utf8")),
  });
  mkdirSync(join(a.out, "files"), { recursive: true });
  for (const entry of [...manifest.lists, ...(manifest.resources ? [manifest.resources] : [])]) {
    const path = join(a.out, entry.path);
    if (!existsSync(path)) {
      writeFileSync(path, files.get(entry.sha256));
    }
  }
  writeFileSync(join(a.out, "manifest.payload.json"), `${JSON.stringify(manifest, null, 1)}\n`);
  for (const c of manifest.changes) {
    console.log(`${c.list}: +${c.added} -${c.removed}`);
  }
  for (const list of manifest.lists.filter(l => l.dropped)) {
    const why = Object.entries(list.dropped).map(([k, v]) => `${k} ${v}`);
    console.log(`${list.id}: kept ${list.rules}, ${list.bytes} bytes; dropped ${why.join(", ")}`);
  }
  console.log(`bundle ${manifest.serial}: ${manifest.lists.length} lists`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
