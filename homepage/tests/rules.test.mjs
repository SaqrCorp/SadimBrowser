/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The page may change only known settings to allowed values; the data sources are parsed defensively.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  keepFocus,
  LAYOUTS,
  RESUME_MAX,
  CARD,
  HOME_CARD,
  SEARCH,
  SETTINGS,
  HERE_CACHE_MS,
  cleanWikimediaURL,
  contrast,
  freshCache,
  hereURL,
  isValidFirefoxSetting,
  isValidSetting,
  layoutOf,
  resumeItems,
  resumeRows,
  resumeWhen,
  RESUME_VISITED_DAYS,
  over,
  surfaceOver,
  parseHere,
  parsePotd,
  placeName,
  plainText,
  potdDates,
  potdQueryURL,
  potdWidth,
  searchCities,
  weatherPlan,
} from "../lib/SadimHomeRules.mjs";

const defaults = Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, v.default]));

test("defaults are the same everywhere: the picture, the clock, the weather, SShield and Where you left off on, nothing else", () => {
  assert.equal(defaults.background, "daily");
  assert.equal(defaults.clock, true);
  assert.equal(defaults.weather, true);
  // On, but empty on a fresh profile, so its card shows only once a tab is closed or a page saved
  assert.equal(defaults.resume, true);
  // On (owner, 2026-12-17), but with nothing blocked yet SShield sends no count, so the card shows no zero
  assert.equal(defaults.shield, true);
  assert.equal("stats" in SETTINGS, false);
  for (const name of ["news", "hijri", "prayer", "ramadan"]) {
    assert.equal(defaults[name], false, name);
  }
  assert.equal(defaults.digits, false);
  assert.equal(defaults.city, "");
  assert.equal(layoutOf(defaults), "inspirational");
});

test("layouts never turn on a regional block", () => {
  for (const preset of Object.values(LAYOUTS)) {
    for (const name of ["hijri", "prayer", "ramadan", "digits", "city"]) {
      assert.equal(name in preset, false);
    }
  }
  assert.equal(layoutOf({ ...defaults, ...LAYOUTS.focused }), "focused");
  assert.equal(layoutOf({ ...defaults, ...LAYOUTS.informational }), "informational");
  assert.equal(layoutOf({ ...defaults, clock: false }), "custom");
});

test("Where you left off: newest first, at most three, web pages only, a saved page once, ids not addresses", () => {
  const later = [
    { url: "https://developer.mozilla.org/css", title: "CSS logical properties", at: 5000, bookmark: "about:reader?url=x" },
    { url: "file:///home/me/notes.html", title: "Notes", at: 9000 },
  ];
  const closed = [
    { url: "https://en.wikipedia.org/wiki/Cairo_Metro", title: "Cairo Metro", at: 7000, closedId: 4 },
    { url: "https://developer.mozilla.org/css", title: "CSS again", at: 8000, closedId: 5 },
    { url: "about:preferences", title: "Settings", at: 9500, closedId: 6 },
    { url: "https://www.youtube.com/watch?v=1", title: "", at: 1000, closedId: 7 },
    { url: "https://example.com/old", title: "Old", at: 500, closedId: 8 },
  ];
  const items = resumeItems({ later, closed });
  assert.equal(RESUME_MAX, 3);
  assert.deepEqual(
    items.map(({ source, ...item }) => item),
    [
      { id: "closed-0", kind: "closed", title: "Cairo Metro", host: "en.wikipedia.org", at: 7000 },
      { id: "later-1", kind: "later", title: "CSS logical properties", host: "developer.mozilla.org", at: 5000 },
      { id: "closed-2", kind: "closed", title: "www.youtube.com", host: "www.youtube.com", at: 1000 },
    ]
  );
  assert.equal(items[0].source.closedId, 4);
  assert.equal(items[1].source.bookmark, "about:reader?url=x");
  assert.deepEqual(resumeItems({}), []);
});

test("Where you left off fills its three lines from the pages visited this week", () => {
  const later = [{ url: "https://a.example/", title: "A", at: 3000, bookmark: "about:reader?url=a" }];
  const visited = [
    { url: "https://a.example/", title: "A again", at: 9000 },
    { url: "https://b.example/", title: "B", at: 8000 },
    { url: "https://b.example/?check=1", title: "Just a moment...", at: 7000 },
    { url: "about:addons", title: "Add-ons", at: 9900 },
    { url: "https://c.example/", title: "", at: 6000 },
    { url: "https://d.example/", title: "D", at: 5000 },
  ];
  const items = resumeItems({ later, visited });
  assert.equal(RESUME_VISITED_DAYS, 7);
  assert.deepEqual(
    items.map(({ source, ...item }) => item),
    [
      { id: "later-0", kind: "later", title: "A", host: "a.example", at: 3000 },
      { id: "visited-1", kind: "visited", title: "B", host: "b.example", at: 8000 },
      { id: "visited-2", kind: "visited", title: "c.example", host: "c.example", at: 6000 },
    ]
  );
  // Saved and closed pages come first even when a visit is newer.
  const closed = [1, 2, 3].map(n => ({ url: `https://closed${n}.example/`, title: `C${n}`, at: n, closedId: n }));
  assert.deepEqual(
    resumeItems({ closed, visited }).map(item => item.kind),
    ["closed", "closed", "closed"]
  );
});

test("only known settings and allowed values pass", () => {
  assert.ok(isValidSetting("clock", true));
  assert.ok(!isValidSetting("clock", "true"));
  assert.ok(!isValidSetting("background", "https://example.com/x.jpg"));
  assert.ok(!isValidSetting("__proto__", {}));
  assert.ok(!isValidSetting("toString", true));
  assert.ok(!isValidSetting("method", "Mars"));
  assert.ok(isValidSetting("city", ""));
  assert.ok(isValidSetting("city", { id: "1", en: "A", ar: "ا", cc: "SA", lat: 1, lon: 2, tz: "Asia/Riyadh" }));
  assert.ok(!isValidSetting("city", { id: "1", en: "A", ar: "ا", cc: "SA", lat: 91, lon: 2, tz: "Asia/Riyadh" }));
  assert.ok(!isValidSetting("city", { id: "1", en: "A", ar: "ا", cc: "SA", lat: 1, lon: 2, tz: "../../x" }));
  assert.ok(isValidFirefoxSetting("topSitesRows", 2));
  assert.ok(!isValidFirefoxSetting("topSitesRows", 9));
  assert.ok(!isValidFirefoxSetting("browser.sadim.sponsored.listURL", "https://x"));
});

const PICTURES = [
  [255, 255, 255],
  [0, 0, 0],
];

test("the bottom cards keep 4.5:1 for text and secondary text over a white and a black picture, in light and dark", () => {
  for (const [scheme, card] of Object.entries(HOME_CARD)) {
    for (const picture of PICTURES) {
      const fill = surfaceOver(card, picture);
      assert.ok(contrast(card.text, fill) >= 4.5, `text, ${scheme}, ${picture}`);
      assert.ok(contrast(card.secondary, fill) >= 4.5, `secondary, ${scheme}, ${picture}`);
    }
  }
  // The worst case, a pure white picture under the dark card: white 5.0:1, the secondary near white 4.7:1
  const white = surfaceOver(HOME_CARD.dark, PICTURES[0]);
  assert.equal(contrast(HOME_CARD.dark.text, white).toFixed(1), "5.0");
  assert.equal(contrast(HOME_CARD.dark.secondary, white).toFixed(1), "4.7");
});

test("the dark card is a mid grey on any picture, not near black (owner, 2026-12-17)", () => {
  const lightness = rgb => Math.round(rgb.reduce((a, b) => a + b) / 3);
  // Black, a dark green, a mid green, white: the dark card stays between 90 and 114 of 255
  for (const picture of [[0, 0, 0], [40, 70, 30], [110, 150, 80], [255, 255, 255]]) {
    const l = lightness(surfaceOver(HOME_CARD.dark, picture));
    assert.ok(l >= 90 && l <= 114, `${picture}: ${l}`);
  }
});

test("the centre search box: its text and its focus line over a white and a black picture", () => {
  for (const [scheme, box] of Object.entries(SEARCH)) {
    for (const picture of PICTURES) {
      const fill = surfaceOver(box, picture);
      const [r, g, b, a = 1] = box.text;
      assert.ok(contrast(over([r, g, b], a, fill), fill) >= 4.5, `text, ${scheme}, ${picture}`);
      assert.ok(contrast(box.focus, fill) >= 3, `focus, ${scheme}, ${picture}`);
    }
  }
});

test("the small controls on the picture keep 4.5:1 on a pure white picture, with no tint over the picture", () => {
  const white = [255, 255, 255];
  const card = over(CARD.color, CARD.alpha, white);
  const muted = over(white, CARD.secondary, card);
  assert.equal(contrast(white, card).toFixed(1), "7.5");
  assert.equal(contrast(muted, card).toFixed(1), "6.1");
  assert.ok(contrast(muted, card) >= 4.5);
});

const potd = (info, title = "File:Example.jpg") => ({ query: { pages: [{ title, imageinfo: [info] }] } });
const goodInfo = {
  mime: "image/jpeg",
  width: 4000,
  height: 2500,
  thumburl: "https://upload.wikimedia.org/x/1920px-Example.jpg",
  descriptionurl: "https://commons.wikimedia.org/wiki/File:Example.jpg?utm_source=x",
  extmetadata: {
    Artist: { value: '<a href="//x">Jane &amp; Doe</a>' },
    LicenseShortName: { value: "CC BY-SA 4.0" },
    LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0" },
    ObjectName: { value: "A <b>lake</b>" },
  },
};

test("the picture of the day keeps its credit and drops tracking tags", () => {
  const { image } = parsePotd(potd(goodInfo));
  assert.equal(image.title, "A lake");
  assert.equal(image.author, "Jane & Doe");
  assert.equal(image.licence, "CC BY-SA 4.0");
  assert.equal(image.pageURL, "https://commons.wikimedia.org/wiki/File:Example.jpg");
  assert.equal(image.imageURL, "https://upload.wikimedia.org/x/1920px-Example.jpg");
});

test("portraits, videos, foreign hosts and missing licences are refused", () => {
  assert.equal(parsePotd(potd({ ...goodInfo, width: 1000, height: 1500 })).reason, "not-landscape");
  assert.equal(parsePotd(potd({ ...goodInfo, mime: "video/webm" })).reason, "not-raster");
  assert.equal(parsePotd(potd({ ...goodInfo, thumburl: "https://evil.example/x.jpg" })).reason, "no-credit");
  assert.equal(parsePotd(potd({ ...goodInfo, extmetadata: {} })).reason, "no-credit");
  assert.equal(parsePotd({}).reason, "no-file");
  assert.equal(cleanWikimediaURL("http://upload.wikimedia.org/x"), null);
  assert.equal(cleanWikimediaURL("https://wikimedia.org.evil.example/x"), null);
  assert.equal(plainText("&#x26;&lt;b&gt;"), "&<b>");
});

test("Commons is asked about today first, then the days before, in UTC", () => {
  assert.deepEqual(potdDates(Date.parse("2026-12-11T23:30:00Z"), 3), ["2026-12-11", "2026-12-10", "2026-12-09"]);
});

const RIYADH = { id: "108410", en: "Riyadh", ar: "الرياض", cc: "SA", lat: 24.68773, lon: 46.72185, tz: "Asia/Riyadh" };
const ENDPOINT = "https://search.nourengine.workers.dev/api/v1/here";
const NOW = Date.parse("2026-12-11T09:00:00Z");
const ANSWER = {
  city: "Riyadh",
  country: "SA",
  timezone: "Asia/Riyadh",
  lat: 24.69,
  lon: 46.72,
  weather: { tempC: 24, condition: "partly", highC: 27, lowC: 15, updatedAt: "2026-12-11T09:00:00Z" },
};
const plan = over => weatherPlan({ enabled: true, isPrivate: false, visible: true, city: null, cache: "", now: NOW, endpoint: ENDPOINT, ...over });

test("the weather is one request to Nour, for the connection's place or the picked city", () => {
  assert.equal(plan().fetch, ENDPOINT);
  assert.equal(hereURL(ENDPOINT, RIYADH), `${ENDPOINT}?lat=24.69&lon=46.72`);
  assert.equal(hereURL("http://search.nourengine.workers.dev/api/v1/here", null), null);
  assert.equal(hereURL("not a url", null), null);
  assert.equal(new URL(plan().fetch).host, "search.nourengine.workers.dev");
});

test("a city picked in Customize wins over Nour's guess", () => {
  assert.equal(plan({ city: RIYADH }).fetch, `${ENDPOINT}?lat=24.69&lon=46.72`);
  // A cached guess is not used for a picked city, and the other way round.
  const guess = JSON.stringify({ key: "here", fetchedAt: NOW - 60000, data: parseHere(ANSWER) });
  assert.ok(plan({ city: RIYADH, cache: guess }).fetch);
  assert.equal(plan({ cache: guess }).fetch, null);
  assert.equal(placeName(RIYADH, parseHere({ ...ANSWER, city: "Jeddah" }), "en-US"), "Riyadh");
  assert.equal(placeName(RIYADH, null, "ar"), "الرياض");
  assert.equal(placeName(null, parseHere(ANSWER), "ar", [[108410, "Riyadh", "الرياض", "SA"]]), "الرياض");
  assert.equal(placeName(null, parseHere(ANSWER), "ar", []), "Riyadh");
});

test("no request in a private or Tor window, with the switch off, or from a hidden tab", () => {
  assert.deepEqual(plan({ isPrivate: true }), { show: false, data: null, fetch: null });
  assert.deepEqual(plan({ enabled: false }), { show: false, data: null, fetch: null });
  assert.equal(plan({ visible: false }).fetch, null);
  assert.equal(plan({ visible: false }).show, false);
});

test("an answer is kept 30 minutes, then asked for again", () => {
  assert.equal(HERE_CACHE_MS, 30 * 60000);
  const cache = at => JSON.stringify({ key: "here", fetchedAt: at, data: parseHere(ANSWER) });
  const fresh = plan({ cache: cache(NOW - HERE_CACHE_MS + 1000) });
  assert.equal(fresh.fetch, null);
  assert.equal(fresh.show, true);
  assert.equal(fresh.data.weather.temp, 24);
  assert.equal(plan({ cache: cache(NOW - HERE_CACHE_MS) }).fetch, ENDPOINT);
  // A clock set back is not a fresh answer.
  assert.equal(freshCache(cache(NOW + 60000), "here", NOW), null);
  assert.equal(freshCache("{not json", "here", NOW), null);
});

test("the widget hides when the call failed or Nour has no weather", () => {
  const failed = JSON.stringify({ key: "here", fetchedAt: NOW - 1000, data: null });
  assert.deepEqual(plan({ cache: failed }), { show: false, data: null, fetch: null });
  const none = JSON.stringify({ key: "here", fetchedAt: NOW - 1000, data: parseHere({ ...ANSWER, weather: null }) });
  assert.equal(plan({ cache: none }).show, false);
  assert.equal(parseHere(null), null);
  assert.equal(parseHere({ ...ANSWER, weather: { tempC: "hot" } }).weather, null);
});

test("Nour's answer is read field by field", () => {
  const here = parseHere(ANSWER);
  assert.deepEqual(here.weather, { temp: 24, condition: "partly", night: false, high: 27, low: 15, updatedAt: "2026-12-11T09:00:00Z" });
  assert.equal(parseHere({ ...ANSWER, weather: { ...ANSWER.weather, condition: "clear-night" } }).weather.night, true);
  assert.equal(parseHere({ ...ANSWER, weather: { ...ANSWER.weather, condition: "volcanic ash" } }).weather.condition, "cloudy");
  assert.equal(parseHere({ ...ANSWER, country: "Saudi Arabia", timezone: "../x" }).country, "");
  assert.equal(parseHere({ ...ANSWER, timezone: "../x" }).timezone, "");
  const noRange = parseHere({ ...ANSWER, weather: { ...ANSWER.weather, lowC: null } }).weather;
  assert.equal(noRange.high, null);
});

test("city search folds accents and Arabic letter forms, larger cities first", () => {
  const rows = [
    [1, "São Paulo", "ساو باولو", "BR", -23.5, -46.6, "America/Sao_Paulo", 12000000],
    [2, "Alexandria", "الإسكندرية", "EG", 31.2, 29.9, "Africa/Cairo", 5000000],
    [3, "Saint Paul", "سانت بول", "US", 44.9, -93.1, "America/Chicago", 300000],
  ];
  assert.equal(searchCities(rows, "sao paulo")[0].en, "São Paulo");
  assert.equal(searchCities(rows, "الاسكندريه")[0].en, "Alexandria");
  assert.deepEqual(searchCities(rows, "al").map(c => c.en), ["Alexandria"]);
  assert.deepEqual(searchCities(rows, "paul").map(c => c.en), ["São Paulo", "Saint Paul"]);
  assert.deepEqual(searchCities(rows, "s"), []);
});

test("the minute's redraw puts focus back on the same control, and leaves focus alone outside the redrawn parts", () => {
  const part = items => {
    const node = { items, contains: el => node.items.includes(el), querySelectorAll: () => node.items };
    return node;
  };
  const control = name => ({ name, focused: false, focus() { this.focused = true; } });
  const clock = part([control("city"), control("open")]);
  const outside = control("search");
  const doc = { activeElement: clock.items[1] };
  keepFocus(doc, [clock], () => {
    clock.items = [control("city"), control("open")];
  });
  assert.equal(clock.items[1].focused, true);
  assert.equal(clock.items[0].focused, false);

  doc.activeElement = outside;
  keepFocus(doc, [clock], () => {
    clock.items = [control("city")];
  });
  assert.equal(clock.items[0].focused, false);

  doc.activeElement = clock.items[0];
  keepFocus(doc, [clock], () => {
    clock.items = [];
  });
});

test("the picture of the day is asked for at the screen's width, never wider than 1920", () => {
  assert.equal(potdWidth(1366), 1280);
  assert.equal(potdWidth(1408), 1280);
  assert.equal(potdWidth(1409), 1920);
  assert.equal(potdWidth(1920), 1920);
  assert.equal(potdWidth(1440 * 2), 1920);
  for (const unknown of [0, NaN, undefined, -1]) {
    assert.equal(potdWidth(unknown), 1920, String(unknown));
  }
  assert.equal(new URL(potdQueryURL("2026-12-11", potdWidth(1366))).searchParams.get("iiurlwidth"), "1280");
  assert.equal(new URL(potdQueryURL("2026-12-11")).searchParams.get("iiurlwidth"), "1920");
});

test("Where you left off shows when a row was only where it changes from the row above", () => {
  const items = [{ at: 1 }, { at: 1 }, { at: 2 }, { at: 2 }];
  const rows = resumeRows(items, item => `t${item.at}`);
  assert.deepEqual(rows.map(row => row.label), ["t1", null, "t2", null]);
  assert.deepEqual(rows.map(row => row.item), items);
  assert.deepEqual(resumeRows([], () => "x"), []);
});

test("Where you left off groups by this hour, then by calendar day", () => {
  const now = new Date(2026, 11, 17, 15, 0).getTime();
  assert.deepEqual(resumeWhen(now - 59 * 60000, now), [0, "hour"]);
  assert.deepEqual(resumeWhen(new Date(2026, 11, 17, 0, 5).getTime(), now), [-0, "day"]);
  assert.deepEqual(resumeWhen(new Date(2026, 11, 16, 23, 59).getTime(), now), [-1, "day"]);
  assert.deepEqual(resumeWhen(new Date(2026, 11, 14, 9, 0).getTime(), now), [-3, "day"]);
});
