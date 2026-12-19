/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Sadim's sponsored shortcut on the new tab (internal monetization notes).
 * scripts/apply.sh copies this file to browser/extensions/newtab/lib/, and
 * patches/0110 calls it from TopSitesFeed.sys.mjs.
 *
 * Off unless a list is configured: browser.sadim.sponsored.listURL is empty
 * in settings/prefs.js and PINNED_KEYS is empty, so this module fetches
 * nothing and shows nothing. browser.sadim.sponsored.testFile loads a list
 * signed with the public TEST key from disk, for test profiles only.
 *
 * What it sends: one GET of the list at most once a day, with no cookies, no
 * referrer and no cache validators. The list is the same for every reader;
 * the country and language match happens here.
 */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import {
  PINNED_KEYS,
  TEST_PUBLIC_KEY,
  MAX_LIST_BYTES,
  addFewer,
  allowed,
  parseFewer,
  parseList,
  pick,
  position,
  readCapped,
  utcDay,
  verifyEnvelope,
  whyScope,
} from "resource://newtab/lib/SadimSponsoredRules.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  NewTabUtils: "resource://gre/modules/NewTabUtils.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  Region: "resource://gre/modules/Region.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

export const PREFS = Object.freeze({
  listURL: "browser.sadim.sponsored.listURL",
  testFile: "browser.sadim.sponsored.testFile",
  fewer: "browser.sadim.sponsored.fewer",
  seed: "browser.sadim.sponsored.seed",
  lastFetch: "browser.sadim.sponsored.lastFetch",
  kids: "browser.sadim.kids.enabled",
  // Off by default and on only while the region is in MENA (mena, set by
  // features/SadimRegion.sys.mjs), where its switch in Settings, Regional
  // shows (international/browser/components/preferences/sadim/regional.mjs).
  regional: "sadim.regional.sponsored.enabled",
  mena: "sadim.region.mena",
  show: "browser.newtabpage.activity-stream.showSponsoredTopSites",
  topSites: "browser.newtabpage.activity-stream.feeds.topsites",
  blockedSponsors: "browser.topsites.blockedSponsors",
});

const CACHE_FILE = "sadim-sponsored.json";
const DAY_SECONDS = 24 * 60 * 60;
// After a failed download, try again in six hours instead of a day.
const RETRY_SECONDS = 6 * 60 * 60;
const FETCH_TIMEOUT_MS = 30 * 1000;

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

class SadimSponsoredImpl {
  // The checked list: {issued, expires, campaigns}, or null.
  #list = null;
  // Where #list came from: the test file's path, "cache" or "network".
  #source = null;
  #cacheRead = false;
  #fetching = null;
  // The campaign on the new tab now; menu actions must name it.
  #shown = null;
  // The new tab's refresh, called again when the regional switch or the
  // region changes.
  #refresh = null;

  // A list signed with the public TEST key, read from disk: only on the test
  // update channel (pull request and hand builds), never in dev, beta or
  // release, whatever the preference says.
  get #testFile() {
    if (AppConstants.MOZ_UPDATE_CHANNEL != "test") {
      return "";
    }
    return Services.prefs.getStringPref(PREFS.testFile, "");
  }

  get #listURL() {
    return Services.prefs.getStringPref(PREFS.listURL, "");
  }

  /**
   * True when a list address or a test file is set. Settings shows the
   * switch only then (patches/0112).
   */
  get configured() {
    return !!(this.#testFile || this.#listURL);
  }

  get shown() {
    return this.#shown;
  }

  /**
   * The sponsored shortcut for the new tab, or null.
   *
   * @param {object} options
   * @param {object[]} options.sites The user's shortcuts (pinned, visited, default).
   * @param {Function} options.onUpdate Called when a new list arrives later,
   *   or when the regional switch or the region changes.
   */
  async topSite({ sites = [], onUpdate = () => {} } = {}) {
    this.#watchRegional(onUpdate);
    let link = null;
    try {
      link = await this.#topSite(sites, onUpdate);
    } catch (e) {
      console.error("SadimSponsored:", e);
    }
    if (!link) {
      this.#shown = null;
    }
    return link;
  }

  /**
   * Redraws the shortcut as soon as the regional switch or the region
   * changes (features/SadimRegion.sys.mjs), so a regional campaign goes when
   * the region leaves MENA instead of at the new tab's next refresh.
   */
  #watchRegional(onUpdate) {
    if (!this.#refresh) {
      for (const pref of [PREFS.regional, PREFS.mena]) {
        Services.prefs.addObserver(pref, () => this.#refresh());
      }
    }
    this.#refresh = onUpdate;
  }

  async #topSite(sites, onUpdate) {
    if (!this.configured) {
      return null;
    }
    await this.#load(onUpdate);
    const today = utcDay();
    const ok = allowed({
      enabled: Services.prefs.getBoolPref(PREFS.show, false),
      shortcutsShown: Services.prefs.getBoolPref(PREFS.topSites, true),
      permanentPrivate: lazy.PrivateBrowsingUtils.permanentPrivateBrowsing,
      kids: Services.prefs.getBoolPref(PREFS.kids, false),
      hasList: !!this.#list && this.#list.expires >= today,
    });
    if (!ok) {
      return null;
    }

    const short = url => lazy.NewTabUtils.shortURL({ url });
    const siteKeys = new Set(
      sites.filter(s => s?.url).map(s => short(s.url))
    );
    let blockedSponsors;
    try {
      blockedSponsors = new Set(
        JSON.parse(Services.prefs.getStringPref(PREFS.blockedSponsors, "[]"))
      );
    } catch {
      blockedSponsors = new Set();
    }
    const campaign = pick({
      campaigns: this.#list.campaigns,
      placement: "newtab",
      country: this.#country(),
      language: this.#language(),
      today,
      regional:
        Services.prefs.getBoolPref(PREFS.regional, false) &&
        Services.prefs.getBoolPref(PREFS.mena, false),
      fewer: parseFewer(Services.prefs.getStringPref(PREFS.fewer, "{}")),
      seed: this.#seed(),
      exclude: c =>
        siteKeys.has(short(c.url)) ||
        blockedSponsors.has(short(c.url)) ||
        lazy.NewTabUtils.blockedLinks.isBlocked({ url: c.url }),
    });
    if (!campaign) {
      return null;
    }
    this.#shown = campaign;
    return {
      url: campaign.url,
      label: campaign.title,
      hostname: short(campaign.url),
      sponsored_position: position(siteKeys.size),
      show_sponsored_label: true,
      // Read by patches/0111 for this shortcut's menu.
      sadim_campaign: campaign.id,
      // The image comes inside the signed list: nothing is fetched for it,
      // and TopSitesFeed takes a favicon this size as is.
      favicon: campaign.image,
      faviconSize: 96,
      // No impression or click address: nothing is reported anywhere.
      sponsored_impression_url: "",
      sponsored_click_url: "",
      sendAttributionRequest: false,
    };
  }

  #country() {
    const home = lazy.Region.home;
    if (home && /^[A-Z]{2}$/i.test(home)) {
      return home.toUpperCase();
    }
    try {
      const region = new Intl.Locale(Services.locale.regionalPrefsLocales[0])
        .region;
      return region ? region.toUpperCase() : "";
    } catch {
      return "";
    }
  }

  #language() {
    try {
      return new Intl.Locale(Services.locale.appLocaleAsBCP47).language;
    } catch {
      return "";
    }
  }

  // A random value kept in this profile so the pick stays the same all day.
  // It never leaves the device.
  #seed() {
    let seed = Services.prefs.getStringPref(PREFS.seed, "");
    if (!seed) {
      seed = Services.uuid.generateUUID().toString().slice(1, 9);
      Services.prefs.setStringPref(PREFS.seed, seed);
    }
    return seed;
  }

  async #load(onUpdate) {
    const testFile = this.#testFile;
    if (testFile) {
      if (this.#source !== testFile) {
        this.#list = await this.#read(await IOUtils.readUTF8(testFile), {
          test: true,
        });
        this.#source = testFile;
      }
      return;
    }
    if (this.#source && this.#source !== "cache" && this.#source !== "network") {
      // The test file pref was cleared: forget its list.
      this.#list = null;
      this.#source = null;
      this.#cacheRead = false;
    }
    if (!this.#cacheRead) {
      this.#cacheRead = true;
      try {
        const text = await IOUtils.readUTF8(this.#cachePath);
        this.#list = await this.#read(text, { test: false });
        this.#source = this.#list ? "cache" : null;
      } catch {
        // No cached list yet.
      }
    }
    const last = Services.prefs.getIntPref(PREFS.lastFetch, 0);
    const now = nowSeconds();
    if (!this.#fetching && (now - last >= DAY_SECONDS || last > now)) {
      this.#fetching = this.#fetch(onUpdate).finally(() => {
        this.#fetching = null;
      });
    }
  }

  get #cachePath() {
    return PathUtils.join(PathUtils.profileDir, CACHE_FILE);
  }

  async #read(text, { test, newerThan = "" }) {
    const verified = await verifyEnvelope(
      text,
      test ? [TEST_PUBLIC_KEY] : PINNED_KEYS
    );
    if (!verified) {
      return null;
    }
    return parseList(verified.payload, { test, today: utcDay(), newerThan });
  }

  async #fetch(onUpdate) {
    const url = this.#listURL;
    let next = nowSeconds() - DAY_SECONDS + RETRY_SECONDS;
    try {
      if (!url.startsWith("https://")) {
        throw new Error("the list address must be https");
      }
      const controller = new AbortController();
      const timer = lazy.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      let text;
      try {
        const response = await fetch(url, {
          credentials: "omit",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          redirect: "error",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        text = await readCapped(response, MAX_LIST_BYTES);
      } finally {
        lazy.clearTimeout(timer);
      }
      const list = await this.#read(text, {
        test: false,
        newerThan: this.#list?.issued ?? "",
      });
      if (!list) {
        throw new Error("the list did not verify");
      }
      next = nowSeconds();
      await IOUtils.writeUTF8(this.#cachePath, text, {
        tmpPath: `${this.#cachePath}.tmp`,
      });
      if (this.#testFile) {
        return;
      }
      this.#list = list;
      this.#source = "network";
      onUpdate();
    } catch (e) {
      console.warn("SadimSponsored: list not updated:", e.message);
    } finally {
      Services.prefs.setIntPref(PREFS.lastFetch, next);
    }
  }

  /**
   * A menu choice from the new tab (patches/0111). Only the campaign on
   * show now is acted on; anything else from the page is ignored.
   *
   * @param {object} action  {data: {kind, campaign}, _target: {browser}}
   * @param {object} feed    TopSitesFeed, to refresh the shortcuts.
   */
  async onAction(action, feed) {
    const { kind, campaign } = action.data ?? {};
    const shown = this.#shown;
    if (!shown || shown.id !== campaign) {
      return;
    }
    switch (kind) {
      case "why":
        await this.#why(shown, action._target?.browser);
        break;
      case "fewer":
        Services.prefs.setStringPref(
          PREFS.fewer,
          JSON.stringify(
            addFewer(
              Services.prefs.getStringPref(PREFS.fewer, "{}"),
              shown.category,
              utcDay()
            )
          )
        );
        feed.refresh({ broadcast: true });
        break;
      case "off":
        // The newtab pref change refreshes every new tab (PrefsFeed).
        Services.prefs.setBoolPref(PREFS.show, false);
        break;
    }
  }

  async #why(campaign, browser) {
    if (!browser?.browsingContext) {
      return;
    }
    const l10n = new Localization([
      "branding/brand.ftl",
      "browser/newtab/newtab.ftl",
    ]);
    const country = this.#country();
    const language = this.#language();
    const ids = [
      { id: "sadim-sponsored-why-title" },
      {
        id: "sadim-sponsored-why-match",
        args: {
          scope: whyScope(campaign),
          country: country
            ? Services.intl.getRegionDisplayNames(undefined, [country])[0]
            : "",
          language: language
            ? Services.intl.getLanguageDisplayNames(undefined, [language])[0]
            : "",
        },
      },
      { id: "sadim-sponsored-why-private" },
      { id: "sadim-sponsored-why-control" },
    ];
    if (campaign.regional) {
      ids.splice(2, 0, { id: "sadim-sponsored-why-regional" });
    }
    if (campaign.test) {
      ids.push({ id: "sadim-sponsored-why-test" });
    }
    const [title, ...body] = await l10n.formatValues(ids);
    await Services.prompt.asyncAlert(
      browser.browsingContext,
      Ci.nsIPrompt.MODAL_TYPE_TAB,
      title,
      body.join("\n\n")
    );
  }
}

export const SadimSponsored = new SadimSponsoredImpl();
