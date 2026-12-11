/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The crawler's wiring and the promises its design document makes, read from
// the repository. The crawler's own behaviour is tested in shield/crawler/test.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const json = path => JSON.parse(read(path));

test("the crawler has one package, pinned, and says so in DEPENDENCIES.md", () => {
  const pkg = json("shield/crawler/package.json");
  assert.deepEqual(Object.keys(pkg.dependencies), ["playwright-core"]);
  assert.match(pkg.dependencies["playwright-core"], /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.devDependencies, undefined);
  const lock = json("shield/crawler/package-lock.json");
  assert.equal(lock.packages["node_modules/playwright-core"].version, pkg.dependencies["playwright-core"]);
  const deps = read("docs/DEPENDENCIES.md");
  assert.match(deps, new RegExp(`\\| playwright-core \\| ${pkg.dependencies["playwright-core"].replace(/\./g, "\\.")} `));
  for (const name of ["actions/upload-artifact", "Phishing.Database", "Certificate Transparency logs"]) {
    assert.ok(deps.includes(`| ${name} |`), name);
  }
});

test("the crawl workflow runs by hand only, writes nothing and passes inputs through env", () => {
  const text = read(".github/workflows/shield-crawl.yml");
  assert.match(text, /^on:\n {2}workflow_dispatch:\n/m);
  assert.doesNotMatch(text, /^ {2}(schedule|push|pull_request|pull_request_target|workflow_run):/m);
  assert.doesNotMatch(text, /: write\b/);
  assert.doesNotMatch(text, /\b(git push|gh release|gh pr|sign\.mjs)\b/);
  assert.match(text, /LIMIT: \$\{\{ inputs\.limit \}\}/);
});

test("the crawler's data files are valid and every brand is complete", () => {
  const brands = json("shield/crawler/data/brands.json");
  const ids = new Set();
  for (const b of brands.brands) {
    assert.ok(!ids.has(b.id), `duplicate brand ${b.id}`);
    ids.add(b.id);
    assert.ok(b.name && b.names.length && b.domains.length && b.tokens.length, b.id);
    for (const d of b.domains) {
      assert.match(d, /^[a-z0-9-]+(\.[a-z0-9-]+)+$/, `${b.id}: ${d}`);
    }
    for (const t of b.tokens) {
      assert.match(t, /^[a-z0-9]+$/, `${b.id}: ${t}`);
    }
  }
  const allow = json("shield/crawler/data/allowlist.json");
  assert.ok(allow.domains.length > 100);
  assert.equal(new Set(allow.domains).size, allow.domains.length, "no duplicates in the allowlist");
  for (const f of json("shield/crawler/data/feeds.json").feeds) {
    assert.match(f.url, /^https:\/\//);
    assert.ok(["hosts", "urls"].includes(f.format), f.id);
    assert.ok(f.licence, f.id);
    assert.doesNotMatch(f.url, /abuse\.ch|openphish\.com/, f.id);
  }
});

test("the design document and the crawler agree on the numbers", () => {
  const doc = read("docs/SHIELD-DETECTION.md");
  const config = read("shield/crawler/src/config.mjs");
  const num = (name, key) => Number(config.match(new RegExp(`${name} = Object\\.freeze\\(\\{[^}]*?\\b${key}: ([\\d_]+)`, "s"))[1].replace(/_/g, ""));
  assert.match(doc, new RegExp(`score of ${num("SCORING", "malicious")} or more`));
  assert.match(doc, new RegExp(`${num("LIFECYCLE", "minGapMinutes")} minutes`));
  assert.match(doc, new RegExp(`${num("LIFECYCLE", "ttlDays")} days`));
});
