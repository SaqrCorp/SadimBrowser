/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Publishing SShield's bundle: the server's address, its Worker config, the
// sources it ships, and the tool that fetches the last bundle for the drop
// guard (shield/tools/previous.mjs, .github/workflows/shield-publish.yml).
// Run: node --test tests/shield/

import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TEST_PUBLIC_KEY } from "../../components/sadimshield/SadimShieldRules.sys.mjs";
import { prefValue } from "../../scripts/check-protection.mjs";
import { buildManifest } from "../../shield/tools/build.mjs";
import { buildEmergency } from "../../shield/tools/emergency.mjs";
import { fetchPrevious } from "../../shield/tools/previous.mjs";
import { signPayload, testPrivateKey } from "../../shield/tools/sign.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const KEYS = [TEST_PUBLIC_KEY];
const NOW = Date.parse("2026-12-11T12:00:00Z");
const ALLOW = { whole: new Set(), shared: new Set(), above: new Set() };

test("the server the browser and the gate read is the shield Worker", () => {
  const server = prefValue(read("settings/prefs.js"), "sadim.shield.server");
  assert.equal(server, "https://sadim-shield.sqr.workers.dev/");
  const config = read("shield/wrangler.toml");
  assert.match(config, /^name = "sadim-shield"$/m);
  assert.match(config, /^workers_dev = true$/m);
  assert.match(config, /^directory = "\.\/dist"$/m);
  // Assets only: no script that could run, no database.
  assert.doesNotMatch(config, /^\s*main\s*=/m);
  assert.doesNotMatch(config, /d1_databases|kv_namespaces|r2_buckets/);
});

test("the dangerous sources are Phishing.Database and SShield's own crawler", () => {
  const sources = JSON.parse(read("shield/sources.json")).lists;
  const dangerous = sources.filter(s => s.category == "dangerous");
  assert.ok(dangerous.some(s => s.url.startsWith("https://raw.githubusercontent.com/Phishing-Database/")));
  for (const s of dangerous) {
    assert.match(
      s.url,
      /^https:\/\/(raw\.githubusercontent\.com\/Phishing-Database\/Phishing\.Database\/|sadim-shield-crawler\.sqr\.workers\.dev\/verdicts\.txt$)/,
      s.id
    );
  }
  // The crawler's list adds to the others: a crawler that is down never stops
  // a publish.
  const crawler = dangerous.find(s => s.id == "crawler-dangerous");
  assert.equal(crawler.optional, true);
  assert.equal(crawler.tokenEnv, "SHIELD_CRAWLER_TOKEN");
});

test("an empty optional list is left out of the bundle, and a filled one ships", () => {
  const source = (id, extra = {}) => ({
    id,
    title: id,
    category: "dangerous",
    trusted: false,
    entries: "hosts",
    source: "https://lists.example/",
    licence: "MIT",
    licenceUrl: "https://lists.example/LICENSE",
    ...extra,
  });
  const build = crawlerText =>
    buildManifest({
      sources: [source("phish"), source("crawler", { optional: true })],
      texts: new Map([
        ["phish", "bad.example\n"],
        ["crawler", crawlerText],
      ]),
      canaries: { block: [], allow: [] },
      now: NOW,
      serial: 1,
      allowlist: ALLOW,
    }).manifest.lists.map(l => l.id);
  assert.deepEqual(build(""), ["phish"]);
  assert.deepEqual(build("worse.example\n"), ["phish", "crawler"]);
});

/** A server holding one bundle signed with the TEST key, as fetch sees it. */
function served({ tamper = false, key = testPrivateKey(), now = NOW, emergency, emergencyKey = key } = {}) {
  const sources = [
    {
      id: "phish",
      title: "Phish",
      category: "dangerous",
      trusted: false,
      entries: "hosts",
      source: "https://lists.example/",
      licence: "MIT",
      licenceUrl: "https://lists.example/LICENSE",
    },
  ];
  const { manifest, files } = buildManifest({
    sources,
    texts: new Map([["phish", "bad.example\n"]]),
    canaries: { block: [], allow: [] },
    now,
    serial: 7,
    allowlist: ALLOW,
  });
  const byPath = new Map(manifest.lists.map(l => [`/${l.path}`, files.get(l.sha256) + (tamper ? "x\n" : "")]));
  byPath.set("/manifest.json", signPayload(key, manifest));
  if (emergency) {
    byPath.set("/emergency.json", signPayload(emergencyKey, buildEmergency(emergency.entries, { serial: 3, now: NOW, ...emergency.options })));
  }
  return {
    manifest,
    fetchImpl: async url => {
      const body = byPath.get(new URL(url).pathname);
      return body === undefined
        ? { status: 404, ok: false }
        : { status: 200, ok: true, text: async () => body };
    },
  };
}

const tmp = () => mkdtempSync(join(tmpdir(), "shield-previous-"));

test("the last bundle is downloaded for build.mjs --previous", async () => {
  const { manifest, fetchImpl } = served();
  const dir = tmp();
  const got = await fetchPrevious({ server: "https://shield.test/", dir, keys: KEYS, fetchImpl });
  assert.equal(got.serial, 7);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "manifest.payload.json"), "utf8")), manifest);
  assert.match(readFileSync(join(dir, manifest.lists[0].path), "utf8"), /^# Sadim SShield dangerous list phish/);
});

test("a server with no bundle yet is not an error", async () => {
  const dir = tmp();
  const fetchImpl = async () => ({ status: 404, ok: false });
  assert.equal(await fetchPrevious({ server: "https://shield.test/", dir, keys: KEYS, fetchImpl }), null);
});

test("an unsigned, wrongly signed or altered bundle is refused", async () => {
  const dir = tmp();
  await assert.rejects(
    fetchPrevious({ server: "https://shield.test/", dir, keys: [], fetchImpl: served().fetchImpl }),
    /not signed by a pinned key/
  );
  await assert.rejects(
    fetchPrevious({ server: "https://shield.test/", dir, keys: KEYS, fetchImpl: served({ tamper: true }).fetchImpl }),
    /does not match its manifest/
  );
  await assert.rejects(
    fetchPrevious({ server: "http://shield.test/", dir, keys: KEYS, fetchImpl: served().fetchImpl }),
    /not https/
  );
});

const RULE = [{ rule: "||bad.example^", reason: { en: "Bad", ar: "سيئ" } }];

test("an emergency file in force with rules is kept for the next deploy", async () => {
  const { fetchImpl } = served({ emergency: { entries: RULE } });
  const dir = tmp();
  await fetchPrevious({ server: "https://shield.test/", dir, keys: KEYS, fetchImpl, now: NOW });
  assert.match(readFileSync(join(dir, "emergency.json"), "utf8"), /"signature"/);
});

test("an empty, expired or missing emergency file is not kept", async () => {
  for (const [emergency, now] of [
    [{ entries: [] }, NOW],
    [{ entries: RULE }, NOW + 30 * 86400e3],
    [undefined, NOW],
  ]) {
    const dir = tmp();
    await fetchPrevious({ server: "https://shield.test/", dir, keys: KEYS, fetchImpl: served({ emergency }).fetchImpl, now });
    assert.throws(() => readFileSync(join(dir, "emergency.json")), /ENOENT/);
  }
});

test("an emergency file not signed by a pinned key is refused", async () => {
  const emergencyKey = generateKeyPairSync("ed25519").privateKey;
  const { fetchImpl } = served({ emergency: { entries: RULE }, emergencyKey });
  await assert.rejects(
    fetchPrevious({ server: "https://shield.test/", dir: tmp(), keys: KEYS, fetchImpl }),
    /not signed by a pinned key/
  );
});

test("the workflow runs as often as the browser checks, on main", () => {
  const hours = prefValue(read("settings/prefs.js"), "sadim.shield.checkHours");
  assert.equal(hours, 6);
  const workflow = read(".github/workflows/shield-publish.yml");
  assert.match(workflow, /^    - cron: "17 0,6,12,18 \* \* \*"$/m);
  assert.match(workflow, /^  workflow_dispatch:$/m);
});

test("the live publish refuses a bundle the engine would refuse, before it is signed", () => {
  // The publish workflow had no engine check at all: every list was compiled
  // for the first time in a browser, so a bundle that blocks a sign-in page or
  // lets through what it must stop was signed, deployed, and refused by every
  // client in turn. The canaries run in the build job, which has the engine and
  // holds no secret, and a failure there means nothing is signed.
  const workflow = read(".github/workflows/shield-publish.yml");
  const build = workflow.slice(workflow.indexOf("  build:"), workflow.indexOf("  publish:"));
  assert.match(build, /- name: Canaries/);
  assert.match(build, /rustup toolchain install "\$RUST_VERSION"/);
  assert.match(build, /--example canaries -- bundle shield\/canaries\.json/);
  assert.ok(build.indexOf("- name: Build") < build.indexOf("- name: Canaries"), "the canaries run on what was just built");
  assert.ok(build.indexOf("- name: Canaries") < build.indexOf("upload-artifact"), "and before the bundle is handed on");
});

test("the publish that actually runs serves the root page and the policy that loads nothing", () => {
  // This repository's publish is the one that deploys today, and it wrote
  // neither dist/_headers nor a root page, so the lists went out with no policy
  // and the host answered 404 at the address a person would type.
  const workflow = read(".github/workflows/shield-publish.yml");
  const publish = workflow.slice(workflow.indexOf("  publish:"));
  assert.match(publish, /> shield\/dist\/_headers/, "the publish job writes the headers file");
  assert.match(publish, /Content-Security-Policy: default-src 'none'; frame-ancestors 'none'/);
  assert.match(publish, /^ +cp shield\/tools\/root-page\.html shield\/dist\/index\.html$/m);
  assert.ok(publish.indexOf("shield/dist/index.html") < publish.indexOf("wrangler@4.173.1 deploy"), "before the deploy");
  const page = read("shield/tools/root-page.html");
  assert.doesNotMatch(page, /<script/i);
  assert.doesNotMatch(page, /\son[a-z]+=/i);
  assert.doesNotMatch(page, /<link/i);
  assert.doesNotMatch(page, /<style/i);
});

test("an old bundle can still be the previous one", async () => {
  // A pause in publishing longer than a bundle's life must not stop the next publish.
  const { fetchImpl } = served({ now: Date.parse("2020-01-01T00:00:00Z") });
  const got = await fetchPrevious({ server: "https://shield.test/", dir: tmp(), keys: KEYS, fetchImpl });
  assert.ok(Date.parse(got.expires) < Date.now());
});
