// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test (from worker/). The move from sadimbrowser.sqr.workers.dev
// to sadim.saqrcorp.tech (src/moved.js): pages move, what installed builds
// and Wasl call stays, and nothing on the new host ever moves.
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/index.js";
import { FORMER_HOST, MOVED_CACHE, moved } from "../src/moved.js";

const OLD = `https://${FORMER_HOST}`;
const NEW = "https://sadim.saqrcorp.tech";

// Workers static assets: a page for every path but /missing, and the 404 pages.
function assets() {
  const seen = [];
  return {
    seen,
    fetch(request) {
      const path = new URL(request.url).pathname;
      seen.push(`${request.method} ${path}`);
      if (path.startsWith("/missing")) return new Response("missing", { status: 404 });
      return new Response(`page ${path}`, { headers: { "content-type": "text/html" } });
    },
  };
}

const env = (canonical = NEW) => ({ ASSETS: assets(), CANONICAL_ORIGIN: canonical });
const ask = (url, e, init) => worker.fetch(new Request(url, init), e);

test("a page on the old host moves to the same path and query on the new host, cached an hour", async () => {
  const e = env();
  for (const path of ["/", "/en/", "/ar/download/", "/update-log/?lang=ar", "/update-log/153.9.0.1/?from=153.9.0", "/en/waitlist/joined/", "/missing/page"]) {
    for (const method of ["GET", "HEAD"]) {
      const res = await ask(`${OLD}${path}`, e, { method });
      assert.equal(res.status, 301, `${method} ${path}`);
      assert.equal(res.headers.get("location"), `${NEW}${path}`, path);
      assert.equal(res.headers.get("cache-control"), MOVED_CACHE, path);
      assert.equal(res.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains", path);
    }
  }
  assert.deepEqual(e.ASSETS.seen, []);
});

test("crash summaries, the waitlist and its API, /.well-known and the files stay on the old host", async () => {
  const e = env();
  assert.equal((await ask(`${OLD}/crash/submit`, e)).status, 405);
  assert.equal((await ask(`${OLD}/waitlist/api/nothing`, e)).status, 404);
  for (const path of ["/.well-known/security.txt", "/robots.txt", "/sitemap.xml", "/favicon.ico", "/en/manifest.webmanifest", "/assets/site.abc.css"]) {
    const res = await ask(`${OLD}${path}`, e);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get("location"), null, path);
  }
  for (const path of ["/waitlist/join", "/waitlist/confirm?t=x", "/waitlist/leave?t=x", "/waitlist/api/pending"]) {
    assert.equal(moved(new Request(`${OLD}${path}`), e), null, path);
  }
});

test("a POST is answered where it was sent", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const res = await ask(`${OLD}/en/`, env(), { method, body: "x" });
    assert.equal(res.status, 405, method);
    assert.equal(moved(new Request(`${OLD}/crash/submit`, { method, body: "x" }), env()), null, method);
  }
});

test("nothing on the new host moves: pages come from the assets, a missing one gets the 404 page", async () => {
  const e = env();
  const res = await ask(`${NEW}/en/download/`, e);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "page /en/download/");
  const missing = await ask(`${NEW}/missing/page`, e);
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), "page /en/404");
  assert.deepEqual(e.ASSETS.seen, ["GET /en/download/", "GET /missing/page", "GET /en/404"]);
});

test("an empty CANONICAL_ORIGIN moves nothing (the rollback), and neither do the shield hosts", async () => {
  const e = env("");
  assert.equal((await ask(`${OLD}/en/`, e)).status, 200);
  for (const host of ["sadim-shield.sqr.workers.dev", "sadim-shield-crawler.sqr.workers.dev"]) {
    assert.equal(moved(new Request(`https://${host}/`), env()), null, host);
  }
});
