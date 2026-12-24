/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's home page blocks, in the parent process: the picture of the day, the weather, SShield's weekly count, the
 * news list and the city search. Registered as the activity-stream feed "sadimhome" (patches/0120); the page
 * (SadimHome.mjs) talks to it with SADIM_HOME actions and gets SADIM_HOME_STATE back.
 *
 * Network rules (internal home-page notes, section 7): nothing is fetched for a block that is off; every request
 * is anonymous (no cookies sent or kept, no referrer), has a deadline and a size ceiling and stays on https (audit
 * S13), and names Sadim in its User-Agent, as Wikimedia's terms ask;
 * the picture is fetched at most once a day and kept in the profile, so opening a new tab sends nothing. The weather
 * is one request to Nour's GET /api/v1/here, only while a new tab is visible, cached 30 minutes in the profile, and
 * never in a private or Tor window (weatherPlan in SadimHomeRules.mjs). No geolocation, no other weather service.
 * Where you left off reads the Read later folder, SessionStore's closed tabs and the week's history on the device and
 * sends nothing.
 */

import {
  actionCreators as ac,
  actionTypes as at,
} from "resource://newtab/common/Actions.mjs";
import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import {
  LAYOUTS,
  SETTINGS,
  isCity,
  isValidFirefoxSetting,
  isValidSetting,
  deadline,
  parseHere,
  parsePotd,
  placeName,
  potdDates,
  RESUME_MAX,
  RESUME_VISITED_DAYS,
  resumeItems,
  newsQueryURL,
  parseNews,
  potdWidth,
  potdQueryURL,
  searchCities,
  searchQuery,
  weatherPlan,
} from "resource://newtab/data/sadim/SadimHomeRules.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SadimShield: "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs",
  SessionStore: "resource:///modules/sessionstore/SessionStore.sys.mjs",
  originalURL: "moz-src:///browser/components/sadimfeatures/SadimReadLaterRules.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

// Where you left off's page icons: 32 px for a 16 px icon on a 2x screen, at most 24 KB each as a data: address.
const RESUME_ICON_SIZE = 32;
const RESUME_ICON_BYTES = 24 * 1024;

// Every request the feed makes is bounded (audit S13): 15 s is longer than the
// picture, the news or the weather take on a slow line, and 4 MB is room for
// the picture at a wide screen. Past either, the block hides instead of leaving
// a new tab waiting or a huge answer in memory.
const FETCH_TIMEOUT_MS = 15 * 1000;
const FETCH_MAX_BYTES = 4 * 1024 * 1024;

const ACTION = "SADIM_HOME";
const STATE = "SADIM_HOME_STATE";
const CITIES_URL = "resource://newtab/data/sadim/cities.json";
const NEWS_PREF = "sadim.home.news.endpoint";
const CONTACT_PREF = "sadim.home.contact";
// The picture kept in the profile and the day Commons was last asked; outside the observed settings.
const IMAGE_PREF = "sadim.home.daily.image";
const CHECKED_PREF = "sadim.home.daily.checked";
// Nour's place and weather address, the last answer kept for 30 minutes, and a local answer for tests and captures
// until Nour's /api/v1/here is deployed (SaqrCorp/NourSearch #49).
const HERE_PREF = "sadim.home.here.endpoint";
const HERE_CACHE_PREF = "sadim.home.here.cache";
// The sponsors document: a signed envelope published by a dashboard (docs/research/2026-12-20-home-sponsors-endpoint.md).
// The public key ships in the build; the private half is a secret on the Worker and never appears in any tree.
const SPONSORS_PREF = "sadim.home.sponsors.endpoint";
const SPONSORS_CACHE_PREF = "sadim.home.sponsors.cache";
const SPONSORS_KEY_PREF = "sadim.home.sponsors.key";
const SPONSORS_CACHE_MS = 30 * 60000;
const HERE_FIXTURE_PREF = "sadim.home.here.testFile";
// Test hooks that replace a network answer with a local file work only on the test update channel (pull request and
// hand builds); dev, beta and release ignore them.
const TEST_CHANNEL = AppConstants.MOZ_UPDATE_CHANNEL == "test";
// The Tor window's own profile sets this (components/tor/profile/tor-window-prefs.js).
const TOR_PREF = "sadim.tor.window.instance";
// Whether the region is in MENA (features/SadimRegion.sys.mjs): the regional blocks show only then.
const MENA_PREF = "sadim.region.mena";
const OBSERVED = [...new Set([...Object.values(SETTINGS).map(rule => rule.pref), MENA_PREF])];
// States are numbered in the order their prefs are read, and the page drops one older than the one it shows. Kept for
// the module, so the count never starts again while pages are open.
let stateCount = 0;
const NEWS_MIN_INTERVAL = 30 * 60000;
// A failed picture of the day is not the day's answer: Commons is asked again after this long, not tomorrow.
const IMAGE_RETRY_MS = 30 * 60000;
// After the browser starts, wait before the first daily fetch, so it never competes with the first window.
const STARTUP_DELAY = 15000;
const WALLPAPER_PREFIX = "sadim-daily-";
// The Read later folder's guid (features/SadimReadLater.sys.mjs FOLDER_PREF).
const READ_LATER_PREF = "sadim.readlater.folder";

/** A setting's value from its pref, or the default when the pref is missing or invalid. */
function readSetting(name) {
  const rule = SETTINGS[name];
  const { pref } = rule;
  try {
    if (rule.type === "boolean") {
      return Services.prefs.getBoolPref(pref, rule.default);
    }
    const raw = Services.prefs.getStringPref(pref, "");
    if (rule.type === "city") {
      const city = raw ? JSON.parse(raw) : "";
      return isCity(city) ? city : "";
    }
    return isValidSetting(name, raw) ? raw : rule.default;
  } catch (e) {
    return rule.default;
  }
}

function writeSetting(name, value) {
  const { pref } = SETTINGS[name];
  if (SETTINGS[name].type === "boolean") {
    Services.prefs.setBoolPref(pref, value);
  } else if (SETTINGS[name].type === "city") {
    Services.prefs.setStringPref(pref, value ? JSON.stringify(value) : "");
  } else {
    Services.prefs.setStringPref(pref, value);
  }
}

/** The device pixel width of the screen a tab's window is on, or 0 when there is no window to ask. */
function screenPixels(browser) {
  // Firefox ESR 153 names an element's window documentGlobal; ownerGlobal is
  // gone, so reading it always fell back to the most recent window.
  const win = browser?.documentGlobal ?? Services.wm.getMostRecentBrowserWindow();
  return win ? win.screen.width * win.devicePixelRatio : 0;
}

export class SadimHomeFeed {
  constructor() {
    this.image = null;
    this.news = null;
    this.newsFetchedAt = 0;
    this.cities = null;
    this.timer = null;
    // Where you left off: what each listed id opens, from the last list sent.
    this.resumeSources = new Map();
    this.onPrefChange = this.onPrefChange.bind(this);
  }

  get userAgent() {
    const contact = Services.prefs.getStringPref(CONTACT_PREF, "");
    return `Sadim/${Services.appinfo.version}${contact ? ` (${contact})` : ""}`;
  }

  settings() {
    return Object.fromEntries(Object.keys(SETTINGS).map(name => [name, readSetting(name)]));
  }

  init() {
    for (const pref of OBSERVED) {
      Services.prefs.addObserver(pref, this.onPrefChange);
    }
    this.image = this.storedImage();
    // A failed refresh is one log line: this timer is not awaited by anyone (S-A1).
    this.timer = lazy.setTimeout(
      () => this.refresh().catch(e => console.error("Sadim home: refresh", e)),
      STARTUP_DELAY
    );
  }

  uninit() {
    for (const pref of OBSERVED) {
      Services.prefs.removeObserver(pref, this.onPrefChange);
    }
    lazy.clearTimeout(this.timer);
  }

  onPrefChange() {
    // Several prefs change together when a layout is picked; send one state after them.
    if (this.prefChangePending) {
      return;
    }
    this.prefChangePending = true;
    Services.tm.dispatchToMainThread(async () => {
      this.prefChangePending = false;
      // The new settings and region show at once; what the network brings follows when it arrives.
      await this.broadcast();
      if (await this.refresh()) {
        this.broadcast();
      }
    });
  }

  /**
   * A private or Tor window shows the clock only and fetches nothing. A normal private window shows
   * about:privatebrowsing, not this page; this also covers a profile that is always private and the Tor window's own.
   */
  isPrivate(browser) {
    try {
      if (lazy.PrivateBrowsingUtils.permanentPrivateBrowsing || Services.prefs.getBoolPref(TOR_PREF, false)) {
        return true;
      }
      return !!browser && lazy.PrivateBrowsingUtils.isBrowserPrivate(browser);
    } catch (e) {
      return true;
    }
  }

  /**
   * Whether the page may write this setting here: a valid name and value, never in a private or Tor window, and a
   * regional row only in MENA, even from a page still drawn for it. One rule for both ways in: a single switch and a
   * layout preset, which is a set of switches.
   */
  canWrite(name, value, target) {
    return (
      isValidSetting(name, value) &&
      !this.isPrivate(target?.browser) &&
      (Services.prefs.getBoolPref(MENA_PREF, false) || !SETTINGS[name].pref.startsWith("sadim.regional."))
    );
  }

  /**
   * Fetch what the blocks that are on need and is due; true when something new arrived. Never throws. The weather is
   * asked for only when a visible new tab says hello (`visible`), never at startup or from a hidden preloaded tab.
   */
  async refresh({ visible = false, browser = null } = {}) {
    const s = this.settings();
    if (this.isPrivate(browser)) {
      return false;
    }
    // Never throws, as its callers assume: one block that fails is one log
    // line, not an unhandled rejection from a timer or a pref change (S-A1).
    try {
      const changed = await Promise.all([
        s.background === "daily" ? this.refreshImage(browser) : false,
        s.weather && visible ? this.refreshWeather(s) : false,
        s.news ? this.refreshNews() : false,
      ]);
      return changed.some(Boolean);
    } catch (e) {
      console.error("Sadim home: refresh", e);
      return false;
    }
  }

  weatherPlan(s, visible) {
    return weatherPlan({
      enabled: s.weather,
      isPrivate: false,
      visible,
      city: s.city || null,
      cache: Services.prefs.getStringPref(HERE_CACHE_PREF, ""),
      now: Date.now(),
      endpoint: Services.prefs.getStringPref(HERE_PREF, ""),
    });
  }

  /**
   * The sponsors document, cached in the profile for SPONSORS_CACHE_MS. The feed only carries it: the page verifies
   * the signature (homepage/lib/SadimHomeSponsors.mjs) before a single campaign is drawn, so a document that does not
   * check out never reaches the sheet. Nothing identifying is sent, as with every other request here.
   */
  async sponsors() {
    const endpoint = Services.prefs.getStringPref(SPONSORS_PREF, "");
    const key = Services.prefs.getStringPref(SPONSORS_KEY_PREF, "");
    if (!endpoint || !key) {
      return null;
    }
    let cached = null;
    try {
      cached = JSON.parse(Services.prefs.getStringPref(SPONSORS_CACHE_PREF, "") || "null");
    } catch {
      cached = null;
    }
    if (cached && cached.endpoint === endpoint && Date.now() - cached.at < SPONSORS_CACHE_MS) {
      return { payload: cached.payload, signature: cached.signature, key };
    }
    try {
      const response = await this.fetch(endpoint);
      const envelope = JSON.parse(await response.text());
      if (typeof envelope?.payload !== "string" || typeof envelope?.signature !== "string") {
        return null;
      }
      Services.prefs.setStringPref(
        SPONSORS_CACHE_PREF,
        JSON.stringify({ at: Date.now(), endpoint, payload: envelope.payload, signature: envelope.signature })
      );
      return { payload: envelope.payload, signature: envelope.signature, key };
    } catch (e) {
      console.error("Sadim home: sponsors", e);
      return null;
    }
  }

  async state(browser = null) {
    const seq = ++stateCount;
    const s = this.settings();
    // Outside MENA the regional blocks are off whatever their prefs say, and the page leaves out their switches
    // (owner, 2026-12-18). The digits stay: they follow the interface language.
    const regional = Services.prefs.getBoolPref(MENA_PREF, false);
    if (!regional) {
      Object.assign(s, { hijri: false, prayer: false, ramadan: false });
    }
    if (this.isPrivate(browser)) {
      // The clock only: every other block is off and nothing from the network is shown.
      const clockOnly = { ...s };
      Object.assign(clockOnly, {
        background: "plain",
        shield: false,
        weather: false,
        news: false,
        newsOffer: false,
        resume: false,
        prayer: false,
        ramadan: false,
      });
      return {
        seq,
        settings: clockOnly,
        regional,
        private: true,
        firefox: { mark: false, topsites: false, rows: 1, sponsored: false, sponsoredAvailable: false, language: "" },
        image: null,
        shield: null,
        weather: null,
        here: null,
        news: null,
        resume: null,
        sponsors: null,
      };
    }
    /**
 * The name a search goes to, or an empty string when it cannot be read. The address bar keeps the name it shows in
 * `browser.urlbar.placeholderName`, which is the same word its own placeholder says, so that is read first and the
 * search service is the fallback for a window where the pref has not been written yet.
 */
function engineName() {
  try {
    const named = Services.prefs.getStringPref("browser.urlbar.placeholderName", "");
    if (named) {
      return named;
    }
  } catch {}
  try {
    return Services.search.defaultEngine?.name || "";
  } catch {
    return "";
  }
}

const as = name => `browser.newtabpage.activity-stream.${name}`;

/** The pref the interface language is asked for in, and the languages this build has strings for. */
const LANGUAGE_PREF = "intl.locale.requested";
const LANGUAGES = ["en-US", "ar"];
    const out = {
      seq,
      settings: s,
      // The name the address bar's own placeholder shows for a search, so the new tab's field says the same word it
      // does: the engine the search goes to, not the browser it is typed in (2026-12-21).
      engine: engineName(),
      regional,
      firefox: {
        mark: !Services.prefs.getBoolPref(as("hideLogo"), true),
        topsites: Services.prefs.getBoolPref(as("feeds.topsites"), true),
        rows: Services.prefs.getIntPref(as("topSitesRows"), 1),
        sponsored: Services.prefs.getBoolPref(as("showSponsoredTopSites"), false),
        // The interface language the person picked, empty while it follows the system (row خ1).
        language: Services.prefs.getCharPref(LANGUAGE_PREF, ""),
        // The sponsored switch shows only when there is a list to show from (PR 24's rule in Settings too).
        sponsoredAvailable:
          !!Services.prefs.getStringPref("browser.sadim.sponsored.listURL", "") ||
          (TEST_CHANNEL && !!Services.prefs.getStringPref("browser.sadim.sponsored.testFile", "")),
      },
      image: null,
      shield: null,
      weather: null,
      here: null,
      news: null,
      resume: null,
      sponsors: null,
    };
    out.sponsors = await this.sponsors();
    if (s.background === "daily") {
      out.image = this.image;
    }
    if (s.shield) {
      out.shield = await this.shield(s.shieldPeriod);
    }
    const plan = this.weatherPlan(s, false);
    if (plan.show) {
      const locale = Services.locale.appLocaleAsBCP47;
      if (!s.city && locale.startsWith("ar") && !this.cities) {
        // Nour names the place in English; Sadim's own city list has its Arabic name.
        this.cities = await (await fetch(CITIES_URL)).json();
      }
      out.weather = plan.data.weather;
      out.here = { name: placeName(s.city || null, plan.data, locale, this.cities ?? []), picked: !!s.city };
    }
    if (s.news) {
      out.news = this.news;
    }
    if (s.resume) {
      out.resume = await this.resume();
    }
    return out;
  }

  async reply(target, { visible = false, browser = null } = {}) {
    // Due work runs in the background; the page gets what is ready now and the rest when it arrives.
    // Neither half is awaited by the page, so neither may reject unhandled (S-A1).
    this.refresh({ visible, browser })
      .then(changed => changed && this.broadcast())
      .catch(e => console.error("Sadim home: refresh", e));
    try {
      this.store.dispatch(ac.OnlyToOneContent({ type: STATE, data: await this.state(browser) }, target));
    } catch (e) {
      console.error("Sadim home: state", e);
    }
  }

  async broadcast() {
    try {
      this.store.dispatch(ac.BroadcastToContent({ type: STATE, data: await this.state() }));
    } catch (e) {
      console.error("Sadim home: state", e);
    }
  }

  // The picture of the day.

  storedImage() {
    try {
      const raw = Services.prefs.getStringPref(IMAGE_PREF, "");
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  /** The picture of the day at the width of the screen the new tab is on (`browser`), once a day. */
  async refreshImage(browser) {
    const today = new Date().toISOString().slice(0, 10);
    const checked = Services.prefs.getStringPref(CHECKED_PREF, "");
    if (checked === today || this.imageInFlight || Date.now() < (this.imageRetryAt ?? 0)) {
      return false;
    }
    this.imageInFlight = true;
    // Whether Commons answered: a picture, or none that fits. A throw is not an answer, so the day stays open.
    let answered = false;
    try {
      for (const date of potdDates(Date.now())) {
        if (this.image?.date === date) {
          answered = true;
          return false;
        }
        const response = await this.fetch(potdQueryURL(date, potdWidth(screenPixels(browser))));
        answered = true;
        const { image } = parsePotd(await response.json());
        if (image) {
          await this.saveImage({ ...image, date });
          return true;
        }
      }
    } catch (e) {
      answered = false;
      this.imageRetryAt = Date.now() + IMAGE_RETRY_MS;
      console.error("Sadim home: picture of the day", e);
    } finally {
      this.imageInFlight = false;
      // Marked only once Commons has answered: the day is done, and a failure can still be tried again.
      if (answered) {
        Services.prefs.setStringPref(CHECKED_PREF, today);
      }
    }
    return false;
  }

  /** Keep the picture in the profile and serve it as moz-newtab-wallpaper://, so a new tab loads nothing remote. */
  async saveImage(image) {
    const response = await this.fetch(image.imageURL);
    const type = response.headers.get("content-type") ?? "";
    if (!/^image\/(jpeg|png|webp)$/.test(type)) {
      throw new Error(`unexpected ${type}`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const dir = PathUtils.join(PathUtils.profileDir, "wallpaper");
    await IOUtils.makeDirectory(dir, { ignoreExisting: true });
    const name = WALLPAPER_PREFIX + image.date.replaceAll("-", "");
    const path = PathUtils.join(dir, name);
    await IOUtils.write(path, bytes, { tmpPath: `${path}.tmp` });
    for (const old of await IOUtils.getChildren(dir)) {
      if (PathUtils.filename(old).startsWith(WALLPAPER_PREFIX) && old !== path) {
        await IOUtils.remove(old, { ignoreAbsent: true });
      }
    }
    this.image = { ...image, url: `moz-newtab-wallpaper://${name}` };
    delete this.image.imageURL;
    Services.prefs.setStringPref(IMAGE_PREF, JSON.stringify(this.image));
  }

  // Weather and place, from Nour in one request.

  async refreshWeather(s) {
    const plan = this.weatherPlan(s, true);
    if (!plan.fetch || this.weatherInFlight) {
      return false;
    }
    this.weatherInFlight = true;
    let data = null;
    try {
      const fixture = TEST_CHANNEL ? Services.prefs.getStringPref(HERE_FIXTURE_PREF, "") : "";
      const json = fixture ? await IOUtils.readJSON(fixture) : await (await this.fetch(plan.fetch)).json();
      data = parseHere(json);
    } catch (e) {
      console.error("Sadim home: weather from Nour", e);
    } finally {
      this.weatherInFlight = false;
    }
    // A failure is kept too, so a broken answer is not asked for again on every new tab; the widget stays hidden.
    Services.prefs.setStringPref(HERE_CACHE_PREF, JSON.stringify({ key: plan.key, fetchedAt: Date.now(), data }));
    return true;
  }

  // News from Nour: today's stories in the interface language, nothing when Nour has none.

  async refreshNews() {
    const endpoint = Services.prefs.getStringPref(NEWS_PREF, "");
    const now = Date.now();
    if (!endpoint.startsWith("https://") || now - this.newsFetchedAt < NEWS_MIN_INTERVAL || this.newsInFlight) {
      return false;
    }
    this.newsInFlight = true;
    try {
      // Built and read by SadimHomeRules (newsQueryURL, parseNews), where a test can see both without a browser.
      const url = newsQueryURL(endpoint, Services.locale.appLocaleAsBCP47);
      this.news = parseNews(await (await this.fetch(url)).json());
      this.newsFetchedAt = now;
      return true;
    } catch (e) {
      console.error("Sadim home: news", e);
      return false;
    } finally {
      this.newsInFlight = false;
    }
  }

  // SShield's count for this week or all time, kept on the device by SShield (SadimShieldCount.sys.mjs); null when it
  // blocked nothing in that period.
  async shield(period) {
    try {
      return await lazy.SadimShield.count(period);
    } catch (e) {
      console.error("Sadim home: SShield count", e);
      return null;
    }
  }

  // Where you left off: Read later, the tabs closed in normal windows and the week's history, on the device.

  async resume() {
    const later = [];
    const closed = [];
    try {
      const guid = Services.prefs.getStringPref(READ_LATER_PREF, "");
      const tree = guid && (await lazy.PlacesUtils.promiseBookmarksTree(guid).catch(() => null));
      for (const child of tree?.children ?? []) {
        const url = lazy.originalURL(child.uri);
        if (url) {
          // Places keeps dateAdded in microseconds.
          later.push({ url, title: child.title, at: Math.floor(child.dateAdded / 1000), bookmark: child.uri });
        }
      }
    } catch (e) {
      console.error("Sadim home: Read later", e);
    }
    try {
      for (const tab of lazy.SessionStore.getClosedTabData({ private: false, closedTabsFromAllWindows: true })) {
        const entry = tab.state?.entries?.[(tab.state.index || tab.state.entries.length) - 1];
        if (entry?.url) {
          closed.push({ url: entry.url, title: tab.title || entry.title, at: tab.closedAt, closedId: tab.closedId });
        }
      }
    } catch (e) {
      console.error("Sadim home: closed tabs", e);
    }
    const visited = await this.recentlyVisited(RESUME_MAX + later.length + closed.length).catch(e => {
      console.error("Sadim home: history", e);
      return [];
    });
    const items = resumeItems({ later, closed, visited });
    this.resumeSources = new Map(items.map(item => [item.id, item.source]));
    const icons = await Promise.all(items.map(item => this.pageIcon(item.source.url)));
    return items.map(({ source, ...item }, i) => ({ ...item, icon: icons[i] }));
  }

  /**
   * A page's icon as Places keeps it, a data: address of at most RESUME_ICON_BYTES, or null. Read on the device from
   * the icons Firefox saved when the page loaded; nothing is fetched.
   */
  async pageIcon(url) {
    try {
      const icon = await lazy.PlacesUtils.favicons.getFaviconForPage(Services.io.newURI(url), RESUME_ICON_SIZE);
      const data = icon?.dataURI?.spec;
      return data && data.length <= RESUME_ICON_BYTES ? data : null;
    } catch {
      return null;
    }
  }

  /**
   * The pages last visited in the past RESUME_VISITED_DAYS days that no window has open, newest first. Places keeps no
   * visit from a private window, and resumeItems keeps only http and https pages.
   */
  async recentlyVisited(limit) {
    const open = new Set();
    for (const win of Services.wm.getEnumerator("navigator:browser")) {
      for (const browser of win.gBrowser?.browsers ?? []) {
        open.add(browser.currentURI?.spec);
      }
    }
    const db = await lazy.PlacesUtils.promiseDBConnection();
    const rows = await db.executeCached(
      `SELECT url, title, last_visit_date FROM moz_places
       WHERE hidden = 0 AND last_visit_date > :since AND (url BETWEEN 'http:' AND 'http;' OR url BETWEEN 'https:' AND 'https;')
       ORDER BY last_visit_date DESC LIMIT :limit`,
      { since: (Date.now() - RESUME_VISITED_DAYS * 86400000) * 1000, limit: limit + open.size }
    );
    return rows
      .map(row => ({
        url: row.getResultByName("url"),
        title: row.getResultByName("title"),
        // Places keeps visit times in microseconds.
        at: Math.floor(row.getResultByName("last_visit_date") / 1000),
      }))
      .filter(item => !open.has(item.url));
  }

  /**
   * Opens a listed item in the window the new tab is in: a closed tab back where it was, a saved page in reader view,
   * a visited page in this tab.
   */
  openResume(id, target) {
    const win = target?.window;
    const source = typeof id === "string" && this.resumeSources.get(id);
    if (!source || !win || this.isPrivate(target.browser)) {
      return;
    }
    if (source.bookmark) {
      win.openTrustedLinkIn(source.bookmark, "current");
    } else if (Number.isInteger(source.closedId)) {
      lazy.SessionStore.undoCloseById(source.closedId, false, win);
    } else if (source.kind === "visited") {
      win.openTrustedLinkIn(source.url, "current");
    }
  }

  // City search, on the device.

  async searchCities(query) {
    if (!this.cities) {
      this.cities = await (await fetch(CITIES_URL)).json();
    }
    return searchCities(this.cities, String(query ?? "").slice(0, 60));
  }

  /**
   * The one place the feed reaches the network. Redirects are followed only
   * while they stay on https, the answer has FETCH_TIMEOUT_MS to arrive and
   * FETCH_MAX_BYTES to be; anything else throws, and the caller's catch hides
   * that block and logs one line.
   *
   * @param {string} url
   * @returns {Promise<Response>} The answer, already read, so its size is known.
   */
  async fetch(url) {
    // The deadline comes from deadline() in SadimHomeRules.mjs: AbortSignal.timeout() needs a window to own its timer
    // and this module runs in the parent process, which has none, so it threw before the request was made and every
    // fetch here failed (the picture of the day, the weather, the headlines).
    const { signal, clear } = deadline(FETCH_TIMEOUT_MS, { schedule: lazy.setTimeout, cancel: lazy.clearTimeout });
    try {
      return await this.fetchWithin(url, signal);
    } finally {
      clear();
    }
  }

  async fetchWithin(url, signal) {
    const response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      redirect: "follow",
      signal,
      headers: { "User-Agent": this.userAgent, "Api-User-Agent": this.userAgent },
    });
    if (!response.ok) {
      throw new Error(`${response.status} from ${new URL(url).host}`);
    }
    const landed = new URL(response.url || url);
    if (landed.protocol !== "https:") {
      throw new Error(`${landed.protocol} from ${landed.host}`);
    }
    const tooBig = new Error(`over ${FETCH_MAX_BYTES} bytes from ${landed.host}`);
    if (Number(response.headers.get("content-length")) > FETCH_MAX_BYTES) {
      throw tooBig;
    }
    // Content-Length is a claim and is often absent: count the bytes as they come.
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > FETCH_MAX_BYTES) {
        reader.cancel().catch(() => {});
        throw tooBig;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.byteLength;
    }
    return new Response(bytes, {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") ?? "" },
    });
  }

  async onAction(action) {
    if (action.type === at.INIT) {
      this.init();
      return;
    }
    if (action.type === at.UNINIT) {
      this.uninit();
      return;
    }
    if (action.type !== ACTION) {
      return;
    }
    const { kind } = action.data ?? {};
    const target = action.meta?.fromTarget;
    switch (kind) {
      case "hello":
        if (target) {
          await this.reply(target, { visible: action.data.visible === true, browser: action._target?.browser });
        }
        break;
      case "set": {
        const { name, value } = action.data;
        if (this.canWrite(name, value, action._target)) {
          writeSetting(name, value);
        }
        break;
      }
      case "firefox": {
        // Firefox's own shortcut switches, written the way its customise panel writes them.
        const { name, value } = action.data;
        if (isValidFirefoxSetting(name, value)) {
          this.store.dispatch(ac.SetPref(name, value));
          await this.broadcast();
        }
        break;
      }
      case "language": {
        // The interface language, written where the first run writes it (settings/firstrun.json, patches/0024) and
        // read at the next start: only the two languages Sadim ships strings for, so a page cannot set a language the
        // build has no strings for.
        const value = String(action.data.value ?? "");
        if (LANGUAGES.includes(value)) {
          Services.prefs.setStringPref(LANGUAGE_PREF, value);
          await this.broadcast();
        }
        break;
      }
      case "layout": {
        const preset = LAYOUTS[action.data.layout];
        if (preset) {
          for (const [name, value] of Object.entries(preset)) {
            if (this.canWrite(name, value, action._target)) {
              writeSetting(name, value);
            }
          }
        }
        break;
      }
      case "news-retry":
        // The card's retry (owner, 2026-12-21): ask again now instead of waiting out the 30-minute window, and send
        // what comes back so the card fills where it stands. The request is still newsQueryURL's, in SadimHomeRules.
        this.newsFetchedAt = 0;
        await this.refresh();
        await this.broadcast();
        break;
      case "cities":
        if (target) {
          const results = await this.searchCities(action.data.query);
          this.store.dispatch(
            ac.OnlyToOneContent({ type: STATE, data: { cities: results, query: action.data.query } }, target)
          );
        }
        break;
      case "shield":
        // The pane's id, as patches/0185 registers it and as SShield's own panel and address bar open it: a bare id,
        // not a "privacy-" path. A name Firefox does not know leaves the reader on Settings' first page.
        action._target?.window?.openPreferences("sadimShield");
        break;
      case "resume":
        this.openResume(action.data.id, action._target);
        break;
      case "search": {
        // The new tab's search box (owner, 2026-12-20): the default engine's own submission URL, opened in this tab.
        // The engine is Nour unless the user chose another in Settings, Search, and the query is the page's, cleaned
        // here rather than trusted: one line, at most 200 characters.
        const query = searchQuery(action.data.query);
        const win = action._target?.window;
        if (!query || !win) {
          break;
        }
        const engine = await Services.search.getDefault();
        const { uri } = engine.getSubmission(query, null);
        win.openTrustedLinkIn(uri.spec, "current");
        break;
      }
    }
  }
}
