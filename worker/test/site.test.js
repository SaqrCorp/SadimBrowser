// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test (from worker/). Node 24, no packages.
// The website's pages are static assets that never reach the Worker; these
// tests cover what does: paths no asset matches.
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/index.js";
import { pageLang } from "../src/site.js";

const HOST = "https://sadimbrowser.sqr.workers.dev";

// Workers static assets, reduced to the two 404 pages.
function assets() {
  const seen = [];
  return {
    seen,
    fetch(request) {
      const path = new URL(request.url).pathname;
      seen.push(`${request.method} ${path}`);
      if (path !== "/ar/404" && path !== "/en/404") return new Response("missing", { status: 404 });
      return new Response(`page ${path}`, { headers: { "content-type": "text/html" } });
    },
  };
}

const get = (path, { env = { ASSETS: assets() }, method = "GET", headers = {} } = {}) =>
  worker.fetch(new Request(HOST + path, { method, headers }), env);

test("a path the assets lack gets the 404 page with status 404 and the page headers", async () => {
  const res = await get("/nothing/here");
  assert.equal(res.status, 404);
  assert.equal(await res.text(), "page /en/404");
  assert.equal(res.headers.get("content-type"), "text/html");
  assert.equal(res.headers.get("vary"), "Accept-Language");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
  // SAD-8: the page loads no script, and its policy says so rather than leaving it to default-src.
  assert.match(res.headers.get("content-security-policy"), /script-src 'none'/);
  assert.match(res.headers.get("cache-control"), /max-age=3600/);
});

test("every answer the Worker makes carries the security baseline, and keeps the headers it sets itself", async () => {
  const { BASELINE_HEADERS } = await import("../src/headers.js");
  const answers = {
    "404 page": await get("/nothing/here"),
    "405 on the site": await get("/nothing", { method: "POST" }),
    "405 on the crash intake": await get("/crash/submit"),
    "404 on the waitlist API": await get("/waitlist/api/entries"),
  };
  for (const [what, res] of Object.entries(answers)) {
    for (const name of Object.keys(BASELINE_HEADERS)) assert.ok(res.headers.get(name), `${what} has no ${name}`);
    assert.equal(res.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains", what);
    assert.equal(res.headers.get("cross-origin-opener-policy"), "same-origin", what);
    assert.equal(res.headers.get("x-frame-options"), "DENY", what);
    assert.match(res.headers.get("content-security-policy"), /default-src 'none'.*frame-ancestors 'none'/, what);
  }
  // The 404 page's own policy wins over the plain one: it loads styles and fonts.
  assert.match(answers["404 page"].headers.get("content-security-policy"), /style-src 'self'/);
  assert.doesNotMatch(answers["405 on the site"].headers.get("content-security-policy"), /style-src/);
  // No Cross-Origin-Resource-Policy on the Worker's answers.
  for (const res of Object.values(answers)) assert.equal(res.headers.get("cross-origin-resource-policy"), null);
});

test("HEAD gets the 404 status without a body", async () => {
  const res = await get("/nothing", { method: "HEAD" });
  assert.equal(res.status, 404);
  assert.equal(await res.text(), "");
});

test("the website answers GET and HEAD only", async () => {
  const env = { ASSETS: assets() };
  const res = await get("/nothing", { env, method: "POST" });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get("allow"), "GET, HEAD");
  assert.deepEqual(env.ASSETS.seen, []);
});

test("crash summaries never reach the website code", async () => {
  const env = { ASSETS: assets() };
  const res = await get("/crash/submit", { env });
  assert.equal(res.status, 405);
  assert.deepEqual(env.ASSETS.seen, []);
});

test("the old update path is a missing page: updates come from GitHub Releases", async () => {
  const res = await get("/update/6/Sadim/153.9.0/20261202012535/Linux_x86_64-gcc3/ar/release/Linux/default/default/default/update.xml");
  assert.equal(res.status, 404);
});

test("the missing page is in one language: the path's, else the browser's, else English", async () => {
  assert.equal(await (await get("/ar/no-such-page/")).text(), "page /ar/404");
  assert.equal(await (await get("/en/no-such-page/", { headers: { "accept-language": "ar" } })).text(), "page /en/404");
  assert.equal(await (await get("/nothing", { headers: { "accept-language": "ar-EG,ar;q=0.9,en;q=0.8" } })).text(), "page /ar/404");
  assert.equal(await (await get("/nothing", { headers: { "accept-language": "fr-FR, en;q=0.5, ar;q=0.7" } })).text(), "page /ar/404");
  assert.equal(await (await get("/nothing", { headers: { "accept-language": "de" } })).text(), "page /en/404");
  assert.equal(await (await get("/nothing")).text(), "page /en/404");
});

test("pageLang ignores a language with weight zero and keeps the browser's order on a tie", () => {
  const lang = (value, path = "/x") => pageLang(new Request(HOST + path, { headers: { "accept-language": value } }));
  assert.equal(lang("ar;q=0, en"), "en");
  assert.equal(lang("en, ar"), "en");
  assert.equal(lang("ar, en"), "ar");
  assert.equal(lang("en", "/arabic"), "en");
});
