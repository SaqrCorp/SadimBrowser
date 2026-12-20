/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The two sides of the patch, run against each other. The files under
// saqr-id-patch/ are the ones that go into SaqrCorp/Wasl; importing them here
// means the patch is not a description of code but the code, and that the two
// halves cannot drift without this test failing.
//
// Needs Node's type stripping: `node --experimental-strip-types --test test/*.test.mjs`.

import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { mintSyncAssertion, syncJwks } from "../saqr-id-patch/server/src/saqrId/assertion.ts";
import { notifySyncRevoked, revokeSignature as saqrSignature } from "../saqr-id-patch/server/src/saqrId/revoke.ts";
import { verifyAssertion } from "../src/assertion.js";
import { createRevokeHandler, revokeSignature as syncSignature } from "../src/revoke.js";
import { Store } from "../src/store.js";
import { d1 } from "./d1.mjs";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const ISSUER = "https://id.saqrcorp.tech";

async function keySettings() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { syncAssertion: { kid: "saqr-2026-12", privateJwk }, syncPreviousKeys: [], saqrIdOrigin: ISSUER };
}

test("the assertion Saqr ID mints is the one the sync server verifies", async () => {
  const settings = await keySettings();
  const jwt = await mintSyncAssertion("acct-42", settings);
  assert.ok(jwt && jwt.split(".").length === 3);

  const jwks = syncJwks(settings);
  assert.equal(jwks.keys.length, 1);
  assert.equal(jwks.keys[0].kid, "saqr-2026-12");
  assert.equal(jwks.keys[0].alg, "ES256");
  assert.equal("d" in jwks.keys[0], false, "the private half must never be published");

  const checked = await verifyAssertion(jwt, {
    keys: jwks.keys.map((key) => ({ kid: key.kid, jwk: key })),
    issuer: ISSUER,
    audience: "sync.saqrcorp.tech",
  });
  assert.equal(checked.ok, true);
  assert.equal(checked.sub, "acct-42");
  assert.deepEqual(Object.keys(checked.claims).sort(), ["aud", "exp", "iat", "iss", "jti", "sub"]);
  assert.equal(checked.claims.exp - checked.claims.iat, 300);
});

test("an assertion minted for another audience is refused", async () => {
  const settings = await keySettings();
  const jwt = await mintSyncAssertion("acct-42", settings);
  const jwks = syncJwks(settings);
  const checked = await verifyAssertion(jwt, {
    keys: jwks.keys.map((key) => ({ kid: key.kid, jwk: key })),
    issuer: ISSUER,
    audience: "some-other-service",
  });
  assert.equal(checked.ok, false);
  assert.equal(checked.code, "audience");
});

test("without a key, Saqr ID mints nothing and publishes nothing", async () => {
  const settings = { saqrIdOrigin: ISSUER, syncPreviousKeys: [] };
  assert.equal(await mintSyncAssertion("acct-42", settings), null);
  assert.deepEqual(syncJwks(settings), { keys: [] });
});

test("a key being retired is still published, and a private one is never", async () => {
  const active = await keySettings();
  const retiring = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const { d: _private, ...publicRetiring } = await crypto.subtle.exportKey("jwk", retiring.privateKey);
  const settings = { ...active, syncPreviousKeys: [{ ...publicRetiring, kid: "saqr-2026-11" }] };
  const jwks = syncJwks(settings);
  assert.deepEqual(jwks.keys.map((key) => key.kid), ["saqr-2026-12", "saqr-2026-11"]);
  for (const key of jwks.keys) assert.equal("d" in key, false, "a published key never carries the private half");
});

test("both sides sign a revocation the same way", async () => {
  const body = JSON.stringify({ sub: "acct-1", at: 1_700_000_000, reason: "account_deleted" });
  const a = await saqrSignature("shared-secret-value-0000000000000000", "1700000000", body);
  const b = await syncSignature("shared-secret-value-0000000000000000", "1700000000", body);
  assert.equal(a, b);
});

test("Saqr ID's deletion call lands in the sync server's revocation list", async () => {
  const db = d1();
  db.exec(schema);
  const store = new Store(db);
  const secret = "shared-secret-value-0000000000000000";
  const revoke = createRevokeHandler({ db, secret });

  const settings = { syncRevoke: { url: "https://sync.test/__revoke", secret } };
  const fetchFn = async (url, init) => revoke(new Request(url, init));

  assert.equal(await store.isRevoked("acct-1"), false);
  assert.equal(await notifySyncRevoked(settings, "acct-1", "account_deleted", fetchFn), true);
  assert.equal(await store.isRevoked("acct-1"), true);
});

test("a deletion call with the wrong secret is not accepted, and is not retried forever", async () => {
  const db = d1();
  db.exec(schema);
  const store = new Store(db);
  const revoke = createRevokeHandler({ db, secret: "the-real-secret-0000000000000000000" });
  const settings = { syncRevoke: { url: "https://sync.test/__revoke", secret: "another-secret-0000000000000000000" } };

  let calls = 0;
  const fetchFn = async (url, init) => {
    calls += 1;
    return revoke(new Request(url, init));
  };
  assert.equal(await notifySyncRevoked(settings, "acct-1", "account_deleted", fetchFn), false);
  assert.equal(calls, 1, "a 4xx is our mistake: it must not be retried");
  assert.equal(await store.isRevoked("acct-1"), false);
});
