/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Converts Franco-Arabic (Arabizi: Arabic in Latin letters and digits, such
 * as "3arabi" or "7aga") to Arabic script, on the device. A word in the table
 * (ArabiziWords.sys.mjs) takes its listed spelling; any other word goes
 * through the letter rules below. Nothing here touches the network.
 */

import { ARABIZI_WORDS } from "moz-src:///browser/components/urlbar/sadim/ArabiziWords.sys.mjs";

// Digits Arabizi uses for Arabic letters. "2" is a hamza, or ق in Cairo and
// Beirut; the table spells the common ق words.
const DIGIT_LETTERS = {
  2: "ء",
  3: "ع",
  5: "خ",
  6: "ط",
  7: "ح",
  8: "غ",
  9: "ص",
};

// Longest first, so "sh" wins over "s" and "3'" over "3".
const CLUSTERS = [
  ["3'", "غ"],
  ["7'", "خ"],
  ["9'", "ض"],
  ["6'", "ظ"],
  ["sh", "ش"],
  ["ch", "ش"],
  ["kh", "خ"],
  ["gh", "غ"],
  ["th", "ث"],
  ["dh", "ذ"],
  ["ou", "و"],
  ["oo", "و"],
  ["ee", "ي"],
  ["ii", "ي"],
  ["ei", "ي"],
  ["ai", "ي"],
  ["aa", "ا"],
];

const CONSONANTS = {
  b: "ب",
  p: "ب",
  t: "ت",
  g: "ج",
  j: "ج",
  d: "د",
  r: "ر",
  z: "ز",
  s: "س",
  c: "ك",
  f: "ف",
  v: "ف",
  q: "ق",
  k: "ك",
  l: "ل",
  m: "م",
  n: "ن",
  h: "ه",
  w: "و",
  y: "ي",
  x: "كس",
  ...DIGIT_LETTERS,
};

const VOWELS = new Set(["a", "e", "i", "o", "u"]);
const ARABIZI_DIGITS = new Set(Object.keys(DIGIT_LETTERS));
const WORD = /^[a-z23456789']+$/;
const ARABIC_SCRIPT = /[\u0600-\u06FF]/;

/**
 * Whether a typed query reads as Arabizi rather than English, a product name
 * or an address: a word mixes letters with one of the digits 2 3 5 6 7 8 9
 * next to a vowel ("3arabi", "ma3lesh"; not "mp3", "h264" or "web3"), or
 * every word is a known Arabizi word and there are two or more of them, or
 * one longer known word ("habibi").
 *
 * @param {string} text The text typed in the address bar.
 * @returns {boolean}
 */
export function looksLikeArabizi(text) {
  let trimmed = text.trim().toLowerCase();
  if (!trimmed || trimmed.length > 120 || ARABIC_SCRIPT.test(trimmed)) {
    return false;
  }
  // Addresses, paths, e-mail and search shortcuts are never Arabizi.
  if (/[./:@\\#?=&]/.test(trimmed)) {
    return false;
  }
  let words = trimmed.split(/\s+/);
  if (!words.every(word => WORD.test(word))) {
    return false;
  }
  if (words.some(hasArabiziDigit)) {
    return true;
  }
  let known = words.filter(word => ARABIZI_WORDS.has(word));
  if (known.length != words.length) {
    return false;
  }
  return words.length >= 2 || words[0].length >= 5;
}

function hasArabiziDigit(word) {
  if (!/[a-z]/.test(word)) {
    return false;
  }
  for (let i = 0; i < word.length; i++) {
    if (!ARABIZI_DIGITS.has(word[i])) {
      continue;
    }
    if (VOWELS.has(word[i - 1]) || VOWELS.has(word[i + 1])) {
      return true;
    }
  }
  return false;
}

/**
 * Converts an Arabizi query to Arabic script, word by word.
 *
 * @param {string} text An Arabizi query.
 * @returns {string}
 */
export function convertArabizi(text) {
  let words = text.trim().toLowerCase().split(/\s+/);
  let out = [];
  for (let i = 0; i < words.length; i++) {
    let word = words[i];
    let next = words[i + 1];
    // Arabic writes "and", "in the", "and the" and "with the" joined to the
    // next word: "w zamalek" والزمالك, "fel cinema" في السينما.
    let prefix = PREFIXES[word];
    if (prefix !== undefined && next) {
      out.push(prefix.join(convertWord(next, prefix.article)));
      i++;
    } else {
      out.push(convertWord(word));
    }
  }
  return out.join(" ");
}

// A word that joins the next one, with what it adds before it.
const PREFIXES = {
  el: { join: w => w, article: true },
  al: { join: w => w, article: true },
  il: { join: w => w, article: true },
  w: { join: w => "و" + w, article: false },
  wa: { join: w => "و" + w, article: false },
  wel: { join: w => "و" + w, article: true },
  fel: { join: w => "في " + w, article: true },
  fil: { join: w => "في " + w, article: true },
  bel: { join: w => "ب" + w, article: true },
  bil: { join: w => "ب" + w, article: true },
};

/**
 * @param {string} word One word.
 * @param {boolean} [withArticle] Whether the word follows a separate "el".
 */
function convertWord(word, withArticle = false) {
  if (withArticle) {
    return (
      ARABIZI_WORDS.get("el" + word) ??
      addArticle(ARABIZI_WORDS.get(word) ?? spell(word, true))
    );
  }
  if (ARABIZI_WORDS.has(word)) {
    return ARABIZI_WORDS.get(word);
  }
  // The article written on the word: "elbet", "el-bet".
  let article = word.match(/^(el|al|il)-?(.{2,})$/);
  if (article) {
    return addArticle(ARABIZI_WORDS.get(article[2]) ?? spell(article[2], true));
  }
  if (PREFIXES[word]) {
    return PREFIXES[word].join(PREFIXES[word].article ? "ال" : "");
  }
  return spell(word, false);
}

function addArticle(arabic) {
  return arabic.startsWith("ال") ? arabic : "ال" + arabic;
}

/**
 * Spells one word letter by letter. Short vowels inside a word are left
 * out, as Arabic writes them; a vowel before a final consonant is taken as
 * long ("kitab" كتاب); a word-final "a" is ة after two or more letters
 * ("kalma" كلمة) and ا otherwise; a final "i", "e" or "y" is ي.
 */
function spell(word, afterArticle) {
  let out = "";
  let i = 0;
  while (i < word.length) {
    let rest = word.slice(i);
    let atStart = i == 0 && !afterArticle;
    let atEnd = (n = 1) => i + n == word.length;

    if (atStart && VOWELS.has(word[0])) {
      // A word that starts with a vowel starts with alef.
      let cluster = CLUSTERS.find(([latin]) => rest.startsWith(latin));
      if (cluster && /^(ou|oo|ee|ii|ei|ai)$/.test(cluster[0])) {
        out += "ا" + cluster[1];
        i += 2;
      } else {
        out += word[0] == "i" || word[0] == "e" ? "إ" : "ا";
        i += 1;
      }
      continue;
    }

    let cluster = CLUSTERS.find(([latin]) => rest.startsWith(latin));
    if (cluster) {
      out += cluster[1];
      i += cluster[0].length;
      continue;
    }
    // "aw" and "ay" before a consonant are diphthongs: "yawm" يوم, "bayt"
    // بيت. Before a vowel the w or y is a consonant: "jawal".
    if (/^a[wy][^aeiou]/.test(rest) || /^a[wy]$/.test(rest)) {
      out += rest[1] == "w" ? "و" : "ي";
      i += 2;
      continue;
    }
    // A final "eh" or "ah" after a consonant is ة: "souriyeh" سورية.
    if (/^[ae]h$/.test(rest) && out.length >= 2) {
      out += "ة";
      i += 2;
      continue;
    }

    let letter = word[i];
    if (letter == "'") {
      i += 1;
      continue;
    }
    if (VOWELS.has(letter)) {
      if (atEnd()) {
        if (letter == "a") {
          out += out.length >= 2 ? "ة" : "ا";
        } else if (letter == "i" || letter == "e") {
          out += "ي";
        } else {
          out += "و";
        }
      } else if (letter == "a" && atEnd(2) && !VOWELS.has(word[i + 1])) {
        // A vowel before the final consonant reads long: "kitab" كتاب.
        out += "ا";
      }
      i += 1;
      continue;
    }
    if (letter == "y" && atEnd()) {
      out += "ي";
      i += 1;
      continue;
    }
    // A doubled consonant is written once (Arabic marks it with a shadda).
    if (letter == word[i + 1] && !ARABIZI_DIGITS.has(letter)) {
      i += 1;
      continue;
    }
    out += CONSONANTS[letter] ?? "";
    i += 1;
  }
  return out;
}
