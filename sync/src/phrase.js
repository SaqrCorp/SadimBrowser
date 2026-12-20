/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The phrase: 24 BIP39 words from a 32-byte seed, plus one word that says
// when it was made. The seed is the key, the words are the seed in a form a
// person can write down, and the last word is what stops a screenshot of the
// code from being a key forever.
//
// Brave's convention, deliberately: 24 words from the same list, a 25th that
// encodes the day, and a join window of about a day and a half. Their epoch
// is kept so a phrase from a Brave chain reads the same way, which costs
// nothing and makes the two schemes comparable.

import { WORDS } from "./bip39.js";

const EPOCH_MS = Date.UTC(2022, 4, 10); // 10 May 2022, the words-v2 epoch
const DAY_MS = 86_400_000;
const SEED_BYTES = 32;
const CHECKSUM_BITS = 8;
const WORD_COUNT = 24;

const encoder = new TextEncoder();

async function sha256(bytes) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

/** 32 bytes to 24 words, with the BIP39 checksum the list is designed around. */
export async function wordsFromSeed(seed) {
  if (!(seed instanceof Uint8Array) || seed.length !== SEED_BYTES) {
    throw new Error(`a seed is ${SEED_BYTES} bytes`);
  }
  const checksum = (await sha256(seed))[0];
  const bits = [];
  for (const byte of seed) for (let i = 7; i >= 0; i -= 1) bits.push((byte >> i) & 1);
  for (let i = 7; i >= CHECKSUM_BITS - 8; i -= 1) bits.push((checksum >> i) & 1);

  const words = [];
  for (let i = 0; i < WORD_COUNT; i += 1) {
    let index = 0;
    for (let j = 0; j < 11; j += 1) index = (index << 1) | bits[i * 11 + j];
    words.push(WORDS[index]);
  }
  return words;
}

/** 24 words back to the seed, or an error naming what is wrong with them. */
export async function seedFromWords(words) {
  if (!Array.isArray(words) || words.length !== WORD_COUNT) {
    throw Object.assign(new Error("a phrase is 24 words plus one"), { code: "words_count" });
  }
  const bits = [];
  for (const word of words) {
    const index = WORDS.indexOf(String(word).toLowerCase());
    if (index < 0) throw Object.assign(new Error(`not a word in the list: ${word}`), { code: "unknown_word" });
    for (let i = 10; i >= 0; i -= 1) bits.push((index >> i) & 1);
  }
  const seed = new Uint8Array(SEED_BYTES);
  for (let i = 0; i < SEED_BYTES; i += 1) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i * 8 + j];
    seed[i] = byte;
  }
  const expected = (await sha256(seed))[0];
  let checksum = 0;
  for (let i = 0; i < CHECKSUM_BITS; i += 1) checksum = (checksum << 1) | bits[SEED_BYTES * 8 + i];
  if (checksum !== expected >> (8 - CHECKSUM_BITS)) {
    throw Object.assign(new Error("the words are not a valid phrase"), { code: "checksum" });
  }
  return seed;
}

function dayIndex(now) {
  const days = Math.round((now - EPOCH_MS) / DAY_MS);
  return ((days % WORDS.length) + WORDS.length) % WORDS.length;
}

function dayDistance(a, b) {
  const raw = Math.abs(a - b);
  return Math.min(raw, WORDS.length - raw);
}

/** The phrase a user writes down: the words plus today's word. */
export async function generatePhrase(seed, now = Date.now()) {
  const words = await wordsFromSeed(seed);
  return [...words, WORDS[dayIndex(now)]].join(" ");
}

/**
 * Read a phrase back. Accepts the 25-word form, and a 24-word form only from
 * before the words-v2 epoch, which nobody has. `now` is injectable so the
 * window can be tested without waiting a day.
 */
export async function parsePhrase(text, now = Date.now()) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  if (words.length === WORD_COUNT + 1) {
    const seed = await seedFromWords(words.slice(0, WORD_COUNT));
    const encoded = WORDS.indexOf(words[WORD_COUNT].toLowerCase());
    if (encoded < 0) throw Object.assign(new Error("the last word is not a date word"), { code: "unknown_word" });
    const actual = dayIndex(now);
    const distance = dayDistance(actual, encoded);
    if (distance > 1) {
      const expired = actual > encoded && actual - encoded < WORDS.length / 2;
      throw Object.assign(new Error(expired ? "this phrase has expired" : "this phrase is dated in the future"), {
        code: expired ? "expired" : "future",
      });
    }
    return seed;
  }
  throw Object.assign(new Error("a phrase is 24 words plus one"), { code: "words_count" });
}

/** The key the records are encrypted with: HKDF-SHA256(seed) to AES-256-GCM. */
export async function deriveContentKey(seed) {
  const base = await crypto.subtle.importKey("raw", seed, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: encoder.encode("sadim sync v1"),
      info: encoder.encode("content"),
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** A fresh 32-byte seed. */
export function newSeed() {
  return crypto.getRandomValues(new Uint8Array(SEED_BYTES));
}
