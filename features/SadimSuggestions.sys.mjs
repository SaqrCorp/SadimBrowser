/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Search suggestions as the address bar shows them, after the engine sent
 * them (patches/0167-sadim-search-suggestions.patch, in
 * SearchSuggestionController). Two things, on this device, with no request:
 *
 * - Adult terms are dropped. Nour's suggestions are titles from Wikipedia, so
 *   typing "face" offered an adult term (docs/research/feature-audit.md). The
 *   list below is a floor for any engine; the full filter belongs on Nour's
 *   side (SaqrCorp/NourSearch), where it can cover every language.
 * - Typing Sadim's name offers searches for Sadim. Nour had no suggestion for
 *   "sadim" or «سديم».
 */

// Matched anywhere in a suggestion: stems with no innocent reading.
const ADULT_STEMS = [
  "porn",
  "hentai",
  "xxx",
  "nsfw",
  "onlyfans",
  "facesit",
  "blowjob",
  "milf",
  "camgirl",
  "سكس",
  "اباحي",
  "إباحي",
  "اباحيه",
  "إباحية",
];

// Matched as whole words only, so "Sussex" or "Essex" stay.
const ADULT_WORDS = ["sex", "sexy", "nude", "nudes", "naked", "escort", "escorts", "fetish", "نيك", "عاري", "عارية"];

const WORD = new RegExp(
  `(^|[^\\p{L}\\p{N}])(${ADULT_WORDS.join("|")})(?=$|[^\\p{L}\\p{N}])`,
  "iu"
);

/**
 * Whether a suggestion holds an adult term.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function isAdult(text) {
  let lower = String(text).toLowerCase();
  return ADULT_STEMS.some(stem => lower.includes(stem)) || WORD.test(lower);
}

// Searches offered while the user types Sadim's name, in the script typed.
const SADIM_LATIN = "sadim";
const SADIM_ARABIC = "سديم";
const SADIM_SUGGESTIONS = {
  latin: ["sadim browser", "sadim browser download", "sadim sshield", "sadim wasl"],
  arabic: ["متصفح سديم", "تنزيل متصفح سديم", "سديم وصل"],
};
const ARABIC = /\p{Script=Arabic}/u;

/**
 * Sadim's own searches for a typed string, or none. The string must be at
 * least three letters of the name ("sad" offers them, "sa" does not) or the
 * name followed by more ("sadim b" keeps the ones that start with it).
 *
 * @param {string} searchString
 * @returns {string[]}
 */
export function sadimSuggestions(searchString) {
  let typed = String(searchString ?? "").trim().toLowerCase();
  if (!typed) {
    return [];
  }
  let arabic = ARABIC.test(typed);
  let name = arabic ? SADIM_ARABIC : SADIM_LATIN;
  let list = arabic ? SADIM_SUGGESTIONS.arabic : SADIM_SUGGESTIONS.latin;
  if (typed.length >= 3 && name.startsWith(typed)) {
    return list;
  }
  if (typed.startsWith(name)) {
    return list.filter(s => s.startsWith(typed) && s != typed);
  }
  return [];
}

/**
 * The suggestions to show: the engine's, without adult terms, after Sadim's
 * own when the user is typing Sadim's name. Order is kept and nothing is
 * repeated.
 *
 * @param {string} searchString What the user typed.
 * @param {string[]} suggestions The engine's suggestions.
 * @returns {string[]}
 */
export function refine(searchString, suggestions) {
  let out = [];
  let seen = new Set();
  for (let s of [...sadimSuggestions(searchString), ...(suggestions ?? [])]) {
    if (typeof s != "string" || isAdult(s)) {
      continue;
    }
    let key = s.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(s);
    }
  }
  return out;
}

// The name patches/0167 imports through its lazy getter.
export const SadimSuggestions = Object.freeze({ isAdult, sadimSuggestions, refine });
