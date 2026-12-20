/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The two halves have to agree on a token and on nothing else. This test mints
// a token the way the tokenserver does, signs a storage request with what it
// got back, and reads the record out again, which is the whole path a browser
// takes on its first sync.

import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { createHandler } from "../src/api.js";
import { createTokenHandler, stubIdentity } from "../src/tokenserver.js";
import { hawkHeaders, ORIGIN, SHARED_SECRET } from "./client.mjs";
import { d1 } from "./d1.mjs";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");

test("a token from the tokenserver opens the storage server", async () => {
  const db = d1();
  db.exec(schema);

  const tokens = createTokenHandler({
    identify: stubIdentity({ "stub-bearer": "user-9" }),
    sharedSecret: SHARED_SECRET,
    node: `${ORIGIN}/1.5`,
  });

  const refused = await tokens(new Request(`${ORIGIN}/1.0/sync/1.5`));
  assert.equal(refused.status, 401);

  const issued = await tokens(
    new Request(`${ORIGIN}/1.0/sync/1.5`, { headers: { Authorization: "Bearer stub-bearer" } }),
  );
  assert.equal(issued.status, 200);
  const token = await issued.json();
  assert.equal(token.uid, "user-9");
  assert.equal(token.api_endpoint, `${ORIGIN}/1.5`);
  assert.ok(token.id && token.key);
  assert.ok(!token.id.includes("user-9"), "the token id should not carry the uid in clear");

  const storage = createHandler({ db, sharedSecret: SHARED_SECRET });
  const url = `${ORIGIN}/1.5/bookmarks/first`;
  const body = JSON.stringify({ payload: JSON.stringify({ title: "first" }) });
  const headers = await hawkHeaders({ token, method: "PUT", url, body });
  const put = await storage(
    new Request(url, { method: "PUT", headers: { ...headers, "Content-Type": "application/json" }, body }),
  );
  assert.equal(put.status, 200);

  const getUrl = `${ORIGIN}/1.5/bookmarks/first`;
  const getHeaders = await hawkHeaders({ token, method: "GET", url: getUrl });
  const got = await storage(new Request(getUrl, { headers: getHeaders }));
  assert.equal(got.status, 200);
  const record = await got.json();
  assert.equal(JSON.parse(record.payload).title, "first");
});

test("a token signed with another secret does not open anything", async () => {
  const db = d1();
  db.exec(schema);
  const tokens = createTokenHandler({
    identify: stubIdentity({ "stub-bearer": "user-9" }),
    sharedSecret: "a-different-secret",
    node: `${ORIGIN}/1.5`,
  });
  const issued = await tokens(new Request(`${ORIGIN}/1.0/sync/1.5`, { headers: { Authorization: "Bearer stub-bearer" } }));
  const token = await issued.json();

  const storage = createHandler({ db, sharedSecret: SHARED_SECRET });
  const url = `${ORIGIN}/1.5/info/collections`;
  const headers = await hawkHeaders({ token, method: "GET", url });
  const got = await storage(new Request(url, { headers }));
  assert.equal(got.status, 401);
});

test("an expired token is refused by the storage server even if it verifies", async () => {
  const db = d1();
  db.exec(schema);
  let clock = Date.now();
  const tokens = createTokenHandler({
    identify: stubIdentity({ "stub-bearer": "user-9" }),
    sharedSecret: SHARED_SECRET,
    node: `${ORIGIN}/1.5`,
    ttlSeconds: 60,
    now: () => clock,
  });
  const issued = await tokens(new Request(`${ORIGIN}/1.0/sync/1.5`, { headers: { Authorization: "Bearer stub-bearer" } }));
  const token = await issued.json();

  clock += 61_000;
  const storage = createHandler({ db, sharedSecret: SHARED_SECRET, now: () => clock });
  const url = `${ORIGIN}/1.5/info/collections`;
  const headers = await hawkHeaders({ token, method: "GET", url });
  const got = await storage(new Request(url, { headers }));
  assert.equal(got.status, 401);
});
