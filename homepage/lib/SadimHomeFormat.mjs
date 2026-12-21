/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Dates, times and prayer times for the home page, computed on the device with Intl and adhan-js. Pure functions
 * of their arguments, so the tests in homepage/tests/ run them in Node with the same ICU data Gecko uses.
 */

import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PrayerTimes,
  Qibla,
} from "./adhan.mjs";
import { methodFor } from "./SadimHomeRules.mjs";

/** The locale with the user's digits: Western (latn) by default in every language; Arabic-Indic (arab) on request. */
export function withDigits(locale, digits) {
  return `${locale}-u-nu-${digits === "arab" ? "arab" : "latn"}`;
}

/**
 * The hour cycle a locale itself uses, pinned so it is passed rather than left to the pattern: 12-hour where the
 * locale is 12-hour, 24-hour where it is not. A locale whose pattern and cycle disagree can print a 24-hour hour
 * beside a day period, which is how the Arabic clock read 19:28 م beside the English 12:28 AM (owner's audit,
 * 2026-12-21). Passing the cycle makes the two always come from one pattern, and changes no locale's own choice.
 */
export function hourCycleOf(locale) {
  const { hour12 } = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions();
  return hour12 === false ? "h23" : "h12";
}

export function formatTime(date, locale, digits, timeZone) {
  return new Intl.DateTimeFormat(withDigits(locale, digits), {
    hour: "numeric",
    minute: "2-digit",
    hourCycle: hourCycleOf(withDigits(locale, digits)),
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

/**
 * The time split as Nour's home card draws it: the figures, then the day period ("AM", «ص») in a smaller size, or
 * none in a 24-hour locale. The cycle is pinned by hourCycleOf, so the hour and the period always come from one
 * pattern.
 */
export function formatTimeParts(date, locale, digits, timeZone) {
  const parts = new Intl.DateTimeFormat(withDigits(locale, digits), {
    hour: "numeric",
    minute: "2-digit",
    hourCycle: hourCycleOf(withDigits(locale, digits)),
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(date);
  const join = list => list.map(p => p.value).join("").trim();
  return {
    time: join(parts.filter(p => p.type !== "dayPeriod")),
    period: join(parts.filter(p => p.type === "dayPeriod")),
  };
}

export function formatGregorian(date, locale, digits) {
  return new Intl.DateTimeFormat(withDigits(locale, digits), {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/** The Hijri date by the Umm al-Qura calendar, as ICU writes it in the interface language. */
export function formatHijri(date, locale, digits) {
  return new Intl.DateTimeFormat(`${withDigits(locale, digits)}-ca-islamic-umalqura`, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * A name in one direction inside a sentence in the other, isolated with a first-strong isolate. Without it the bidi
 * algorithm resolves the punctuation beside the name against the name's direction: the Arabic weather line rendered
 * "19°C غائم جزئيا ,Cairo" with the comma moved to the Latin side (seen 2026-12-21).
 */
export function isolate(text) {
  return text ? `\u2068${text}\u2069` : text;
}

/** The Hijri month by the Umm al-Qura calendar, 1 to 12, in a time zone (the city's, or the system's). */
export function hijriMonth(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
    month: "numeric",
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(date);
  return Number(parts.find(p => p.type === "month")?.value);
}

export function isRamadan(date, timeZone) {
  return hijriMonth(date, timeZone) === 9;
}

/** The calendar day in a time zone, as adhan-js wants it: a local Date at midnight with that year, month and day. */
export function dayIn(date, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-u-nu-latn", { timeZone, year: "numeric", month: "numeric", day: "numeric" })
      .formatToParts(date)
      .map(p => [p.type, p.value])
  );
  return new Date(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
}

export const PRAYERS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

/**
 * Prayer times for a city on the day `date` falls on in the city's time zone. Above 48 degrees of latitude Fajr and
 * Isha follow the seventh-of-the-night rule that adhan-js recommends. Umm al-Qura's Isha is 30 minutes later in
 * Ramadan, as Saudi mosques keep it.
 */
export function prayerTimes(city, settings, date) {
  const method = methodFor(settings.method, city.cc);
  const params = CalculationMethod[method]();
  params.madhab = settings.madhab === "hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  if (Math.abs(city.lat) > 48) {
    params.highLatitudeRule = HighLatitudeRule.SeventhOfTheNight;
  }
  if (method === "UmmAlQura" && isRamadan(date, city.tz)) {
    params.adjustments.isha = 30;
  }
  const times = new PrayerTimes(new Coordinates(city.lat, city.lon), dayIn(date, city.tz), params);
  const out = { method };
  for (const name of PRAYERS) {
    out[name] = times[name];
  }
  out.next = PRAYERS.filter(p => p !== "sunrise").find(p => out[p] > date) ?? null;
  return out;
}

/** The qibla from a city, in whole degrees clockwise from true north. */
export function qibla(city) {
  return Math.round(Qibla(new Coordinates(city.lat, city.lon))) % 360;
}

export function formatNumber(value, locale, digits, options = {}) {
  return new Intl.NumberFormat(withDigits(locale, digits), options).format(value);
}
