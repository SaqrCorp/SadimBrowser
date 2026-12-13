/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's home page blocks, in the parent process: the picture of the day, the weather, the tracker count, the
 * news list and the city search. Registered as the activity-stream feed "sadimhome" (patches/0120); the page
 * (SadimHome.mjs) talks to it with SADIM_HOME actions and gets SADIM_HOME_STATE back.
 *
 * Network rules (SadimBrowser-internal/docs/research/home-page.md, section 7): nothing is fetched for a block that is off; every request
 * is anonymous (no cookies sent or kept, no referrer) and names Sadim in its User-Agent, as Wikimedia's terms ask;
 * the picture is fetched at most once a day and kept in the profile, so opening a new tab sends nothing. The weather
 * is one request to Nour's GET /api/v1/here, only while a new tab is visible, cached 30 minutes in the profile, and
 * never in a private or Tor window (weatherPlan in SadimHomeRules.mjs). No geolocation, no other weather service.
 *
 * The search engine button at the start of the search box gets the visible engines, their icons (read on the device,
 * never from the network: engineIconPlan) and the default; the page's pick becomes the default only when it names
 * one of those engines, and every page hears of a change to the engines from the search service.
 */

import {
  actionCreators as ac,
  actionTypes as at,
} from "resource://newtab/common/Actions.mjs";
import {
  LAYOUTS,
  SETTINGS,
  engineById,
  engineIconPlan,
  isCity,
  isEngineIcon,
  isValidFirefoxSetting,
  isValidSetting,
  parseHere,
  parsePotd,
  placeName,
  potdDates,
  potdWidth,
  potdQueryURL,
  searchCities,
  weatherPlan,
} from "resource://newtab/data/sadim/SadimHomeRules.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});
ChromeUtils.defineLazyGetter(lazy, "TrackingDBService", () =>
  Cc["@mozilla.org/tracking-db-service;1"].getService(Ci.nsITrackingDBService)
);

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
const HERE_FIXTURE_PREF = "sadim.home.here.testFile";
// The Tor window's own profile sets this (components/tor/profile/tor-window-prefs.js).
const TOR_PREF = "sadim.tor.window.instance";
const OBSERVED = [...new Set(Object.values(SETTINGS).map(rule => rule.pref))];
const DAY = 86400000;
const NEWS_MIN_INTERVAL = 30 * 60000;
// After the browser starts, wait before the first daily fetch, so it never competes with the first window.
const STARTUP_DELAY = 15000;
const WALLPAPER_PREFIX = "sadim-daily-";
// The search service's changes that alter the engine menu: the default, an engine added, removed or hidden in
// Settings (engine-changed), or a new icon.
const ENGINE_TOPIC = "browser-search-engine-modified";
const ENGINE_CHANGES = ["engine-default", "engine-added", "engine-removed", "engine-changed", "engine-icon-changed"];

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
    // Engine icons as data: URLs, by the URL the search service gave
    this.icons = new Map();
    this.onPrefChange = this.onPrefChange.bind(this);
    this.onEngineChange = this.onEngineChange.bind(this);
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
    Services.obs.addObserver(this.onEngineChange, ENGINE_TOPIC);
    this.image = this.storedImage();
    this.timer = lazy.setTimeout(() => this.refresh(), STARTUP_DELAY);
  }

  uninit() {
    for (const pref of OBSERVED) {
      Services.prefs.removeObserver(pref, this.onPrefChange);
    }
    Services.obs.removeObserver(this.onEngineChange, ENGINE_TOPIC);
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
      await this.refresh();
      this.broadcast();
    });
  }

  onEngineChange(subject, topic, data) {
    if (!ENGINE_CHANGES.includes(data)) {
      return;
    }
    if (data === "engine-icon-changed") {
      this.icons.clear();
    }
    // Adding or removing engines sends several notices together; send one state after them.
    if (this.enginesPending) {
      return;
    }
    this.enginesPending = true;
    Services.tm.dispatchToMainThread(() => {
      this.enginesPending = false;
      this.broadcast();
    });
  }

  /** The visible engines with their icons, and the default's id; none when the search service cannot answer. */
  async engines() {
    try {
      const [visible, current] = await Promise.all([lazy.SearchService.getVisibleEngines(), lazy.SearchService.getDefault()]);
      const engines = await Promise.all(
        visible.map(async engine => ({ id: engine.id, name: engine.name, icon: await this.engineIcon(engine) }))
      );
      return { engines, defaultId: engineById(engines, current?.id)?.id ?? null };
    } catch (e) {
      console.error("Sadim home: search engines", e);
      return { engines: [], defaultId: null };
    }
  }

  /** An engine's icon as a URL the new tab's CSP lets it load (engineIconPlan), or null for the search icon. */
  async engineIcon(engine) {
    let url;
    try {
      url = await engine.getIconURL(32);
    } catch (e) {
      return null;
    }
    const plan = engineIconPlan(url);
    if (plan !== "read") {
      return plan === "use" ? url : null;
    }
    if (!this.icons.has(url)) {
      this.icons.set(url, this.readIcon(url));
    }
    return this.icons.get(url);
  }

  /** Reads an icon on the device (a blob: of the parent, an add-on's file) into a data: URL. Never the network. */
  async readIcon(url) {
    try {
      const response = await fetch(url);
      const type = response.headers.get("content-type") ?? "";
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!isEngineIcon(type, bytes.length)) {
        return null;
      }
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      return `data:${type.split(";")[0].trim()};base64,${btoa(binary)}`;
    } catch (e) {
      return null;
    }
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
   * Fetch what the blocks that are on need and is due; true when something new arrived. Never throws. The weather is
   * asked for only when a visible new tab says hello (`visible`), never at startup or from a hidden preloaded tab.
   */
  async refresh({ visible = false, browser = null } = {}) {
    const s = this.settings();
    if (this.isPrivate(browser)) {
      return false;
    }
    const changed = await Promise.all([
      s.background === "daily" ? this.refreshImage(browser) : false,
      s.weather && visible ? this.refreshWeather(s) : false,
      s.news ? this.refreshNews() : false,
    ]);
    return changed.some(Boolean);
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

  async state(browser = null) {
    const s = this.settings();
    if (this.isPrivate(browser)) {
      // The clock only: every other block is off and nothing from the network is shown.
      const clockOnly = Object.fromEntries(Object.keys(SETTINGS).map(name => [name, readSetting(name)]));
      Object.assign(clockOnly, { background: "plain", stats: false, weather: false, news: false, prayer: false, ramadan: false });
      return {
        settings: clockOnly,
        private: true,
        firefox: { mark: false, topsites: false, rows: 1, sponsored: false, sponsoredAvailable: false },
        image: null,
        stats: null,
        weather: null,
        here: null,
        news: null,
        engines: [],
        defaultId: null,
      };
    }
    const as = name => `browser.newtabpage.activity-stream.${name}`;
    const out = {
      settings: s,
      firefox: {
        mark: !Services.prefs.getBoolPref(as("hideLogo"), true),
        topsites: Services.prefs.getBoolPref(as("feeds.topsites"), true),
        rows: Services.prefs.getIntPref(as("topSitesRows"), 1),
        sponsored: Services.prefs.getBoolPref(as("showSponsoredTopSites"), false),
        // The sponsored switch shows only when there is a list to show from (PR 24's rule in Settings too).
        sponsoredAvailable:
          !!Services.prefs.getStringPref("browser.sadim.sponsored.listURL", "") ||
          !!Services.prefs.getStringPref("browser.sadim.sponsored.testFile", ""),
      },
      image: null,
      stats: null,
      weather: null,
      here: null,
      news: null,
      ...(await this.engines()),
    };
    if (s.background === "daily") {
      out.image = this.image;
    }
    if (s.stats) {
      out.stats = await this.stats();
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
    return out;
  }

  async reply(target, { visible = false, browser = null } = {}) {
    // Due work runs in the background; the page gets what is ready now and the rest when it arrives.
    this.refresh({ visible, browser }).then(changed => changed && this.broadcast());
    this.store.dispatch(ac.OnlyToOneContent({ type: STATE, data: await this.state(browser) }, target));
  }

  async broadcast() {
    this.store.dispatch(ac.BroadcastToContent({ type: STATE, data: await this.state() }));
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
    if (checked === today || this.imageInFlight) {
      return false;
    }
    this.imageInFlight = true;
    try {
      // Mark the day as checked first: whatever happens, Commons is asked at most once a day.
      Services.prefs.setStringPref(CHECKED_PREF, today);
      for (const date of potdDates(Date.now())) {
        if (this.image?.date === date) {
          return false;
        }
        const response = await this.fetch(potdQueryURL(date, potdWidth(screenPixels(browser))));
        const { image } = parsePotd(await response.json());
        if (image) {
          await this.saveImage({ ...image, date });
          return true;
        }
      }
    } catch (e) {
      console.error("Sadim home: picture of the day", e);
    } finally {
      this.imageInFlight = false;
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
      const fixture = Services.prefs.getStringPref(HERE_FIXTURE_PREF, "");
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
      const lang = Services.locale.appLocaleAsBCP47.startsWith("ar") ? "ar" : "en";
      const url = new URL(endpoint);
      url.searchParams.set("q", lang === "ar" ? "أخبار" : "news");
      url.searchParams.set("type", "news");
      url.searchParams.set("recent", "day");
      url.searchParams.set("lang", lang);
      url.searchParams.set("limit", "6");
      const json = await (await this.fetch(url.href)).json();
      this.news = (json?.results ?? [])
        .filter(r => r?.collection === "news" && /^https:\/\//.test(r.url) && r.title)
        .map(r => ({ title: String(r.title).slice(0, 200), url: r.url, site: String(r.site ?? ""), date: r.date }));
      this.newsFetchedAt = now;
      return true;
    } catch (e) {
      console.error("Sadim home: news", e);
      return false;
    } finally {
      this.newsInFlight = false;
    }
  }

  // Trackers blocked in the last seven days, from the log about:protections reads.

  async stats() {
    try {
      const to = Date.now();
      const rows = await lazy.TrackingDBService.getEventsByDateRange(to - 7 * DAY, to);
      let blocked = 0;
      for (const row of rows) {
        blocked += row.getResultByName("count");
      }
      return { blocked };
    } catch (e) {
      console.error("Sadim home: tracker count", e);
      return null;
    }
  }

  // City search, on the device.

  async searchCities(query) {
    if (!this.cities) {
      this.cities = await (await fetch(CITIES_URL)).json();
    }
    return searchCities(this.cities, String(query ?? "").slice(0, 60));
  }

  fetch(url) {
    return fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      headers: { "User-Agent": this.userAgent, "Api-User-Agent": this.userAgent },
    }).then(response => {
      if (!response.ok) {
        throw new Error(`${response.status} from ${new URL(url).host}`);
      }
      return response;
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
        if (isValidSetting(name, value) && !this.isPrivate(action._target?.browser)) {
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
      case "layout": {
        const preset = LAYOUTS[action.data.layout];
        if (preset) {
          for (const [name, value] of Object.entries(preset)) {
            writeSetting(name, value);
          }
        }
        break;
      }
      case "cities":
        if (target) {
          const results = await this.searchCities(action.data.query);
          this.store.dispatch(
            ac.OnlyToOneContent({ type: STATE, data: { cities: results, query: action.data.query } }, target)
          );
        }
        break;
      case "protections":
        action._target?.window?.openTrustedLinkIn("about:protections", "tab");
        break;
      case "engine": {
        // Only an engine the search service lists as visible, by its id; the default changes as in Settings, Search.
        if (this.isPrivate(action._target?.browser)) {
          break;
        }
        const engine = engineById(await lazy.SearchService.getVisibleEngines(), action.data.id);
        if (engine) {
          await lazy.SearchService.setDefault(engine, lazy.SearchService.CHANGE_REASON.USER);
        } else {
          // The page showed its pick at once; put the real default back.
          await this.broadcast();
        }
        break;
      }
      case "searchSettings":
        // Settings, Search (about:preferences#search), in the tab already open on Settings if there is one.
        action._target?.window?.openPreferences("paneSearch");
        break;
    }
  }
}
