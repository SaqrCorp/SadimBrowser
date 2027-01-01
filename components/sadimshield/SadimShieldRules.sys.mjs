/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield's rules for bundles, with no browser API in them, so the
 * browser (SadimShieldBundle.sys.mjs) and the publishing tools (tools/)
 * run the same file, and Node tests it (test/). docs/SHIELD.md
 * section 6 describes the formats.
 *
 * A bundle is a signed manifest plus the files it names. The manifest names
 * each file by its SHA-256, so a file is checked against the signature even
 * though it is not signed itself. The emergency rules are a second, small
 * signed file, checked more often.
 */

import { isProcedural } from "./SadimShieldProcedural.sys.mjs";

export const FORMAT = 1;

// Why a list exists. The site panel groups what SShield stopped by these.
// "dangerous" lists are phishing hosts and links, not filter rules: the
// engine looks them up only for page loads and shows the deceptive-site
// page (docs/SHIELD.md section 12).
export const CATEGORIES = Object.freeze([
  "ads",
  "trackers",
  "harmful",
  "annoyances",
  "fixes",
  "dangerous",
]);

// Which categories each level compiles. Off compiles nothing. The dangerous
// lists have their own switch (sadim.shield.dangerous), see listsForLevel.
export const LEVELS = Object.freeze({
  standard: Object.freeze(["ads", "trackers", "harmful", "fixes", "dangerous"]),
  strict: Object.freeze(["ads", "trackers", "harmful", "annoyances", "fixes", "dangerous"]),
});

// List ids the browser makes itself, never a bundle's.
export const RESERVED_IDS = Object.freeze(["emergency", "emergency-dangerous"]);

// Ed25519 public keys (raw, base64) whose bundles clients accept. With no key
// no bundle verifies, and SShield says it has no lists yet. Rotating a key:
// docs/SHIELD.md section 11.
export const PINNED_KEYS = Object.freeze(["myqBM2PFZZqmMxoXoJkGwJt2v+AqPxOT6gKuCO8Cdb8="]);

// The TEST key. Its private half is SHA-256 of TEST_KEY_SEED, written here on
// purpose so anyone can sign test bundles (tools/sign.mjs test-key).
// Sadim accepts it only when sadim.shield.testKey is true, which no release
// profile sets.
export const TEST_KEY_SEED = "Sadim TEST shield key, never for production";
export const TEST_PUBLIC_KEY = "Jq5bbT4UQggbxInh9o9xWz0iO5UWAo0Ag5HTbXzKmKo=";

export const LIMITS = Object.freeze({
  manifestBytes: 256 * 1024,
  emergencyBytes: 64 * 1024,
  listBytes: 8 * 1024 * 1024,
  // A dangerous list after tools/dangerous.mjs cleaned it: about
  // 11 MB of hosts and 9.4 MB of link hashes on 2026-12-11 (docs/SHIELD.md
  // section 12.4).
  dangerousListBytes: 16 * 1024 * 1024,
  // A dangerous source as downloaded, before cleaning (server side only;
  // Phishing.Database's links file was 65.8 MB on 2026-12-11).
  dangerousSourceBytes: 128 * 1024 * 1024,
  resourcesBytes: 4 * 1024 * 1024,
  bundleBytes: 48 * 1024 * 1024,
  lists: 40,
  canaries: 200,
  // A list that loses more than this share of its rules in one update is
  // refused: a broken upstream file, not a cleanup (docs/SHIELD.md 6.4).
  maxRuleDrop: 0.3,
  // How long a bundle or emergency file stays good after it was issued.
  maxAgeDays: 45,
  emergencyMaxAgeDays: 14,
});

const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const PATH = /^[a-z0-9][a-z0-9._/-]{0,159}$/;
const HTTPS = /^https:\/\/[^\s]+$/;
const TYPES = new Set([
  "document",
  "subdocument",
  "script",
  "image",
  "stylesheet",
  "xmlhttprequest",
  "ping",
  "media",
  "font",
  "object",
  "websocket",
  "other",
]);

export class BundleError extends Error {
  constructor(reason) {
    super(reason);
    this.name = "BundleError";
  }
}

function fail(reason) {
  throw new BundleError(reason);
}

export function bytesFromBase64(text) {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

/** SHA-256 of bytes or a string, as lowercase hex. */
export async function sha256Hex(data) {
  const bytes = typeof data == "string" ? new TextEncoder().encode(data) : data;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Check an envelope's Ed25519 signature over its payload's bytes with any of
 * the given keys, then parse the payload as JSON.
 *
 * @param {string} text {"v":1,"payload":"<base64>","signature":"<base64>"}
 * @param {string[]} keys Raw public keys, base64.
 * @param {number} maxBytes
 * @returns {Promise<{payload: object, key: string}|null>} null when nothing
 *   verifies.
 */
export async function verifyEnvelope(text, keys, maxBytes) {
  if (typeof text != "string" || text.length > maxBytes) {
    return null;
  }
  let envelope;
  try {
    envelope = JSON.parse(text);
  } catch {
    return null;
  }
  if (
    envelope?.v !== 1 ||
    typeof envelope.payload != "string" ||
    typeof envelope.signature != "string"
  ) {
    return null;
  }
  let data, signature;
  try {
    data = bytesFromBase64(envelope.payload);
    signature = bytesFromBase64(envelope.signature);
  } catch {
    return null;
  }
  for (const key of keys) {
    try {
      const publicKey = await crypto.subtle.importKey(
        "raw",
        bytesFromBase64(key),
        { name: "Ed25519" },
        false,
        ["verify"]
      );
      if (
        await crypto.subtle.verify({ name: "Ed25519" }, publicKey, signature, data)
      ) {
        return { payload: JSON.parse(new TextDecoder().decode(data)), key };
      }
    } catch {
      // A malformed key or payload: try the next key.
    }
  }
  return null;
}

function isTime(value) {
  return typeof value == "string" && !Number.isNaN(Date.parse(value));
}

function checkAge(issued, expires, now, maxAgeDays) {
  const issuedMs = Date.parse(issued);
  const expiresMs = Date.parse(expires);
  if (expiresMs <= issuedMs) {
    fail("expires is not after issued");
  }
  if (expiresMs - issuedMs > maxAgeDays * 86400e3) {
    fail(`lives longer than ${maxAgeDays} days`);
  }
  // Five minutes of clock skew either way.
  if (issuedMs > now + 5 * 60e3) {
    fail("issued in the future");
  }
  if (expiresMs < now) {
    fail("expired");
  }
}

function checkText(value, name, max = 200) {
  if (typeof value != "string" || !value.trim() || value.length > max) {
    fail(`${name} is missing or too long`);
  }
}

function checkFile(file, name, maxBytes) {
  if (!file || typeof file != "object") {
    fail(`${name} is missing`);
  }
  if (typeof file.path != "string" || !PATH.test(file.path) || file.path.includes("..")) {
    fail(`${name} has a bad path`);
  }
  if (typeof file.sha256 != "string" || !SHA256.test(file.sha256)) {
    fail(`${name} has a bad sha256`);
  }
  if (!Number.isInteger(file.bytes) || file.bytes <= 0 || file.bytes > maxBytes) {
    fail(`${name} has a bad size`);
  }
}

function checkCanary(c, i, ids) {
  if (c?.list !== undefined && !ids.has(c.list)) {
    fail(`canary ${i} names a list the bundle does not have`);
  }
  if (
    !c ||
    typeof c.url != "string" ||
    !/^(https?|wss?):\/\//.test(c.url) ||
    typeof c.source != "string" ||
    !/^https?:\/\//.test(c.source) ||
    !TYPES.has(c.type)
  ) {
    fail(`canary ${i} is malformed`);
  }
}

/** Both languages of a short text: {"en": "...", "ar": "..."}. */
function checkBilingual(value, name, max) {
  if (!value || typeof value != "object") {
    fail(`${name} is missing`);
  }
  checkText(value.en, `${name}.en`, max);
  checkText(value.ar, `${name}.ar`, max);
}

/**
 * A rollout is the percentage of profiles that take an update now, 1 to 100;
 * without one, every profile takes it. docs/SHIELD.md 6.4: a new bundle goes
 * to a few profiles first, and widens when nothing breaks.
 */
function checkRollout(rollout) {
  if (rollout !== undefined && (!Number.isInteger(rollout) || rollout < 1 || rollout > 100)) {
    fail("rollout is not a percentage from 1 to 100");
  }
}

/**
 * Whether a profile takes an update now. `bucket` is the profile's fixed
 * number from 0 to 99, chosen at random once (sadim.shield.bucket).
 */
export function inRollout(rollout, bucket) {
  if (rollout === undefined) {
    return true;
  }
  return Number.isInteger(bucket) && bucket >= 0 && bucket < rollout;
}

/**
 * Validate a bundle manifest's payload. Throws a BundleError naming the first
 * problem; returns the payload when it is good.
 *
 * @param {object} m
 * @param {{now?: number}} [options]
 */
export function parseManifest(m, { now = Date.now() } = {}) {
  if (!m || typeof m != "object") {
    fail("not an object");
  }
  if (m.format !== FORMAT) {
    fail(`format ${m.format} is not ${FORMAT}`);
  }
  if (!Number.isSafeInteger(m.serial) || m.serial <= 0) {
    fail("serial is not a positive integer");
  }
  if (!isTime(m.issued) || !isTime(m.expires)) {
    fail("issued or expires is not a time");
  }
  checkAge(m.issued, m.expires, now, LIMITS.maxAgeDays);
  if (!Array.isArray(m.lists) || !m.lists.length || m.lists.length > LIMITS.lists) {
    fail("lists is empty or too long");
  }
  const ids = new Set();
  let total = 0;
  for (const list of m.lists) {
    if (!list || typeof list.id != "string" || !ID.test(list.id) || ids.has(list.id)) {
      fail("a list id is missing, malformed or repeated");
    }
    ids.add(list.id);
    if (RESERVED_IDS.includes(list.id)) {
      fail(`the id ${list.id} is reserved`);
    }
    if (!CATEGORIES.includes(list.category)) {
      fail(`list ${list.id} has an unknown category`);
    }
    if (typeof list.trusted != "boolean") {
      fail(`list ${list.id} does not say whether it is trusted`);
    }
    checkFile(
      list,
      `list ${list.id}`,
      list.category == "dangerous" ? LIMITS.dangerousListBytes : LIMITS.listBytes
    );
    total += list.bytes;
    if (!Number.isInteger(list.rules) || list.rules <= 0) {
      fail(`list ${list.id} has no rule count`);
    }
    checkText(list.title, `list ${list.id} title`, 80);
    checkText(list.licence, `list ${list.id} licence`, 120);
    if (typeof list.licenceUrl != "string" || !HTTPS.test(list.licenceUrl)) {
      fail(`list ${list.id} has no licence address`);
    }
    if (typeof list.source != "string" || !HTTPS.test(list.source)) {
      fail(`list ${list.id} has no source address`);
    }
  }
  if (m.resources !== undefined) {
    // The update key signs the blocking lists and nothing else. A resources
    // file holds the stand-ins and the scriptlets that run in pages, and no
    // client reads this field any more: the browser compiles the copy that
    // travels with its own build (docs/SHIELD.md section 6.7). It is checked
    // for shape and size and then ignored, so the bundle that is live today is
    // still accepted while the field rotates out. Refusing it would refuse that
    // bundle, and a live check that goes red on purpose for a publish interval
    // teaches everyone to ignore red.
    checkFile(m.resources, "resources", LIMITS.resourcesBytes);
    total += m.resources.bytes;
  }
  if (total > LIMITS.bundleBytes) {
    fail("the bundle is too large");
  }
  if (!Array.isArray(m.canaries?.block) || !Array.isArray(m.canaries?.allow)) {
    fail("canaries are missing");
  }
  if (m.canaries.block.length + m.canaries.allow.length > LIMITS.canaries) {
    fail("too many canaries");
  }
  m.canaries.block.forEach((c, i) => checkCanary(c, i, ids));
  m.canaries.allow.forEach((c, i) => checkCanary(c, i, ids));
  checkRollout(m.rollout);
  // A bundle that is missing a list says so in its own metadata: the list's id
  // and why it is not here. An omission can never name a list the bundle has,
  // and a complete bundle carries no such field (2026-12-23).
  if (m.omitted !== undefined) {
    if (!Array.isArray(m.omitted) || m.omitted.length > LIMITS.lists) {
      fail("omitted is not a list of omissions");
    }
    const named = new Set();
    for (const o of m.omitted) {
      if (!o || typeof o.id != "string" || !ID.test(o.id)) {
        fail("an omission does not name a list");
      }
      // An omission says what happened to that list. Either the bundle ships
      // without it, or it ships the last copy and the omission says so.
      if (ids.has(o.id) != (o.kept === true)) {
        fail(`omission ${o.id} does not match what the bundle carries`);
      }
      if (named.has(o.id)) {
        fail(`omission ${o.id} is listed twice`);
      }
      named.add(o.id);
      checkText(o.reason, `omission ${o.id} reason`, 200);
      if (typeof o.kept != "boolean") {
        fail(`omission ${o.id} does not say whether the last copy was kept`);
      }
    }
  }
  if (!Array.isArray(m.changes)) {
    fail("changes is missing");
  }
  for (const change of m.changes) {
    if (!ids.has(change?.list)) {
      fail("a change names a list the bundle does not have");
    }
    if (!Number.isInteger(change.added) || !Number.isInteger(change.removed)) {
      fail("a change has no counts");
    }
  }
  return m;
}

/**
 * Validate the emergency file's payload: a few rules, signed apart from the
 * bundle so they reach every user within one check (docs/SHIELD.md 6.3).
 */
export function parseEmergency(e, { now = Date.now() } = {}) {
  if (!e || typeof e != "object") {
    fail("not an object");
  }
  if (e.format !== FORMAT) {
    fail(`format ${e.format} is not ${FORMAT}`);
  }
  if (!Number.isSafeInteger(e.serial) || e.serial <= 0) {
    fail("serial is not a positive integer");
  }
  if (!isTime(e.issued) || !isTime(e.expires)) {
    fail("issued or expires is not a time");
  }
  checkAge(e.issued, e.expires, now, LIMITS.emergencyMaxAgeDays);
  checkRollout(e.rollout);
  if (typeof e.rules != "string" || e.rules.length > LIMITS.emergencyBytes) {
    fail("rules are missing or too long");
  }
  // Urgent dangerous sites: a dangerous list's lines (hosts, "=" link
  // hashes), compiled as the list emergency-dangerous (docs/SHIELD.md 12.3).
  if (
    e.dangerous !== undefined &&
    (typeof e.dangerous != "string" || e.rules.length + e.dangerous.length > LIMITS.emergencyBytes)
  ) {
    fail("dangerous is not text or too long");
  }
  // Every emergency rule or dangerous site carries its reason, so the update
  // log can say why.
  if (!Array.isArray(e.entries)) {
    fail("entries are missing");
  }
  const has = (text, line) => (text ?? "").split("\n").some(l => l.trim() == line.trim());
  for (const entry of e.entries) {
    if ((entry?.rule === undefined) == (entry?.dangerous === undefined)) {
      fail("an entry needs a rule or a dangerous site, not both");
    }
    if (entry.rule !== undefined) {
      checkText(entry.rule, "an entry's rule", 1000);
      if (!has(e.rules, entry.rule)) {
        fail("an entry names a rule the file does not have");
      }
    } else {
      checkText(entry.dangerous, "an entry's dangerous site", 300);
      if (!has(e.dangerous, entry.dangerous)) {
        fail("an entry names a dangerous site the file does not have");
      }
    }
    checkBilingual(entry.reason, "an entry's reason", 300);
  }
  return e;
}

/**
 * The lists to compile for a level, in bundle order. `disabled` holds list ids
 * the user turned off in Settings; `dangerous` is Settings' "Warn me about
 * dangerous sites" (sadim.shield.dangerous).
 */
export function listsForLevel(manifest, level, disabled = [], { dangerous = true } = {}) {
  const categories = LEVELS[level];
  if (!categories) {
    return [];
  }
  const off = new Set(disabled);
  return manifest.lists.filter(
    l =>
      categories.includes(l.category) &&
      !off.has(l.id) &&
      (dangerous || l.category != "dangerous")
  );
}

/**
 * The emergency file's dangerous sites as one more list to compile, or null.
 * Compiled with the bundle's dangerous lists, so its sites get the same page.
 */
export function emergencyDangerousList(emergency, { dangerous = true } = {}) {
  if (!dangerous || !emergency?.dangerous?.trim()) {
    return null;
  }
  return {
    id: "emergency-dangerous",
    category: "dangerous",
    trusted: false,
    text: emergency.dangerous,
  };
}

/**
 * Lists that lost more than LIMITS.maxRuleDrop of their rules since the
 * installed bundle. A new list, or one that grew, is fine.
 *
 * @returns {string[]} The ids of the lists that shrank too far.
 */
export function shrunkLists(previous, next, maxDrop = LIMITS.maxRuleDrop) {
  if (!previous) {
    return [];
  }
  const before = new Map(previous.lists.map(l => [l.id, l.rules]));
  return next.lists
    .filter(l => before.has(l.id) && l.rules < before.get(l.id) * (1 - maxDrop))
    .map(l => l.id);
}

/**
 * Run the manifest's canaries against a compiled engine.
 *
 * @param {(url: string, source: string, type: string) => {block: boolean}} check
 * @param {{block: object[], allow: object[]}} canaries
 * @returns {string[]} One line per canary that failed.
 */
export function failedCanaries(check, canaries) {
  const failures = [];
  for (const c of canaries.block) {
    if (!check(c.url, c.source, c.type).block) {
      failures.push(`not blocked: ${c.url}`);
    }
  }
  for (const c of canaries.allow) {
    if (check(c.url, c.source, c.type).block) {
      failures.push(`blocked: ${c.url}`);
    }
  }
  return failures;
}

/**
 * Whether a newly fetched manifest may replace the installed one: a higher
 * serial only, so an old signed bundle cannot be served again to undo a fix.
 */
export function isNewer(installedSerial, candidateSerial) {
  return Number.isSafeInteger(candidateSerial) && candidateSerial > (installedSerial || 0);
}

/**
 * Split hiding selectors into plain CSS and procedural ones. adblock-rust
 * 0.12.1, built without its css-validation feature, hands both back as
 * plain selectors.
 */
export function splitSelectors(selectors) {
  const css = [];
  const procedural = [];
  for (const s of selectors) {
    (isProcedural(s) ? procedural : css).push(s);
  }
  return { css, procedural };
}

/**
 * The style sheet that hides plain selectors. Selectors go in groups, so one
 * the page's engine cannot parse only drops its own group.
 */
export function hidingSheet(selectors, groupSize = 64) {
  const parts = [];
  for (let i = 0; i < selectors.length; i += groupSize) {
    const group = selectors
      .slice(i, i + groupSize)
      .filter(s => !/[{}]/.test(s) && !s.includes("</"));
    if (group.length) {
      parts.push(`${group.join(",\n")} { display: none !important; }`);
    }
  }
  return parts.join("\n");
}

/** The site of an address, for the per-site switch: scheme and host. */
export function siteOf(url) {
  try {
    const u = new URL(url);
    return u.protocol == "http:" || u.protocol == "https:" ? `${u.protocol}//${u.host}` : null;
  } catch {
    return null;
  }
}

// The update log's lines, written in each language, not translated. Numbers
// are formatted for the reader's locale.
const NOTES = {
  en: {
    added: (list, n, count) => `${list}: ${count} new ${n == 1 ? "rule" : "rules"}`,
    removed: (list, n, count) => `${list}: ${count} ${n == 1 ? "rule" : "rules"} removed`,
    both: (list, a, r) => `${list}: ${a} new, ${r} removed`,
    sites: sites => `Affects ${sites.join(", ")}`,
    emergency: "Urgent rule",
    emergencyDangerous: "Urgent dangerous site",
    unchanged: "No rule changes; the file was signed again",
  },
  ar: {
    added: (list, n) => `${list}: ${ruleCountAr(n, "new")}`,
    removed: (list, n) => `${list}: ${ruleCountAr(n, "removed")}`,
    both: (list, a, r) => `${list}: ${a} جديدة، وحُذفت ${r}`,
    sites: sites => `تشمل ${sites.join("، ")}`,
    emergency: "قاعدة عاجلة",
    emergencyDangerous: "موقع خطِر عاجل",
    unchanged: "لا تغيير في القواعد؛ وُقّع الملف من جديد",
  },
};

function ruleCountAr(n, kind) {
  const formatted = new Intl.NumberFormat("ar").format(n);
  const plural = new Intl.PluralRules("ar").select(n);
  if (kind == "new") {
    switch (plural) {
      case "one":
        return "قاعدة جديدة واحدة";
      case "two":
        return "قاعدتان جديدتان";
      case "few":
        return `${formatted} قواعد جديدة`;
      case "many":
        return `${formatted} قاعدة جديدة`;
      default:
        return `${formatted} قاعدة جديدة`;
    }
  }
  switch (plural) {
    case "one":
      return "حُذفت قاعدة واحدة";
    case "two":
      return "حُذفت قاعدتان";
    case "few":
      return `حُذفت ${formatted} قواعد`;
    default:
      return `حُذفت ${formatted} قاعدة`;
  }
}

/**
 * The update log's lines for one bundle, in one language.
 *
 * @param {object} manifest A parsed manifest.
 * @param {"en"|"ar"} lang
 * @param {number} [maxSites] How many affected sites to name per list.
 * @returns {string[]}
 */
export function updateNotes(manifest, lang, maxSites = 5) {
  const t = NOTES[lang] || NOTES.en;
  const format = new Intl.NumberFormat(lang == "ar" ? "ar" : "en");
  const titles = new Map(manifest.lists.map(l => [l.id, l.title]));
  const lines = [];
  for (const change of manifest.changes) {
    const title = titles.get(change.list);
    const added = change.added;
    const removed = change.removed;
    if (!added && !removed) {
      continue;
    }
    let line;
    if (added && removed) {
      line = t.both(title, format.format(added), format.format(removed));
    } else if (added) {
      // The count in the reader's digits, as the both branch above and Arabic
      // already write it: 1,234 new rules, whether or not a rule was also
      // removed. Two branches wording the same number two ways is the kind of
      // thing a person reads as a bug in the update log, which is the one place
      // they check what changed.
      line = t.added(title, added, format.format(added));
    } else {
      line = t.removed(title, removed, format.format(removed));
    }
    const sites = (change.domains || []).slice(0, maxSites);
    if (sites.length) {
      line += `. ${t.sites(sites)}`;
    }
    lines.push(line);
  }
  if (!lines.length) {
    lines.push(t.unchanged);
  }
  return lines;
}

/**
 * Reads a response body, stopping at maxBytes. Returns the bytes, or null
 * when the body is longer than maxBytes. A body over the limit is cancelled
 * as soon as it passes the limit, so a server that sends no Content-Length
 * cannot make the browser hold an unbounded body in memory.
 *
 * @param {Response} response
 * @param {number} maxBytes
 * @returns {Promise<Uint8Array|null>}
 */
export async function readCapped(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length > maxBytes ? null : bytes;
  }
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

/** The update log's lines for an emergency file, in one language. */
export function emergencyNotes(emergency, lang) {
  const t = NOTES[lang] || NOTES.en;
  return emergency.entries.map(
    entry =>
      `${entry.dangerous === undefined ? t.emergency : t.emergencyDangerous}: ${entry.reason[lang] || entry.reason.en}`
  );
}
