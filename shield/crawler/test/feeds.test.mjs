/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchText, newEntries, parseFeed, refusedHost, seenKey } from "../src/feeds.mjs";
import { NOW } from "./helpers.mjs";
import { parseReports } from "../src/reports.mjs";

test("a hosts feed is read in plain and hosts-file form", () => {
  const text = "# comment\n\nBad.Example.COM\n0.0.0.0 worse.example.net\n*.wild.example.org\nnot a host\n";
  assert.deepEqual(parseFeed(text, "hosts").map(e => e.host), ["bad.example.com", "worse.example.net", "wild.example.org"]);
});

test("a urls feed keeps the address and drops anything that is not http", () => {
  const text = "http://bad.example.com/a.exe\nftp://x.example.com/\njavascript:alert(1)\nhttps://worse.example.net/p?q=1\n";
  const e = parseFeed(text, "urls");
  assert.deepEqual(e.map(x => x.host), ["bad.example.com", "worse.example.net"]);
  assert.equal(e[1].url, "https://worse.example.net/p?q=1");
});

test("new entries are those not seen; the first read is a baseline with a small sample", () => {
  const entries = Array.from({ length: 40 }, (_, i) => ({ host: `h${i}.example.com`, url: `https://h${i}.example.com/` }));
  const first = newEntries(entries, undefined, { sample: 5, seed: 1 });
  assert.equal(first.fresh.length, 5);
  assert.equal(first.seen.size, 40);
  assert.deepEqual(newEntries(entries, undefined, { sample: 5, seed: 1 }).fresh, first.fresh);
  const more = [...entries, { host: "new.example.com", url: "https://new.example.com/" }, { host: "new.example.com", url: "https://new.example.com/again" }];
  const second = newEntries(more, first.seen);
  assert.deepEqual(second.fresh.map(e => e.host), ["new.example.com"]);
  assert.equal(second.seen.has(seenKey("new.example.com")), true);
  assert.equal(seenKey("a.example.com").length, 16);
});

test("reports are leads: parsed, deduplicated and never trusted", () => {
  const lines = [
    '{"url":"https://phish.example.com/login","type":"dangerous","at":"2026-12-11T10:00:00Z"}',
    '{"url":"https://phish.example.com/other","type":"dangerous"}',
    '{"url":"https://fine.example.org/","type":"not-dangerous"}',
    '{"url":"javascript:alert(1)","type":"dangerous"}',
    '{"url":"https://odd.example.org/","type":"unknown-kind"}',
    "not json",
  ].join("\n");
  const r = parseReports(lines, { now: NOW });
  assert.deepEqual(r.dangerous.map(x => x.host), ["phish.example.com"]);
  assert.equal(r.dangerous[0].at, "2026-12-11T10:00:00.000Z");
  assert.deepEqual(r.notDangerous.map(x => x.host), ["fine.example.org"]);
  assert.equal(r.dropped, 4);
  const arr = parseReports(JSON.stringify([{ url: "https://a.example.com/", kind: "phishing" }, { url: "https://b.example.com/", report: "false-positive" }]), { now: NOW });
  assert.equal(arr.dangerous.length, 1);
  assert.equal(arr.notDangerous.length, 1);
});

test("sources Sadim may not use are refused before any request", async () => {
  assert.equal(refusedHost("https://urlhaus.abuse.ch/downloads/text_online/"), "abuse.ch");
  assert.equal(refusedHost("https://openphish.com/feed.txt"), "openphish.com");
  assert.equal(refusedHost("https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/x.txt"), null);
  await assert.rejects(fetchText("https://urlhaus.abuse.ch/downloads/text_online/"), /not a source/);
});
