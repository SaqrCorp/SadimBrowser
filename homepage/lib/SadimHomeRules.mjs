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
 * never reaches a pref. Defaults (settings/prefs.js) are the same for everyone, everywhere (owner, 2026-12-11 and
 * 2026-12-17): the picture of the day behind the sheet with the Sadim mark, the Today column with the clock and the
 * weather from Nour, SShield's count and Where you left off once they have something, and the Headlines column
 * offering its own switch (newsOffer); the news is on, as in Brave; the shortcuts and the regional blocks are off.
 * share the sadim.regional. branch with Settings, Regional, so one switch is one pref wherever it is shown.
 */
export const SETTINGS = {
  background: { pref: "sadim.home.background", type: "string", oneOf: ["daily", "plain", "sadim"], default: "daily" },
  // Which of Sadim's three drawings, when the Sadim background is the one picked: empty keeps the day's turn, so a
  // person who never chooses still sees the artwork change, and one who chooses keeps his pick (row ج7).
  sadimPicture: { pref: "sadim.home.background.picture", type: "string", oneOf: ["", "1", "2", "3"], default: "" },
  clock: { pref: "sadim.home.clock", type: "boolean", default: true },
  // The SShield card: what SShield blocked, counted on the device (components/sadimshield/SadimShieldCount), for this
  // week (the default) or all time (owner, 2026-12-17).
  shield: { pref: "sadim.home.shield", type: "boolean", default: true },
  shieldPeriod: { pref: "sadim.home.shield.period", type: "string", oneOf: ["week", "all"], default: "week" },
  weather: { pref: "sadim.home.weather", type: "boolean", default: true },
  units: { pref: "sadim.home.weather.units", type: "string", oneOf: ["c", "f"], default: "c" },
  news: { pref: "sadim.home.news", type: "boolean", default: true },
  // The Headlines card's offer while the news is off; its hide button turns this off for good.
  newsOffer: { pref: "sadim.home.news.offer", type: "boolean", default: true },
  // Where you left off: Read later and recently closed tabs, read on the device; empty, the card does not show.
  resume: { pref: "sadim.home.resume", type: "boolean", default: true },
  city: { pref: "sadim.home.city", type: "city", default: "" },
  hijri: { pref: "sadim.regional.hijri.enabled", type: "boolean", default: false },
  prayer: { pref: "sadim.regional.prayer.enabled", type: "boolean", default: false },
  method: { pref: "sadim.regional.prayer.method", type: "string", oneOf: PRAYER_METHODS, default: "auto" },
  madhab: { pref: "sadim.regional.prayer.madhab", type: "string", oneOf: ["shafi", "hanafi"], default: "shafi" },
  ramadan: { pref: "sadim.regional.ramadan.enabled", type: "boolean", default: false },
  // One pref with Settings, Regional (patches/0132): true is Arabic-Indic digits.
  digits: { pref: "sadim.regional.arabicIndicDigits", type: "boolean", default: false },
};

/** Firefox's own new tab prefs the panel also changes, relative to browser.newtabpage.activity-stream. */
export const FIREFOX_SETTINGS = {
  "feeds.topsites": { type: "boolean" },
  topSitesRows: { type: "number", oneOf: [1, 2, 3, 4] },
  showSponsoredTopSites: { type: "boolean" },
  // The Sadim mark and name at the start of the sheet (home.css hides Firefox's own); shown by default (settings/prefs.js).
  hideLogo: { type: "boolean" },
};

export function isValidFirefoxSetting(name, value) {
  const rule = Object.hasOwn(FIREFOX_SETTINGS, name) && FIREFOX_SETTINGS[name];
  return !!rule && typeof value === rule.type && (!rule.oneOf || rule.oneOf.includes(value));
}

/** The three layouts, as values of the settings they set; a mix of them is "custom". The default is "inspirational". */
export const LAYOUTS = {
  focused: { background: "plain", clock: false, shield: false, weather: false, news: false, resume: false },
  inspirational: { background: "daily", clock: true, shield: true, weather: true, news: false, resume: true },
  informational: { background: "daily", clock: true, shield: true, weather: true, news: true, resume: true },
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
/**
 * Sadim's own pictures for the new tab's background, in the order they take turns: the three drawn backgrounds that
 * ship in the build (homepage/lib/backgrounds, packaged beside the page). No request, no credit line, nothing to
 * fetch - so they are what the page shows when the picture of the day has not arrived, and what "Sadim" in the panel
 * means (owner, 2026-12-20: "خلفيات سديم نفسه الي محطوطين لوكال").
 */
export const SADIM_BACKGROUNDS = [
  "backgrounds/sadim-bg-1-windows",
  "backgrounds/sadim-bg-2-orbits",
  "backgrounds/sadim-bg-3-network",
];

/**
 * Which of Sadim's own pictures a new tab shows at `now`: one for the whole day, the next one the next day, and the
 * first again after the third. The turn the picture of the day takes, without the request, but on the reader's own
 * calendar day: the artwork changes at their midnight, not at a UTC one (owner, 2026-12-21).
 *
 * The file is the owner's drawing as he made it, in a light window and a dark one (dev2.5 row ف14: the light copy of
 * each drawing kept none of his colours), so the window's scheme does not come into it.
 */
export function sadimBackgroundFor(now, picture = "") {
  // A picture the person picked wins over the day's turn (row ج7): the three are his artwork, and choosing one should
  // keep it. Empty is the turn, so the default stays a picture that changes on its own.
  const chosen = SADIM_BACKGROUNDS.find(name => name.includes(`-bg-${picture}-`)) ?? null;
  if (chosen) {
    return `${chosen}.svg`;
  }
  const local = new Date(now);
  // The local date as a day number: the UTC date of the local year, month and day, so a daylight-saving step or a
  // timezone with a half-hour offset cannot make two reads of the same local day land on different pictures.
  const day = Math.floor(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / 86400000);
  const turn = ((day % SADIM_BACKGROUNDS.length) + SADIM_BACKGROUNDS.length) % SADIM_BACKGROUNDS.length;
  return `${SADIM_BACKGROUNDS[turn]}.svg`;
}

/** How many headlines the card may draw: the card's room, not a cap on how many sources the engine may have. */
export const NEWS_CARD_ROOM = 12;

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
/**
 * The headlines request, built here so it can be tested without a browser (owner, 2026-12-21, after a morning spent
 * on a cause that was not the cause): Nour's search API answers 401 to a request with no `lang`, and it matches the
 * query term against the stories' language, so the term is Arabic in an Arabic interface and English otherwise.
 * Neither half may be left to a caller.
 *
 * @param {string} endpoint sadim.home.news.endpoint
 * @param {string} locale the interface locale, as Services.locale.appLocaleAsBCP47 gives it
 * @returns {string} the address to fetch
 */
export function newsQueryURL(endpoint, locale) {
  const lang = String(locale ?? "").toLowerCase().startsWith("ar") ? "ar" : "en";
  const url = new URL(endpoint);
  // The card carries world news, not one region's (owner, 2026-12-21: the sources came back as four or five agencies,
  // mostly Middle East). The set of sources is the engine's index for this term, not a list in this tree, so the term
  // is what makes it international: "news" alone matched whatever the index holds for that word.
  url.searchParams.set("q", lang === "ar" ? "أخبار العالم" : "world news");
  url.searchParams.set("type", "news");
  url.searchParams.set("recent", "day");
  url.searchParams.set("lang", lang);
  // How many the card may draw, not how many sources exist: the row asks that nothing be capped at a number he did not
  // choose, so the cap is the card's own room rather than a count of agencies.
  url.searchParams.set("limit", String(NEWS_CARD_ROOM));
  return url.href;
}

/**
 * Nour's answer as the block's stories: a news result with an https address and a title, at most `limit` of them,
 * the title cut to 200 characters. Anything else in the payload is not a story and is dropped.
 */
export function parseNews(json, limit = NEWS_CARD_ROOM) {
  return (json?.results ?? [])
    .filter(r => r?.collection === "news" && /^https:\/\//.test(r.url) && r.title)
    .slice(0, limit)
    .map(r => ({
      title: String(r.title).slice(0, 200),
      url: r.url,
      site: String(r.site ?? ""),
      date: r.date,
    }));
}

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
 * The tint under Firefox's shortcuts on the picture (home.css --sadim-card-tint), after Nour's home cards at
 * SaqrCorp/NourSearch f594907: the page's ground laid over the drawing, dark in the dark scheme and light in the light
 * one, with the sheet's ink on it. Over a pure white picture the names are 18.2:1 in light and 6.4:1 in dark
 * (homepage/tests/rules.test.mjs).
 */
export const CARD = {
  light: { color: [255, 255, 255], alpha: 0.7, text: [20, 21, 27] },
  dark: { color: [10, 11, 14], alpha: 0.7, text: [236, 236, 238] },
};

/**
 * The new tab's sheet (home.css --sadim-home-sheet, Rooms 2026-12-19), per colour scheme: opaque, so what is behind it
 * never changes its tone. `fill` on the picture, `plain` on the plain page, its text, its secondary text and the focus
 * line of the controls on it: text 4.5:1 or more and the focus line 3:1 or more on both fills
 * (homepage/tests/rules.test.mjs).
 */
export const SHEET = {
  light: { fill: [255, 255, 255], plain: [235, 235, 239], text: [20, 21, 27], secondary: [83, 91, 104], focus: [58, 90, 122] },
  dark: { fill: [34, 35, 40], plain: [34, 35, 40], text: [236, 236, 238], secondary: [168, 173, 182], focus: [137, 156, 175] },
};

/** At most this many lines in the Where you left off card, so it keeps the other cards' height in both languages. */
export const RESUME_MAX = 3;

/** Recently visited pages fill the card only from this far back. */
export const RESUME_VISITED_DAYS = 7;

/**
 * Where you left off (owner, 2026-12-17): the newest of the pages saved for Read later and the tabs closed in normal
 * windows, at most RESUME_MAX, newest first. Each comes in as { url, title, at } (at in milliseconds) with a kind,
 * "later" or "closed"; only http and https pages are kept, and a page in both lists shows once, as Read later. When
 * those leave room, the pages most recently visited in normal windows (`visited`, not open in a tab, the feed's
 * history query), one per site and none from a site already listed, fill the rest, so the card is rarely one line in a card the others' height (review of the first
 * real build, 2026-12-17). The
 * ids are what the page sends back to open one; the feed keeps each item's source (its closedId or bookmark) by id and
 * sends the page only { id, kind, title, host, at }, so a click opens what the feed listed, never an address from the
 * page.
 */
export function resumeItems({ later = [], closed = [], visited = [] }, max = RESUME_MAX) {
  const web = item => {
    try {
      return ["http:", "https:"].includes(new URL(item.url).protocol);
    } catch {
      return false;
    }
  };
  const saved = new Set(later.filter(web).map(item => item.url));
  const all = [
    ...later.filter(web).map(item => ({ ...item, kind: "later" })),
    ...closed.filter(item => web(item) && !saved.has(item.url)).map(item => ({ ...item, kind: "closed" })),
  ];
  all.sort((a, b) => (b.at || 0) - (a.at || 0));
  // One line per site from history: a site's other pages, or a check page it showed first, are not more to resume.
  const listed = new Set(all.map(item => new URL(item.url).hostname));
  const recent = visited
    .filter(web)
    .sort((a, b) => (b.at || 0) - (a.at || 0))
    .filter(item => !listed.has(new URL(item.url).hostname) && listed.add(new URL(item.url).hostname))
    .map(item => ({ ...item, kind: "visited" }));
  return [...all.slice(0, max), ...recent].slice(0, max).map((item, i) => ({
    id: `${item.kind}-${i}`,
    kind: item.kind,
    title: String(item.title || new URL(item.url).hostname).slice(0, 200),
    host: new URL(item.url).hostname,
    at: item.at || 0,
    source: item,
  }));
}

/**
 * Which group a page seen at `at` falls in, as Intl.RelativeTimeFormat's value and unit: this hour, then by calendar
 * day on this device (today, yesterday, n days ago). Coarse on purpose, so a few rows share one heading.
 */
export function resumeWhen(at, now = Date.now()) {
  if (now - at < 60 * 60 * 1000) {
    return [0, "hour"];
  }
  const midnight = ms => new Date(ms).setHours(0, 0, 0, 0);
  return [-Math.round((midnight(now) - midnight(at)) / 86400000), "day"];
}

/**
 * Where you left off, grouped by when: each row's label (resumeWhen's group, or "Read later") shows only where it
 * differs from the row above, as a line before the rows it heads, so a title has the row's whole width.
 */
export function resumeRows(items, labelOf) {
  let last;
  return items.map(item => {
    const label = labelOf(item);
    const row = { item, label: label === last ? null : label };
    last = label;
    return row;
  });
}

/**
 * What the new tab's search box sends: one line, whitespace collapsed, at most `max` characters, and nothing at all
 * for a blank box. The engine's own submission URL does the rest (SadimHomeFeed), so a query is never parsed here.
 */
export function searchQuery(value, max = 200) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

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
/**
 * A deadline for one request, built without AbortSignal.timeout(): that one needs a window to own its timer, and the
 * feed runs in the parent process, which has none, so it threw "Could not find window" before the request was made.
 * A controller and a plain timer do the same job anywhere. The caller passes its own timer functions: the feed has to
 * use Timer.sys.mjs, because a bare setTimeout is not a global in a parent-process module either. Call clear() when the
 * request is done, whichever way it ended, so the timer does not outlive it.
 */
export function deadline(ms, { schedule = setTimeout, cancel = clearTimeout } = {}) {
  const controller = new AbortController();
  const timer = schedule(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => cancel(timer) };
}

export function keepFocus(doc, parts, redraw) {
  const focused = doc.activeElement;
  const part = parts.find(p => p.contains(focused));
  const index = part ? [...part.querySelectorAll(FOCUSABLE)].indexOf(focused) : -1;
  redraw();
  if (index >= 0) {
    part.querySelectorAll(FOCUSABLE)[index]?.focus();
  }
}
