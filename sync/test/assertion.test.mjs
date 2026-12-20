/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The variable the Worker reads its keys from is whatever an operator pasted
// into wrangler.toml, and the shape that is pasted is the one Saqr ID serves at
// /.well-known/jwks.json. A server that is configured with keys it cannot read
// looks exactly like a server with no users, so the reading is tested.

import { test } from "node:test";
import assert from "node:assert/strict";

import { keysFromJwks, verifyAssertion } from "../src/assertion.js";

const PUBLISHED = {
  keys: [
    {
      kty: "EC",
      crv: "P-256",
      x: "f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU",
      y: "x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0",
      kid: "saqr-2026-12",
      alg: "ES256",
      use: "sig",
    },
  ],
};

test("the published JWKS document is read into the shape the verifier wants", () => {
  const keys = keysFromJwks(PUBLISHED);
  assert.equal(keys.length, 1);
  assert.equal(keys[0].kid, "saqr-2026-12");
  assert.equal(keys[0].jwk.kty, "EC");
  assert.equal(keys[0].jwk.d, undefined);
});

test("a pasted string is read the same way, and a bare array too", () => {
  assert.equal(keysFromJwks(JSON.stringify(PUBLISHED)).length, 1);
  assert.equal(keysFromJwks(PUBLISHED.keys).length, 1);
});

test("an empty, missing or unreadable value yields no keys rather than throwing", () => {
  for (const value of ["", "[]", '{"keys":[]}', "not json", null, undefined]) {
    assert.deepEqual(keysFromJwks(value), []);
  }
});

test("a key with no kid is dropped, because nothing could select it", () => {
  const keys = keysFromJwks({ keys: [{ ...PUBLISHED.keys[0], kid: undefined }] });
  assert.deepEqual(keys, []);
});

test("an assertion signed by a key read this way verifies", async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const document = { keys: [{ ...publicJwk, kid: "k1", alg: "ES256", use: "sig" }] };

  const header = Buffer.from(JSON.stringify({ alg: "ES256", kid: "k1" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({ iss: "https://id.saqrcorp.tech", aud: "sadim-sync", sub: "acct-1", iat: now, exp: now + 300 }),
  ).toString("base64url");
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    await crypto.subtle.importKey("jwk", { ...privateJwk, alg: "ES256" }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]),
    new TextEncoder().encode(`${header}.${payload}`),
  );

  const checked = await verifyAssertion(`${header}.${payload}.${Buffer.from(signature).toString("base64url")}`, {
    keys: keysFromJwks(JSON.stringify(document)),
    issuer: "https://id.saqrcorp.tech",
    audience: "sadim-sync",
  });
  assert.equal(checked.ok, true);
  assert.equal(checked.sub, "acct-1");
});
