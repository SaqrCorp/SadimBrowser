/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The interface language follows the system. Sadim builds in English and
 * Arabic; for any other system language that Mozilla publishes a language
 * pack for, a bar offers that pack once the first window is idle. Nothing is
 * downloaded until the user presses the button: then the pack comes from
 * addons.mozilla.org, signed by Mozilla, and the interface switches at once,
 * because intl.locale.requested stays empty and so keeps following the
 * system. Firefox makes the same offer on about:welcome, which Sadim turns
 * off (settings/prefs.js). "Not now" is remembered per system language.
 */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  LangPackMatcher: "resource://gre/modules/LangPackMatcher.sys.mjs",
});

// Optional, because a language pack has no Sadim strings; the bar then falls
// back to English.
ChromeUtils.defineLazyGetter(
  lazy,
  "l10n",
  () =>
    new Localization([
      { path: "branding/brand.ftl" },
      { path: "browser/sadim/international.ftl", optional: true },
    ])
);

const DECLINED_PREF = "sadim.intl.languageOffer.declined";
const NOTIFICATION = "sadim-language-offer";

// The languages Mozilla publishes Firefox language packs for, from
// browser/locales/all-locales at 153.9.0esr. Checked on the device, so no
// request is made for a language that has no pack.
const PACK_LOCALES = new Set(
  `ach af an ar ast az be bg bn bo bqi br brx bs ca ca-valencia cak ckb cs cy
  da de dsb el en-CA en-GB eo es-AR es-CL es-ES es-MX et eu fa ff fi fr fur
  fy-NL ga-IE gd gl gn gu-IN he hi-IN hr hsb hu hy-AM hye ia id is it ja ka kab
  kk km kn ko lij lo lt ltg lv meh mk ml mr ms my nb-NO ne-NP nl nn-NO oc pa-IN
  pl pt-BR pt-PT rm ro ru sat sc scn sco si sk skr sl son sq sr sv-SE szl ta te
  tg th tl tr trs uk ur uz vi wo xh zh-CN zh-TW`.split(/\s+/)
);

// The pack locale for a system locale, in the order of
// LangPackMatcher.negotiateLangPackForLanguageMismatch, or undefined.
function packLocale({ baseName, language, region }) {
  return (
    [baseName, `${language}-${region}`, language].find(l =>
      PACK_LOCALES.has(l)
    ) ?? [...PACK_LOCALES].find(l => l.startsWith(`${language}-`))
  );
}

function shouldOffer() {
  if (
    Services.prefs.getCharPref("intl.locale.requested", "") !== "" ||
    !Services.prefs.getBoolPref("intl.multilingual.enabled", false) ||
    !Services.prefs.getBoolPref("intl.multilingual.downloadEnabled", false) ||
    !Services.prefs.getBoolPref("xpinstall.enabled", true)
  ) {
    // The user picked a language, or packs cannot be installed.
    return null;
  }
  let info = lazy.LangPackMatcher.getAppAndSystemLocaleInfo();
  let locale =
    info.matchType == "language-mismatch" && packLocale(info.systemLocale);
  if (!locale) {
    return null;
  }
  if (
    Services.prefs.getCharPref(DECLINED_PREF, "") == info.systemLocale.baseName
  ) {
    return null;
  }
  return { ...info, locale };
}

let installing = false;

export const LanguageOffer = {
  // Neither call rejects: BrowserGlue and the bar's button do not wait for
  // them, and a failure shows the "failed" bar instead of leaving the offer
  // with a button that does nothing (docs/AUDIT-STABILITY-2026-12.md S-L4).
  async maybeOffer() {
    try {
      await this.offer();
    } catch (e) {
      console.error("Sadim: language offer", e);
    }
  },

  async offer() {
    let info = shouldOffer();
    let win = lazy.BrowserWindowTracker.getTopWindow();
    if (
      !info ||
      !win ||
      win.gNotificationBox.getNotificationWithValue(NOTIFICATION)
    ) {
      return;
    }
    let language = Services.intl.getLocaleDisplayNames(
      undefined,
      [info.locale],
      { preferNative: true }
    )[0];
    let [message, accept, decline] = await lazy.l10n.formatValues([
      { id: "sadim-intl-language-offer", args: { language } },
      { id: "sadim-intl-language-offer-accept", args: { language } },
      { id: "sadim-intl-language-offer-decline" },
    ]);
    let box = win.gNotificationBox;
    await box.appendNotification(
      NOTIFICATION,
      {
        label: message,
        priority: box.PRIORITY_INFO_MEDIUM,
      },
      [
        {
          label: accept,
          callback: () => {
            this.install(box, info, language).catch(e =>
              console.error("Sadim: language pack", e)
            );
            // Keep the bar until the pack is in.
            return true;
          },
        },
        {
          label: decline,
          callback: () => {
            Services.prefs.setCharPref(
              DECLINED_PREF,
              info.systemLocale.baseName
            );
          },
        },
      ]
    );
  },

  async install(box, info, language) {
    if (installing) {
      return;
    }
    installing = true;
    try {
      let installed = false;
      try {
        let { langPack } =
          await lazy.LangPackMatcher.negotiateLangPackForLanguageMismatch();
        installed =
          !!langPack &&
          (await lazy.LangPackMatcher.ensureLangPackInstalled(langPack));
      } catch (e) {
        // Offline, or addons.mozilla.org did not answer: say so below.
        console.error("Sadim: language pack", e);
      }
      let bar = box.getNotificationWithValue(NOTIFICATION);
      if (bar) {
        box.removeNotification(bar);
      }
      if (installed && info.canLiveReload) {
        // The interface is already in the new language.
        return;
      }
      let [message, restart] = await lazy.l10n.formatValues([
        {
          id: installed
            ? "sadim-intl-language-offer-restart"
            : "sadim-intl-language-offer-failed",
          args: { language },
        },
        { id: "sadim-intl-language-offer-restart-button" },
      ]);
      await box.appendNotification(
        NOTIFICATION,
        {
          label: message,
          priority: installed
            ? box.PRIORITY_INFO_MEDIUM
            : box.PRIORITY_WARNING_LOW,
        },
        installed
          ? [
              {
                label: restart,
                callback: () => {
                  let cancel = Cc[
                    "@mozilla.org/supports-PRBool;1"
                  ].createInstance(Ci.nsISupportsPRBool);
                  Services.obs.notifyObservers(
                    cancel,
                    "quit-application-requested",
                    "restart"
                  );
                  if (!cancel.data) {
                    Services.startup.quit(
                      Ci.nsIAppStartup.eAttemptQuit | Ci.nsIAppStartup.eRestart
                    );
                  }
                },
              },
            ]
          : []
      );
    } finally {
      installing = false;
    }
  },
};
