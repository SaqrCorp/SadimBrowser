// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildSite } from "../build.mjs";
import { INDEXNOW_KEY, INDEXNOW_KEY_FILE, indexNowBody, sitemapDays } from "../lib/indexnow.mjs";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const REPO = join(SITE, "..");
const HOST = "https://sadim.saqrcorp.tech";
const tmp = mkdtempSync(join(tmpdir(), "sadim-indexnow-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

const out = buildSite({ out: join(tmp, "dist") });
const built = readFileSync(join(out, "sitemap.xml"), "utf8");
const locs = [...built.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);

test("the site serves IndexNow's key at /<key>.txt, the key and nothing else", () => {
  assert.match(INDEXNOW_KEY, /^[0-9a-f]{32}$/);
  assert.equal(INDEXNOW_KEY_FILE, `${INDEXNOW_KEY}.txt`);
  assert.equal(readFileSync(join(out, INDEXNOW_KEY_FILE), "utf8"), INDEXNOW_KEY);
});

test("the first ping, or one after an unreadable sitemap, sends every page in the sitemap", () => {
  const body = indexNowBody(built);
  assert.deepEqual(Object.keys(body), ["host", "key", "keyLocation", "urlList"]);
  assert.equal(body.host, new URL(HOST).host);
  assert.equal(body.key, INDEXNOW_KEY);
  assert.equal(body.keyLocation, `${HOST}/${INDEXNOW_KEY}.txt`);
  assert.deepEqual(body.urlList, locs);
  assert.ok(locs.length >= 2 * 6, locs.join());
  for (const url of body.urlList) assert.ok(url.startsWith(`${HOST}/`), url);
  assert.deepEqual(indexNowBody(built, "<html>Bad gateway</html>"), body);
  // A sitemap from before <lastmod> counts every page as changed.
  assert.deepEqual(indexNowBody(built, built.replace(/\n    <lastmod>[^<]+<\/lastmod>/g, "")).urlList, locs);
});

test("a later ping sends only the pages whose <lastmod> changed, and none when nothing did", () => {
  assert.equal(indexNowBody(built, built), null);
  const [first] = locs;
  const day = sitemapDays(built).get(first);
  const before = built.replace(`<loc>${first}</loc>\n    <lastmod>${day}</lastmod>`, `<loc>${first}</loc>\n    <lastmod>2000-01-01</lastmod>`);
  assert.notEqual(before, built);
  assert.deepEqual(indexNowBody(built, before).urlList, [first]);
  // A page new since the last sitemap is sent.
  const gone = built.replace(/  <url>\n    <loc>[^<]+<\/loc>[^]*?<\/url>\n/, "");
  assert.notEqual(gone, built);
  assert.deepEqual(indexNowBody(built, gone).urlList, [first]);
});

test("the deploy's script prints the ping's body, or nothing when no page changed", () => {
  const script = join(SITE, "scripts/indexnow.mjs");
  const sitemapFile = join(out, "sitemap.xml");
  const run = (...args) => spawnSync(process.execPath, [script, sitemapFile, ...args], { encoding: "utf8" });
  const first = run(join(tmp, "missing.xml"));
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(JSON.parse(first.stdout), indexNowBody(built));
  const same = run(sitemapFile);
  assert.equal(same.status, 0, same.stderr);
  assert.equal(same.stdout, "");
  const old = join(tmp, "old.xml");
  writeFileSync(old, "");
  assert.deepEqual(JSON.parse(run(old).stdout).urlList, locs);
});

test("the deploy pings IndexNow on main after the live check, with curl, and a failed ping never fails it", () => {
  const text = readFileSync(join(REPO, ".github/workflows/deploy-site.yml"), "utf8");
  const steps = text.split(/\n(?=      - (?:name|uses):)/);
  const index = (name) => steps.findIndex((s) => s.startsWith(`      - name: ${name}\n`));
  const ping = steps[index("Tell IndexNow what changed")];
  assert.ok(ping, "no IndexNow step");
  // The last step, after the deploy and its live check; the old sitemap is read before the deploy.
  assert.equal(index("Tell IndexNow what changed"), steps.length - 1);
  assert.ok(index("Sitemap serving now") < index("Deploy"));
  assert.ok(index("Check the live site") < index("Tell IndexNow what changed"));
  assert.match(ping, /\n        if: github\.ref == 'refs\/heads\/main'\n/);
  assert.match(ping, /\n        continue-on-error: true\n/);
  assert.match(ping, /\n        timeout-minutes: \d+\n/);
  assert.match(ping, /node site\/scripts\/indexnow\.mjs site\/dist\/sitemap\.xml "\$RUNNER_TEMP\/sitemap-before\.xml"/);
  assert.match(ping, /--request POST --header 'Content-Type: application\/json; charset=utf-8'/);
  assert.match(ping, /https:\/\/api\.indexnow\.org\/indexnow\)" \|\| code=/);
  assert.match(ping, /Google does not/);
  // No action, secret or token: curl and node are on the runner, and the key is public.
  assert.doesNotMatch(ping, /\buses:|secrets\.|github\.token/);
  assert.match(steps[index("Sitemap serving now")], /\n        continue-on-error: true\n/);
});
