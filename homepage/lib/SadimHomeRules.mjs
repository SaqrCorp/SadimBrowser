/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The rules of Sadim's home page (internal home-page notes), shared by the parent feed (SadimHomeFeed.sys.mjs),
 * the page (SadimHome.mjs) and the tests (homepage/tests/). No browser API here, so Node runs it as is.
 */

/** Prayer time methods, by their adhan-js names; "auto" follows the city's country (methodFor). */
export const PRAYER_METHODS = [
  "auto",
  "UmmAlQura",
  "Egyptian",
  "MuslimWorldLeague",
  "NorthAmerica",
  "Karachi",
  "Dubai",
  "Qatar",
  "Kuwait",
  "MoonsightingCommittee",
  "Singapore",
  "Turkey",
  "Tehran",
];

/**
 * The settings the page may change: the pref behind each, its type and its allowed values. A value outside this list
 * never reaches a pref. Defaults (settings/prefs.js) are the same for everyone, everywhere (owner, 2026-12-11; the
 * plain page since 2026-12-12; the four top blocks since round 3, 2026-12-12): the greeting, the date with the weather
 * from Nour, and the two protection blocks at the top, the Sadim mark and the search box under them; the shortcuts,
 * the news and every other block are off. The name in the greeting is empty until the person types one. The regional ones share the sadim.regional. branch with Settings,
 * Regional, so one switch is one pref wherever it is shown.
 */
export const SETTINGS = {
  background: { pref: "sadim.home.background", type: "string", oneOf: ["daily", "plain", "sadim"], default: "plain" },
  clock: { pref: "sadim.home.clock", type: "boolean", default: true },
  // The two protection blocks at the top (SadimHomeProtection.mjs), on by default since round 3
  stats: { pref: "sadim.home.stats", type: "boolean", default: true },
  weather: { pref: "sadim.home.weather", type: "boolean", default: true },
  units: { pref: "sadim.home.weather.units", type: "string", oneOf: ["c", "f"], default: "c" },
  news: { pref: "sadim.home.news", type: "boolean", default: false },
  city: { pref: "sadim.home.city", type: "city", default: "" },
  // The name the greeting uses, typed in the customise panel and kept in this profile only
  name: { pref: "sadim.home.name", type: "name", default: "" },
  hijri: { pref: "sadim.regional.hijri.enabled", type: "boolean", default: false },
  prayer: { pref: "sadim.regional.prayer.enabled", type: "boolean", default: false },
  method: { pref: "sadim.regional.prayer.method", type: "string", oneOf: PRAYER_METHODS, default: "auto" },
  madhab: { pref: "sadim.regional.prayer.madhab", type: "string", oneOf: ["shafi", "hanafi"], default: "shafi" },
  ramadan: { pref: "sadim.regional.ramadan.enabled", type: "boolean", default: false },
  // Markets, under News: the Egyptian pound and the Gulf's currencies first (Nour's ?regional=1); off for everyone.
  marketsRegional: { pref: "sadim.regional.markets.enabled", type: "boolean", default: false },
  // One pref with Settings, Regional (patches/0132): true is Arabic-Indic digits. Its default is true in an Arabic
  // interface (features/SadimDates.sys.mjs, owner, 2026-12-15); this false is the fallback when it cannot be read.
  digits: { pref: "sadim.regional.arabicIndicDigits", type: "boolean", default: false },
};

/** Firefox's own new tab prefs the panel also changes, relative to browser.newtabpage.activity-stream. */
export const FIREFOX_SETTINGS = {
  "feeds.topsites": { type: "boolean" },
  topSitesRows: { type: "number", oneOf: [1, 2, 3, 4] },
  showSponsoredTopSites: { type: "boolean" },
  // The Sadim mark above the search box; shown by default (settings/prefs.js).
  hideLogo: { type: "boolean" },
};

export function isValidFirefoxSetting(name, value) {
  const rule = Object.hasOwn(FIREFOX_SETTINGS, name) && FIREFOX_SETTINGS[name];
  return !!rule && typeof value === rule.type && (!rule.oneOf || rule.oneOf.includes(value));
}

/** Longest name the greeting shows, in characters. */
export const NAME_MAX = 32;

/**
 * A name for the greeting: up to NAME_MAX characters of letters, marks, digits, spaces and a few joiners (hyphen,
 * apostrophe, full stop), no control or bidi characters, no leading or trailing space. Empty is allowed (no name).
 */
export function isName(value) {
  return (
    typeof value === "string" &&
    [...value].length <= NAME_MAX &&
    value === value.trim() &&
    /^[\p{L}\p{M}\p{N} '\u2019.-]*$/u.test(value)
  );
}

/** What the person typed, made into a name isName accepts: trimmed, inner runs of space made one, cut to NAME_MAX. */
export function cleanName(value) {
  if (typeof value !== "string") {
    return "";
  }
  const kept = value.replace(/[^\p{L}\p{M}\p{N} '\u2019.-]/gu, "").replace(/\s+/g, " ").trim();
  return [...kept].slice(0, NAME_MAX).join("").trim();
}

/** The three layouts, as values of the settings they set; a mix of them is "custom". The default is "focused". */
export const LAYOUTS = {
  focused: { background: "plain", clock: true, stats: true, weather: true, news: false },
  inspirational: { background: "daily", clock: true, stats: true, weather: true, news: false },
  informational: { background: "daily", clock: true, stats: true, weather: true, news: true },
};

export function layoutOf(values) {
  for (const [name, preset] of Object.entries(LAYOUTS)) {
    if (Object.entries(preset).every(([key, value]) => values[key] === value)) {
      return name;
    }
  }
  return "custom";
}

/** A city as stored: the GeoNames id, names in English and Arabic, country, coordinates and time zone. */
export function isCity(value) {
  return (
    !!value &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    /^\d{1,10}$/.test(value.id) &&
    typeof value.en === "string" &&
    value.en.length <= 100 &&
    typeof value.ar === "string" &&
    value.ar.length <= 100 &&
    /^[A-Z]{2}$/.test(value.cc) &&
    Number.isFinite(value.lat) &&
    Math.abs(value.lat) <= 90 &&
    Number.isFinite(value.lon) &&
    Math.abs(value.lon) <= 180 &&
    typeof value.tz === "string" &&
    /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(value.tz)
  );
}

/** Whether the page may set `name` to `value`. */
export function isValidSetting(name, value) {
  const rule = Object.hasOwn(SETTINGS, name) && SETTINGS[name];
  if (!rule) {
    return false;
  }
  if (rule.type === "city") {
    return value === "" || isCity(value);
  }
  if (rule.type === "name") {
    return isName(value);
  }
  if (typeof value !== rule.type) {
    return false;
  }
  return !rule.oneOf || rule.oneOf.includes(value);
}

/**
 * The calculation method a country's official timetable uses, for "auto". Each is the authority that country's
 * mosques follow (adhan-js METHODS.md); elsewhere the Muslim World League. The block always names the method.
 */
const METHOD_BY_COUNTRY = {
  SA: "UmmAlQura",
  YE: "UmmAlQura",
  EG: "Egyptian",
  SD: "Egyptian",
  LY: "Egyptian",
  SY: "Egyptian",
  LB: "Egyptian",
  IQ: "Egyptian",
  JO: "Egyptian",
  PS: "Egyptian",
  AE: "Dubai",
  QA: "Qatar",
  BH: "Qatar",
  OM: "Qatar",
  KW: "Kuwait",
  TR: "Turkey",
  IR: "Tehran",
  PK: "Karachi",
  IN: "Karachi",
  BD: "Karachi",
  AF: "Karachi",
  SG: "Singapore",
  MY: "Singapore",
  ID: "Singapore",
  BN: "Singapore",
  US: "NorthAmerica",
  CA: "NorthAmerica",
  GB: "MoonsightingCommittee",
};

export function methodFor(pref, countryCode) {
  if (pref && pref !== "auto") {
    return pref;
  }
  return METHOD_BY_COUNTRY[countryCode] || "MuslimWorldLeague";
}

/**
 * Wikimedia Commons' picture of the day. One request to the Action API for the file on Template:Potd/<date>, with
 * a rendition as wide as the screen and the credit the licence asks for. https://www.mediawiki.org/wiki/API:Imageinfo
 *
 * The widths are two of Wikimedia's standard thumbnail sizes, which the API rounds up to anyway
 * (https://www.mediawiki.org/wiki/Common_thumbnail_sizes, read 2026-12-11); never wider than 1920, so no screen gets a
 * heavier picture than before. A width may be stretched by up to a tenth, which a photo behind the page does not show,
so the 1366 px screen of many older laptops gets 1280 px: 2.25 times fewer pixels to download and decode than 1920.
 */
export const POTD_WIDTHS = [1280, 1920];
const POTD_STRETCH = 1.1;

/** The narrowest standard width that fills a screen `pixels` device pixels wide; 1920 when the width is unknown. */
export function potdWidth(pixels) {
  if (!(pixels > 0)) {
    return POTD_WIDTHS.at(-1);
  }
  return POTD_WIDTHS.find(width => width * POTD_STRETCH >= pixels) ?? POTD_WIDTHS.at(-1);
}

export function potdQueryURL(date, width = POTD_WIDTHS.at(-1)) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "images",
    titles: `Template:Potd/${date}`,
    prop: "imageinfo",
    iiprop: "url|mime|size|extmetadata",
    iiurlwidth: String(width),
    iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|ObjectName",
    maxage: "3600",
  });
  return `https://commons.wikimedia.org/w/api.php?${params}`;
}

const RASTER = ["image/jpeg", "image/png", "image/webp"];

/** Text from the small HTML Commons uses for an author: tags dropped, entities decoded, spaces collapsed. */
export function plainText(html) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
      }
      return named[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Drop the query string (Commons adds utm_ tags) and accept only Wikimedia's https hosts. */
export function cleanWikimediaURL(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !/(^|\.)wikimedia\.org$/.test(url.hostname)) {
    return null;
  }
  url.search = "";
  url.hash = "";
  return url.href;
}

/**
 * The picture of the day from an Action API answer, or null with the reason. Only a landscape raster image is
 * used: a portrait or a video crops badly behind the page, so the feed tries the day before.
 */
export function parsePotd(json) {
  const page = json?.query?.pages?.find(p => p?.imageinfo?.[0]);
  const info = page?.imageinfo?.[0];
  if (!info) {
    return { image: null, reason: "no-file" };
  }
  if (!RASTER.includes(info.mime)) {
    return { image: null, reason: "not-raster" };
  }
  if (!(info.width >= info.height * 1.2)) {
    return { image: null, reason: "not-landscape" };
  }
  const meta = info.extmetadata ?? {};
  const imageURL = cleanWikimediaURL(info.thumburl || info.url);
  const pageURL = cleanWikimediaURL(info.descriptionurl);
  const licenceURL = String(meta.LicenseUrl?.value ?? "");
  const image = {
    title: plainText(meta.ObjectName?.value) || String(page.title ?? "").replace(/^File:/, ""),
    author: plainText(meta.Artist?.value).slice(0, 120),
    licence: plainText(meta.LicenseShortName?.value).slice(0, 60),
    licenceURL: /^https:\/\/[^\s"<>]+$/.test(licenceURL) ? licenceURL : "",
    pageURL,
    imageURL,
  };
  if (!image.imageURL || !image.pageURL || !image.licence) {
    return { image: null, reason: "no-credit" };
  }
  return { image, reason: null };
}

/** Dates to try, newest first: today and the six days before, as YYYY-MM-DD in UTC (Commons' day). */
export function potdDates(now, days = 7) {
  const out = [];
  for (let i = 0; i < days; i++) {
    out.push(new Date(now - i * 86400000).toISOString().slice(0, 10));
  }
  return out;
}

/**
 * Weather and place come from Nour, Saqr Tech's own service, in ONE request: GET /api/v1/here (SaqrCorp/NourSearch
 * #49). Nour reads where the request comes from (Cloudflare's request.cf), as any site sees the connection's address,
 * and keeps nothing. Sadim asks no one else: no MET Norway, no third-party IP lookup, no geolocation prompt. A city
 * the user picks in Customize wins over Nour's guess: then the request carries that city's coordinates at two
 * decimals (about 1 km) instead.
 */
export const HERE_CACHE_MS = 30 * 60000;
export const CONDITIONS = ["clear", "partly", "cloudy", "fog", "rain", "snow", "thunder"];

export function hereURL(endpoint, city) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") {
    return null;
  }
  url.search = "";
  if (city) {
    url.searchParams.set("lat", String(Math.round(city.lat * 100) / 100));
    url.searchParams.set("lon", String(Math.round(city.lon * 100) / 100));
  }
  return url.href;
}

const text = (value, max) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : "");
const finite = value => (typeof value === "number" && Number.isFinite(value) ? value : null);

/**
 * Nour's answer, checked field by field: { city, country, timezone, weather: { temp, condition, night, high, low,
 * updatedAt } | null }, or null when the answer is not usable. An unknown condition shows as cloudy; a reading without
 * a temperature is no reading.
 */
export function parseHere(json) {
  if (!json || typeof json !== "object") {
    return null;
  }
  const country = /^[A-Z]{2}$/.test(json.country) ? json.country : "";
  const timezone = /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(json.timezone) ? json.timezone : "";
  const w = json.weather;
  let weather = null;
  const temp = finite(w?.tempC);
  if (temp !== null && Math.abs(temp) < 100) {
    const raw = String(w.condition ?? "").toLowerCase();
    const night = raw.endsWith("-night");
    const condition = raw.replace(/-night$/, "");
    const high = finite(w.highC);
    const low = finite(w.lowC);
    weather = {
      temp,
      condition: CONDITIONS.includes(condition) ? condition : "cloudy",
      night,
      high: high !== null && low !== null ? high : null,
      low: high !== null && low !== null ? low : null,
      updatedAt: text(w.updatedAt, 40),
    };
  }
  return { city: text(json.city, 100), country, timezone, weather };
}

/** The cache key: the picked city's id, or "here" for Nour's guess. */
export function weatherKey(city) {
  return city ? `city:${city.id}` : "here";
}

/** A cache entry as kept in the profile, or null when it is missing, malformed, for another key or stale. */
export function freshCache(raw, key, now) {
  let entry = raw;
  if (typeof raw === "string") {
    try {
      entry = raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  if (!entry || entry.key !== key || !Number.isFinite(entry.fetchedAt)) {
    return null;
  }
  const age = now - entry.fetchedAt;
  return age >= 0 && age < HERE_CACHE_MS ? entry : null;
}

/**
 * What the weather widget does now. Never anything in a private or Tor window, or with the switch off; a fresh cache
 * answers without a request; otherwise one request, and only while the new tab is visible. `show` is false whenever
 * there is no reading, so a failed call or a null weather hides the widget.
 */
export function weatherPlan({ enabled, isPrivate, visible, city, cache, now, endpoint }) {
  if (!enabled || isPrivate) {
    return { show: false, data: null, fetch: null };
  }
  const key = weatherKey(city);
  const fresh = freshCache(cache, key, now);
  if (fresh) {
    return { show: !!fresh.data?.weather, data: fresh.data ?? null, fetch: null };
  }
  return { show: false, data: null, fetch: visible ? hereURL(endpoint, city) : null, key };
}

/** The place the widget names: the picked city, else Nour's guess, in the interface language when Sadim knows it. */
export function placeName(city, here, locale, cities = []) {
  const ar = String(locale).startsWith("ar");
  if (city) {
    return ar ? city.ar || city.en : city.en;
  }
  if (!here?.city) {
    return "";
  }
  if (ar) {
    const name = fold(here.city);
    const row = cities.find(r => r[3] === here.country && fold(r[1]) === name);
    if (row?.[2]) {
      return row[2];
    }
  }
  return here.city;
}

/** The greeting for an hour of the day, 0 to 23: morning from 5, afternoon from 12, evening from 18. */
export function greetingOf(hour) {
  if (hour >= 5 && hour < 12) {
    return "morning";
  }
  return hour >= 12 && hour < 18 ? "afternoon" : "evening";
}

/**
 * The tone of the day's frame on the plain page (home.css, [data-tone]), by the same hour as the greeting, with a
 * fourth tone for the night, from 22:00 to 05:00, while the greeting still says good evening.
 */
export function dayToneOf(hour) {
  return hour >= 22 || hour < 5 ? "night" : greetingOf(hour);
}

export function toFahrenheit(celsius) {
  return (celsius * 9) / 5 + 32;
}

/** WCAG 2.2 relative luminance of an sRGB colour given as [r, g, b] in 0 to 255. */
export function luminance([r, g, b]) {
  const lin = c => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A colour laid over another at an opacity. */
export function over(top, alpha, bottom) {
  return top.map((c, i) => c * alpha + bottom[i] * (1 - alpha));
}

/**
 * The soft shade behind the Sadim mark and the greeting on the picture, the only shade on it (no tint covers the whole
 * picture, internal identity notes row I22): a neutral near-black, at this opacity at its core, with white text only
 * (no Saqr Tech colour, internal no-saqr-colours decision). The worst case is a white picture: 0.62 over white gives
 * 5.6:1, above WCAG's 4.5:1 (homepage/tests/rules.test.mjs).
 */
export const SHADE = { color: [10, 11, 14], alpha: 0.62 };

/**
 * Every block on the picture (the clock and weather cards, after Nour's home cards at SaqrCorp/NourSearch f594907, the
 * switches, the buttons, the shortcuts, the blocks and the news) lays this dark ink under its white text, with
 * secondary text at `secondary` white. Darker than Nour's 0.62 because nothing else darkens the picture: over a pure
 * white picture the white text is 7.5:1 and the secondary text 6.1:1 (homepage/tests/rules.test.mjs).
 */
export const CARD = { color: [10, 11, 14], alpha: 0.7, secondary: 0.86 };

/** City search: case, Latin accents and Arabic letter forms folded, so "sao paulo" finds "São Paulo". */
export function fold(text) {
  return String(text)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Up to `limit` cities whose English or Arabic name starts with the query (then contains it), larger cities first.
 * `cities` is the list from cities.json: [id, en, ar, cc, lat, lon, tz, population].
 */
export function searchCities(cities, query, limit = 8) {
  const q = fold(query);
  if (q.length < 2) {
    return [];
  }
  const scored = [];
  for (const row of cities) {
    const names = [fold(row[1]), fold(row[2])];
    let score = -1;
    if (names.some(n => n === q)) score = 3;
    else if (names.some(n => n.startsWith(q))) score = 2;
    else if (names.some(n => n.includes(` ${q}`))) score = 1;
    if (score >= 0) {
      scored.push([score, row[7], row]);
    }
  }
  scored.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return scored.slice(0, limit).map(([, , row]) => cityFromRow(row));
}

export function cityFromRow(row) {
  return { id: String(row[0]), en: row[1], ar: row[2] || row[1], cc: row[3], lat: row[4], lon: row[5], tz: row[6] };
}

const FOCUSABLE = "a[href], button, [tabindex]";

/**
 * Runs redraw, then puts focus back on the control at the same place in the part of the page it was in, so the
 * minute's redraw of the clock, the cards and the news never drops a keyboard user to the top of the page.
 */
export function keepFocus(doc, parts, redraw) {
  const focused = doc.activeElement;
  const part = parts.find(p => p.contains(focused));
  const index = part ? [...part.querySelectorAll(FOCUSABLE)].indexOf(focused) : -1;
  redraw();
  if (index >= 0) {
    part.querySelectorAll(FOCUSABLE)[index]?.focus();
  }
}

/**
 * The search engine button at the start of the search box and its menu (SadimHome.mjs). The parent sets as default
 * only an engine from the search service's own list of visible engines, found by its id; whatever else the page
 * sends changes nothing. `engines` is that list (objects with an `id`).
 */
export function engineById(engines, id) {
  if (typeof id !== "string" || !id || id.length > 200 || !Array.isArray(engines)) {
    return null;
  }
  return engines.find(engine => engine?.id === id) ?? null;
}

/** The largest icon passed to the page, in bytes; a bigger one shows the search icon instead. */
export const ENGINE_ICON_BYTES = 32768;

/**
 * How the parent passes an engine's icon to the page under about:newtab's Content Security Policy, whose img-src is
 * https: data: blob: chrome: (patches/0154): a data: image as it is ("use"); a blob:, moz-extension:, chrome: or
 * resource: one read in the parent and passed as data: ("read"), since the page can load neither the parent's blob:
 * nor an add-on's files; anything else, an https: icon among them, not at all (null), so the page never asks the
 * network for an icon.
 */
export function engineIconPlan(url) {
  if (typeof url !== "string") {
    return null;
  }
  if (/^data:image\/[a-z0-9.+-]+[;,]/i.test(url)) {
    return url.length <= Math.ceil(ENGINE_ICON_BYTES * 4 / 3) + 100 ? "use" : null;
  }
  return /^(blob|moz-extension|chrome|resource):/i.test(url) ? "read" : null;
}

/** Whether bytes read for an icon may go to the page: an image type and at most ENGINE_ICON_BYTES. */
export function isEngineIcon(type, size) {
  return /^image\/[a-z0-9.+-]+$/i.test(String(type ?? "").split(";")[0].trim()) && size > 0 && size <= ENGINE_ICON_BYTES;
}

/**
 * The engine menu's keys, as a native menu's (WAI-ARIA menu pattern): ArrowDown and ArrowUp move one item and wrap,
 * Home and End go to the first and last, and a letter goes to the next item whose name starts with it (case, accents
 * and Arabic letter forms folded). The menu is a column, so ArrowLeft and ArrowRight move nothing in either direction
 * and Arabic needs no swap. `index` is the focused item, -1 for none; the result is the item to focus, or -1 for a key
 * the menu leaves alone.
 */
export function menuMove(key, index, count, names = []) {
  if (!(count > 0)) {
    return -1;
  }
  switch (key) {
    case "ArrowDown":
      return index < 0 ? 0 : (index + 1) % count;
    case "ArrowUp":
      return index < 0 ? count - 1 : (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
  }
  const letter = typeof key === "string" && [...key].length === 1 ? fold(key) : "";
  if (!letter) {
    return -1;
  }
  for (let step = 1; step <= count; step++) {
    const i = (((index + step) % count) + count) % count;
    if (fold(names[i] ?? "").startsWith(letter)) {
      return i;
    }
  }
  return -1;
}
