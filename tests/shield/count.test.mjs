/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's blocked count (components/sadimshield/SadimShieldCount.sys.mjs), the
// number on the new tab's SShield card, this week or all time: docs/SHIELD.md
// section 7.1.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  COUNT_FILE,
  FLUSH_MS,
  PERIODS,
  emptyRecord,
  isoWeek,
  previousWeek,
  weekStart,
  countable,
  countKey,
  addCount,
  mergeCounts,
  keepWeeks,
  clearRange,
  parseRecord,
  totals,
} from "../../components/sadimshield/SadimShieldCount.sys.mjs";

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
// Noon on the device's own calendar day, so the time zone the tests run in cannot move the day
const day = (y, m, d) => new Date(y, m - 1, d, 12).getTime();

test("only a block or a stand-in counts, never a rewrite or an allow", () => {
  assert.equal(countable({ action: "block", category: "ads" }), true);
  assert.equal(countable({ action: "redirect", category: "ads" }), true);
  assert.equal(countable({ action: "rewrite", category: "trackers" }), false);
  assert.equal(countable({ action: "allow", category: "fixes" }), false);
  assert.equal(countable(null), false);
  assert.equal(countable("block"), false);
});

test("a private or Tor window's requests are never counted", () => {
  const note = { action: "block", category: "trackers" };
  assert.equal(countable(note, { isPrivate: true }), false);
  assert.equal(countable(note, { isTor: true }), false);
  assert.equal(countable(note, { isPrivate: false, isTor: false }), true);
});

test("ads, trackers and harmful keep their own numbers; annoyances, fixes and the unknown go to other", () => {
  for (const key of ["ads", "trackers", "harmful"]) {
    assert.equal(countKey(key), key);
  }
  for (const key of ["annoyances", "fixes", undefined, null, "constructor", "__proto__", "other"]) {
    assert.equal(countKey(key), "other");
  }
  const data = emptyRecord();
  addCount(data, "2026-W51", "ads");
  addCount(data, "2026-W51", "trackers", 2);
  addCount(data, "2026-W51", "annoyances");
  addCount(data, "2026-W51", "fixes");
  assert.deepEqual(data.weeks["2026-W51"], { ads: 1, trackers: 2, harmful: 0, other: 2 });
});

test("addCount refuses a bad week name or a bad number", () => {
  const data = emptyRecord();
  addCount(data, "2026-W54", "ads");
  addCount(data, "2026-W00", "ads");
  addCount(data, "example.com", "ads");
  addCount(data, "2026-W51", "ads", 0);
  addCount(data, "2026-W51", "ads", -3);
  addCount(data, "2026-W51", "ads", 1.5);
  addCount(data, "2026-W51", "ads", Number.NaN);
  assert.deepEqual(data.weeks, {});
});

test("ISO weeks on the device's calendar day, across the year's end", () => {
  assert.equal(isoWeek(day(2026, 12, 17)), "2026-W51");
  // 2026 has 53 weeks: its 1 January is a Thursday
  assert.equal(isoWeek(day(2026, 12, 28)), "2026-W53");
  assert.equal(isoWeek(day(2027, 1, 3)), "2026-W53");
  assert.equal(isoWeek(day(2027, 1, 4)), "2027-W01");
  // Monday starts the week, Sunday ends it
  assert.equal(isoWeek(day(2026, 12, 13)), "2026-W50");
  assert.equal(isoWeek(day(2026, 12, 14)), "2026-W51");
  assert.equal(isoWeek(day(2026, 1, 1)), "2026-W01");
  assert.equal(isoWeek(day(2025, 12, 29)), "2026-W01");
  assert.equal(previousWeek(day(2027, 1, 4)), "2026-W53");
});

test("only this week and last week are kept; the total keeps everything", () => {
  const data = emptyRecord();
  for (const week of ["2026-W49", "2026-W50", "2026-W51", "2026-W52"]) {
    addCount(data, week, "ads");
  }
  keepWeeks(data, day(2026, 12, 17));
  assert.deepEqual(Object.keys(data.weeks).sort(), ["2026-W50", "2026-W51"]);
  // A new week: last week's numbers stay, this week starts with none
  keepWeeks(data, day(2026, 12, 21));
  assert.deepEqual(Object.keys(data.weeks), ["2026-W51"]);
  assert.equal(totals(data, day(2026, 12, 21)), null);
  assert.deepEqual(data.total, { ads: 4, trackers: 0, harmful: 0, other: 0 });
  assert.deepEqual(totals(data, day(2026, 12, 21), "all"), { blocked: 4, harmful: 0, period: "all" });
});

test("this week or all time: the two periods, the week by default", () => {
  assert.deepEqual(PERIODS, ["week", "all"]);
  const now = day(2026, 12, 17);
  const data = emptyRecord();
  addCount(data, "2026-W50", "trackers", 30);
  addCount(data, "2026-W51", "ads", 5);
  addCount(data, "2026-W51", "harmful", 2);
  assert.deepEqual(totals(data, now), { blocked: 5, harmful: 2, period: "week" });
  assert.deepEqual(totals(data, now, "all"), { blocked: 35, harmful: 2, period: "all" });
  // An unknown period reads as the week
  assert.deepEqual(totals(data, now, "month"), { blocked: 5, harmful: 2, period: "week" });
});

test("clearing history clears the count: everything, or the weeks a range touches", () => {
  const now = day(2026, 12, 17); // Thursday of 2026-W51
  const fill = () => {
    const data = emptyRecord();
    data.total = { ads: 100, trackers: 50, harmful: 3, other: 9 }; // weeks long gone count here too
    addCount(data, "2026-W50", "ads", 10);
    addCount(data, "2026-W51", "trackers", 4);
    return data;
  };
  // Everything: no weeks, no total
  assert.deepEqual(clearRange(fill(), null, now), emptyRecord());
  // The last hour: this week only, taken out of the total too
  const hour = clearRange(fill(), [(now - 3600e3) * 1000, now * 1000], now);
  assert.deepEqual(Object.keys(hour.weeks), ["2026-W50"]);
  assert.deepEqual(hour.total, { ads: 110, trackers: 50, harmful: 3, other: 9 });
  // From before this Monday: both weeks
  assert.equal(weekStart(now), new Date(2026, 11, 14).getTime());
  const since = clearRange(fill(), [(weekStart(now) - 1) * 1000, now * 1000], now);
  assert.deepEqual(since.weeks, {});
  assert.deepEqual(since.total, { ads: 100, trackers: 50, harmful: 3, other: 9 });
  // The total never goes below zero
  const odd = emptyRecord();
  addCount(odd, "2026-W51", "ads", 5);
  odd.total.ads = 2;
  assert.equal(clearRange(odd, [now * 1000, now * 1000], now).total.ads, 0);
});

test("no zero: nothing blocked this week is null, so the card does not show", () => {
  const now = day(2026, 12, 17);
  assert.equal(totals(emptyRecord(), now), null);
  const data = emptyRecord();
  addCount(data, "2026-W51", "other", 40);
  addCount(data, "2026-W50", "ads", 9);
  assert.equal(totals(data, now), null);
  addCount(data, "2026-W51", "harmful");
  assert.deepEqual(totals(data, now), { blocked: 0, harmful: 1, period: "week" });
  addCount(data, "2026-W51", "ads", 1200);
  addCount(data, "2026-W51", "trackers", 40);
  assert.deepEqual(totals(data, now), { blocked: 1240, harmful: 1, period: "week" });
});

test("what is saved merges with what is still in memory", () => {
  const saved = emptyRecord();
  addCount(saved, "2026-W51", "ads", 3);
  const pending = emptyRecord();
  addCount(pending, "2026-W51", "ads", 2);
  addCount(pending, "2026-W51", "harmful");
  const merged = mergeCounts(mergeCounts(emptyRecord(), saved), pending);
  assert.deepEqual(merged.weeks["2026-W51"], { ads: 5, trackers: 0, harmful: 1, other: 0 });
  assert.deepEqual(merged.total, { ads: 5, trackers: 0, harmful: 1, other: 0 });
  // The originals are untouched
  assert.equal(saved.weeks["2026-W51"].ads, 3);
});

test("parseRecord keeps only week names, the four keys and whole numbers", () => {
  assert.deepEqual(parseRecord("not json"), emptyRecord());
  assert.deepEqual(parseRecord("null"), emptyRecord());
  assert.deepEqual(parseRecord(JSON.stringify({ version: 2, weeks: { "2026-W51": { ads: 1 } } })), emptyRecord());
  const parsed = parseRecord(
    JSON.stringify({
      version: 1,
      total: { ads: 900, trackers: -5, harmful: "3", site: 1 },
      weeks: {
        "2026-W51": { ads: 4, trackers: -1, harmful: 1.5, other: "9", host: "example.com" },
        "example.com": { ads: 7 },
        "__proto__": { ads: 7 },
        "2026-W50": null,
      },
    })
  );
  assert.deepEqual(parsed, {
    version: 1,
    weeks: { "2026-W51": { ads: 4, trackers: 0, harmful: 0, other: 0 } },
    total: { ads: 900, trackers: 0, harmful: 0, other: 0 },
  });
  // A total below the kept weeks is raised to them
  const low = parseRecord(JSON.stringify({ version: 1, total: { ads: 1 }, weeks: { "2026-W51": { ads: 6 } } }));
  assert.equal(low.total.ads, 6);
});

test("SadimShield counts through these rules, skips private and Tor windows, writes about once a minute and at shutdown, and clears for the Sanitizer", () => {
  const shield = read("components/sadimshield/SadimShield.sys.mjs");
  assert.equal(COUNT_FILE, "sadim-shield-count.json");
  assert.equal(FLUSH_MS, 60000);
  assert.match(shield, /const isPrivate = channel\.loadInfo\.originAttributes\.privateBrowsingId > 0;/);
  assert.match(shield, /const TOR_PREF = "sadim\.tor\.window\.instance";/);
  assert.match(shield, /if \(countable\(note, \{ isPrivate, isTor \}\)\) \{\s*addCount\(this\.#pending, isoWeek\(Date\.now\(\)\), note\.category\);/);
  assert.match(shield, /setInterval\(\(\) => this\.flushCount\(\), FLUSH_MS\)/);
  assert.match(shield, /quit\(\) \{[\s\S]*?this\.flushCount\(\);/);
  // Every change to the saved file runs in order, so a clear is never overwritten by an older write
  assert.match(shield, /this\.#writes = this\.#writes\.then\(/);
  assert.match(shield, /clearCount\(range = null\) \{\s*return this\.#write\(saved => \{[\s\S]*?clearRange\(saved, range, now\);/);
  // The Sanitizer's item, its two prefs on by default, and only in the history and shutdown groups
  const patch = read("patches/0168-sadim-shield-sanitize.patch");
  assert.match(patch, /^\+    sadimShieldCount: \{\n\+      async clear\(range\) \{\n\+        await lazy\.SadimShield\.clearCount\(range\);/m);
  assert.match(patch, /^\+            preference="privacy\.clearHistory\.sadimShieldCount"$/m);
  assert.match(patch, /^\+            preference="privacy\.clearOnShutdown_v2\.sadimShieldCount"$/m);
  assert.doesNotMatch(patch, /clearSiteData\.sadimShieldCount/);
  const prefs = read("settings/prefs.js");
  assert.match(prefs, /^pref\("privacy\.clearHistory\.sadimShieldCount", true\);$/m);
  assert.match(prefs, /^pref\("privacy\.clearOnShutdown_v2\.sadimShieldCount", true\);$/m);
  for (const locale of ["en-US", "ar"]) {
    assert.match(read(`components/sadimshield/locales/${locale}/shield.ftl`), /^sadim-shield-sanitize-count =\n    \.label = /m);
  }
  // Outside SShield's own folder, so Reset and a new list never wipe the week; nothing goes to a crash report
  assert.doesNotMatch(shield, /annotateCrashReport|CrashReporter/);
  assert.match(read("components/sadimshield/moz.build"), /"SadimShieldCount\.sys\.mjs"/);
});
