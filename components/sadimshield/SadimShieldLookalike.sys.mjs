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

// Letters of other scripts that look like a Latin letter (the crawler's table,
// shield/crawler/src/domain.mjs; a copy, because that file needs Node).
const CONFUSABLES = new Map(
  Object.entries({
    "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x",
    "\u0456": "i", "\u0458": "j", "\u0455": "s", "\u0501": "d", "\u04bb": "h", "\u051b": "q", "\u051d": "w",
    "\u04cf": "l", "\u043a": "k", "\u043c": "m", "\u0442": "t", "\u043d": "h", "\u0432": "b",
    "\u03bf": "o", "\u03b1": "a", "\u03bd": "v", "\u03b9": "i", "\u03ba": "k", "\u03c1": "p", "\u03c4": "t",
    "\u03c5": "u", "\u03c7": "x", "\u0261": "g", "\u217c": "l", "\u0131": "i", "\u0251": "a", "\ua731": "s",
  })
);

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
