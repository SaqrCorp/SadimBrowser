// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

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
