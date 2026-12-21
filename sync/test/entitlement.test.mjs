/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The paid tier, as the server sees it: the free floor every account gets, and
// the grant its Saqr ID assertion carries. The numbers here are small on
// purpose so a test can reach them; none of them is a product number.

import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { createHandler } from "../src/api.js";
import { limitsFor, USER_LIMITS } from "../src/limits.js";
import { client, SHARED_SECRET, tokenFor } from "./client.mjs";
import { d1 } from "./d1.mjs";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const FLOOR = { ...USER_LIMITS, maxRecords: 2, maxBytes: 4096, maxDevices: 2 };

const record = (id) => ({ id, payload: JSON.stringify({ title: id }) });

async function server({ ent } = {}) {
  const db = d1();
  db.exec(schema);
  const handler = createHandler({ db, sharedSecret: SHARED_SECRET, limits: FLOOR });
  const token = await tokenFor("user-1", ent ? { ent } : {});
  return client(handler, { uid: "user-1", token });
}

test("an account with no grant stops at the free floor", async () => {
  const api = await server();

  assert.equal((await api.put("/bookmarks/a", record("a"))).status, 200);
  assert.equal((await api.put("/bookmarks/b", record("b"))).status, 200);

  const third = await api.put("/bookmarks/c", record("c"));
  assert.equal(third.status, 403);
  assert.match(third.body.error, /quota/);
  assert.deepEqual((await api.get("/bookmarks")).body.sort(), ["a", "b"]);
});

test("a granted account goes past the floor, and the quota answer carries its ceiling", async () => {
  const api = await server({ ent: { maxRecords: 5, maxBytes: 16_384 } });

  assert.equal((await api.put("/bookmarks/a", record("a"))).status, 200);
  assert.equal((await api.put("/bookmarks/b", record("b"))).status, 200);
  assert.equal((await api.put("/bookmarks/c", record("c"))).status, 200);

  // [used, limit] as the client reads it: the limit is the granted one, in kilobytes
  const quota = await api.get("/info/quota");
  assert.equal(quota.body[1], 16_384 / 1024);
});

test("a grant raises a number and never lowers it, and a floor it does not mention stays", () => {
  // Lower than the floor: ignored, so an assertion cannot take away what the free tier gives
  assert.deepEqual(limitsFor({ ent: { maxRecords: 1 } }, FLOOR), FLOOR);
  // A number the floor does not carry, or one that is not a number, is ignored too
  assert.deepEqual(limitsFor({ ent: { maxBytes: "many", somethingElse: 10 } }, FLOOR), FLOOR);
  // And a missing claim is the floor, never an entitlement
  assert.deepEqual(limitsFor({}, FLOOR), FLOOR);
  assert.deepEqual(limitsFor(undefined, FLOOR), FLOOR);
  // Only the named limits are raised, the rest of the floor stays as it is
  assert.deepEqual(limitsFor({ ent: { maxDevices: 9 } }, FLOOR), { ...FLOOR, maxDevices: 9 });
});

test("a token minted without a grant answers the free floor at /info/quota", async () => {
  const api = await server();
  const quota = await api.get("/info/quota");
  assert.equal(quota.body[1], FLOOR.maxBytes / 1024);
});
