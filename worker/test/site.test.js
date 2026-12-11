// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test (from worker/). Node 24, no packages.
// The website's pages are static assets that never reach the Worker; these
// tests cover what does: paths no asset matches.
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/index.js";

const HOST = "https://sadimbrowser.sqr.workers.dev";

// Workers static assets, reduced to the 404 page.
function assets() {
  const seen = [];
  return {
    seen,
    fetch(request) {
      const path = new URL(request.url).pathname;
      seen.push(`${request.method} ${path}`);
      if (path !== "/404") return new Response("missing", { status: 404 });
      return new Response("page /404", { headers: { "content-type": "text/html" } });
    },
  };
}

const get = (path, { env = { ASSETS: assets() }, method = "GET" } = {}) =>
  worker.fetch(new Request(HOST + path, { method }), env);

test("a path the assets lack gets the 404 page with status 404 and the page headers", async () => {
  const res = await get("/nothing/here");
  assert.equal(res.status, 404);
  assert.equal(await res.text(), "page /404");
  assert.equal(res.headers.get("content-type"), "text/html");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
  assert.match(res.headers.get("cache-control"), /max-age=3600/);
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
