/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's dangerous sites (docs/SHIELD.md section 12): cleaning the
// sources, the bundle, the emergency file and the release gate, with no
// browser. Run: node --test tests/shield/

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LIMITS,
  emergencyDangerousList,
  emergencyNotes,
  listsForLevel,
  parseEmergency,
  parseManifest,
} from "../../components/sadimshield/SadimShieldRules.sys.mjs";
import {
  DangerSet,
  MAX_EXPRESSIONS,
  allowlisted,
  cleanDangerous,
  cleanHost,
  cleanHosts,
  cleanLinks,
  isBroadLink,
  linkHash,
  linkKey,
  normalLink,
  parseAllowlist,
  urlExpressions,
} from "../../shield/tools/dangerous.mjs";
import { buildManifest } from "../../shield/tools/build.mjs";
import { buildEmergency } from "../../shield/tools/emergency.mjs";
import { fetchList, refusedHost } from "../../shield/tools/fetch.mjs";
import { signPayload, testPrivateKey, verifyFile } from "../../shield/tools/sign.mjs";
import { readFileSync } from "node:fs";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const DAY = 86400e3;
const ALLOW = parseAllowlist("# comment\ngoogle.com\n.github.io\n.pages.dev\n");

const source = (id, entries) => ({
  id,
  title: id,
  category: "dangerous",
  trusted: false,
  entries,
  url: `https://lists.example/${id}.txt`,
  source: "https://lists.example/",
  licence: "MIT",
  licenceUrl: "https://lists.example/LICENSE",
  notice: "MIT License. Copyright (c) 2026 Example\nPermission is hereby granted.",
});

test("a link key and its hash match danger.rs", () => {
  // components/sadimshield/rust/core/src/tests.rs checks the same value.
  assert.equal(linkKey("https://a.example/x"), "a.example/x");
  assert.equal(linkHash("a.example/x"), "=787dfc968ff5bde6");
  assert.equal(linkKey("HTTP://User:pw@A.Example/"), "a.example");
  assert.equal(linkKey("https://a.example/?q=1#frag"), "a.example/?q=1");
  // Safe Browsing leaves the port out of an expression, and so does this.
  assert.equal(linkKey("https://a.example:8443/p"), "a.example/p");
  assert.equal(linkKey("https://a.example?q"), "a.example/?q");
  assert.equal(linkKey("ftp://a.example/x"), null);
  assert.equal(linkKey("a.example/x"), null);
  // The browser's form of the address: punycode, default port dropped.
  assert.equal(normalLink("https://BÜCHER.example:443/a b").href, "https://xn--bcher-kva.example/a%20b");
  assert.equal(normalLink("ftp://x.example/"), null);
});

test("hosts are cleaned: invalid, IP, single labels, the allowlist", () => {
  assert.equal(cleanHost("Login-Bank.Example."), "login-bank.example");
  assert.equal(cleanHost("0.0.0.0 bad.example"), "bad.example");
  assert.equal(cleanHost("bücher.example"), "xn--bcher-kva.example");
  for (const bad of ["http://x.example/", "x.example?", "a..b", ".a.b", "a b.example", "%20x.example"]) {
    assert.equal(cleanHost(bad), null, bad);
  }
  // A plain host: it, everything under it and its parents stay.
  assert.ok(allowlisted("google.com", ALLOW));
  assert.ok(allowlisted("sites.google.com", ALLOW));
  assert.ok(allowlisted("com", ALLOW));
  // A shared host: it stays, its users' sites do not.
  assert.ok(allowlisted("github.io", ALLOW));
  assert.ok(!allowlisted("phish.github.io", ALLOW));
  assert.ok(!allowlisted("notgoogle.com", ALLOW));
  const text = [
    "# comment",
    "! comment",
    "bad.example",
    "BAD.example",
    "1.2.3.4",
    "localhost",
    "sites.google.com",
    "github.io",
    "phish.github.io",
    "sub.bad.example",
    "http://x.example/",
    "",
  ].join("\n");
  const { entries, dropped } = cleanHosts(text, ALLOW);
  assert.deepEqual(entries, ["bad.example", "phish.github.io"]);
  assert.deepEqual(dropped, {
    invalid: 1,
    ip: 1,
    topDomain: 1,
    allowlisted: 2,
    duplicate: 1,
    coveredByParent: 1,
  });
});

test("links are hashed, deduplicated and dropped when a host covers them", () => {
  const listed = new Set(["bad.example"]);
  const text = [
    "https://bad.example/login",
    "https://deep.bad.example/x",
    "https://other.example/login?x=1",
    "http://other.example/login?x=1#again",
    "https://sites.google.com/",
    "https://sites.google.com/view/",
    "https://sites.google.com/view/fake-bank",
    "https://sites.google.com/view/fake-bank/",
    "https://sites.google.com/?id=1",
    "https://other.example/a/",
    "ftp://other.example/x",
  ].join("\n");
  const { entries, dropped } = cleanLinks(text, ALLOW, listed);
  // On an allowlisted host the root and a top-level directory are not kept: the
  // browser would match everything under them. A page, a deeper directory and
  // a query are. A host that is not allowlisted keeps its directories.
  assert.deepEqual(entries, [
    linkHash("other.example/login?x=1"),
    linkHash("sites.google.com/view/fake-bank"),
    linkHash("sites.google.com/view/fake-bank/"),
    linkHash("sites.google.com/?id=1"),
    linkHash("other.example/a/"),
  ]);
  assert.deepEqual(dropped, { invalid: 1, coveredByHost: 2, allowlistedRoot: 2, duplicate: 1 });
  assert.ok(entries.every(e => /^=[0-9a-f]{16}$/.test(e)));
});

test("a link names more than one page when it is a root or a top-level directory", () => {
  for (const broad of ["https://a.example/", "https://a.example", "https://a.example/view/", "http://a.example//view//"]) {
    assert.ok(isBroadLink(broad), broad);
  }
  for (const narrow of [
    "https://a.example/page",
    "https://a.example/view/page.html",
    "https://a.example/view/deeper/",
    "https://a.example/?id=1",
    "https://a.example/view/?id=1",
    "ftp://a.example/",
  ]) {
    assert.ok(!isBroadLink(narrow), narrow);
  }
});

test("a cleaned list carries its notice and its drop counts", () => {
  const sources = [source("links", "links"), source("hosts", "hosts")];
  const texts = new Map([
    ["hosts", "bad.example\n1.2.3.4\n"],
    ["links", "https://bad.example/a\nhttps://x.example/a\n"],
  ]);
  const out = cleanDangerous(sources, texts, ALLOW);
  // Hosts go first even when listed after, so links see them.
  assert.equal(out.get("links").dropped.coveredByHost, 1);
  assert.equal(out.get("links").kept, 1);
  const hosts = out.get("hosts").text;
  assert.match(hosts, /^# Sadim SShield dangerous list hosts/);
  assert.match(hosts, /^# Permission is hereby granted\.$/m);
  assert.match(hosts, /^# Kept 1; dropped invalid 0, ip 1, /m);
  assert.match(hosts, /^bad\.example$/m);
  assert.throws(() => cleanDangerous([{ ...source("x", "hosts"), entries: "rules" }], texts, ALLOW), /entries/);
  assert.throws(() => cleanDangerous([source("gone", "hosts")], texts, ALLOW), /not downloaded/);
});

test("the bundle ships cleaned dangerous lists with their drops", () => {
  const sources = [
    {
      ...source("ads", "hosts"),
      category: "ads",
    },
    source("phish-hosts", "hosts"),
    source("phish-links", "links"),
  ];
  const texts = new Map([
    ["ads", "||ads.example^\n"],
    ["phish-hosts", "bad.example\nsites.google.com\n"],
    ["phish-links", "https://bad.example/x\nhttps://y.example/x\n"],
  ]);
  const { manifest, files } = buildManifest({
    sources,
    texts,
    canaries: { block: [], allow: [] },
    now: NOW,
    allowlist: ALLOW,
  });
  const hosts = manifest.lists.find(l => l.id == "phish-hosts");
  assert.equal(hosts.rules, 1);
  assert.deepEqual(hosts.dropped, {
    invalid: 0,
    ip: 0,
    topDomain: 0,
    allowlisted: 1,
    duplicate: 0,
    coveredByParent: 0,
  });
  assert.equal(manifest.lists.find(l => l.id == "ads").dropped, undefined);
  assert.doesNotMatch(files.get(hosts.sha256), /sites\.google\.com/);
  const links = manifest.lists.find(l => l.id == "phish-links");
  assert.match(files.get(links.sha256), /^=[0-9a-f]{16}$/m);
  // A dangerous list may be larger than a filter list, never past its limit.
  const big = new Map(texts).set("phish-hosts", `${Array.from({ length: 30 }, (_, i) => `h${i}.example`).join("\n")}\n`);
  assert.doesNotThrow(() =>
    buildManifest({ sources, texts: big, canaries: { block: [], allow: [] }, now: NOW, allowlist: ALLOW })
  );
  const huge = { ...hosts, bytes: LIMITS.dangerousListBytes + 1 };
  assert.throws(() => parseManifest({ ...manifest, lists: [huge] }, { now: NOW }), /bad size/);
});

test("the Settings switch and the level decide the dangerous lists", () => {
  const manifest = {
    lists: [
      { id: "ads", category: "ads" },
      { id: "noise", category: "annoyances" },
      { id: "phish", category: "dangerous" },
    ],
  };
  assert.deepEqual(listsForLevel(manifest, "standard").map(l => l.id), ["ads", "phish"]);
  assert.deepEqual(listsForLevel(manifest, "strict").map(l => l.id), ["ads", "noise", "phish"]);
  assert.deepEqual(listsForLevel(manifest, "standard", [], { dangerous: false }).map(l => l.id), ["ads"]);
  assert.deepEqual(listsForLevel(manifest, "off"), []);
});

test("an urgent dangerous site travels in the emergency file", () => {
  const reason = { en: "A fake bank login", ar: "صفحة دخول مصرف مزيفة" };
  const e = buildEmergency(
    [
      { rule: "||ads.example^", reason },
      { dangerous: "Login-Bank.example", reason },
      { dangerous: "https://site.example/fake", reason },
    ],
    { serial: 2, now: NOW }
  );
  assert.equal(e.rules, "||ads.example^");
  assert.equal(e.dangerous, `login-bank.example\n${linkHash("site.example/fake")}`);
  assert.deepEqual(emergencyNotes(e, "en"), [
    "Urgent rule: A fake bank login",
    "Urgent dangerous site: A fake bank login",
    "Urgent dangerous site: A fake bank login",
  ]);
  const list = emergencyDangerousList(e);
  assert.equal(list.id, "emergency-dangerous");
  assert.equal(list.category, "dangerous");
  assert.equal(emergencyDangerousList(e, { dangerous: false }), null);
  assert.equal(emergencyDangerousList(buildEmergency([], { serial: 3, now: NOW })), null);
  assert.throws(() => buildEmergency([{ dangerous: "localhost", reason }], { serial: 4, now: NOW }), /not a host/);
  assert.throws(
    () => parseEmergency({ ...e, entries: [{ dangerous: "other.example", reason }] }, { now: NOW }),
    /does not have/
  );
  assert.throws(
    () => parseEmergency({ ...e, entries: [{ rule: "||ads.example^", dangerous: "x.example", reason }] }, { now: NOW }),
    /not both/
  );
});

test("a signed bundle with a dangerous list verifies, and goes stale", async () => {
  const sources = [source("phish", "hosts")];
  const { manifest } = buildManifest({
    sources,
    texts: new Map([["phish", "bad.example\n"]]),
    canaries: { block: [], allow: [] },
    now: NOW,
    allowlist: ALLOW,
  });
  const envelope = signPayload(testPrivateKey(), manifest);
  assert.match(await verifyFile(envelope, { test: true, now: NOW + DAY }), /^ok: bundle 1, 1 lists/);
  await assert.rejects(verifyFile(envelope, { test: true, now: NOW + 31 * DAY }), /expired/);
  // Only the pinned keys verify a release's file, and none are pinned yet.
  await assert.rejects(verifyFile(envelope, { now: NOW + DAY }), /no pinned key/);
});

test("lists from refused hosts are never fetched, matched on the host", async () => {
  for (const url of [
    "https://urlhaus.abuse.ch/downloads/text/",
    "https://abuse.ch/feed.txt",
    "https://threatfox.abuse.ch/export/",
    "https://openphish.com/feed.txt",
    "https://www.openphish.com/feed.txt",
    "https://safebrowsing.googleapis.com/v4/threatLists",
    "https://URLHAUS.ABUSE.CH./x",
  ]) {
    assert.ok(refusedHost(url), url);
    await assert.rejects(
      fetchList({ id: "x", url }, "", () => assert.fail("fetched")),
      /are not shipped/,
      url
    );
  }
  for (const url of [
    "https://notabuse.ch/list.txt",
    "https://abuse.ch.example/list.txt",
    "https://notopenphish.com/feed.txt",
    "https://googleapis.com/x",
    "https://raw.githubusercontent.com/abuse.ch/list.txt",
    "not a url",
  ]) {
    assert.equal(refusedHost(url), null, url);
  }
  // No shipped source is on a refused host, and the licence-refused URLhaus list is gone.
  const sources = JSON.parse(readFileSync(new URL("../../shield/sources.json", import.meta.url))).lists;
  for (const source of sources.filter(s => s.url)) {
    assert.equal(refusedHost(source.url), null, source.id);
  }
  assert.ok(!sources.some(s => s.id == "urlhaus"));
});

test("the shipped allowlist parses and keeps the shared hosts' users listable", () => {
  const allow = parseAllowlist(readFileSync(new URL("../../shield/allowlist.txt", import.meta.url), "utf8"));
  assert.ok(allow.whole.has("google.com"));
  for (const shared of ["github.io", "pages.dev", "000webhostapp.com", "workers.dev", "sharepoint.com"]) {
    assert.ok(allow.shared.has(shared), shared);
    assert.ok(allowlisted(shared, allow), shared);
    assert.ok(!allowlisted(`phish.${shared}`, allow), shared);
  }
  // Sadim's own servers are never blocked whole.
  assert.ok(allowlisted("sadimbrowser.sqr.workers.dev", allow));
  assert.ok(allowlisted("sadim-shield.sqr.workers.dev", allow));
  assert.throws(() => parseAllowlist("http://x.example/\n"), /bad line/);
});

const vectors = JSON.parse(readFileSync(new URL("./vectors/url-expressions.json", import.meta.url), "utf8"));

test("URL expressions are Safe Browsing's host suffixes by path prefixes", () => {
  // components/sadimshield/rust/core/src/tests.rs runs the same file.
  assert.ok(vectors.expressions.length > 20);
  for (const { url, expressions } of vectors.expressions) {
    assert.deepEqual(urlExpressions(url), expressions, url);
    assert.ok(expressions.length <= MAX_EXPRESSIONS, url);
    assert.equal(new Set(expressions).size, expressions.length, `${url} has no repeats`);
  }
  assert.equal(MAX_EXPRESSIONS, 30);
  // The exact link is the first expression, and nothing else changes its key.
  assert.equal(linkKey("http://a.b.c/1/2.html?param=1"), "a.b.c/1/2.html?param=1");
  for (const { key, line } of vectors.hashes) {
    assert.equal(linkHash(key), line, key);
  }
});

test("a listed link or directory is matched under other queries, hosts and files", () => {
  const { hosts, links, lines, hits, misses } = vectors.lookup;
  // The lines the list builder writes for the addresses are the lines the Rust
  // suite loads, so the two hash the same way.
  assert.deepEqual(
    links.map(link => linkHash(linkKey(normalLink(link).href))),
    lines
  );
  const set = new DangerSet([{ id: "phish", text: `${hosts.join("\n")}\n${lines.join("\n")}\n` }]);
  for (const { url, host, entry } of hits) {
    assert.deepEqual(set.find(host, url), { list: "phish", entry }, url);
  }
  for (const { url, host } of misses) {
    assert.equal(set.find(host, url), null, url);
  }
});

test("the first list to name an entry is credited, and bad lines are skipped", () => {
  const line = linkHash("a.example/x");
  const set = new DangerSet([
    { id: "one", text: `# comment\n${line}\nbad.example\n=zz\nnot a host\n` },
    { id: "two", text: `${line}\nbad.example\n=${"0".repeat(16)}\n` },
  ]);
  assert.deepEqual(set.find("a.example", "https://a.example/x?y=1"), { list: "one", entry: "link" });
  assert.deepEqual(set.find("www.bad.example.", "https://www.bad.example./"), { list: "one", entry: "bad.example" });
  assert.equal(set.find("a.example", "https://a.example/"), null);
  assert.equal(new DangerSet([]).find("a.example", "https://a.example/x"), null);
});
