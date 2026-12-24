/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's bundle rules and publishing tools, with no browser.
// Run: node --test tests/shield/

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BundleError,
  LIMITS,
  TEST_PUBLIC_KEY,
  failedCanaries,
  hidingSheet,
  inRollout,
  isNewer,
  listsForLevel,
  parseEmergency,
  parseManifest,
  sha256Hex,
  shrunkLists,
  siteOf,
  splitSelectors,
  updateNotes,
  emergencyNotes,
  verifyEnvelope,
} from "../../components/sadimshield/SadimShieldRules.sys.mjs";
import { GENERIC_NAMES, clipNames } from "../../components/sadimshield/SadimShieldGeneric.sys.mjs";
import { rawPublicKey, signPayload, testPrivateKey, verifyFile } from "../../shield/tools/sign.mjs";
import { buildManifest, diffRules, refuseListUrl, ruleDomain, ruleLines } from "../../shield/tools/build.mjs";
import { buildEmergency } from "../../shield/tools/emergency.mjs";
import { buildFeed } from "../../shield/tools/feed.mjs";
import { fetchList, readLocalList, refusedHost } from "../../shield/tools/fetch.mjs";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const DAY = 86400e3;

const SOURCES = [
  {
    id: "ads",
    title: "Ad list",
    category: "ads",
    trusted: false,
    source: "https://lists.example/",
    licence: "CC0-1.0",
    licenceUrl: "https://lists.example/licence",
  },
  {
    id: "track",
    title: "Tracker list",
    category: "trackers",
    trusted: false,
    source: "https://lists.example/",
    licence: "CC0-1.0",
    licenceUrl: "https://lists.example/licence",
  },
  {
    id: "noise",
    title: "Annoyance list",
    category: "annoyances",
    trusted: true,
    source: "https://lists.example/",
    licence: "CC0-1.0",
    licenceUrl: "https://lists.example/licence",
  },
];
const CANARIES = {
  block: [{ list: "ads", url: "https://ads.example/a.js", source: "https://site.example/", type: "script" }],
  allow: [{ url: "https://site.example/", source: "https://site.example/", type: "document" }],
};

function texts(extra = {}) {
  return new Map(
    Object.entries({
      ads: "! Title: Ads\n||ads.example^\n||banner.example^$image\nsite.example##.ad\n",
      track: "||track.example^$third-party\n",
      noise: "##.cookie-notice\n",
      ...extra,
    })
  );
}

function bundle(opts = {}) {
  return buildManifest({ sources: SOURCES, texts: texts(), canaries: CANARIES, now: NOW, ...opts });
}

test("the TEST key in the rules is the one the tools sign with", () => {
  assert.equal(rawPublicKey(testPrivateKey()), TEST_PUBLIC_KEY);
});

test("a signed manifest verifies with the TEST key and parses", async () => {
  const { manifest } = bundle();
  const text = signPayload(testPrivateKey(), manifest);
  const verified = await verifyEnvelope(text, [TEST_PUBLIC_KEY], LIMITS.manifestBytes);
  assert.deepEqual(verified.payload, manifest);
  assert.equal(parseManifest(verified.payload, { now: NOW }).serial, 1);
  assert.match(await verifyFile(text, { test: true, now: NOW }), /^ok: bundle 1, 3 lists/);
});

test("signatures fail closed", async () => {
  const { manifest } = bundle();
  const text = signPayload(testPrivateKey(), manifest);
  // No keys: nothing verifies, as in a build with no pinned key.
  assert.equal(await verifyEnvelope(text, [], LIMITS.manifestBytes), null);
  // Another key.
  const { privateKey } = generateKeyPairSync("ed25519");
  assert.equal(await verifyEnvelope(text, [rawPublicKey(privateKey)], LIMITS.manifestBytes), null);
  // A changed payload.
  const envelope = JSON.parse(text);
  const tampered = { ...manifest, serial: 99 };
  envelope.payload = Buffer.from(JSON.stringify(tampered)).toString("base64");
  assert.equal(await verifyEnvelope(JSON.stringify(envelope), [TEST_PUBLIC_KEY], LIMITS.manifestBytes), null);
  // Too large, not JSON, wrong version, bad base64, a broken key.
  assert.equal(await verifyEnvelope(text, [TEST_PUBLIC_KEY], 10), null);
  assert.equal(await verifyEnvelope("not json", [TEST_PUBLIC_KEY], 1e6), null);
  assert.equal(await verifyEnvelope(JSON.stringify({ ...JSON.parse(text), v: 2 }), [TEST_PUBLIC_KEY], 1e6), null);
  assert.equal(await verifyEnvelope(JSON.stringify({ v: 1, payload: "%%%", signature: "%%%" }), [TEST_PUBLIC_KEY], 1e6), null);
  assert.ok(await verifyEnvelope(text, ["broken", TEST_PUBLIC_KEY], LIMITS.manifestBytes), "a bad key is skipped");
  await assert.rejects(verifyFile(text, { test: false, now: NOW }), /no pinned key/);
});

// The update key signs the blocking lists and nothing else: the stand-ins and
// scriptlets are code that runs in pages, so they travel with the browser
// build (components/sadimshield/resources/generated.mjs) and never with a
// signed bundle (docs/SHIELD.md section 6.7). The property is asserted in both
// directions, because either half missing is the failure: a tool that can put
// a resources file in a signed bundle, or a manifest check that refuses the
// bundle already deployed.
test("a bundle that names resources is checked, and this build still ships one", () => {
  // Upstream's build refuses a resources file: the update key signs lists only
  // (SShield-Extended docs/SHIELD.md section 6.7). Sadim keeps it in the bundle
  // until a browser build that reads the stand-ins from its own copy has shipped,
  // which is the delta recorded in scripts/upstream-delta.json; this test states
  // the delta rather than upstream's refusal, so the day the delta goes the test
  // has to go with it.
  assert.doesNotThrow(() => bundle({ resources: "[]" }));

  // What the deployed bundle still says: checked for shape and size. A
  // malformed one is still refused.
  const carrying = structuredClone(bundle().manifest);
  carrying.resources = {
    path: "files/x.json",
    sha256: "a".repeat(64),
    bytes: 2,
    source: "https://github.com/gorhill/uBlock/tree/1.77.4",
    licence: "GPL-3.0",
    licenceUrl: "https://github.com/gorhill/uBlock/blob/1.77.4/LICENSE.txt",
  };
  assert.equal(parseManifest(carrying, { now: NOW }).resources.bytes, 2);
  assert.throws(
    () => parseManifest({ ...structuredClone(carrying), resources: { path: "files/x.json", bytes: 2 } }, { now: NOW }),
    /resources/
  );
});

test("the manifest's checks name the first problem", () => {
  const good = bundle().manifest;
  const bad = (change, pattern) =>
    assert.throws(() => parseManifest({ ...structuredClone(good), ...change }, { now: NOW }), e => {
      assert.ok(e instanceof BundleError);
      assert.match(e.message, pattern);
      return true;
    });
  bad({ format: 2 }, /format/);
  bad({ serial: 0 }, /serial/);
  bad({ serial: 1.5 }, /serial/);
  bad({ issued: "yesterday" }, /time/);
  bad({ expires: new Date(NOW - DAY).toISOString() }, /expired|not after/);
  bad({ issued: new Date(NOW + DAY).toISOString(), expires: new Date(NOW + 2 * DAY).toISOString() }, /future/);
  bad({ expires: new Date(NOW + 60 * DAY).toISOString() }, /longer than/);
  bad({ lists: [] }, /lists/);
  bad({ lists: [good.lists[0], good.lists[0]] }, /repeated/);
  bad({ lists: [{ ...good.lists[0], id: "emergency" }] }, /reserved/);
  bad({ lists: [{ ...good.lists[0], category: "politics" }] }, /category/);
  bad({ lists: [{ ...good.lists[0], path: "../../etc/passwd" }] }, /path/);
  bad({ lists: [{ ...good.lists[0], sha256: "abc" }] }, /sha256/);
  bad({ lists: [{ ...good.lists[0], bytes: LIMITS.listBytes + 1 }] }, /size/);
  bad({ lists: [{ ...good.lists[0], licenceUrl: "http://x" }] }, /licence/);
  bad({ lists: [{ ...good.lists[0], trusted: "yes" }] }, /trusted/);
  bad({ canaries: { block: [{ url: "x" }], allow: [] } }, /canary/);
  bad({ canaries: { block: [{ ...CANARIES.block[0], list: "gone" }], allow: [] } }, /canary/);
  bad({ changes: [{ list: "gone", added: 1, removed: 0 }] }, /change/);
  bad({ rollout: 0 }, /rollout/);
  bad({ rollout: 101 }, /rollout/);
  assert.throws(() => parseManifest(null), BundleError);
});

test("levels pick their lists; the user's disabled lists stay out", () => {
  const { manifest } = bundle();
  assert.deepEqual(listsForLevel(manifest, "standard").map(l => l.id), ["ads", "track"]);
  assert.deepEqual(listsForLevel(manifest, "strict").map(l => l.id), ["ads", "track", "noise"]);
  assert.deepEqual(listsForLevel(manifest, "strict", ["track"]).map(l => l.id), ["ads", "noise"]);
  assert.deepEqual(listsForLevel(manifest, "off"), []);
});

test("only a newer serial replaces the installed bundle", () => {
  assert.ok(isNewer(0, 1));
  assert.ok(isNewer(4, 5));
  assert.ok(!isNewer(5, 5));
  assert.ok(!isNewer(5, 4), "an old signed bundle cannot be served again");
  assert.ok(!isNewer(5, "6"));
});

test("a rollout takes the profiles below its percentage", () => {
  assert.ok(inRollout(undefined, 99));
  assert.ok(inRollout(10, 9));
  assert.ok(!inRollout(10, 10));
  assert.ok(inRollout(100, 99));
  assert.ok(!inRollout(10, -1));
});

test("the drop guard refuses a list that lost over 30% of its rules", () => {
  const previous = bundle();
  const before = { manifest: previous.manifest, texts: texts() };
  const lines = n => Array.from({ length: n }, (_, i) => `||r${i}.example^`).join("\n");
  const big = { manifest: bundle({ texts: texts({ ads: lines(100) }) }).manifest, texts: texts({ ads: lines(100) }) };
  assert.deepEqual(shrunkLists(big.manifest, bundle({ texts: texts({ ads: lines(70) }) }).manifest), []);
  assert.deepEqual(shrunkLists(big.manifest, bundle({ texts: texts({ ads: lines(69) }) }).manifest), ["ads"]);
  assert.throws(
    () => buildManifest({ sources: SOURCES, texts: texts({ ads: lines(50) }), previous: big, canaries: CANARIES, now: NOW }),
    /lost more than 30%/
  );
  assert.deepEqual(shrunkLists(null, previous.manifest), []);
  assert.equal(bundle({ previous: before }).manifest.serial, 2);
});

test("the bundle names files by hash and counts changes", async () => {
  const first = bundle();
  const list = first.manifest.lists[0];
  assert.equal(list.path, `files/${list.sha256}.txt`);
  assert.equal(list.sha256, await sha256Hex(first.files.get(list.sha256)));
  assert.equal(list.rules, 3, "comments and headers are not rules");
  const next = bundle({
    previous: { manifest: first.manifest, texts: texts() },
    texts: texts({ ads: "||ads.example^\n||new.example^\n||new.example^$image\nfresh.example##.ad\n" }),
  });
  const change = next.manifest.changes.find(c => c.list == "ads");
  assert.equal(change.added, 3);
  assert.equal(change.removed, 2);
  assert.deepEqual(change.domains, ["new.example", "fresh.example"]);
});

test("rule lines and domains", () => {
  assert.deepEqual([...ruleLines("! c\n[Adblock Plus 2.0]\n# hosts comment\n##.ad\n#@#.ok\n0.0.0.0 x.example\n\n")], [
    "##.ad",
    "#@#.ok",
    "0.0.0.0 x.example",
  ]);
  assert.equal(ruleDomain("||ads.example.com^"), "ads.example.com");
  assert.equal(ruleDomain("@@||ok.example/path"), "ok.example");
  assert.equal(ruleDomain("news.example,other.example##.banner"), "news.example");
  assert.equal(ruleDomain("0.0.0.0 bad.example"), "bad.example");
  assert.equal(ruleDomain("/ads/*"), null);
  assert.deepEqual(diffRules(new Set(["a"]), new Set(["a"])), { added: 0, removed: 0, domains: [] });
});

test("canaries report what failed", () => {
  const check = url => ({ block: url.includes("ads") });
  assert.deepEqual(failedCanaries(check, CANARIES), []);
  assert.deepEqual(failedCanaries(() => ({ block: false }), CANARIES), ["not blocked: https://ads.example/a.js"]);
  assert.deepEqual(failedCanaries(() => ({ block: true }), CANARIES), ["blocked: https://site.example/"]);
});

test("emergency rules carry a reason in both languages and expire soon", () => {
  const reason = { en: "A fake update page spreading malware", ar: "صفحة تحديث مزيفة تنشر برامج ضارة" };
  const e = buildEmergency([{ rule: "||bad.example^", reason }], { serial: 3, now: NOW });
  assert.equal(e.rules, "||bad.example^");
  assert.deepEqual(emergencyNotes(e, "en"), ["Urgent rule: A fake update page spreading malware"]);
  assert.deepEqual(emergencyNotes(e, "ar"), ["قاعدة عاجلة: صفحة تحديث مزيفة تنشر برامج ضارة"]);
  // An empty file withdraws every rule.
  assert.equal(buildEmergency([], { serial: 4, now: NOW }).rules, "");
  assert.throws(() => buildEmergency([{ rule: "||x.example^", reason: { en: "x" } }], { serial: 5, now: NOW }), /ar/);
  assert.throws(() => buildEmergency([], { serial: 5, hours: 24 * 15, now: NOW }), /longer than 14 days/);
  assert.throws(() => buildEmergency([{ rule: "x".repeat(LIMITS.emergencyBytes + 1), reason }], { serial: 6, now: NOW }));
  assert.throws(
    () => parseEmergency({ ...e, entries: [{ rule: "||other.example^", reason }] }, { now: NOW }),
    /does not have/
  );
});

test("update notes in English and Arabic", () => {
  const first = bundle();
  const next = bundle({
    previous: { manifest: first.manifest, texts: texts() },
    texts: texts({ ads: "||ads.example^\n||banner.example^$image\nsite.example##.ad\n||new.example^\n" }),
  }).manifest;
  assert.deepEqual(updateNotes(next, "en"), ["Ad list: 1 new rule. Affects new.example"]);
  assert.deepEqual(updateNotes(next, "ar"), ["Ad list: قاعدة جديدة واحدة. تشمل new.example"]);
  const same = bundle({ previous: { manifest: first.manifest, texts: texts() } }).manifest;
  assert.deepEqual(updateNotes(same, "en"), ["No rule changes; the file was signed again"]);
  assert.deepEqual(updateNotes(same, "ar"), ["لا تغيير في القواعد؛ وُقّع الملف من جديد"]);
  const many = { ...next, changes: [{ list: "ads", added: 1234, removed: 5, domains: [] }] };
  assert.deepEqual(updateNotes(many, "en"), ["Ad list: 1,234 new, 5 removed"]);
  assert.match(updateNotes(many, "ar")[0], /^Ad list: 1,234 جديدة، وحُذفت 5$/);
});

test("every rule count gets both languages and the plural form its count asks for", () => {
  // The update log's lines are generated in the feed tool, not translated in the browser, so nothing else checks
  // them: a missing Arabic line, an English word inside one, or the wrong plural would ship inside the signed
  // manifest and only a reader would notice.
  const base = bundle().manifest;
  const counts = [1, 2, 3, 10, 11, 100, 1234];
  // The Arabic noun form each plural category asks for, from Intl.PluralRules: one, two, few, many and other.
  const arabicForm = { one: "قاعدة جديدة واحدة", two: "قاعدتان جديدتان", few: "قواعد جديدة", many: "قاعدة جديدة", other: "قاعدة جديدة" };
  for (const n of counts) {
    const manifest = { ...base, changes: [{ list: "ads", added: n, removed: 0, domains: [] }] };
    const en = updateNotes(manifest, "en");
    const ar = updateNotes(manifest, "ar");
    assert.equal(en.length, 1, String(n));
    assert.equal(ar.length, 1, String(n));
    const category = new Intl.PluralRules("ar").select(n);
    assert.ok(ar[0].includes(arabicForm[category]), `${n} (${category}): ${ar[0]}`);
    // The list's title comes from the manifest and is not ours to translate; everything after it is.
    const arBody = ar[0].replace(/^Ad list: /, "");
    assert.doesNotMatch(arBody, /[A-Za-z]{3,}/, `${n}: an English word in the Arabic line: ${ar[0]}`);
    assert.doesNotMatch(en[0], /[\u0600-\u06ff]/, `${n}: an Arabic word in the English line: ${en[0]}`);
    // Arabic writes one and two as words ("قاعدة جديدة واحدة", "قاعدتان جديدتان") and a figure from three up.
    if (["few", "many", "other"].includes(category)) {
      assert.ok(ar[0].includes(new Intl.NumberFormat("ar").format(n)), `${n}: the count in the reader's digits: ${ar[0]}`);
    }
    assert.ok(en[0].includes(new Intl.NumberFormat("en").format(n)), `${n}: the count in the reader's digits: ${en[0]}`);
  }
  // Removals are the other branch, and the one an Arabic plural is easiest to get wrong.
  for (const n of counts) {
    const manifest = { ...base, changes: [{ list: "ads", added: 0, removed: n, domains: [] }] };
    const ar = updateNotes(manifest, "ar");
    const en = updateNotes(manifest, "en");
    assert.match(ar[0], /^Ad list: /, String(n));
    if (!["one", "two"].includes(new Intl.PluralRules("ar").select(n))) {
      assert.ok(ar[0].includes(new Intl.NumberFormat("ar").format(n)), `${n}: ${ar[0]}`);
    }
    assert.ok(en[0].includes(String(new Intl.NumberFormat("en").format(n))), `${n}: ${en[0]}`);
  }
});

test("the feed lists updates newest first, in both languages", () => {
  const first = bundle().manifest;
  const reason = { en: "Scam", ar: "احتيال" };
  const e = buildEmergency([{ rule: "||bad.example^", reason }], { serial: 1, now: NOW + 3600e3 });
  const feed = buildFeed([first, e], NOW + 7200e3);
  assert.equal(feed.format, 1);
  assert.deepEqual(feed.updates.map(u => u.kind), ["emergency", "bundle"]);
  assert.deepEqual(Object.keys(feed.updates[1].notes), ["en", "ar"]);
  assert.equal(feed.updates[1].lists.length, 3);
});

test("the fetcher sends the ETag and refuses web pages and plain http", async () => {
  const seen = [];
  const fake = (body, status = 200) => async (url, init) => {
    seen.push(init.headers["If-None-Match"]);
    return new Response(status == 304 ? null : body, { status, headers: { etag: '"v2"' } });
  };
  const source = { id: "x", url: "https://lists.example/x.txt" };
  assert.deepEqual(await fetchList(source, '"v1"', fake("", 304)), { unchanged: true });
  assert.deepEqual(await fetchList(source, "", fake("||a.example^\n")), { text: "||a.example^\n", etag: '"v2"' });
  assert.deepEqual(seen, ['"v1"', undefined]);
  await assert.rejects(fetchList(source, "", fake("<!DOCTYPE html><p>oops")), /web page/);
  await assert.rejects(fetchList(source, "", fake("gone", 404)), /HTTP 404/);
  await assert.rejects(fetchList({ id: "y", url: "http://lists.example/y.txt" }), /https/);
});

test("hiding rules: plain CSS goes into a style sheet, the rest is procedural", () => {
  const { css, procedural } = splitSelectors([".ad", "div:has-text(Sponsored)", "#top > .banner", ".x:upward(2)"]);
  assert.deepEqual(css, [".ad", "#top > .banner"]);
  assert.deepEqual(procedural, ["div:has-text(Sponsored)", ".x:upward(2)"]);
  assert.equal(hidingSheet([".a", ".b"]), ".a,\n.b { display: none !important; }");
  assert.equal(hidingSheet([".a { color: red }", "</style>"]), "", "a rule cannot close the block");
  assert.equal(hidingSheet(Array.from({ length: 130 }, (_, i) => `.c${i}`)).split("}").length - 1, 3);
});

test("the per-site switch keys on scheme and host", () => {
  assert.equal(siteOf("https://news.example:8443/a?b"), "https://news.example:8443");
  assert.equal(siteOf("http://example.com/"), "http://example.com");
  assert.equal(siteOf("about:blank"), null);
  assert.equal(siteOf("not a url"), null);
});

test("the build refuses list URLs on abuse.ch and openphish.com", () => {
  for (const url of [
    "https://urlhaus.abuse.ch/downloads/text_online/",
    "https://abuse.ch/blocklist.txt",
    "https://feodotracker.abuse.ch/list.txt",
    "https://URLHAUS.ABUSE.CH./x",
    "https://openphish.com/feed.txt",
    "https://www.openphish.com/feed.txt",
  ]) {
    assert.throws(() => refuseListUrl("bad", url), /list bad: .* is not allowed/, url);
    assert.throws(
      () => buildManifest({ sources: [{ ...SOURCES[0], url }], texts: texts(), canaries: CANARIES, now: NOW }),
      /is not allowed/,
      url
    );
  }
  for (const url of [
    "https://easylist.to/easylist/easylist.txt",
    "https://ublockorigin.github.io/uAssetsCDN/filters/badware.min.txt",
    "https://notabuse.ch/list.txt",
    "https://abuse.ch.example.com/list.txt",
    "https://example.com/openphish.com",
  ]) {
    assert.doesNotThrow(() => refuseListUrl("ok", url), url);
  }
});

test("a list kept in the repository is read from filters/ only", () => {
  const root = fileURLToPath(new URL("../../shield/", import.meta.url));
  const text = readLocalList({ id: "p", file: "filters/sshield-tracking-params.txt" }, root);
  assert.ok(ruleLines(text).has("$removeparam=li_fat_id"));
  for (const file of ["sources.json", "filters/../sources.json", "/etc/passwd", "filters", "filtersx/a.txt"]) {
    assert.throws(() => readLocalList({ id: "p", file }, root), /is not under filters\//, file);
  }
});

test("the shipped sources and canaries are well formed", () => {
  const sources = JSON.parse(readFileSync(new URL("../../shield/sources.json", import.meta.url))).lists;
  const ids = new Set(sources.map(s => s.id));
  assert.equal(ids.size, sources.length);
  for (const s of sources) {
    assert.match(s.licenceUrl, /^https:\/\//, s.id);
    assert.ok(["ads", "trackers", "harmful", "annoyances", "fixes", "dangerous"].includes(s.category), s.id);
    // SShield's own lists are files in this repository, read by tools/fetch.mjs.
    if (s.file) {
      assert.equal(s.url, undefined, s.id);
      assert.equal(s.licence, "MPL-2.0", s.id);
      assert.match(readLocalList(s, fileURLToPath(new URL("../../shield/", import.meta.url))), /^! License: MPL-2\.0/m, s.id);
      continue;
    }
    assert.match(s.url, /^https:\/\//, s.id);
    assert.equal(refusedHost(s.url), null, s.id);
    if (s.category == "dangerous") {
      assert.ok(["hosts", "links"].includes(s.entries), s.id);
      // Third-party lists are MIT; SShield's own crawler list is Sadim's MPL-2.0.
      assert.match(s.notice, s.licence == "MPL-2.0" ? /Mozilla Public License, v\. 2\.0/ : /Permission is hereby granted/, s.id);
    }
    // Licence choices of docs/SHIELD.md 4.2: these lists are never shipped.
    assert.doesNotMatch(s.url, /pgl\.yoyo|disconnect|duckduckgo|openphish/i, s.id);
    assert.doesNotThrow(() => refuseListUrl(s.id, s.url), s.id);
    // Dropped 2026-12-11: its data comes from URLhaus, whose terms allow
    // not-for-profit use only (docs/SHIELD.md section 4.3).
    assert.notEqual(s.id, "urlhaus");
    assert.doesNotMatch(s.url, /urlhaus/i, s.id);
  }
  const canaries = JSON.parse(readFileSync(new URL("../../shield/canaries.json", import.meta.url)));
  for (const c of [...canaries.block, ...canaries.allow]) {
    assert.ok(!c.list || ids.has(c.list), c.url);
  }
});

test("the generic lookup takes at most 1,000 names from a frame, each at most 256 characters", () => {
  // The page chooses its class names and ids; the parent process hashes what it gets.
  assert.deepEqual(GENERIC_NAMES, { maxNames: 1000, maxChars: 256 });
  assert.deepEqual(clipNames(["ad", "x".repeat(256), "y".repeat(257), "", 7, null, "banner"]), ["ad", "x".repeat(256), "banner"]);
  assert.deepEqual(clipNames("ad"), []);
  assert.deepEqual(clipNames(undefined), []);
  assert.equal(clipNames(Array.from({ length: 5000 }, (_, i) => `c${i}`)).length, 1000);
  // Long names do not use up the 1,000 places.
  const names = [...Array.from({ length: 2000 }, () => "z".repeat(10_000)), "kept"];
  assert.deepEqual(clipNames(names), ["kept"]);
  assert.deepEqual(clipNames([".".concat("x".repeat(256))], GENERIC_NAMES.maxChars + 1), [".".concat("x".repeat(256))]);
});
