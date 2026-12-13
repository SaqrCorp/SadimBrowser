/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The two protection blocks' numbers (SadimHomeProtection.mjs): SShield's own decisions counted by day and site,
// Firefox's protection log read without counting SShield twice, SShield's state with its one action, and the sites
// where it is off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CATEGORIES,
  LEDGER_SITES,
  SHIELD_ACTION,
  SHOWN_SITES,
  barHeights,
  dayKey,
  emptyLedger,
  ledgerAdd,
  protectionView,
  readLedger,
  readNote,
  shieldState,
  siteOf,
  sortExceptions,
  trackingCounts,
  weekDays,
} from "../lib/SadimHomeProtection.mjs";

const TODAY = "2026-12-12";
const block = (category, action = "block") => ({ action, category });
const add = (ledger, note, site, today = TODAY) => ledgerAdd(ledger, { today, note, site });
const STATUS = { enabled: true, level: "standard", serial: 42, issued: "2026-12-11T00:00:00Z", expired: false, lastError: "" };

test("SShield's categories are the ones its rules name, plus other", () => {
  const rules = readFileSync(new URL("../../components/sadimshield/SadimShieldRules.sys.mjs", import.meta.url), "utf8");
  for (const category of CATEGORIES.filter(c => c !== "other")) {
    assert.match(rules, new RegExp(`\\b${category}\\b`), category);
  }
});

test("a note is read only for block, redirect and rewrite; an unknown category is other", () => {
  assert.deepEqual(readNote('{"action":"block","category":"ads","list":"x"}'), { action: "block", category: "ads" });
  assert.deepEqual(readNote({ action: "redirect", category: "trackers" }), { action: "redirect", category: "trackers" });
  assert.deepEqual(readNote({ action: "block", category: "__proto__" }), { action: "block", category: "other" });
  assert.equal(readNote({ action: "allow", category: "ads" }), null);
  assert.equal(readNote("{broken"), null);
  assert.equal(readNote(null), null);
});

test("every stopped request counts once, under its day and the site of its tab; a cleaned link counts apart", () => {
  const ledger = emptyLedger(TODAY);
  add(ledger, block("ads"), "www.News.example.com");
  add(ledger, block("ads"), "news.example.com");
  add(ledger, block("trackers", "redirect"), "news.example.com");
  add(ledger, block("dangerous"), "bad.example");
  add(ledger, block("trackers", "rewrite"), "shop.example");
  add(ledger, block("ads"), null);
  const row = ledger.days[TODAY];
  assert.equal(row.ads, 3);
  assert.equal(row.trackers, 1);
  assert.equal(row.dangerous, 1);
  assert.equal(row.cleaned, 1);
  // A cleaned link is not a stopped request, and does not name its site
  assert.deepEqual(ledger.sites.list, { "news.example.com": 3, "bad.example": 1 });
});

test("site names are host names only: no addresses with ports, IPs, file or about pages", () => {
  assert.equal(siteOf("WWW.Example.COM"), "example.com");
  assert.equal(siteOf("sub.example.co.uk"), "sub.example.co.uk");
  for (const bad of ["localhost", "192.168.1.1", "[::1]", "example.com:8080", "", null, "a b.com", "x".repeat(250) + ".com"]) {
    assert.equal(siteOf(bad), null, String(bad));
  }
});

test("the ledger keeps seven days and today's sites; a new day starts a new site list", () => {
  const ledger = emptyLedger("2026-12-01");
  for (let d = 1; d <= 12; d++) {
    add(ledger, block("ads"), "a.example", `2026-12-${String(d).padStart(2, "0")}`);
  }
  assert.deepEqual(Object.keys(ledger.days).sort(), weekDays(TODAY));
  assert.deepEqual(ledger.sites, { day: TODAY, list: { "a.example": 1 } });
});

test("the week is seven calendar days, across a month and a year", () => {
  assert.deepEqual(weekDays("2026-03-02"), ["2026-02-24", "2026-02-25", "2026-02-26", "2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
  assert.equal(weekDays("2027-01-03")[0], "2026-12-28");
  assert.equal(dayKey(new Date(2026, 11, 12, 23, 59)), "2026-12-12");
});

test("at most LEDGER_SITES sites a day: the one with the fewest goes first", () => {
  const ledger = emptyLedger(TODAY);
  for (let i = 0; i < LEDGER_SITES; i++) {
    add(ledger, block("ads"), `s${i}.example`);
    add(ledger, block("ads"), `s${i}.example`);
  }
  add(ledger, block("ads"), "s0.example");
  add(ledger, block("ads"), "new.example");
  assert.equal(Object.keys(ledger.sites.list).length, LEDGER_SITES);
  assert.equal(ledger.sites.list["new.example"], 1);
  assert.equal(ledger.sites.list["s0.example"], 3);
});

test("a ledger read back from the profile is checked field by field", () => {
  const saved = {
    version: 1,
    days: {
      [TODAY]: { ads: 5, trackers: -3, harmful: "9", cleaned: 2.5, extra: 7 },
      "2026-01-01": { ads: 1 },
      "../x": { ads: 1 },
    },
    sites: { day: TODAY, list: { "ok.example": 4, "Bad Host": 2, "zero.example": 0 } },
  };
  const ledger = readLedger(saved, TODAY);
  assert.deepEqual(Object.keys(ledger.days), [TODAY]);
  assert.equal(ledger.days[TODAY].ads, 5);
  assert.equal(ledger.days[TODAY].trackers, 0);
  assert.equal(ledger.days[TODAY].harmful, 0);
  assert.equal(ledger.days[TODAY].cleaned, 0);
  assert.equal("extra" in ledger.days[TODAY], false);
  assert.deepEqual(ledger.sites.list, { "ok.example": 4 });
  // Yesterday's sites, a foreign file or nothing: a fresh start
  assert.deepEqual(readLedger({ ...saved, sites: { day: "2026-12-11", list: { "ok.example": 4 } } }, TODAY).sites.list, {});
  assert.deepEqual(readLedger({ version: 2 }, TODAY), emptyLedger(TODAY));
  assert.deepEqual(readLedger(null, TODAY), emptyLedger(TODAY));
});

test("SShield's state reads as Settings' status line does, and each problem has one action", () => {
  assert.equal(shieldState(STATUS), "current");
  assert.equal(shieldState({ ...STATUS, lastError: "network" }), "stale");
  assert.equal(shieldState({ ...STATUS, expired: true }), "expired");
  assert.equal(shieldState({ ...STATUS, serial: 0 }), "none");
  assert.equal(shieldState({ ...STATUS, serial: 0, lastError: "x" }), "failed");
  assert.equal(shieldState({ ...STATUS, enabled: false }), "off");
  assert.equal(shieldState(null), "unavailable");
  assert.equal(SHIELD_ACTION.off, "on");
  for (const state of ["none", "failed", "expired", "stale"]) {
    assert.equal(SHIELD_ACTION[state], "check", state);
  }
  assert.equal(SHIELD_ACTION.current, null);
});

test("Firefox's tracker row is left out while SShield works, since it holds SShield's own blocks too", () => {
  // nsITrackingDBService: 1 trackers, 2 tracking cookies, 3 cryptominers, 4 fingerprinters, 5 social, 6 suspicious
  // fingerprinters; 0 (other cookies) is never stored and is ignored here
  const rows = [
    { type: 1, count: 40 },
    { type: 2, count: 12 },
    { type: 3, count: 1 },
    { type: 4, count: 3 },
    { type: 5, count: 2 },
    { type: 6, count: 1 },
    { type: 0, count: 99 },
    { type: 2, count: -5 },
  ];
  assert.deepEqual(trackingCounts(rows, true), { trackers: 0, cookies: 12, cryptominers: 1, fingerprinters: 4, social: 2 });
  assert.equal(trackingCounts(rows, false).trackers, 40);
  assert.deepEqual(trackingCounts(null, true), { trackers: 0, cookies: 0, cryptominers: 0, fingerprinters: 0, social: 0 });
  // The ids match the interface Firefox ships
  const tdb = readFileSync(new URL("../lib/SadimHomeFeed.sys.mjs", import.meta.url), "utf8");
  assert.match(tdb, /getResultByName\("type"\)/);
});

test("sites where SShield is off: paused ones first, soonest first, then by name; only real host names", () => {
  const sorted = sortExceptions([
    { site: "b.example", until: 0 },
    { site: "a.example", until: 0 },
    { site: "late.example", until: 2000 },
    { site: "soon.example", until: 1000 },
    { site: "Bad Host", until: 0 },
  ]);
  assert.deepEqual(sorted.map(x => x.site), ["soon.example", "late.example", "a.example", "b.example"]);
});

test("the view: today's numbers by kind, the top sites, the week, Firefox's extras and the exceptions", () => {
  const ledger = emptyLedger("2026-12-10");
  add(ledger, block("ads"), "old.example", "2026-12-10");
  for (let i = 0; i < 5; i++) {
    add(ledger, block("ads"), "news.example");
  }
  add(ledger, block("trackers"), "shop.example");
  add(ledger, block("harmful"), "shop.example");
  add(ledger, block("dangerous"), "bad.example");
  add(ledger, block("annoyances"), "a.example");
  add(ledger, block("trackers", "rewrite"), "a.example");
  const view = protectionView({
    ledger,
    today: TODAY,
    status: STATUS,
    trackingRows: [{ type: 1, count: 100 }, { type: 2, count: 3 }],
    exceptions: [{ site: "x.example", until: 0 }, { site: "y.example", until: 5 }, { site: "z.example", until: 0 }, { site: "w.example", until: 0 }],
  });
  assert.equal(view.state, "current");
  assert.equal(view.action, null);
  assert.deepEqual(view.today, { stopped: 9, ads: 5, trackers: 1, dangerous: 2, other: 1, cleaned: 1 });
  assert.deepEqual(view.sites, [
    { site: "news.example", stopped: 5 },
    { site: "shop.example", stopped: 2 },
    { site: "a.example", stopped: 1 },
  ]);
  assert.equal(view.sites.length, SHOWN_SITES);
  assert.equal(view.siteCount, 4);
  assert.equal(view.week.length, 7);
  assert.equal(view.week.at(-1).stopped, 9);
  assert.equal(view.week.at(-3).stopped, 1);
  assert.equal(view.weekStopped, 10);
  assert.equal(view.tracking.trackers, 0);
  assert.equal(view.tracking.cookies, 3);
  assert.equal(view.exceptions[0].site, "y.example");
  assert.equal(view.exceptions.length, SHOWN_SITES);
  assert.equal(view.exceptionCount, 4);
});

test("a fresh profile shows zeros, never a made-up number; SShield off asks to turn it on", () => {
  const view = protectionView({ ledger: emptyLedger(TODAY), today: TODAY, status: { ...STATUS, enabled: false }, trackingRows: [], exceptions: [] });
  assert.equal(view.today.stopped, 0);
  assert.deepEqual(view.sites, []);
  assert.equal(view.weekStopped, 0);
  assert.equal(view.action, "on");
  // With SShield off, Firefox's own tracker blocks are the only ones, so they count
  const off = protectionView({ ledger: emptyLedger(TODAY), today: TODAY, status: { ...STATUS, enabled: false }, trackingRows: [{ type: 1, count: 7 }], exceptions: [] });
  assert.equal(off.tracking.trackers, 7);
});

test("the week's bars: heights of the tallest day, a small day still shows, an empty day is flat", () => {
  const week = [0, 1, 50, 100, 0, 25, 10].map((stopped, i) => ({ day: String(i), stopped }));
  assert.deepEqual(barHeights(week), [0, 0.08, 0.5, 1, 0, 0.25, 0.1]);
  assert.deepEqual(barHeights(week.map(d => ({ ...d, stopped: 0 }))), [0, 0, 0, 0, 0, 0, 0]);
});

test("no time-saved or data-saved estimate anywhere on the page", () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  for (const file of ["lib/SadimHome.mjs", "lib/SadimHomeProtection.mjs", "locales/en-US/newtab.ftl"]) {
    const text = read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(\/\/|#).*$/gm, "");
    assert.doesNotMatch(text, /time saved|bandwidth|data saved|MB saved|seconds saved/i, file);
  }
});
