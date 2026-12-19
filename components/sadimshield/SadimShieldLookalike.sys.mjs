/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Does a host name pretend to be a well known brand? The look-alike warning
 * (docs/SHIELD.md section 12.7) asks this when a page asks for a password or
 * a card number. Everything runs on the device from a list that ships with
 * the browser: no request, no log.
 *
 * Pure: no browser API, so Node tests it. The public suffix list is passed
 * in (Services.eTLD in the browser).
 *
 * What it names, for a host that is not a brand's own and not on the allowed
 * list:
 *   embedded    the brand's own domain sits left of the real one
 *               (paypal.com.example.net)
 *   homoglyph   letters of another script or digits that read as the brand
 *               (paypa1, payраl with a Cyrillic a)
 *   hyphenated  the brand's name split by hyphens (wells-fargo)
 *   hyphen      the brand's token is one hyphen part (nbe-login, secure-paypal)
 *   contained   a long token inside a longer word (alrajhibank-ksa)
 *   typosquat   one slip from a long token (instagrarn is a homoglyph; a
 *               dropped letter is this)
 * What it does not name: the brand's label under another suffix
 * (paypal.example), which too many real regional sites use.
 */

// Letters of other scripts that look like a Latin letter, picked by hand (the
// crawler's table, crawler/src/domain.mjs; a copy, because that file needs
// Node). They win where UTS39 below says otherwise.
const HAND = {
  "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x",
  "\u0456": "i", "\u0458": "j", "\u0455": "s", "\u0501": "d", "\u04bb": "h", "\u051b": "q", "\u051d": "w",
  "\u04cf": "l", "\u043a": "k", "\u043c": "m", "\u0442": "t", "\u043d": "h", "\u0432": "b",
  "\u03bf": "o", "\u03b1": "a", "\u03bd": "v", "\u03b9": "i", "\u03ba": "k", "\u03c1": "p", "\u03c4": "t",
  "\u03c5": "u", "\u03c7": "x", "\u0261": "g", "\u217c": "l", "\u0131": "i", "\u0251": "a", "\ua731": "s",
};

// Unicode's own list of characters that read as a Latin small letter or a
// digit, keyed by what they read as: the letters of the scripts a domain name
// may use (Latin, Cyrillic, Greek, Armenian, Georgian, Cherokee, Hebrew,
// Arabic) and decimal digits of any script. Data from the Unicode Consortium
// under the Unicode License v3 (NOTICE). Made by tools/confusables.mjs; the
// crawler keeps the same table, and test/lookalike.test.mjs checks they agree.
// UTS #39 confusables.txt 18.0.0 (2026-08-06).
const UTS39 = {
  "2": "\u01a8\u10f7\u2d27\ua645\ua75b",
  "3": "\u021d\u025c\u0292\u0437\u04e1\u0969\u0ae9\u10d5\ua76b",
  "4": "\uab9e",
  "6": "\u0431\uabbe",
  "7": "\u1c84",
  "8": "\u0223\u09ea\u0a6a",
  "9": "\u09ed\u0a67\u0b68\u0d6d\ua76f",
  a: "\u0251\u03b1\u0430\uab64",
  b: "\u0185\u044c\uab9f",
  c: "\u03c2\u0441\u1c83\u1d04\uabaf",
  d: "\u0501\uabb7",
  e: "\u0435\u04bd\uab32",
  f: "\u0192\u0284\u0584\u1e9d\ua799\uab35",
  g: "\u018d\u0261\u0581\u1d83",
  h: "\u04bb\u0570\u2d19\uab92",
  i: "\u0131\u0269\u026a\u03b9\u0456\u0582\ua647\uab75",
  j: "\u0237\u03f3\u0458\u0575",
  l: "\u01c0\u04cf\u05d5\u05df\u0627\u0661\u06f1\ua781\ua7fe",
  n: "\u0578\u057c",
  o: "\u03bf\u03c3\u043e\u0585\u05e1\u0647\u0665\u06be\u06c1\u06d5\u06f5\u0966\u09e6\u0a66\u0ae6\u0b66\u0be6\u0c66\u0d66\u0e50\u0ed0\u1040\u10ff\u17e0\u1a80\u1a90\u1c82\u1d0f\u1d11\uab3d",
  p: "\u00fe\u01bf\u03c1\u03f8\u0440",
  q: "\u051b\u0563\u0566",
  r: "\u0433\u1d26\uab47\uab48\uab81",
  s: "\u01bd\u0455\ua731\uabaa",
  u: "\u028b\u03c5\u057d\u1d1c\ua79f\uab4e\uab52",
  v: "\u03bd\u0475\u05d8\u1d20\uaba9",
  w: "\u026f\u0448\u0461\u051d\u0561\u1d21\ua7fa\uab83\uaba4",
  x: "\u0445",
  y: "\u0263\u028f\u03b3\u0443\u04af\u10e7\u1d8c\u1eff\uab5a",
  z: "\u1d22\u2c6c\u2d2d\uab93",
};

/** Every character that reads as a Latin letter or digit, and what it reads as. */
export const CONFUSABLES = new Map(Object.entries(HAND));
for (const [to, from] of Object.entries(UTS39)) {
  for (const ch of from) {
    if (!CONFUSABLES.has(ch)) {
      CONFUSABLES.set(ch, to);
    }
  }
}

// Digits and letter pairs that read as other letters.
const FOLDS = [
  [/rn/g, "m"],
  [/vv/g, "w"],
  [/[1il]/g, "l"],
  [/0/g, "o"],
  [/3/g, "e"],
  [/5/g, "s"],
];

// How much a kind says, most telling first.
const ORDER = ["embedded", "homoglyph", "hyphenated", "hyphen", "contained", "typosquat"];

// Token lengths a rule needs.
const HOMOGLYPH_MIN = 4;
const HYPHENATED_MIN = 5;
const CONTAINED_MIN = 9;
const TYPO_MIN = 8;
const TYPO_TWO_MIN = 12;

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

// RFC 3492 decoder: an "xn--" label as the letters a reader sees.
const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;

function adapt(delta, points, first) {
  delta = first ? Math.floor(delta / DAMP) : delta >> 1;
  delta += Math.floor(delta / points);
  let k = 0;
  while (delta > ((BASE - T_MIN) * T_MAX) >> 1) {
    delta = Math.floor(delta / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * delta) / (delta + SKEW));
}

function digit(code) {
  if (code >= 0x30 && code <= 0x39) {
    return code - 0x16;
  }
  if (code >= 0x61 && code <= 0x7a) {
    return code - 0x61;
  }
  if (code >= 0x41 && code <= 0x5a) {
    return code - 0x41;
  }
  return BASE;
}

/** Decode the part of a label after "xn--"; null when it is not valid. */
export function punycodeDecode(input) {
  const out = [];
  const split = input.lastIndexOf("-");
  for (let i = 0; i < Math.max(split, 0); i++) {
    if (input.charCodeAt(i) >= 0x80) {
      return null;
    }
    out.push(input.charCodeAt(i));
  }
  let n = 0x80;
  let bias = 72;
  let i = 0;
  for (let at = split > 0 ? split + 1 : 0; at < input.length; ) {
    const oldi = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      if (at >= input.length) {
        return null;
      }
      const d = digit(input.charCodeAt(at++));
      if (d >= BASE) {
        return null;
      }
      i += d * w;
      const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
      if (d < t) {
        break;
      }
      w *= BASE - t;
    }
    const len = out.length + 1;
    bias = adapt(i - oldi, len, oldi == 0);
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff) {
      return null;
    }
    out.splice(i++, 0, n);
  }
  try {
    return String.fromCodePoint(...out);
  } catch {
    return null;
  }
}

/** A label as a reader sees it: punycode decoded, lower case. */
export function readable(label) {
  const lower = label.toLowerCase();
  if (lower.startsWith("xn--")) {
    return punycodeDecode(lower.slice(4)) || lower;
  }
  return lower;
}

/** What a reader sees: letters of other scripts and look-alike digits folded to the Latin letter. */
export function skeleton(text) {
  let out = "";
  for (const ch of text.normalize("NFKC").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")) {
    out += CONFUSABLES.get(ch) ?? ch;
  }
  out = out.replace(/-/g, "");
  for (const [re, to] of FOLDS) {
    out = out.replace(re, to);
  }
  return out;
}

/** Optimal string alignment distance: insert, delete, substitute, swap two neighbours. */
export function distance(a, b) {
  if (a == b) {
    return 0;
  }
  if (Math.abs(a.length - b.length) > 2) {
    return Math.abs(a.length - b.length);
  }
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) {
    d[0][j] = j;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] == b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/**
 * @param {object} data
 * @param {{id: string, name: string, nameAr?: string, domains: string[], tokens: string[]}[]} data.brands
 * @param {string[]} data.allowed Registrable domains never named.
 * @param {(host: string) => string | null} data.registrable A host's registrable
 *   domain, from the public suffix list.
 * @returns {{check: (host: string) => ({brand: object, kind: string, token: string} | null)}}
 */
export function makeMatcher({ brands, allowed, registrable }) {
  const base = host => {
    let r = null;
    try {
      r = registrable(host);
    } catch {}
    if (r) {
      return r;
    }
    const labels = host.split(".");
    return labels.slice(-2).join(".");
  };
  const prepared = brands.map(brand => ({
    brand,
    tokens: brand.tokens.map(t => ({ text: t.toLowerCase(), sk: skeleton(t) })),
    domains: brand.domains.map(d => d.toLowerCase()),
  }));
  const own = new Set();
  for (const p of prepared) {
    for (const d of p.domains) {
      own.add(base(d));
    }
  }
  for (const d of allowed) {
    own.add(base(d.toLowerCase()));
  }

  function match(p, label, parts, sub) {
    const hits = [];
    const add = (kind, token) => hits.push({ brand: p.brand, kind, token });
    for (const d of p.domains) {
      if (sub && `.${sub}.`.includes(`.${d}.`)) {
        add("embedded", d);
      }
    }
    const flat = label.replace(/-/g, "");
    const sl = skeleton(label);
    for (const t of p.tokens) {
      if (label == t.text) {
        continue;
      }
      if (parts.length > 1 && t.text.length >= HYPHENATED_MIN && (flat == t.text || sl == t.sk)) {
        add("hyphenated", t.text);
      }
      if (t.text.length >= HOMOGLYPH_MIN) {
        if (parts.some(x => x != t.text && skeleton(x) == t.sk)) {
          add("homoglyph", t.text);
        }
      }
      if (parts.length > 1 && parts.includes(t.text)) {
        add("hyphen", t.text);
      }
      if (t.text.length >= CONTAINED_MIN && (label.includes(t.text) || sl.includes(t.sk))) {
        add("contained", t.text);
      }
      if (t.text.length >= TYPO_MIN) {
        const limit = t.text.length >= TYPO_TWO_MIN ? 2 : 1;
        if ([label, ...parts].some(x => x.length >= t.text.length - limit && x != t.text && distance(skeleton(x), t.sk) <= limit)) {
          add("typosquat", t.text);
        }
      }
    }
    return hits;
  }

  return {
    /**
     * @param {string} host A host as the address bar holds it (punycode allowed).
     * @returns {{brand: object, kind: string, token: string} | null}
     */
    check(host) {
      host = String(host ?? "").toLowerCase().replace(/\.$/, "");
      if (!host.includes(".") || IPV4.test(host) || host.includes(":")) {
        return null;
      }
      const reg = base(host);
      if (own.has(reg)) {
        return null;
      }
      const regLabels = reg.split(".");
      const label = readable(regLabels[0]);
      const parts = label.split("-").filter(Boolean);
      const sub = (host.endsWith(reg) ? host.slice(0, host.length - reg.length) : "")
        .replace(/\.$/, "")
        .split(".")
        .filter(Boolean)
        .map(readable)
        .join(".");
      let best = null;
      for (const p of prepared) {
        for (const hit of match(p, label, parts, sub)) {
          if (!best || ORDER.indexOf(hit.kind) < ORDER.indexOf(best.kind)) {
            best = hit;
          }
        }
      }
      return best;
    },
  };
}
