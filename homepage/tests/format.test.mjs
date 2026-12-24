/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Prayer times against official timetables, the Hijri date and digits. Run: node --test homepage/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cityFromRow } from "../lib/SadimHomeRules.mjs";
import {
  PRAYERS,
  formatGregorian,
  formatHijri,
  formatNumber,
  formatTime,
  formatTimeParts,
  isolate,
  isRamadan,
  prayerTimes,
  qibla,
} from "../lib/SadimHomeFormat.mjs";

const cities = JSON.parse(readFileSync(new URL("../lib/cities.json", import.meta.url)));
const city = id => cityFromRow(cities.find(row => row[0] === id));
const CAIRO = city(360630);
const RIYADH = city(108410);
const DUBAI = city(292223);

// Official timetables read on 2026-12-11 (internal home-page notes, section 5): the Egyptian General Authority
// for Survey (esa.gov.eg), KACST's Umm al-Qura calendar (ummulqura.org.sa) and the UAE's Awqaf (awqaf.gov.ae).
// 2027-03-01 is 22 Ramadan 1448, when Umm al-Qura puts Isha 30 minutes later. Cairo's 2027 timetable is not out
// yet, so its Ramadan row is the official 2026-03-01.
const OFFICIAL = [
  [CAIRO, "2026-12-11", ["05:08", "06:41", "11:48", "14:37", "16:56", "18:18"]],
  [CAIRO, "2026-03-01", ["04:55", "06:21", "12:07", "15:25", "17:54", "19:11"]],
  [RIYADH, "2026-12-11", ["05:05", "06:27", "11:47", "14:46", "17:06", "18:36"]],
  [RIYADH, "2027-03-01", ["04:58", "06:16", "12:06", "15:27", "17:56", "19:56"]],
  [DUBAI, "2026-12-11", ["05:31", "06:50", "12:15", "15:12", "17:34", "18:53"]],
  [DUBAI, "2027-03-01", ["05:25", "06:38", "12:34", "15:53", "18:24", "19:38"]],
];

function minutes(date, timeZone) {
  const [h, m] = formatTime(date, "en-GB", "latn", timeZone).split(":").map(Number);
  return h * 60 + m;
}

for (const [place, day, published] of OFFICIAL) {
  test(`${place.en} ${day}: every prayer within 2 minutes of the official timetable`, () => {
    // Noon local time, so the day is the city's day.
    const times = prayerTimes(place, { method: "auto", madhab: "shafi" }, new Date(`${day}T09:00:00Z`));
    PRAYERS.forEach((name, i) => {
      const [h, m] = published[i].split(":").map(Number);
      const diff = minutes(times[name], place.tz) - (h * 60 + m);
      assert.ok(Math.abs(diff) <= 2, `${name}: ${formatTime(times[name], "en-GB", "latn", place.tz)} vs ${published[i]}`);
    });
  });
}

test("auto picks the country's own method", () => {
  const at = new Date("2026-12-11T09:00:00Z");
  assert.equal(prayerTimes(CAIRO, { method: "auto", madhab: "shafi" }, at).method, "Egyptian");
  assert.equal(prayerTimes(RIYADH, { method: "auto", madhab: "shafi" }, at).method, "UmmAlQura");
  assert.equal(prayerTimes(DUBAI, { method: "auto", madhab: "shafi" }, at).method, "Dubai");
  assert.equal(prayerTimes(DUBAI, { method: "Karachi", madhab: "shafi" }, at).method, "Karachi");
});

test("Hanafi Asr is later than the standard one", () => {
  const at = new Date("2026-12-11T09:00:00Z");
  const standard = prayerTimes(CAIRO, { method: "auto", madhab: "shafi" }, at).asr;
  const hanafi = prayerTimes(CAIRO, { method: "auto", madhab: "hanafi" }, at).asr;
  assert.ok(hanafi - standard > 30 * 60000);
});

test("qibla bearings match the great-circle bearing to the Kaaba", () => {
  assert.ok(Math.abs(qibla(CAIRO) - 136.25) < 0.5);
  assert.ok(Math.abs(qibla(RIYADH) - 244.15) < 0.5);
  assert.ok(Math.abs(qibla(DUBAI) - 258.75) < 0.5);
});

test("the Hijri date is Umm al-Qura's and Ramadan is detected", () => {
  assert.equal(formatHijri(new Date("2026-12-11T09:00:00Z"), "en", "latn"), "Rajab 2, 1448 AH");
  assert.equal(formatHijri(new Date("2026-12-11T09:00:00Z"), "ar", "latn"), "2 رجب 1448 هـ");
  assert.equal(isRamadan(new Date("2027-03-01T09:00:00Z"), "Asia/Riyadh"), true);
  assert.equal(isRamadan(new Date("2026-12-11T09:00:00Z"), "Asia/Riyadh"), false);
});

test("digits are Western in Arabic unless Arabic-Indic is picked", () => {
  const at = new Date("2026-12-11T09:00:00Z");
  assert.match(formatGregorian(at, "ar", "latn"), /11/);
  assert.doesNotMatch(formatGregorian(at, "ar", "latn"), /[٠-٩]/);
  assert.match(formatGregorian(at, "ar", "arab"), /١١/);
  assert.equal(formatNumber(1234, "ar", "latn"), "1,234");
  assert.equal(formatNumber(12, "ar", "arab"), "١٢");
  assert.doesNotMatch(formatTime(at, "ar", "latn", "Asia/Riyadh"), /[٠-٩]/);
});

test("the clock card splits the day period off the figures, in English and Arabic", () => {
  const at = new Date("2026-12-11T00:32:00Z");
  assert.deepEqual(formatTimeParts(at, "en-US", "latn", "Asia/Riyadh"), { time: "3:32", period: "AM" });
  assert.deepEqual(formatTimeParts(at, "ar", "latn", "Asia/Riyadh"), { time: "3:32", period: "ص" });
  assert.deepEqual(formatTimeParts(at, "en-GB", "latn", "Asia/Riyadh"), { time: "3:32", period: "" });
});

test("one instant, one hour and one half of the day, in every language", () => {
  // The Arabic clock read 19:28 م beside the English 12:28 AM (owner's audit, 2026-12-21): the hour cycle came from
  // the locale's pattern, and a pattern and a cycle that disagree can print a 24-hour hour beside a day period.
  // 2026-12-11T00:32Z is 03:32 in Riyadh: the same figures and the same half of the day in both languages.
  const at = new Date("2026-12-11T00:32:00Z");
  const en = formatTimeParts(at, "en-US", "latn", "Asia/Riyadh");
  const ar = formatTimeParts(at, "ar", "latn", "Asia/Riyadh");
  assert.equal(en.time, ar.time);
  assert.equal(en.period, "AM");
  assert.equal(ar.period, "ص");
  // A 24-hour locale keeps its own cycle: no day period, and the figures unchanged.
  assert.equal(formatTimeParts(at, "en-GB", "latn", "Asia/Riyadh").period, "");
  // The prayer times and Ramadan's two rows go through formatTime, which carries the same choice.
  assert.equal(formatTime(at, "en-US", "latn", "Asia/Riyadh"), "3:32 AM");
  assert.equal(formatTime(at, "en-GB", "latn", "Asia/Riyadh"), "3:32");
});

test("a name in the other direction is isolated, so the comma beside it stays in the sentence", () => {
  // The Arabic weather line is «{ $temp } { $condition }، { $place }». With a Latin place the bidi algorithm resolved
  // the comma against the place and the line read "19°C غائم جزئيا ,Cairo" (2026-12-21). First-strong isolate.
  assert.equal(isolate("Boardman"), "\u2068Boardman\u2069");
  assert.equal(isolate("القاهرة"), "\u2068القاهرة\u2069");
  assert.equal(isolate(""), "");
  assert.equal(isolate(undefined), undefined);
  // And the weather line is where it is used
  const page = readFileSync(new URL("../lib/SadimHome.mjs", import.meta.url), "utf8");
  assert.match(page, /place: isolate\(place\)/);
});
