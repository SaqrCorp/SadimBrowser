/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The clock: the figures and the day period, on their own so the two pages that draw a clock share one implementation -
 * the new tab (SadimHome.mjs) and the private window (patches/0123).
 *
 * It imports nothing. The private window loads this module by itself, and pulling the new tab's whole formatter would
 * bring adhan and the city list into a page that shows a clock.
 */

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
 * The time split as the home card draws it: the figures, then the day period ("AM", «ص») in a smaller size, or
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
