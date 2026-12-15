/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's home page blocks, in the parent process: the picture of the day, the weather, the protection blocks, the
 * news list and the city search. Registered as the activity-stream feed "sadimhome" (patches/0120); the page
 * (SadimHome.mjs) talks to it with SADIM_HOME actions and gets SADIM_HOME_STATE back.
 *
 * Network rules (internal home-page notes, section 7): nothing is fetched for a block that is off; every request
 * is anonymous (no cookies sent or kept, no referrer) and names Sadim in its User-Agent, as Wikimedia's terms ask;
 * the picture is fetched at most once a day and kept in the profile, so opening a new tab sends nothing. The weather
 * is one request to Nour's GET /api/v1/here, only while a new tab is visible, cached 30 minutes in the profile, and
 * never in a private or Tor window (weatherPlan in SadimHomeRules.mjs). No geolocation, no other weather service.
 * With News on, Markets come from Nour's GET /api/v1/markets beside it (NSEconomy, SaqrCorp/NourSearch #101): the
 * interface language and, only with the Regional markets switch on, regional=1; at most every 30 minutes.
 *
 * The protection blocks (SadimHomeProtection.mjs) read SShield's state and its per-site exceptions, Firefox's own
 * protection log (TrackingDBService, as about:protections does) and a small ledger this feed keeps in the profile
 * (sadim-home-protection.json): SShield's decisions counted by local day for seven days, and by site for today only.
 * Nothing in it leaves the device; private windows and the Tor window are never counted, and clearing history
 * clears today's sites.
 *
 * The search engine button at the start of the search box gets the visible engines, their icons (read on the device,
 * never from the network: engineIconPlan) and the default; the page's pick becomes the default only when it names
 * one of those engines, and every page hears of a change to the engines from the search service.
 */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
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
import {
  dayKey,
  emptyLedger,
  ledgerAdd,
  protectionView,
  readLedger,
  readNote,
  siteOf,
} from "resource://newtab/data/sadim/SadimHomeProtection.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SadimShield: "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs",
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
// Test hooks that replace a network answer with a local file work only on the test update channel (pull request and
// hand builds); dev, beta and release ignore them.
const TEST_CHANNEL = AppConstants.MOZ_UPDATE_CHANNEL == "test";
// The Tor window's own profile sets this (components/tor/profile/tor-window-prefs.js).
const TOR_PREF = "sadim.tor.window.instance";
// SShield: its on and off switch, its per-site permission (components/sadimshield/SadimShield.sys.mjs SITE_PERMISSION)
// and the notifications it sends when it acts on a request and when an update check ends.
const SHIELD_ENABLED_PREF = "sadim.shield.enabled";
const SHIELD_PERMISSION = "sadim-shield";
const SHIELD_ACTED = "sadim-shield-acted";
const SHIELD_CHECKED = "sadim-shield-checked";
const SHIELD_INSTALLED = "sadim-shield-installed";
const PURGE_TOPIC = "browser:purge-session-history";
const LEDGER_FILE = "sadim-home-protection.json";
const LEDGER_SAVE_MS = 3000;
// Decisions that arrive before the ledger is read from the profile wait here, up to this many.
const LEDGER_QUEUE_MAX = 5000;
const OBSERVED = [...new Set(Object.values(SETTINGS).map(rule => rule.pref))];
const DAY = 86400000;
const NEWS_MIN_INTERVAL = 30 * 60000;
// Markets rows the page shows, at most; Nour's /api/v1/markets is on the news endpoint's host.
const MARKETS_MAX = 6;
const MARKETS_PATH = "/api/v1/markets";
// Bidi controls a source's name could carry; the page isolates every name in its own <bdi>.
const BIDI_CONTROLS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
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
    if (rule.type === "name") {
      return isValidSetting(name, raw) ? raw : "";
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

/** Nour's markets answer, as rows the page can draw: names and figures checked, at most MARKETS_MAX. */
function parseMarkets(json) {
  const text = (value, max) => (typeof value === "string" ? value.replace(BIDI_CONTROLS, "").trim().slice(0, max) : "");
  const finite = value => (Number.isFinite(value) ? value : null);
  const rows = (Array.isArray(json?.rows) ? json.rows : [])
    .filter(r => r && text(r.short, 40) && Number.isFinite(r.value) && /^\d{4}-\d{2}-\d{2}$/.test(r.as_of))
    .slice(0, MARKETS_MAX)
    .map(r => ({
      short: text(r.short, 40),
      name: text(r.name, 80),
      value: r.value,
      change: finite(r.change),
      changePct: finite(r.change_pct),
      direction: ["up", "down", "flat"].includes(r.direction) ? r.direction : null,
      percent: r.unit === "%",
      decimals: Number.isInteger(r.decimals) && r.decimals >= 0 && r.decimals <= 6 ? r.decimals : 2,
      asOf: r.as_of,
      source: text(r.source?.name, 60),
    }));
  return rows.length ? rows : null;
}

export class SadimHomeFeed {
  constructor() {
    this.image = null;
    this.news = null;
    this.newsFetchedAt = 0;
    // Markets from Nour, and the language and regional switch they were asked for
    this.markets = null;
    this.marketsFetchedAt = 0;
    this.marketsKey = "";
    this.cities = null;
    this.timer = null;
    // Engine icons as data: URLs, by the URL the search service gave
    this.icons = new Map();
    this.onPrefChange = this.onPrefChange.bind(this);
    this.onEngineChange = this.onEngineChange.bind(this);
    this.onShield = this.onShield.bind(this);
    // The protection ledger, read from the profile at init; decisions wait in the queue until then
    this.ledger = null;
    this.queue = [];
    this.saveTimer = null;
    // The principal of each site where SShield is off, by its name, from the last state: "resume" accepts only these
    this.exceptionPrincipals = new Map();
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
    Services.prefs.addObserver(SHIELD_ENABLED_PREF, this.onPrefChange);
    for (const topic of [SHIELD_ACTED, SHIELD_CHECKED, SHIELD_INSTALLED, PURGE_TOPIC, "perm-changed"]) {
      Services.obs.addObserver(this.onShield, topic);
    }
    this.loadLedger();
    this.image = this.storedImage();
    this.timer = lazy.setTimeout(() => this.refresh(), STARTUP_DELAY);
  }

  uninit() {
    for (const pref of OBSERVED) {
      Services.prefs.removeObserver(pref, this.onPrefChange);
    }
    Services.obs.removeObserver(this.onEngineChange, ENGINE_TOPIC);
    Services.prefs.removeObserver(SHIELD_ENABLED_PREF, this.onPrefChange);
    for (const topic of [SHIELD_ACTED, SHIELD_CHECKED, SHIELD_INSTALLED, PURGE_TOPIC, "perm-changed"]) {
      Services.obs.removeObserver(this.onShield, topic);
    }
    lazy.clearTimeout(this.timer);
    if (this.saveTimer) {
      lazy.clearTimeout(this.saveTimer);
      this.saveLedger();
    }
  }

  // The protection ledger (SadimHomeProtection.mjs), in the profile.

  get ledgerPath() {
    return PathUtils.join(PathUtils.profileDir, LEDGER_FILE);
  }

  async loadLedger() {
    const today = dayKey(Date.now());
    let saved = null;
    try {
      saved = await IOUtils.readJSON(this.ledgerPath);
    } catch (e) {
      // No file yet, or a broken one: a fresh start
    }
    this.ledger = readLedger(saved, today);
    for (const entry of this.queue.splice(0)) {
      ledgerAdd(this.ledger, entry);
    }
  }

  saveLedgerSoon() {
    if (!this.saveTimer) {
      this.saveTimer = lazy.setTimeout(() => {
        this.saveTimer = null;
        this.saveLedger();
      }, LEDGER_SAVE_MS);
    }
  }

  saveLedger() {
    if (this.ledger) {
      IOUtils.writeJSON(this.ledgerPath, this.ledger, { tmpPath: `${this.ledgerPath}.tmp` }).catch(e =>
        console.error("Sadim home: protection ledger", e)
      );
    }
  }

  /** SShield acted on a request, finished an update check, a site's switch changed, or history was cleared. */
  onShield(subject, topic, data) {
    switch (topic) {
      case SHIELD_ACTED:
        this.count(subject, data);
        break;
      case PURGE_TOPIC:
        // Today's sites are a little history: clearing history clears them. The day counts stay.
        if (this.ledger) {
          this.ledger.sites.list = {};
          this.saveLedger();
        }
        break;
      case "perm-changed":
        try {
          if (subject.QueryInterface(Ci.nsIPermission).type === SHIELD_PERMISSION) {
            this.onPrefChange();
          }
        } catch (e) {
          // "cleared" comes with no permission
          this.onPrefChange();
        }
        break;
      case SHIELD_CHECKED:
      case SHIELD_INSTALLED:
        this.onPrefChange();
        break;
    }
  }

  /** One SShield decision into the ledger, under the site of its tab; never for a private or Tor window. */
  count(subject, data) {
    if (Services.prefs.getBoolPref(TOR_PREF, false) || lazy.PrivateBrowsingUtils.permanentPrivateBrowsing) {
      return;
    }
    const note = readNote(data);
    let channel;
    try {
      channel = subject.QueryInterface(Ci.nsIChannel);
    } catch (e) {
      return;
    }
    if (!note || channel.loadInfo.originAttributes?.privateBrowsingId > 0) {
      return;
    }
    let host = null;
    try {
      // A stopped page load names its own site; anything else, the page in the tab it was for
      host =
        channel.loadInfo.externalContentPolicyType == Ci.nsIContentPolicy.TYPE_DOCUMENT
          ? channel.URI.host
          : channel.loadInfo.browsingContext?.top?.currentWindowGlobal?.documentURI?.host;
    } catch (e) {
      // An address with no host (data:, about:)
    }
    const entry = { today: dayKey(Date.now()), note, site: host };
    if (this.ledger) {
      ledgerAdd(this.ledger, entry);
      this.saveLedgerSoon();
    } else if (this.queue.length < LEDGER_QUEUE_MAX) {
      this.queue.push(entry);
    }
  }

  /** Sites where SShield is off, outside private windows, with the end of a pause or 0; remembers their principals. */
  shieldExceptions() {
    const now = Date.now();
    const out = [];
    this.exceptionPrincipals = new Map();
    for (const perm of Services.perms.getAllByTypes([SHIELD_PERMISSION])) {
      try {
        const timed = perm.expireType == Ci.nsIPermissionManager.EXPIRE_TIME;
        if (perm.capability != Ci.nsIPermissionManager.DENY_ACTION || perm.principal.privateBrowsingId > 0) {
          continue;
        }
        if (timed && perm.expireTime <= now) {
          continue;
        }
        const site = siteOf(perm.principal.host);
        if (site) {
          out.push({ site, until: timed ? perm.expireTime : 0 });
          this.exceptionPrincipals.set(site, perm.principal);
        }
      } catch (e) {
        // A principal with no host
      }
    }
    return out;
  }

  /** Everything the two protection blocks draw. Each source that fails is left out; the rest still shows. */
  async protection() {
    const now = Date.now();
    const today = dayKey(now);
    const [status, trackingRows] = await Promise.all([
      lazy.SadimShield.status().catch(() => null),
      lazy.TrackingDBService.getEventsByDateRange(now - 7 * DAY, now)
        .then(rows => rows.map(row => ({ type: row.getResultByName("type"), count: row.getResultByName("count") })))
        .catch(() => []),
    ]);
    return protectionView({
      ledger: this.ledger ?? emptyLedger(today),
      today,
      status,
      trackingRows,
      exceptions: this.shieldExceptions(),
    });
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
      s.news ? this.refreshMarkets(s) : false,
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
      Object.assign(clockOnly, { background: "plain", stats: false, weather: false, news: false, prayer: false, ramadan: false, name: "" });
      return {
        settings: clockOnly,
        private: true,
        firefox: { mark: false, topsites: false, rows: 1, sponsored: false, sponsoredAvailable: false },
        image: null,
        protection: null,
        weather: null,
        here: null,
        news: null,
        engines: [],
        defaultId: null,
        markets: null,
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
          (TEST_CHANNEL && !!Services.prefs.getStringPref("browser.sadim.sponsored.testFile", "")),
      },
      image: null,
      protection: null,
      weather: null,
      here: null,
      news: null,
      markets: null,
      ...(await this.engines()),
    };
    if (s.background === "daily") {
      out.image = this.image;
    }
    if (s.stats) {
      out.protection = await this.protection().catch(e => {
        console.error("Sadim home: protection", e);
        return null;
      });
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
      out.markets = this.markets;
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
    if (!endpoint.startsWith("https://")) {
      this.news ??= [];
      return false;
    }
    if (now - this.newsFetchedAt < NEWS_MIN_INTERVAL || this.newsInFlight) {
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
      // A failure waits as long as a success, so an unreachable Nour is not asked again on every new tab.
      this.newsFetchedAt = now;
      // The page shows "on its way" while the news is null; with none to come it says Nour has none.
      if (this.news === null) {
        this.news = [];
        return true;
      }
      return false;
    } finally {
      this.newsInFlight = false;
    }
  }

  // Markets from Nour's NSEconomy: delayed figures with their day and source, in the interface language.

  async refreshMarkets(s) {
    const endpoint = Services.prefs.getStringPref(NEWS_PREF, "");
    const lang = Services.locale.appLocaleAsBCP47.startsWith("ar") ? "ar" : "en";
    const key = `${lang}:${s.marketsRegional ? 1 : 0}`;
    const now = Date.now();
    // A new language or regional switch asks again at once; otherwise at most every 30 minutes.
    const due = key !== this.marketsKey || now - this.marketsFetchedAt >= NEWS_MIN_INTERVAL;
    if (!endpoint.startsWith("https://") || !due || this.marketsInFlight) {
      return false;
    }
    this.marketsInFlight = true;
    try {
      const url = new URL(MARKETS_PATH, endpoint);
      url.searchParams.set("hl", lang);
      if (s.marketsRegional) {
        url.searchParams.set("regional", "1");
      }
      const json = await (await this.fetch(url.href)).json();
      this.markets = parseMarkets(json);
      return true;
    } catch (e) {
      console.error("Sadim home: markets", e);
      // Kept like the news: a broken answer is not asked for again on every new tab.
      this.markets = null;
      return true;
    } finally {
      this.marketsKey = key;
      this.marketsFetchedAt = now;
      this.marketsInFlight = false;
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
      case "shield": {
        // The protection blocks' actions; none from a private or Tor window, whose page does not show them
        if (this.isPrivate(action._target?.browser)) {
          break;
        }
        const { op, site } = action.data;
        if (op === "on") {
          Services.prefs.setBoolPref(SHIELD_ENABLED_PREF, true);
        } else if (op === "check") {
          // The page shows "Checking" until the state after the check arrives
          await lazy.SadimShield.checkNow().catch(e => console.error("Sadim home: SShield check", e));
          await this.broadcast();
        } else if (op === "settings") {
          action._target?.window?.openPreferences("sadimShield");
        } else if (op === "resume" && typeof site === "string") {
          // Only a site the page was shown as off: never an address the page makes up
          const principal = this.exceptionPrincipals.get(site);
          if (principal) {
            // SShield's own call, the one its toolbar panel's switch makes
            lazy.SadimShield.resumeSite(principal);
          }
        }
        break;
      }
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
