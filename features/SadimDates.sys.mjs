/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Hijri dates, a regional feature: on only while the region is in MENA
 * (owner, 2026-12-18; SadimRegion.sys.mjs), where a profile starts with it on,
 * and never shown elsewhere. With the sadim.regional.hijri.enabled preference
 * on in MENA, Firefox's date formatter (mozIntl,
 * patches/0092-sadim-hijri-dates.patch) writes dates in the Umm al-Qura
 * calendar; Settings, Regional turns it off and on (sadim-regional.mjs). The
 * reader view shows an article's publication date from this module
 * (patches/0091-sadim-reader.patch): in the Gregorian calendar, followed by
 * the Hijri date only when Hijri dates are on. It also words the reading
 * time beside it: Firefox writes a range with an en dash ("7", U+2013, "9 minutes"),
 * Sadim says "7 to 9 minutes" in the interface's language.
 *
 * Digits: Arabic-Indic in an Arabic interface and Western in every other
 * (owner, 2026-12-15). beforeUIStartup (browser-before-ui-startup,
 * patches/0090) gives DIGITS_PREF that default for the interface's language,
 * before the first window and again when the language changes; a choice the
 * user made in Settings, Region or the new tab's panel wins in every
 * language. patches/0132 applies it to the interface's dates and numbers.
 *
 * Runs in the parent process (Settings, startup) and in content processes (the
 * reader view), so it uses only Services, Intl and the document it is given.
 */

import { MENA_PREF } from "./SadimRegion.sys.mjs";

export const HIJRI_PREF = "sadim.regional.hijri.enabled";
export const DIGITS_PREF = "sadim.regional.arabicIndicDigits";

/** Whether the interface is in Arabic, whose default digits are Arabic-Indic. */
export function isArabicLocale(locale) {
  return /^ar(-|$)/i.test(locale);
}

/**
 * Sadim's strings, optional: a language pack from addons.mozilla.org has no
 * Sadim file, and a missing required file puts the whole document in English.
 * Missing messages fall back to English one by one.
 */
export const FEATURES_FTL = { path: "browser/sadim/features.ftl", optional: true };

const readerDocs = new WeakSet();
// The article each open reader view shows, for redrawing its date line.
const readerArticles = new WeakMap();
export const HIJRI_CALENDAR = "islamic-umalqura";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads an article's publication time (Readability's publishedTime: JSON-LD
 * datePublished or the article:published_time meta tag).
 *
 * @param {string|null|undefined} value
 * @returns {{date: Date, dateOnly: boolean}|null} null when it is not a date.
 */
export function parsePublished(value) {
  if (typeof value != "string" || !value.trim()) {
    return null;
  }
  let text = value.trim();
  let date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  // "2026-12-10" is midnight UTC; formatting it in UTC keeps the day the site wrote.
  return { date, dateOnly: DATE_ONLY.test(text) };
}

/**
 * A date in the long style of the given locales and calendar.
 *
 * @param {Date} date
 * @param {string[]} locales
 * @param {string} calendar "gregory" or HIJRI_CALENDAR.
 * @param {boolean} [utc] Format in UTC, for a date without a time.
 * @returns {string}
 */
export function formatDate(date, locales, calendar, utc = false) {
  return new Intl.DateTimeFormat(locales, {
    dateStyle: "long",
    calendar,
    ...(utc ? { timeZone: "UTC" } : {}),
  }).format(date);
}

/**
 * The reader view's date line for an article.
 *
 * @param {string|null|undefined} publishedTime
 * @param {object} options
 * @param {string[]} options.locales The interface's locales.
 * @param {boolean} options.hijriPref Adds the Hijri date when true.
 * @returns {{iso: string, gregorian: string, hijri: string|null}|null}
 */
export function readerDate(publishedTime, { locales, hijriPref }) {
  let published = parsePublished(publishedTime);
  if (!published) {
    return null;
  }
  let { date, dateOnly } = published;
  return {
    iso: dateOnly ? publishedTime.trim() : date.toISOString(),
    gregorian: formatDate(date, locales, "gregory", dateOnly),
    hijri: hijriPref ? formatDate(date, locales, HIJRI_CALENDAR, dateOnly) : null,
  };
}

/**
 * The reading time line, as Firefox's AboutReader._showContent() measures it:
 * in minutes under two hours, otherwise in whole hours.
 *
 * @param {number} fast Readability's readingTimeMinsFast.
 * @param {number} slow Readability's readingTimeMinsSlow.
 * @returns {{id: string, args: {fast: number, slow: number}}|null}
 */
export function readerTime(fast, slow) {
  if (!Number.isFinite(fast) || !Number.isFinite(slow)) {
    return null;
  }
  let unit = "minutes";
  if (slow >= 120) {
    unit = "hours";
    fast = Math.round(fast / 60);
    slow = Math.round(slow / 60);
  }
  let range = fast != slow;
  return {
    id: `sadim-reader-time-${unit}${range ? "" : "-about"}`,
    args: { fast, slow },
  };
}

export const SadimDates = {
  /** Called before the first window opens (browser-before-ui-startup, patches/0090). */
  beforeUIStartup() {
    this.setDigitsDefault();
    Services.obs.addObserver(() => this.setDigitsDefault(), "intl:app-locales-changed");
  },

  /** The default digits for the interface's language; a user value is left as the user set it. */
  setDigitsDefault() {
    Services.prefs
      .getDefaultBranch("")
      .setBoolPref(DIGITS_PREF, isArabicLocale(Services.locale.appLocaleAsBCP47));
  },

  hijriEnabled() {
    return (
      Services.prefs.getBoolPref(HIJRI_PREF, false) &&
      Services.prefs.getBoolPref(MENA_PREF, false)
    );
  },

  /** Today in the Hijri calendar, in the interface's language. */
  todayHijri() {
    return formatDate(
      new Date(),
      Services.locale.regionalPrefsLocales,
      HIJRI_CALENDAR
    );
  },

  /**
   * Adds the publication date to the reader view's header, before the reading
   * time. Called by AboutReader._showContent(); never throws into it.
   *
   * @param {Document} doc The about:reader document.
   * @param {object} article Readability's article.
   */
  showReaderDate(doc, article) {
    try {
      this.watchReaderDate(doc, article);
      doc.querySelector(".sadim-reader-date")?.remove();
      let meta = doc.querySelector(".reader-header .meta-data");
      let line = readerDate(article.publishedTime, {
        locales: Services.locale.regionalPrefsLocales,
        hijriPref: this.hijriEnabled(),
      });
      if (!meta || !line) {
        return;
      }
      if (!readerDocs.has(doc)) {
        readerDocs.add(doc);
        doc.l10n.addResourceIds([FEATURES_FTL]);
      }
      let time = doc.createElement("time");
      time.className = "sadim-reader-date";
      time.dateTime = line.iso;
      // The line is in the interface's language, like the reading time beside it.
      time.lang = Services.locale.appLocaleAsBCP47;
      time.dir = Services.locale.isAppLocaleRTL ? "rtl" : "ltr";
      doc.l10n.setAttributes(
        time,
        line.hijri ? "sadim-reader-published-hijri" : "sadim-reader-published",
        { date: line.gregorian, hijri: line.hijri ?? "" }
      );
      meta.prepend(time);
    } catch (e) {
      console.error(e);
    }
  },

  /**
   * Redraws an open reader view's date line when Hijri dates or the region
   * change, so leaving MENA removes the Hijri date at once. The observers go
   * with the page.
   */
  watchReaderDate(doc, article) {
    let watched = readerArticles.has(doc);
    readerArticles.set(doc, article);
    let win = doc.defaultView;
    if (watched || !win) {
      return;
    }
    let redraw = () => this.showReaderDate(doc, readerArticles.get(doc));
    for (let pref of [HIJRI_PREF, MENA_PREF]) {
      Services.prefs.addObserver(pref, redraw);
    }
    win.addEventListener(
      "unload",
      () => {
        for (let pref of [HIJRI_PREF, MENA_PREF]) {
          Services.prefs.removeObserver(pref, redraw);
        }
      },
      { once: true }
    );
  },

  /**
   * Words the reading time with Sadim's strings in place of Firefox's
   * formatted range. Called by AboutReader._showContent() after it wrote its
   * own; never throws into it.
   *
   * @param {Document} doc The about:reader document.
   * @param {object} article Readability's article.
   */
  showReaderTime(doc, article) {
    try {
      let el = doc.querySelector(".reader-estimated-time");
      let line = readerTime(article.readingTimeMinsFast, article.readingTimeMinsSlow);
      if (!el || !line) {
        return;
      }
      if (!readerDocs.has(doc)) {
        readerDocs.add(doc);
        doc.l10n.addResourceIds([FEATURES_FTL]);
      }
      doc.l10n.setAttributes(el, line.id, line.args);
    } catch (e) {
      console.error(e);
    }
  },
};
