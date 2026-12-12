/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Host names: registrable domain, homoglyph skeleton, edit distance and the
// lookalike score against the protected brands (docs/SHIELD-DETECTION.md
// section 5.1). No packages: the public suffix list is far too big to carry, so
// this file keeps the multi-label suffixes that matter for Egypt and the Gulf
// plus the shared hosts where one customer must never speak for the platform.

import { SCORING } from "./config.mjs";

// No Node-only import here: the Worker (shield/crawler-worker) runs this file
// too, so names are made ASCII with the URL class and decoded with the small
// punycode reader below (RFC 3492).

// Suffixes of two labels under which a company registers a name.
const SECOND_LEVEL = new Set(
  (
    "co.uk org.uk ac.uk gov.uk com.au net.au org.au co.nz co.za co.in net.in org.in co.jp or.jp com.br com.mx com.ar " +
    "com.tr com.sg com.my com.ph com.pk com.ng com.gh co.ke com.hk com.tw co.kr co.id " +
    "com.eg gov.eg edu.eg org.eg net.eg sci.eg eun.eg " +
    "com.sa gov.sa edu.sa org.sa net.sa med.sa " +
    "com.ae gov.ae co.ae net.ae org.ae ac.ae " +
    "com.kw gov.kw edu.kw com.qa gov.qa edu.qa com.bh gov.bh com.om gov.om " +
    "com.jo gov.jo edu.jo com.lb gov.lb com.iq gov.iq com.ly com.dz gov.dz com.ma gov.ma com.tn gov.tn com.sd com.ye"
  ).split(" ")
);

// Hosts where anyone can get a sub-domain. Treated as public suffixes, so a bad
// customer site is judged alone and a rule never names the whole platform.
const SHARED_HOSTS = new Set(
  (
    "github.io gitlab.io pages.dev workers.dev r2.dev vercel.app netlify.app herokuapp.com onrender.com fly.dev " +
    "railway.app glitch.me repl.co replit.app replit.dev web.app firebaseapp.com appspot.com azurewebsites.net " +
    "blob.core.windows.net cloudfront.net amazonaws.com s3.amazonaws.com elasticbeanstalk.com blogspot.com " +
    "wordpress.com weebly.com wixsite.com webflow.io carrd.co godaddysites.com myshopify.com square.site notion.site " +
    "surge.sh ngrok.io ngrok-free.app ngrok.app trycloudflare.com duckdns.org no-ip.org no-ip.com ddns.net " +
    "000webhostapp.com infinityfreeapp.com rf.gd epizy.com page.link framer.app framer.website typedream.app " +
    "bubbleapps.io softr.app glide.page sites.google.com storage.googleapis.com ipfs.io dweb.link"
  ).split(" ")
);

// Suffixes that are cheap or heavily abused. A weak hint, never a reason alone.
const RISKY_TLDS = new Set(
  "zip mov top xyz click icu cfd sbs cyou quest support help rest live monster bond lol work gq tk ml ga cf buzz fit".split(" ")
);

// Words a phishing host adds beside the brand.
const KEYWORDS = new Set(
  (
    "login signin sign-in logon secure security verify verification account accounts update support billing wallet " +
    "bonus claim reward official online portal helpdesk service services customer care bank banking pay payment otp " +
    "auth confirm recover unlock refund track delivery gift airdrop connect validate"
  ).split(" ")
);

// Letters of other scripts that look like a Latin letter.
const CONFUSABLES = new Map(
  Object.entries({
    "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x",
    "\u0456": "i", "\u0458": "j", "\u0455": "s", "\u0501": "d", "\u04bb": "h", "\u051b": "q", "\u051d": "w",
    "\u04cf": "l", "\u043a": "k", "\u043c": "m", "\u0442": "t", "\u043d": "h", "\u0432": "b",
    "\u03bf": "o", "\u03b1": "a", "\u03bd": "v", "\u03b9": "i", "\u03ba": "k", "\u03c1": "p", "\u03c4": "t",
    "\u03c5": "u", "\u03c7": "x", "\u0261": "g", "\u217c": "l", "\u0131": "i", "\u0251": "a", "\ua731": "s",
  })
);

// Look-alike ASCII after the letters above are folded: digits and letter pairs.
const ASCII_FOLDS = [
  [/rn/g, "m"],
  [/vv/g, "w"],
  [/cl/g, "d"],
  [/[1il]/g, "l"],
  [/0/g, "o"],
  [/3/g, "e"],
  [/4/g, "a"],
  [/5/g, "s"],
  [/7/g, "t"],
  [/8/g, "b"],
];

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function isIp(host) {
  return IPV4.test(host) || host.includes(":");
}

/** Lower-case ASCII (punycode) host from a host or URL; null when it is not a usable host. */
export function normalizeHost(input) {
  if (typeof input != "string") {
    return null;
  }
  let host = input.trim();
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(host)) {
      host = new URL(host).hostname;
    }
  } catch {
    return null;
  }
  host = host.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (!host || host.length > 253) {
    return null;
  }
  if (isIp(host)) {
    return host;
  }
  const ascii = toAscii(host);
  return ascii && /^[a-z0-9.-]+$/.test(ascii) && ascii.includes(".") ? ascii : null;
}

function toAscii(host) {
  if (/[\s/\\?#@%]/.test(host)) {
    return "";
  }
  try {
    return new URL(`http://${host}/`).hostname;
  } catch {
    return "";
  }
}

const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;

function adapt(delta, count, first) {
  let d = first ? Math.floor(delta / 700) : delta >> 1;
  d += Math.floor(d / count);
  let k = 0;
  while (d > ((BASE - T_MIN) * T_MAX) >> 1) {
    d = Math.floor(d / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * d) / (d + 38));
}

/** Decode one punycode label ("xn--" already removed). Returns "" when it is not valid. */
function punycodeDecode(input) {
  const out = [];
  const cut = input.lastIndexOf("-");
  for (let i = 0; i < Math.max(cut, 0); i++) {
    if (input.charCodeAt(i) >= 0x80) {
      return "";
    }
    out.push(input.charCodeAt(i));
  }
  let n = 128;
  let bias = 72;
  let i = 0;
  for (let p = cut > 0 ? cut + 1 : 0; p < input.length; ) {
    const old = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      if (p >= input.length) {
        return "";
      }
      const c = input.charCodeAt(p++);
      const digit = c >= 48 && c <= 57 ? c - 22 : c >= 97 && c <= 122 ? c - 97 : c >= 65 && c <= 90 ? c - 65 : BASE;
      if (digit >= BASE) {
        return "";
      }
      i += digit * w;
      const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
      if (digit < t) {
        break;
      }
      w *= BASE - t;
    }
    bias = adapt(i - old, out.length + 1, old == 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) {
      return "";
    }
    out.splice(i++, 0, n);
  }
  try {
    return String.fromCodePoint(...out);
  } catch {
    return "";
  }
}

/** A label as a reader sees it: "xn--" labels decoded, everything else as it is. */
export function toUnicodeLabel(label) {
  const l = String(label).toLowerCase();
  return (l.startsWith("xn--") && punycodeDecode(l.slice(4))) || l;
}

export function hostOf(url) {
  try {
    return normalizeHost(new URL(url).hostname);
  } catch {
    return null;
  }
}

function suffixLength(labels) {
  const n = labels.length;
  for (let take = Math.min(n, 4); take >= 2; take--) {
    if (SHARED_HOSTS.has(labels.slice(n - take).join("."))) {
      return take;
    }
  }
  if (n >= 2 && SECOND_LEVEL.has(labels.slice(n - 2).join("."))) {
    return 2;
  }
  return 1;
}

/**
 * Split a host into its registrable domain, public suffix and the labels above.
 * An IP address is its own registrable domain.
 */
export function splitHost(host) {
  const h = normalizeHost(host);
  if (!h) {
    return null;
  }
  if (isIp(h)) {
    return { host: h, registrable: h, suffix: "", label: h, sub: [], ip: true, shared: false };
  }
  const labels = h.split(".");
  const take = suffixLength(labels);
  const suffix = labels.slice(labels.length - take).join(".");
  const shared = SHARED_HOSTS.has(suffix);
  // For a plain suffix the registrable domain is one label more; for a bare
  // suffix (the host is the suffix) it is the host itself.
  const start = Math.max(0, labels.length - take - 1);
  return {
    host: h,
    registrable: labels.slice(start).join("."),
    suffix,
    label: labels[start],
    sub: labels.slice(0, start),
    ip: false,
    shared,
  };
}

export function registrableDomain(host) {
  return splitHost(host)?.registrable ?? null;
}

/** Is the host on a shared hosting platform, where each customer has a sub-domain? */
export function isSharedHost(host) {
  return Boolean(splitHost(host)?.shared);
}

export function isRiskyTld(host) {
  const labels = normalizeHost(host)?.split(".");
  return Boolean(labels && RISKY_TLDS.has(labels[labels.length - 1]));
}

/** The scripts a label's letters belong to, ignoring digits and hyphens. */
export function scriptsOf(text) {
  const found = new Set();
  for (const ch of text) {
    if (/\p{Script=Latin}/u.test(ch)) {
      found.add("Latin");
    } else if (/\p{Script=Cyrillic}/u.test(ch)) {
      found.add("Cyrillic");
    } else if (/\p{Script=Greek}/u.test(ch)) {
      found.add("Greek");
    } else if (/\p{Script=Arabic}/u.test(ch)) {
      found.add("Arabic");
    } else if (/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}/u.test(ch)) {
      found.add("CJK");
    } else if (/\p{L}/u.test(ch)) {
      found.add("Other");
    }
  }
  return found;
}

/** A label that mixes Latin with Cyrillic or Greek letters: the classic homoglyph. */
export function isMixedScript(label) {
  const s = scriptsOf(label);
  return s.has("Latin") && (s.has("Cyrillic") || s.has("Greek"));
}

/** What a reader sees: punycode decoded, letters of other scripts folded to Latin look-alikes, then digit and pair folds. */
export function skeleton(label) {
  const decoded = toUnicodeLabel(label);
  let out = "";
  for (const ch of decoded.normalize("NFD").replace(/\p{M}/gu, "")) {
    out += CONFUSABLES.get(ch) ?? ch;
  }
  out = out.replace(/-/g, "");
  for (const [re, to] of ASCII_FOLDS) {
    out = out.replace(re, to);
  }
  return out;
}

/** Optimal string alignment distance (insert, delete, substitute, swap two neighbours). */
export function distance(a, b) {
  if (a == b) {
    return 0;
  }
  if (Math.abs(a.length - b.length) > 3) {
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

/** Is this host, or a parent of it, one of the brand's own domains? */
export function isOfficial(host, brand) {
  const s = splitHost(host);
  if (!s) {
    return false;
  }
  return brand.domains.some(d => {
    const own = normalizeHost(d);
    return own && (s.host == own || s.host.endsWith(`.${own}`) || s.registrable == splitHost(own)?.registrable);
  });
}

function tokenIn(part, token) {
  // A short token (nbe, cib) counts only as a whole word; a long one anywhere.
  return token.length <= 4 ? part == token : part.includes(token);
}

/**
 * How much does a host look like it is pretending to be one brand? Returns
 * null for the brand's own hosts and for hosts that do not resemble it.
 *
 * @returns {{brand: string, kind: string, score: number, detail: string} | null}
 */
export function lookalike(host, brand) {
  const s = splitHost(host);
  if (!s || s.ip || isOfficial(host, brand)) {
    return null;
  }
  const label = toUnicodeLabel(s.label);
  const parts = label.split("-").filter(Boolean);
  const sub = s.sub.join(".");
  const tokens = brand.tokens.map(t => t.toLowerCase());
  const best = [];
  const add = (kind, score, detail) => best.push({ brand: brand.id, kind, score, detail });

  for (const d of brand.domains) {
    const own = normalizeHost(d);
    if (own && sub && `.${sub}.`.includes(`.${own}.`) ) {
      add("official-domain-in-subdomain", 45, `${own} appears left of ${s.registrable}`);
    }
  }
  for (const token of tokens) {
    if (sub && s.sub.some(l => l.split("-").some(p => tokenIn(p, token)))) {
      add("brand-in-subdomain", 35, `${token} in ${sub} of ${s.registrable}`);
    }
    const sk = skeleton(label);
    const tk = skeleton(token);
    const hasKeyword = parts.some(p => KEYWORDS.has(p));
    if (label == token) {
      add("brand-on-other-suffix", 35, `${label} under ${s.suffix}`);
    } else if (sk == tk && token.length >= 4) {
      add("homoglyph", 45, `${label} folds to ${token}`);
    } else if (token.length >= SCORING.minDistanceLength) {
      const limit = token.length >= SCORING.longDistanceLength ? 2 : 1;
      const near = [label, ...parts].some(p => p != token && distance(skeleton(p), tk) <= limit && p.length >= SCORING.minDistanceLength - 1);
      if (near) {
        add("typosquat", 30, `${label} is within ${limit} edit of ${token}`);
      }
    }
    if (label != token && parts.some(p => tokenIn(p, token))) {
      add(hasKeyword ? "brand-and-keyword" : "brand-contained", hasKeyword ? 28 : 12, `${label} holds ${token}`);
    }
  }
  if (!best.length) {
    return null;
  }
  best.sort((a, b) => b.score - a.score);
  const top = { ...best[0] };
  if (isMixedScript(label)) {
    top.score += 10;
    top.detail += "; mixes Latin with Cyrillic or Greek letters";
  }
  if (isRiskyTld(host)) {
    top.score += 5;
    top.detail += `; .${s.suffix.split(".").pop()} is a cheap, much abused suffix`;
  }
  return top;
}

/** The best lookalike match over all brands, or null. */
export function bestLookalike(host, brands) {
  let best = null;
  for (const brand of brands) {
    const hit = lookalike(host, brand);
    if (hit && (!best || hit.score > best.score)) {
      best = hit;
    }
  }
  return best;
}
