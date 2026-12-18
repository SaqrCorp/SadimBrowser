/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Retype in Arabic, Retype in English: text typed with the wrong keyboard
 * layout, such as "lvpfh" for «مرحبا» or «اثممخ» for "hello", rewritten as
 * if the other layout had been on. The page's context menu offers it in a
 * text field (SadimLayoutChild.sys.mjs does the edit, so Undo restores the
 * text). The conversion runs on this device; nothing is sent anywhere.
 *
 * The keys are the Arabic (101) layout, the default Arabic layout on Windows
 * and Linux, against the US QWERTY layout. The Mac's Arabic layout differs.
 *
 * Latin to Arabic is offered to people who read Arabic (an Arabic interface,
 * system region or web page language); Arabic to Latin to everyone, since
 * only an Arabic keyboard types those letters.
 *
 * A regional feature: on only while the region is in MENA (owner, 2026-12-18;
 * SadimRegion.sys.mjs), where its switch in Settings, Regional shows.
 */

import { MENA_PREF } from "./SadimRegion.sys.mjs";

export const LAYOUT_PREF = "sadim.regional.layoutFix.enabled";
export const ACTOR = "SadimLayout";
export const MENU_ITEM_ID = "context-sadim-layout";
const PREVIEW_LENGTH = 32;

/** What each US key types with the Arabic (101) layout on. */
export const LATIN_TO_ARABIC = Object.freeze({
  "`": "ذ",
  q: "ض", w: "ص", e: "ث", r: "ق", t: "ف", y: "غ", u: "ع", i: "ه", o: "خ",
  p: "ح", "[": "ج", "]": "د",
  a: "ش", s: "س", d: "ي", f: "ب", g: "ل", h: "ا", j: "ت", k: "ن", l: "م",
  ";": "ك", "'": "ط",
  z: "ئ", x: "ء", c: "ؤ", v: "ر", b: "لا", n: "ى", m: "ة", ",": "و",
  ".": "ز", "/": "ظ",
  // With Shift.
  "~": "\u0651",
  Q: "\u064E", W: "\u064B", E: "\u064F", R: "\u064C", T: "لإ", Y: "إ",
  U: "\u2018", I: "÷", O: "×", P: "؛",
  A: "\u0650", S: "\u064D", D: "]", F: "[", G: "لأ", H: "أ", J: "ـ",
  K: "،", L: "/",
  Z: "~", X: "\u0652", C: "}", V: "{", B: "لآ", N: "آ", M: "\u2019",
  "?": "؟",
});

/**
 * The reverse: which US key an Arabic character came from. Characters an
 * English keyboard also types (brackets, slash, tilde) are left out, so they
 * stay as they are.
 */
export const ARABIC_TO_LATIN = Object.freeze(
  Object.fromEntries([
    ...Object.entries(LATIN_TO_ARABIC)
      .filter(([, ar]) => !/^[\x20-\x7e]$/.test(ar))
      .map(([key, ar]) => [ar, key]),
    // Arabic-Indic digits, which some Arabic layouts type on the number row.
    ..."٠١٢٣٤٥٦٧٨٩".split("").map((digit, i) => [digit, String(i)]),
  ])
);

// The longest Arabic output first: «لا» is one key (B), not ل then ا.
const ARABIC_KEYS = Object.keys(ARABIC_TO_LATIN).sort((a, b) => b.length - a.length);

const ARABIC_LETTER = /[\u0621-\u064A]/;
const ARABIC_SCRIPT_RANGES = "\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF";
const ARABIC_SCRIPT = new RegExp(`[${ARABIC_SCRIPT_RANGES}]`);
const ARABIC_SCRIPT_ALL = new RegExp(`[${ARABIC_SCRIPT_RANGES}]`, "g");
const LATIN_LETTER = /[A-Za-z]/;
const VOWEL = /[aeiouy]/i;

/** Text typed on the US layout, as the Arabic layout would have typed it. */
export function toArabic(text) {
  let out = "";
  for (let ch of text) {
    out += LATIN_TO_ARABIC[ch] ?? ch;
  }
  return out;
}

/** Text typed on the Arabic layout, as the US layout would have typed it. */
export function toEnglish(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    let ar = ARABIC_KEYS.find(key => text.startsWith(key, i));
    if (!ar) {
      out += text[i];
      i++;
      continue;
    }
    i += ar.length;
    if (ar == "لا" && endsEnglishGh(out, text.slice(i))) {
      // G then H types «لا» too: "night", "though" (see endsEnglishGh).
      out += "gh";
    } else {
      out += ARABIC_TO_LATIN[ar];
    }
  }
  return out;
}

/**
 * «لا» is both the B key and G then H. English has "gh" mostly after i or u
 * at the end of a word or before t (high, night, though, thought) and "b"
 * nearly everywhere else (about, web, public, possible).
 */
function endsEnglishGh(before, after) {
  if (!/[iu]$/i.test(before)) {
    return false;
  }
  let next = after[0];
  return next === undefined || next == "ف" || !ARABIC_LETTER.test(next);
}

// A word, with trailing punctuation, that a keyboard can type in one script.
const words = text => text.split(/\s+/).filter(Boolean);

/**
 * Whether English words read like Arabic typed with the US layout on: a word
 * holds a key that types an Arabic letter (; [ ] ` ,) or has three letters
 * and no vowel ("lvpfh" for «مرحبا»). Capitals, digits and addresses do not
 * count, so "HTML", "mp3" and "user@example.com" stay English.
 */
export function looksLikeArabicOnLatinKeys(text) {
  return words(text).some(word => {
    let core = word.replace(/[.!?:"]+$/, "");
    if (!/^[A-Za-z;\[\]`',./]+$/.test(core) || core == core.toUpperCase()) {
      return false;
    }
    return /[;\[\]`,]/.test(core) || (/^[a-z]{3,}$/.test(core) && !VOWEL.test(core));
  });
}

/**
 * Whether converted text reads like English: every word is letters, with an
 * apostrophe or closing punctuation at most, and a word of three letters or
 * more has a vowel. Arabic words rarely pass: و, د, ك, ج and ز type
 * punctuation on the US layout, and «مرحبا» becomes "lvpfh".
 */
export function looksLikeEnglish(text) {
  let list = words(text);
  return (
    list.length > 0 &&
    list.every(word => {
      let core = word.replace(/^["']+|[.,!?:;"']+$/g, "");
      if (!/^[A-Za-z]+('[A-Za-z]+)?$/.test(core)) {
        return /^\d+$/.test(core);
      }
      return core.length < 3 || VOWEL.test(core);
    })
  );
}

/**
 * What the menu offers for some text, or null.
 *
 * @param {string} text The selected text, or the whole field.
 * @param {object} options
 * @param {boolean} options.selected The user selected the text, so they mean
 *   it: no check that it reads like the wrong layout.
 * @param {boolean} options.readsArabic Offer Latin to Arabic.
 * @returns {{to: "ar"|"en", text: string}|null}
 */
export function suggest(text, { selected = false, readsArabic = false } = {}) {
  if (!text?.trim()) {
    return null;
  }
  let hasArabic = ARABIC_LETTER.test(text);
  let hasLatin = LATIN_LETTER.test(text);
  if (hasArabic && !hasLatin) {
    // Every Arabic character must come from a key, or this is not a layout
    // mistake (Persian, Urdu, or Arabic from another source).
    let rest = text.replace(ARABIC_SCRIPT_ALL, ch => (ch in ARABIC_TO_LATIN ? "" : ch));
    if (ARABIC_SCRIPT.test(rest)) {
      return null;
    }
    let converted = toEnglish(text);
    if (!selected && !looksLikeEnglish(converted)) {
      return null;
    }
    return { to: "en", text: converted };
  }
  if (hasLatin && !hasArabic && readsArabic) {
    if (!selected && !looksLikeArabicOnLatinKeys(text)) {
      return null;
    }
    return { to: "ar", text: toArabic(text) };
  }
  return null;
}

/** Converts text the way `suggest` offered. */
export function retype(text, to) {
  return to == "ar" ? toArabic(text) : toEnglish(text);
}

/** The start of the converted text for the menu label, on one line. */
export function preview(text, length = PREVIEW_LENGTH) {
  let line = text.replace(/\s+/g, " ").trim();
  return line.length > length ? line.slice(0, length - 1).trimEnd() + "…" : line;
}

/** Whether the user reads Arabic: interface, system region or page languages. */
export function readsArabic() {
  let tags = [
    ...Services.locale.appLocalesAsBCP47,
    ...Services.locale.regionalPrefsLocales,
    ...Services.prefs.getCharPref("intl.accept_languages", "").split(","),
  ];
  return tags.some(tag => /^ar\b/i.test(tag.trim()));
}

/**
 * The context menu item, in each browser window. It stays hidden until the
 * field's text comes back from the page and has something to offer.
 */
export const SadimLayout = {
  registered: false,

  register() {
    if (this.registered) {
      return;
    }
    ChromeUtils.registerWindowActor(ACTOR, {
      parent: {
        esModuleURI: "moz-src:///browser/components/sadimfeatures/SadimLayoutParent.sys.mjs",
      },
      child: {
        esModuleURI: "moz-src:///browser/components/sadimfeatures/SadimLayoutChild.sys.mjs",
      },
      // A text field in a frame has the frame's own actor.
      allFrames: true,
      messageManagerGroups: ["browsers"],
    });
    this.registered = true;
  },

  init(win) {
    let doc = win.document;
    let popup = doc.getElementById("contentAreaContextMenu");
    if (!popup || doc.getElementById(MENU_ITEM_ID)) {
      return;
    }
    this.register();
    let item = doc.createXULElement("menuitem");
    item.id = MENU_ITEM_ID;
    item.hidden = true;
    item.addEventListener("command", () => this.run(win, item));
    doc.getElementById("context-selectall").after(item);
    popup.addEventListener("popupshowing", event => {
      if (event.target == popup) {
        this.update(win, item);
      }
    });
  },

  /** Hides the item, then shows it if the field has something to offer. */
  async update(win, item) {
    item.hidden = true;
    let menu = win.gContextMenu;
    if (
      !menu?.contentData ||
      !menu.onEditable ||
      menu.onPassword ||
      !Services.prefs.getBoolPref(LAYOUT_PREF, false) ||
      !Services.prefs.getBoolPref(MENA_PREF, false)
    ) {
      return;
    }
    let field;
    try {
      field = await menu.actor.manager
        .getActor(ACTOR)
        .sendQuery("SadimLayout:Read", { targetIdentifier: menu.targetIdentifier });
    } catch {
      return;
    }
    let offer = suggest(field?.text, {
      selected: field?.selected,
      readsArabic: readsArabic(),
    });
    // The menu may have closed, or opened again elsewhere, while waiting.
    if (!offer || win.gContextMenu !== menu) {
      return;
    }
    item.sadimLayout = { to: offer.to, targetIdentifier: menu.targetIdentifier, actor: menu.actor };
    win.document.l10n.setAttributes(
      item,
      offer.to == "ar" ? "sadim-layout-retype-arabic" : "sadim-layout-retype-english",
      // The preview is in the other script than the label around it: first-strong isolates (U+2068, U+2069) keep
      // its letters and punctuation in their own order, since Gecko's Fluent does not isolate placeables.
      { text: `\u2068${preview(offer.text)}\u2069` }
    );
    item.hidden = false;
  },

  run(win, item) {
    let { to, targetIdentifier, actor } = item.sadimLayout ?? {};
    if (!to) {
      return;
    }
    try {
      actor.manager
        .getActor(ACTOR)
        .sendAsyncMessage("SadimLayout:Retype", { targetIdentifier, to });
    } catch {
      // The page went away.
    }
  },
};
