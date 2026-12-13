/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The rules for Sadim's sponsored shortcut, with no browser API in them, so
 * Node runs the same file in sponsored/tests/. scripts/apply.sh copies it to
 * browser/extensions/newtab/lib/, where SadimSponsored.sys.mjs imports it.
 *
 * One signed list, the same for everyone. The device checks the signature,
 * drops what is not for its country and language, and picks at most one
 * campaign. Nothing about the reader is sent anywhere (internal monetization notes).
 */

// Wasl's sensitive topics (SaqrCorp/Wasl packages/core/src/spotlight.ts,
// SENSITIVE_TOPICS, at 45d93e3): never an ad there. Sadim adds the rest
// [CONFIRM] with the owner. A campaign in one of these categories is refused.
export const SENSITIVE_TOPICS = Object.freeze([
  "health",
  "wellbeing",
  "news",
  "budget",
  "parenting",
  "religion",
  "gambling",
  "alcohol",
  "dating",
  "adult",
  "weapons",
  "politics",
  "loans",
]);

// The only categories a campaign may carry. "Fewer like this" works on them.
export const CATEGORIES = Object.freeze([
  "travel",
  "shopping",
  "food",
  "education",
  "technology",
  "services",
  "entertainment",
  "sports",
  "automotive",
  "home",
]);

export const PLACEMENTS = Object.freeze(["newtab"]);

// Ed25519 public keys (raw, base64) whose lists Sadim accepts. None yet: with
// no key no list verifies, so nothing shows even if a list address is set.
export const PINNED_KEYS = Object.freeze([]);

// The TEST key. Its private half is SHA-256 of TEST_KEY_SEED, written here on
// purpose so anyone can sign test lists (scripts/sponsored-sign.mjs test-key).
// It is accepted only from the test file pref and only for campaigns marked
// test, never from the list address.
export const TEST_KEY_SEED = "Sadim TEST sponsored key, never for production";
export const TEST_PUBLIC_KEY = "LPZQJFxwZo7EUS4YPo587VxXZ7Nji7PM4hEWtb5tR/w=";

export const MAX_LIST_BYTES = 256 * 1024;
export const MAX_IMAGE_CHARS = 32 * 1024;
export const FEWER_DAYS = 30;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const IMAGE = /^data:image\/(png|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;

function bytesFromBase64(text) {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

/**
 * Today as a UTC day, "YYYY-MM-DD".
 *
 * @param {Date} [now]
 */
export function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return utcDay(d);
}

/**
 * A list response's body as text, read no further than `maxBytes`. A body
 * that says or turns out to be larger throws, and the rest of it is not
 * downloaded: a server can leave out content-length or send more than it says.
 *
 * @param {Response} response
 * @param {number} [maxBytes]
 * @returns {Promise<string>}
 */
export async function readCapped(response, maxBytes = MAX_LIST_BYTES) {
  const length = Number(response.headers.get("content-length") || 0);
  if (length > maxBytes) {
    await response.body?.cancel();
    throw new Error("the list is too large");
  }
  if (!response.body) {
    return "";
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return text + decoder.decode();
    }
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("the list is too large");
    }
    text += decoder.decode(value, { stream: true });
  }
}

/**
 * Check the envelope's Ed25519 signature over the payload's bytes with any of
 * the given keys, then parse the payload.
 *
 * @param {string} text  The envelope: {"v":1,"payload":"<base64>","signature":"<base64>"}
 * @param {string[]} keys Raw public keys, base64.
 * @returns {Promise<{payload: object, key: string}|null>} null when nothing verifies.
 */
export async function verifyEnvelope(text, keys) {
  if (typeof text !== "string" || text.length > MAX_LIST_BYTES) {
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
    typeof envelope.payload !== "string" ||
    typeof envelope.signature !== "string"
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
        const payload = JSON.parse(new TextDecoder().decode(data));
        return { payload, key };
      }
    } catch {
      // A malformed key or payload: try the next key.
    }
  }
  return null;
}

function validUrl(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || !url.hostname) {
    return null;
  }
  return url;
}

function codes(list, pattern, normalize) {
  if (!Array.isArray(list) || !list.every(c => typeof c === "string" && pattern.test(c))) {
    return null;
  }
  return list.map(normalize);
}

/**
 * Check one campaign. Returns a clean copy or null.
 *
 * @param {object} c
 * @param {{test: boolean}} mode test is true only for the test file.
 */
export function checkCampaign(c, { test }) {
  if (!c || typeof c !== "object") {
    return null;
  }
  const url = validUrl(c.url);
  const countries = codes(c.countries ?? [], /^[A-Za-z]{2}$/, s => s.toUpperCase());
  const languages = codes(c.languages ?? [], /^[A-Za-z]{2,3}$/, s => s.toLowerCase());
  const placements = c.placements ?? [];
  const ok =
    typeof c.id === "string" &&
    ID.test(c.id) &&
    typeof c.sponsor === "string" &&
    c.sponsor.trim().length > 0 &&
    c.sponsor.length <= 40 &&
    typeof c.title === "string" &&
    c.title.trim().length > 0 &&
    c.title.length <= 40 &&
    url &&
    typeof c.image === "string" &&
    c.image.length <= MAX_IMAGE_CHARS &&
    IMAGE.test(c.image) &&
    DAY.test(c.start ?? "") &&
    DAY.test(c.end ?? "") &&
    c.start <= c.end &&
    countries &&
    languages &&
    CATEGORIES.includes(c.category) &&
    !SENSITIVE_TOPICS.includes(c.category) &&
    Array.isArray(placements) &&
    placements.length > 0 &&
    placements.every(p => PLACEMENTS.includes(p)) &&
    Number.isInteger(c.weight) &&
    c.weight >= 1 &&
    c.weight <= 100 &&
    (c.regional === undefined || typeof c.regional === "boolean");
  if (!ok) {
    return null;
  }
  // A test campaign says so in its flag and its title; production refuses it,
  // and the test file accepts nothing else.
  const isTest = c.test === true && /\bTEST\b/.test(c.title);
  if (isTest !== test || (c.test === true) !== test) {
    return null;
  }
  return {
    id: c.id,
    sponsor: c.sponsor.trim(),
    title: c.title.trim(),
    url: url.href,
    host: url.hostname,
    image: c.image,
    start: c.start,
    end: c.end,
    countries,
    languages,
    category: c.category,
    placements: [...placements],
    weight: c.weight,
    // A regional campaign (a Ramadan or MENA-only one, for example) shows only
    // to readers who turned on regional sponsored shortcuts; every default is
    // international (internal sponsored-content decision) [CONFIRM].
    regional: c.regional === true,
    test: isTest,
  };
}

/**
 * Check a verified payload: version, dates and every campaign. A list that
 * has expired, or is older than the one already held, is refused whole; a bad
 * campaign is dropped alone.
 *
 * @returns {{issued: string, expires: string, campaigns: object[]}|null}
 */
export function parseList(payload, { test, today, newerThan = "" }) {
  if (
    !payload ||
    payload.v !== 1 ||
    !DAY.test(payload.issued ?? "") ||
    !DAY.test(payload.expires ?? "") ||
    payload.issued > today ||
    payload.expires < today ||
    payload.issued < newerThan ||
    !Array.isArray(payload.campaigns)
  ) {
    return null;
  }
  const seen = new Set();
  const campaigns = [];
  for (const raw of payload.campaigns.slice(0, 200)) {
    const c = checkCampaign(raw, { test });
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      campaigns.push(c);
    }
  }
  return { issued: payload.issued, expires: payload.expires, campaigns };
}

/**
 * Whether a sponsored shortcut may show at all. Every condition must hold.
 */
export function allowed({
  enabled,
  shortcutsShown,
  permanentPrivate,
  kids,
  hasList,
}) {
  return (
    enabled === true &&
    shortcutsShown === true &&
    permanentPrivate !== true &&
    kids !== true &&
    hasList === true
  );
}

/**
 * Read the "fewer like this" pref: {category: "YYYY-MM-DD"} until that day.
 */
export function parseFewer(text) {
  try {
    const value = JSON.parse(text || "{}");
    const out = {};
    for (const [k, v] of Object.entries(value ?? {})) {
      if (CATEGORIES.includes(k) && typeof v === "string" && DAY.test(v)) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function addFewer(text, category, today) {
  const fewer = parseFewer(text);
  if (!CATEGORIES.includes(category)) {
    return fewer;
  }
  fewer[category] = addDays(today, FEWER_DAYS);
  return fewer;
}

// FNV-1a, 32 bits: a stable number from a string, not a secret.
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * The campaigns that fit this device today. regional is the reader's
 * sadim.regional.sponsored.enabled; without it, regional campaigns never show.
 */
export function eligible({
  campaigns,
  placement = "newtab",
  country,
  language,
  today,
  regional = false,
  fewer = {},
  exclude = () => false,
}) {
  return campaigns.filter(
    c =>
      c.placements.includes(placement) &&
      (c.regional !== true || regional === true) &&
      c.start <= today &&
      today <= c.end &&
      (c.countries.length === 0 || (country && c.countries.includes(country))) &&
      (c.languages.length === 0 || (language && c.languages.includes(language))) &&
      !(fewer[c.category] && today <= fewer[c.category]) &&
      !exclude(c)
  );
}

/**
 * Pick at most one campaign, weighted, stable for the day on this device so
 * the new tab does not change on every open. seed never leaves the device.
 *
 * @returns {object|null}
 */
export function pick(options) {
  const list = eligible(options);
  if (!list.length) {
    return null;
  }
  const total = list.reduce((sum, c) => sum + c.weight, 0);
  let r = hash(`${options.seed ?? ""}|${options.today}`) % total;
  for (const c of list) {
    if (r < c.weight) {
      return c;
    }
    r -= c.weight;
  }
  return list[list.length - 1];
}

/**
 * Which "why this ad" sentence applies: matched on country, language, both or
 * neither.
 */
export function whyScope(c) {
  const byCountry = c.countries.length > 0;
  const byLanguage = c.languages.length > 0;
  if (byCountry && byLanguage) {
    return "both";
  }
  if (byCountry) {
    return "country";
  }
  return byLanguage ? "language" : "none";
}

/**
 * Where the shortcut goes: after the user's own, never past the sixth place
 * [CONFIRM].
 */
export function position(siteCount) {
  return Math.max(1, Math.min(siteCount + 1, 6));
}
