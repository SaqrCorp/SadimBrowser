/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The protocol, as the client uses it. Each test is a thing the client does
// and a thing the client reads; none of them reaches into the store to check
// a row, because a client cannot see a row.

import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { createHandler } from "../src/api.js";
import { USER_LIMITS } from "../src/limits.js";
import { Store } from "../src/store.js";
import { client, hawkHeaders, ORIGIN, SHARED_SECRET, tokenFor } from "./client.mjs";
import { d1 } from "./d1.mjs";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");

async function server({ uid = "user-1" } = {}) {
  const db = d1();
  db.exec(schema);
  const handler = createHandler({ db, sharedSecret: SHARED_SECRET });
  const token = await tokenFor(uid);
  return { db, handler, token, api: client(handler, { uid, token }) };
}

const record = (id, payload = { title: id }, extra = {}) => ({ id, payload: JSON.stringify(payload), ...extra });

test("the heartbeat answers without a token", async () => {
  const { handler } = await server();
  const response = await handler(new Request(`${ORIGIN}/__heartbeat__`));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "ok");
});

test("a request with no Hawk header is refused", async () => {
  const { api } = await server();
  const response = await api.get("/info/collections", { signed: false });
  assert.equal(response.status, 401);
});

test("a tampered mac is refused", async () => {
  const { handler, token } = await server();
  const url = `${ORIGIN}/1.5/info/collections`;
  const headers = await hawkHeaders({ token, method: "GET", url });
  headers.Authorization = headers.Authorization.replace(/mac="[^"]+"/, 'mac="AAAA"');
  const response = await handler(new Request(url, { headers }));
  assert.equal(response.status, 401);
});

test("an expired token is refused", async () => {
  const { handler } = await server();
  const expired = await tokenFor("user-1", { expiresInSeconds: -60 });
  const api = client(handler, { token: expired });
  const response = await api.get("/info/collections");
  assert.equal(response.status, 401);
  assert.match(response.body.error, /expired/);
});

test("a replayed nonce is refused", async () => {
  const { handler, token } = await server();
  const url = `${ORIGIN}/1.5/info/collections`;
  const headers = await hawkHeaders({ token, method: "GET", url });
  const first = await handler(new Request(url, { headers }));
  assert.equal(first.status, 200);
  const second = await handler(new Request(url, { headers }));
  assert.equal(second.status, 401);
  assert.match(second.headers.get("content-type"), /json/);
});

test("configuration is what the client expects to read", async () => {
  const { api } = await server();
  const { status, body } = await api.get("/info/configuration");
  assert.equal(status, 200);
  assert.equal(body.max_post_records, 100);
  assert.equal(body.max_record_payload_bytes, 2_621_440);
  assert.equal(body.max_total_records, 10_000);
});

test("an empty account lists no collections, then lists the one it wrote", async () => {
  const { api } = await server();
  const empty = await api.get("/info/collections");
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body, {});

  const put = await api.put("/bookmarks/abc", { payload: JSON.stringify({ title: "a" }) });
  assert.equal(put.status, 200);
  assert.ok(Number(put.headers.get("x-last-modified")) > 0);

  const listed = await api.get("/info/collections");
  assert.deepEqual(Object.keys(listed.body), ["bookmarks"]);
  assert.equal(listed.body.bookmarks, put.body.modified);
});

test("a record comes back the way it went in", async () => {
  const { api } = await server();
  const payload = JSON.stringify({ title: "Sadim", url: "https://sadim.saqrcorp.tech/" });
  const put = await api.put("/bookmarks/rec1", { payload, sortindex: 7 });
  assert.equal(put.status, 200);

  const got = await api.get("/bookmarks/rec1");
  assert.equal(got.status, 200);
  assert.equal(got.body.id, "rec1");
  assert.equal(got.body.payload, payload);
  assert.equal(got.body.sortindex, 7);
  assert.equal(got.body.modified, put.body.modified);
});

test("X-If-Modified-Since that has not moved answers 304 with no body", async () => {
  const { api } = await server();
  const put = await api.put("/bookmarks/rec1", record("rec1"));
  const unchanged = await api.get("/bookmarks/rec1", {
    headers: { "X-If-Modified-Since": String(put.body.modified) },
  });
  assert.equal(unchanged.status, 304);
  assert.equal(unchanged.text, "");
  assert.equal(unchanged.headers.get("x-last-modified"), String(put.body.modified));

  const changed = await api.get("/bookmarks/rec1", {
    headers: { "X-If-Modified-Since": String(put.body.modified - 1) },
  });
  assert.equal(changed.status, 200);
});

test("a record that was never written is 404", async () => {
  const { api } = await server();
  const got = await api.get("/bookmarks/missing");
  assert.equal(got.status, 404);
});

test("a stale X-If-Unmodified-Since is 412 and changes nothing", async () => {
  const { api } = await server();
  const first = await api.put("/bookmarks/rec1", record("rec1"));
  const stale = await api.put(
    "/bookmarks/rec2",
    record("rec2"),
    { headers: { "X-If-Unmodified-Since": String(first.body.modified - 1) } },
  );
  assert.equal(stale.status, 412);

  const missing = await api.get("/bookmarks/rec2");
  assert.equal(missing.status, 404);
});

test("a batch writes what is good and reports what is not", async () => {
  const { api } = await server();
  const post = await api.post("/bookmarks", [record("a"), record("b"), { id: "bad id!", payload: "{}" }]);
  assert.equal(post.status, 200);
  assert.deepEqual(post.body.success.sort(), ["a", "b"]);
  assert.ok(post.body.failed["bad id!"]);
  assert.ok(post.body.modified > 0);

  const listed = await api.get("/bookmarks");
  assert.deepEqual(listed.body.sort(), ["a", "b"]);
  assert.equal(listed.headers.get("x-weave-records"), "2");
  assert.equal(listed.headers.get("x-weave-total-records"), "2");
});

test("full=1 returns records, not ids", async () => {
  const { api } = await server();
  await api.post("/bookmarks", [record("a", { title: "a" }), record("b", { title: "b" })]);
  const full = await api.get("/bookmarks?full=1");
  assert.equal(full.status, 200);
  assert.equal(full.body.length, 2);
  assert.equal(full.body[0].id, "a");
  assert.equal(JSON.parse(full.body[0].payload).title, "a");
  assert.ok(full.body[0].modified > 0);
});

test("newer returns only what changed after the timestamp", async () => {
  const { api } = await server();
  const first = await api.put("/bookmarks/old", record("old"));
  const second = await api.put("/bookmarks/new", record("new"));
  assert.ok(second.body.modified > first.body.modified);

  const newer = await api.get(`/bookmarks?newer=${first.body.modified}`);
  assert.deepEqual(newer.body, ["new"]);
});

test("ids returns the subset asked for", async () => {
  const { api } = await server();
  await api.post("/bookmarks", [record("a"), record("b"), record("c")]);
  const subset = await api.get("/bookmarks?ids=a,c");
  assert.deepEqual(subset.body.sort(), ["a", "c"]);
});

test("a listing pages with limit and offset and says where the next page starts", async () => {
  const { api } = await server();
  await api.post("/bookmarks", [record("a"), record("b"), record("c")]);
  const page = await api.get("/bookmarks?limit=2");
  assert.equal(page.body.length, 2);
  assert.equal(page.headers.get("x-weave-next-offset"), "2");
  const rest = await api.get("/bookmarks?limit=2&offset=2");
  assert.equal(rest.body.length, 1);
  assert.equal(rest.headers.get("x-weave-next-offset"), null);
});

test("sort=index orders by sortindex", async () => {
  const { api } = await server();
  await api.post("/bookmarks", [
    record("low", {}, { sortindex: 1 }),
    record("high", {}, { sortindex: 9 }),
    record("mid", {}, { sortindex: 5 }),
  ]);
  const sorted = await api.get("/bookmarks?sort=index");
  assert.deepEqual(sorted.body, ["high", "mid", "low"]);
});

test("a record can be deleted, and the collection moves", async () => {
  const { api } = await server();
  const put = await api.put("/bookmarks/rec1", record("rec1"));
  const del = await api.del("/bookmarks/rec1");
  assert.equal(del.status, 200);
  assert.ok(del.body.modified > put.body.modified);

  const gone = await api.get("/bookmarks/rec1");
  assert.equal(gone.status, 404);
  const again = await api.del("/bookmarks/rec1");
  assert.equal(again.status, 404);
});

test("deleting a collection needs the header the client always sends", async () => {
  const { api } = await server();
  await api.post("/bookmarks", [record("a"), record("b")]);
  const without = await api.del("/bookmarks");
  assert.equal(without.status, 400);

  const info = await api.get("/info/collections");
  const withHeader = await api.del("/bookmarks", { headers: { "X-If-Unmodified-Since": String(info.body.bookmarks) } });
  assert.equal(withHeader.status, 200);

  const empty = await api.get("/bookmarks");
  assert.deepEqual(empty.body, []);
});

test("a batch over the record limit is refused", async () => {
  const { api } = await server();
  const tooMany = Array.from({ length: 101 }, (_, i) => record(`r${i}`));
  const post = await api.post("/bookmarks", tooMany);
  assert.equal(post.status, 400);
});

test("a body over the request limit is refused before it is parsed", async () => {
  const { api } = await server();
  const huge = JSON.stringify({ payload: "x".repeat(2_700_000) });
  const post = await api.put("/bookmarks/huge", huge);
  assert.equal(post.status, 413);
});

test("a sync chain stops at fifty devices", async () => {
  const { api } = await server();
  const devices = Array.from({ length: 50 }, (_, i) => record(`device-${i}`, { name: `d${i}` }));
  const first = await api.post("/clients", devices);
  assert.equal(first.status, 200);
  assert.equal(first.body.success.length, 50);

  const fiftyFirst = await api.put("/clients/device-50", record("device-50", { name: "one too many" }));
  assert.equal(fiftyFirst.status, 400);
  assert.match(fiftyFirst.body.error, /50 devices/);

  // Updating a device already in the chain is not a new device.
  const update = await api.put("/clients/device-0", record("device-0", { name: "renamed" }));
  assert.equal(update.status, 200);
});

test("counts and usage answer per collection", async () => {
  const { api } = await server();
  await api.post("/bookmarks", [record("a"), record("b")]);
  await api.put("/history/h1", record("h1"));

  const counts = await api.get("/info/collection_counts");
  assert.deepEqual(counts.body, { bookmarks: 2, history: 1 });

  const usage = await api.get("/info/collection_usage");
  assert.ok(usage.body.bookmarks > 0);
  assert.ok(usage.body.history > 0);

  const quota = await api.get("/info/quota");
  assert.equal(quota.body.length, 2);
  assert.ok(quota.body[1] > 0);
});

test("two users cannot see each other", async () => {
  const { handler, token } = await server();
  const one = client(handler, { uid: "user-1", token });
  await one.put("/bookmarks/rec1", record("rec1"));

  const otherToken = await tokenFor("user-2");
  const two = client(handler, { uid: "user-2", token: otherToken });
  const listed = await two.get("/info/collections");
  assert.deepEqual(listed.body, {});
  const got = await two.get("/bookmarks/rec1");
  assert.equal(got.status, 404);
});

test("every answer carries the server's clock", async () => {
  const { api } = await server();
  const responses = [
    await api.get("/info/collections"),
    await api.put("/bookmarks/rec1", record("rec1")),
    await api.get("/bookmarks"),
    await api.get("/bookmarks/missing"),
  ];
  for (const response of responses) {
    const stamp = response.headers.get("x-weave-timestamp");
    assert.ok(stamp, "missing X-Weave-Timestamp");
    assert.ok(Number(stamp) > 1_600_000_000, `implausible timestamp ${stamp}`);
  }
});

test("a per-user quota is enforced before anything is written", async () => {
  const db = d1();
  db.exec(schema);
  const handler = createHandler({ db, sharedSecret: SHARED_SECRET, limits: { ...USER_LIMITS, maxRecords: 2 } });
  const token = await tokenFor("user-1");
  const api = client(handler, { uid: "user-1", token });

  assert.equal((await api.put("/bookmarks/a", record("a"))).status, 200);
  assert.equal((await api.put("/bookmarks/b", record("b"))).status, 200);

  const third = await api.put("/bookmarks/c", record("c"));
  assert.equal(third.status, 403);
  assert.match(third.body.error, /quota/);

  const listed = await api.get("/bookmarks");
  assert.deepEqual(listed.body.sort(), ["a", "b"]);

  // Overwriting what is already there is not a new record.
  assert.equal((await api.put("/bookmarks/a", record("a", { title: "again" }))).status, 200);
});

test("a revoked account is refused on its next request, not when its token expires", async () => {
  const db = d1();
  db.exec(schema);
  const store = new Store(db);
  const handler = createHandler({ db, sharedSecret: SHARED_SECRET, isRevoked: (uid) => store.isRevoked(uid) });
  const token = await tokenFor("user-1");
  const api = client(handler, { uid: "user-1", token });

  assert.equal((await api.put("/bookmarks/a", record("a"))).status, 200);

  db.prepare("INSERT INTO revoked_accounts (uid, revoked_at) VALUES (?, ?)").bind("user-1", Date.now() / 1000).run();

  const refused = await api.get("/info/collections");
  assert.equal(refused.status, 401);
  assert.match(refused.body.error, /revoked/);
});

test("the claim is a compare-and-swap, so two writers cannot both win", async () => {
  const db = d1();
  db.exec(schema);
  const store = new Store(db);

  // First writer creates the collection.
  assert.equal(await store.claim("u", "bookmarks", null, 1.0), true);
  // A second writer that also saw "no collection" loses.
  assert.equal(await store.claim("u", "bookmarks", null, 1.01), false);
  // The winner's value is the new expectation.
  assert.equal(await store.claim("u", "bookmarks", 1.0, 1.02), true);
  // A writer holding the old value loses, which is the whole point.
  assert.equal(await store.claim("u", "bookmarks", 1.0, 1.03), false);

  // And the record write is guarded on the same value: a write that claimed a
  // timestamp the collection has since left does not land at all.
  assert.equal(await store.put("u", "bookmarks", { id: "a", payload: "{}" }, 1.0), false);
  assert.equal(await store.put("u", "bookmarks", { id: "a", payload: "{}" }, 1.02), true);
});

test("two devices writing the same record at once: one lands, the other is told to retry", async () => {
  const { api, handler, token } = await server();
  const first = await api.put("/bookmarks/rec1", record("rec1", { value: "start" }));
  assert.equal(first.status, 200);
  const seen = (await api.get("/info/collections")).body.bookmarks;

  const second = client(handler, { uid: "user-1", token });
  const [a, b] = await Promise.all([
    api.put("/bookmarks/rec1", record("rec1", { value: "from A" }), {
      headers: { "X-If-Unmodified-Since": String(seen) },
    }),
    second.put("/bookmarks/rec1", record("rec1", { value: "from B" }), {
      headers: { "X-If-Unmodified-Since": String(seen) },
    }),
  ]);

  assert.deepEqual([a.status, b.status].sort(), [200, 412], "exactly one write may win");

  const winner = a.status === 200 ? "from A" : "from B";
  const stored = await api.get("/bookmarks/rec1");
  assert.equal(JSON.parse(stored.body.payload).value, winner);
});

test("two devices writing different records under the same precondition: the second is told to retry", async () => {
  const { api, handler, token } = await server();
  await api.put("/bookmarks/one", record("one"));
  const seen = (await api.get("/info/collections")).body.bookmarks;

  const second = client(handler, { uid: "user-1", token });
  const [a, b] = await Promise.all([
    api.put("/bookmarks/two", record("two"), { headers: { "X-If-Unmodified-Since": String(seen) } }),
    second.put("/bookmarks/three", record("three"), { headers: { "X-If-Unmodified-Since": String(seen) } }),
  ]);

  assert.deepEqual([a.status, b.status].sort(), [200, 412]);
});

test("a batch racing a single write: one lands, the other is told to retry", async () => {
  const { api, handler, token } = await server();
  await api.put("/bookmarks/base", record("base"));
  const seen = (await api.get("/info/collections")).body.bookmarks;

  const second = client(handler, { uid: "user-1", token });
  const [batch, single] = await Promise.all([
    api.post("/bookmarks", [record("b1"), record("b2")], {
      headers: { "X-If-Unmodified-Since": String(seen) },
    }),
    second.put("/bookmarks/s1", record("s1"), { headers: { "X-If-Unmodified-Since": String(seen) } }),
  ]);

  assert.deepEqual([batch.status, single.status].sort(), [200, 412]);

  // Whichever lost wrote nothing at all: no half-applied batch.
  const listed = await api.get("/bookmarks");
  const ids = listed.body.sort();
  if (batch.status === 200) {
    assert.deepEqual(ids, ["b1", "b2", "base"]);
  } else {
    assert.deepEqual(ids, ["base", "s1"]);
  }
});
