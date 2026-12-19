// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

import { releaseName } from "./release-names.mjs";

export const LANGS = ["ar", "en"];

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

// Fills {name} in a string from `values`; every placeholder must be given.
export function fill(text, values = {}) {
  return text.replace(/\{(\w+)\}/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`no value for {${name}} in "${text}"`);
    return values[name];
  });
}

export const dirOf = (lang) => (lang === "ar" ? "rtl" : "ltr");
export const otherLang = (lang) => (lang === "ar" ? "en" : "ar");

// Numbers and dates in the page's language: Arabic pages use Arabic-Indic
// digits, with «٬» for thousands and «٫» for decimals (owner, 2026-12-15).
// Versions, addresses and code are never formatted here, so they keep Latin
// digits. The Arabic locale names the language only, never a country: the
// site is for every Arabic reader (owner, 2026-12-18), and "ar" gives the
// same digits, separators and month names as the Egyptian locale it
// replaced. en-GB is the spelling the English copy uses ("Licence",
// "summarise"), not a region it targets.
const LOCALES = { ar: "ar-u-nu-arab", en: "en-GB" };

export const formatNumber = (lang, n, options) => new Intl.NumberFormat(LOCALES[lang], options).format(n);

// A version as the site shows it: the release's name when it has one (1.0, from
// release-names.json), else Sadim's own number, and never the "esr" the build's
// display version ends in (owner, 2026-12-13). What the download page matches on
// stays the build version; only what a reader sees changes.
export const showVersion = (version) => releaseName(String(version).replace(/esr$/i, ""));

// "2026-12-12" to "12 December 2026" or "١٢ ديسمبر ٢٠٢٦".
export function formatDate(lang, iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) throw new Error(`not a date: ${iso}`);
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: "long", timeZone: "UTC" }).format(date);
}
