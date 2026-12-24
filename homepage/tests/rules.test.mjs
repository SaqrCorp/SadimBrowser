/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The page may change only known settings to allowed values; the data sources are parsed defensively.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  keepFocus,
  LAYOUTS,
  SADIM_BACKGROUNDS,
  sadimBackgroundFor,
  RESUME_MAX,
  CARD,
  SHEET,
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
  searchQuery,
  RESUME_VISITED_DAYS,
  over,
  parseHere,
  parsePotd,
  placeName,
  plainText,
  potdDates,
  potdQueryURL,
  potdWidth,
  searchCities,
  weatherPlan,
  newsQueryURL,
  parseNews,
  NEWS_CARD_ROOM,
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
  // The headlines are on out of the box, as they are in Brave (owner, 2026-12-21: the news display is what he saw
  // broken, and the card offered a switch instead of the news)
  assert.equal(defaults.news, true);
  for (const name of ["hijri", "prayer", "ramadan"]) {
    assert.equal(defaults[name], false, name);
  }
  assert.equal(defaults.digits, false);
  assert.equal(defaults.city, "");
  // With the headlines on, the defaults are the informational layout, not the inspirational one: the presets are
  // distinguished by the news, and the news is on out of the box.
  assert.equal(layoutOf(defaults), "informational");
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

test("the sheet is opaque: text 4.5:1 and its focus line 3:1 on the picture's fill and the plain page's, light and dark", () => {
  for (const [scheme, sheet] of Object.entries(SHEET)) {
    for (const fill of [sheet.fill, sheet.plain]) {
      assert.ok(contrast(sheet.text, fill) >= 4.5, `text, ${scheme}, ${fill}`);
      assert.ok(contrast(sheet.secondary, fill) >= 4.5, `secondary, ${scheme}, ${fill}`);
      assert.ok(contrast(sheet.focus, fill) >= 3, `focus, ${scheme}, ${fill}`);
    }
  }
  // The faintest pair, secondary text on the light plain page's sheet: 5.8:1
  assert.equal(contrast(SHEET.light.secondary, SHEET.light.plain).toFixed(1), "5.8");
});

test("the shortcuts' tint on the picture is the page's ground in both schemes, and the names keep 4.5:1 on a pure white picture", () => {
  const white = [255, 255, 255];
  const fill = scheme => over(CARD[scheme].color, CARD[scheme].alpha, white);
  assert.equal(contrast(CARD.light.text, fill("light")).toFixed(1), "18.2");
  assert.equal(contrast(CARD.dark.text, fill("dark")).toFixed(1), "6.4");
  for (const scheme of ["light", "dark"]) {
    assert.ok(contrast(CARD[scheme].text, fill(scheme)) >= 4.5, scheme);
  }
  // The plate the picture actually gets (home.css, body.sadim-image): 0.86, not the token's 0.7. The secondary ink is
  // held to 4.5:1 too, because the credit's grey sits on the same plate; at 0.62 it was 2.5:1 over a white picture.
  const plate = over([10, 11, 14], 0.86, white);
  assert.equal(contrast(CARD.dark.text, plate).toFixed(1), "11.6");
  assert.equal(contrast(SHEET.dark.secondary, plate).toFixed(1), "6.1");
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

test("the search box sends one clean line, and nothing for a blank box", () => {
  assert.equal(searchQuery("  cats \n and  dogs "), "cats and dogs");
  assert.equal(searchQuery(""), "");
  assert.equal(searchQuery("   "), "");
  assert.equal(searchQuery(null), "");
  assert.equal(searchQuery("x".repeat(300)).length, 200);
});

test("the headlines request is localized and always carries lang, which the server needs", () => {
  // Nour answers 401 to a request without lang, and matches the query term against the stories' language, so both
  // halves are the builder's job and neither can be left out by a caller (owner, 2026-12-21).
  const endpoint = "https://search.nourengine.workers.dev/api/v1/search";
  for (const locale of ["ar", "ar-EG", "AR"]) {
    const url = new URL(newsQueryURL(endpoint, locale));
    assert.equal(url.searchParams.get("lang"), "ar", locale);
    assert.equal(url.searchParams.get("q"), "أخبار العالم", locale);
  }
  for (const locale of ["en-US", "fr", "", null, undefined]) {
    const url = new URL(newsQueryURL(endpoint, locale));
    assert.equal(url.searchParams.get("lang"), "en", String(locale));
    assert.equal(url.searchParams.get("q"), "world news", String(locale));
  }
  const url = new URL(newsQueryURL(endpoint, "ar-EG"));
  assert.equal(url.searchParams.get("type"), "news");
  assert.equal(url.searchParams.get("recent"), "day");
  // The card's room, not a count of agencies: the row asks that no source count be capped at a number he did not
  // choose (owner, 2026-12-21: four or five agencies, mostly Middle East)
  assert.equal(url.searchParams.get("limit"), String(NEWS_CARD_ROOM));
  assert.ok(NEWS_CARD_ROOM > 6, "the card is not capped at the old six");
  assert.equal(url.origin + url.pathname, "https://search.nourengine.workers.dev/api/v1/search");
});

test("a real payload becomes stories, and anything that is not a story is dropped", async () => {
  const { readFileSync } = await import("node:fs");
  const json = JSON.parse(readFileSync(new URL("./fixtures/news.json", import.meta.url), "utf8"));
  const stories = parseNews(json);
  assert.equal(stories.length, 2, "two stories in the fixture");
  assert.equal(stories[0].site, "youm7.com");
  assert.match(stories[0].title, /مصروفات المدارس/);
  assert.equal(stories[1].url.startsWith("https://"), true);
  for (const story of stories) {
    assert.equal(story.url.startsWith("https://"), true, story.url);
    assert.ok(story.title.length > 0);
  }
  assert.equal(parseNews({ error: { code: "unauthorized" } }).length, 0);
  assert.equal(parseNews(null).length, 0);
  assert.equal(parseNews(json, 1).length, 1);
});

test("a picture the person picked wins over the day's turn, and empty keeps the turn", () => {
  const when = new Date(2026, 11, 21, 12).getTime();
  const turn = sadimBackgroundFor(when);
  assert.equal(sadimBackgroundFor(when, ""), turn, "empty is the day's turn");
  for (const [picture, name] of [["1", "sadim-bg-1-windows"], ["2", "sadim-bg-2-orbits"], ["3", "sadim-bg-3-network"]]) {
    assert.equal(sadimBackgroundFor(when, picture), `backgrounds/${name}.svg`, picture);
  }
  // One of the three is the turn's, so a pick that matches the day is the same file and not a second copy
  assert.ok(["1", "2", "3"].some(picture => sadimBackgroundFor(when, picture) === turn));
});

test("Sadim's own pictures take turns by the local day, in one order, and start again after the third", () => {
  const at = (day, hour = 9) => new Date(2026, 11, day, hour).getTime();
  const day = when => sadimBackgroundFor(when).replace(/\.svg$/, "");
  assert.deepEqual(SADIM_BACKGROUNDS, [day(at(21)), day(at(22)), day(at(23))]);
  // One file per drawing, his own, in either window scheme: the name carries no scheme to pick between
  assert.match(sadimBackgroundFor(at(21)), /^backgrounds\/sadim-bg-\d-[a-z]+\.svg$/);
  assert.doesNotMatch(sadimBackgroundFor(at(21)), /-(light|dark)\.svg$/);
  assert.equal(new Set(SADIM_BACKGROUNDS).size, 3, "three different pictures");
  // The same local day gives the same picture at any hour of it, including either side of a daylight-saving step
  assert.equal(sadimBackgroundFor(at(21, 0)), sadimBackgroundFor(at(21, 23)));
  assert.equal(sadimBackgroundFor(at(22)), sadimBackgroundFor(at(22, 1)));
  assert.equal(sadimBackgroundFor(at(24)), sadimBackgroundFor(at(21)), "back to the first after the third");
  // And the turn is the local date, not a UTC one: 00:30 local is a new day even where UTC is still the day before
  assert.equal(sadimBackgroundFor(at(22, 0)), sadimBackgroundFor(at(22, 0) + 1800000));
  assert.notEqual(sadimBackgroundFor(at(21, 23) - 1800000), sadimBackgroundFor(at(21, 23) + 3600000));
});
