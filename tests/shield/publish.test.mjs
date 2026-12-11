/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Publishing SShield's bundle: the server's address, its Worker config, the
// sources it ships, and the tool that fetches the last bundle for the drop
// guard (shield/tools/previous.mjs, .github/workflows/shield-publish.yml).
// Run: node --test tests/shield/

import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TEST_PUBLIC_KEY } from "../../components/sadimshield/SadimShieldRules.sys.mjs";
import { prefValue } from "../../scripts/check-protection.mjs";
import { buildManifest } from "../../shield/tools/build.mjs";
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

test("the only dangerous source is Phishing.Database", () => {
  const sources = JSON.parse(read("shield/sources.json")).lists;
  const dangerous = sources.filter(s => s.category == "dangerous");
  assert.ok(dangerous.length > 0);
  for (const s of dangerous) {
    assert.match(s.url, /^https:\/\/raw\.githubusercontent\.com\/Phishing-Database\/Phishing\.Database\//, s.id);
  }
});

/** A server holding one bundle signed with the TEST key, as fetch sees it. */
function served({ tamper = false, key = testPrivateKey(), now = NOW } = {}) {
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

test("an old bundle can still be the previous one", async () => {
  // A pause in publishing longer than a bundle's life must not stop the next publish.
  const { fetchImpl } = served({ now: Date.parse("2020-01-01T00:00:00Z") });
  const got = await fetchPrevious({ server: "https://shield.test/", dir: tmp(), keys: KEYS, fetchImpl });
  assert.ok(Date.parse(got.expires) < Date.now());
});
