/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The loop between the two services: Saqr ID deletes an account, signs a
// call, and the storage server stops answering for it. Nothing here is
// special-cased: the revocation lands in the same table the storage server
// reads on every request.

import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { createHandler } from "../src/api.js";
import { createRevokeHandler, revokeSignature } from "../src/revoke.js";
import { Store } from "../src/store.js";
import { client, ORIGIN, SHARED_SECRET, tokenFor } from "./client.mjs";
import { d1 } from "./d1.mjs";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const REVOKE_SECRET = "revoke-secret-for-tests-0123456789";

function setup({ now = () => Date.now() } = {}) {
  const db = d1();
  db.exec(schema);
  const store = new Store(db);
  const revoke = createRevokeHandler({ db, secret: REVOKE_SECRET, now });
  const storage = createHandler({ db, sharedSecret: SHARED_SECRET, isRevoked: (uid) => store.isRevoked(uid) });
  return { db, store, revoke, storage };
}

async function call(revoke, { sub = "acct-1", at = Math.floor(Date.now() / 1000), timestamp, secret, reason = "account_deleted" } = {}) {
  const body = JSON.stringify({ sub, at, reason });
  const stamp = String(timestamp ?? Math.floor(Date.now() / 1000));
  const signature = await revokeSignature(secret ?? REVOKE_SECRET, stamp, body);
  return revoke(
    new Request(`${ORIGIN}/__revoke`, {
      method: "POST",
      headers: { "X-Sync-Timestamp": stamp, "X-Sync-Signature": signature },
      body,
    }),
  );
}

test("a signed revocation stops the account on its next request", async () => {
  const { storage, revoke } = setup();
  const token = await tokenFor("acct-1");
  const api = client(storage, { uid: "acct-1", token });
  assert.equal((await api.put("/bookmarks/a", { id: "a", payload: "{}" })).status, 200);

  assert.equal((await call(revoke)).status, 204);

  const refused = await api.get("/info/collections");
  assert.equal(refused.status, 401);
  assert.match(refused.body.error, /revoked/);
});

test("a revocation with a wrong secret, or an old timestamp, is refused", async () => {
  const { revoke, store } = setup();
  assert.equal((await call(revoke, { secret: "not-the-secret-but-long-enough-000000" })).status, 401);
  assert.equal((await call(revoke, { timestamp: Math.floor(Date.now() / 1000) - 600 })).status, 401);
  assert.equal(await store.isRevoked("acct-1"), false);
});

test("a revocation is idempotent", async () => {
  const { revoke, store } = setup();
  assert.equal((await call(revoke)).status, 204);
  assert.equal((await call(revoke)).status, 204);
  assert.equal(await store.isRevoked("acct-1"), true);
});

test("a revocation that arrives with a body but no sub is refused", async () => {
  const { revoke } = setup();
  const body = JSON.stringify({ at: Math.floor(Date.now() / 1000) });
  const stamp = String(Math.floor(Date.now() / 1000));
  const signature = await revokeSignature(REVOKE_SECRET, stamp, body);
  const response = await revoke(
    new Request(`${ORIGIN}/__revoke`, {
      method: "POST",
      headers: { "X-Sync-Timestamp": stamp, "X-Sync-Signature": signature },
      body,
    }),
  );
  assert.equal(response.status, 400);
});
