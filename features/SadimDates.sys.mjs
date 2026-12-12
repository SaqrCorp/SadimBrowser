/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Hijri dates, a regional feature: off by default for every user and every
 * interface language (owner, 2026-12-11). With the
 * sadim.regional.hijri.enabled preference on, Firefox's date formatter
 * (mozIntl, patches/0092-sadim-hijri-dates.patch) writes dates in the Umm
 * al-Qura calendar; Settings, Regional turns it on (sadim-regional.mjs). The
 * reader view shows an article's publication date from this module
 * (patches/0091-sadim-reader.patch): in the Gregorian calendar, followed by
 * the Hijri date only when the preference is on.
 *
 * Runs in the parent process (Settings) and in content processes (the reader
 * view), so it uses only Services, Intl and the document it is given.
 */

export const HIJRI_PREF = "sadim.regional.hijri.enabled";

/**
 * Sadim's strings, optional: a language pack from addons.mozilla.org has no
 * Sadim file, and a missing required file puts the whole document in English.
 * Missing messages fall back to English one by one.
 */
export const FEATURES_FTL = { path: "browser/sadim/features.ftl", optional: true };

const readerDocs = new WeakSet();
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

export const SadimDates = {
  hijriEnabled() {
    return Services.prefs.getBoolPref(HIJRI_PREF, false);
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
};
