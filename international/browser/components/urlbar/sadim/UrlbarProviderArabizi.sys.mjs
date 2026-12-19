/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Franco-Arabic help in the address bar. When the typed text reads as
 * Arabizi ("7aga", "3arabi"), one extra row offers "Search in Arabic:
 * <converted text>" with the default search engine. The text is converted on
 * the device (Arabizi.sys.mjs); the only request is the search the user
 * picks. A regional feature: on only while the region is in MENA
 * (sadim.region.mena, features/SadimRegion.sys.mjs), where a profile starts
 * with it on and Settings, Languages, Regional turns it off and on
 * (sadim.regional.francoArabic.enabled).
 */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";
import {
  UrlbarProvider,
  UrlbarUtils,
} from "moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  convertArabizi: "moz-src:///browser/components/urlbar/sadim/Arabizi.sys.mjs",
  looksLikeArabizi:
    "moz-src:///browser/components/urlbar/sadim/Arabizi.sys.mjs",
  UrlbarResult: "chrome://browser/content/urlbar/UrlbarResult.mjs",
  UrlbarSearchUtils:
    "moz-src:///browser/components/urlbar/UrlbarSearchUtils.sys.mjs",
});

// Optional, because a language pack from addons.mozilla.org has no Sadim
// strings; the row then falls back to English.
ChromeUtils.defineLazyGetter(
  lazy,
  "l10n",
  () =>
    new Localization([
      { path: "browser/sadim/international.ftl", optional: true },
    ])
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "enabled",
  "sadim.regional.francoArabic.enabled",
  false
);
XPCOMUtils.defineLazyPreferenceGetter(lazy, "inMena", "sadim.region.mena", false);

const DYNAMIC_RESULT_TYPE = "sadimArabizi";

const VIEW_TEMPLATE = {
  attributes: {
    selectable: true,
  },
  children: [
    {
      name: "content",
      tag: "span",
      classList: ["urlbarView-no-wrap"],
      children: [
        {
          name: "icon",
          tag: "img",
          classList: ["urlbarView-favicon"],
        },
        {
          name: "title",
          tag: "span",
          classList: ["urlbarView-title"],
        },
      ],
    },
  ],
};

export class UrlbarProviderArabizi extends UrlbarProvider {
  /**
   * @returns {Values<typeof UrlbarUtils.PROVIDER_TYPE>}
   */
  get type() {
    return UrlbarUtils.PROVIDER_TYPE.PROFILE;
  }

  async isActive(queryContext) {
    return (
      lazy.enabled &&
      lazy.inMena &&
      !queryContext.searchMode &&
      !!queryContext.trimmedSearchString &&
      lazy.looksLikeArabizi(queryContext.trimmedSearchString)
    );
  }

  async startQuery(queryContext, addCallback) {
    let instance = this.queryInstance;
    let engine = lazy.UrlbarSearchUtils.getDefaultEngine(
      queryContext.isPrivate
    );
    if (!engine) {
      return;
    }
    let query = lazy.convertArabizi(queryContext.trimmedSearchString);
    let [icon, title] = await Promise.all([
      engine.getIconURL(),
      lazy.l10n.formatValue("sadim-arabizi-search", { query }),
    ]);
    if (instance != this.queryInstance) {
      return;
    }
    let result = new lazy.UrlbarResult({
      type: UrlbarUtils.RESULT_TYPE.DYNAMIC,
      source: UrlbarUtils.RESULT_SOURCE.SEARCH,
      suggestedIndex: 1,
      payload: {
        dynamicType: DYNAMIC_RESULT_TYPE,
        // UrlbarUtils.getUrlFromResult turns engine and query into the
        // search address when the row is picked.
        engine: engine.name,
        query,
        icon,
        title,
      },
    });
    addCallback(this, result);
  }

  getViewTemplate() {
    return VIEW_TEMPLATE;
  }

  getViewUpdate(result) {
    return {
      icon: result.payload.icon
        ? { attributes: { src: result.payload.icon } }
        : { style: { display: "none" } },
      title: { textContent: result.payload.title },
    };
  }
}
