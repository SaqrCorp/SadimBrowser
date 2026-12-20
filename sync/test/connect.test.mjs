/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The connect flow's receiving end, tested against a Saqr ID that is a stub
// here and a real service in production. The interesting cases are the ones
// that would otherwise fail silently: a secret that is wrong, a code already
// spent, an assertion signed by a key nobody publishes, an assertion that is
// about somebody else, and one that has expired.

import { test } from "node:test";
import assert from "node:assert/strict";

import { createConnectHandler } from "../src/connect.js";

const ISSUER = "https://id.saqrcorp.tech";
const AUDIENCE = "sync.saqrcorp.tech";
const SECRET = "connect-secret-for-tests-0123456789";
const KID = "saqr-2026-12";

function b64url(bytes) {
  let out = "";
  for (const byte of new Uint8Array(bytes)) out += String.fromCharCode(byte);
  return btoa(out).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function keypair(kid = KID) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { pair, published: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, kid, alg: "ES256", use: "sig" } };
}

/** An assertion shaped exactly as docs/SYNC-TOKEN.md says Saqr ID mints one. */
async function mint(pair, { sub = "acct-42", kid = KID, exp, iss = ISSUER, aud = AUDIENCE } = {}) {
  const header = { alg: "ES256", kid, typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss, aud, sub, iat: now, exp: exp ?? now + 300, jti: "jti-1" };
  const head = b64url(new TextEncoder().encode(JSON.stringify(header)));
  const body = b64url(new TextEncoder().encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    pair.privateKey,
    new TextEncoder().encode(`${head}.${body}`),
  );
  return `${head}.${body}.${b64url(signature)}`;
}

function saqrId({ id = "acct-42", assertion, status = 200, throws = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (throws) throw new Error("no route");
    if (status !== 200) return Response.json({ error: "invalid_code" }, { status });
    return Response.json({ account: { id }, assertion });
  };
  return { calls, fetchImpl };
}

async function handlerWith({ keys, fetchImpl, secret = SECRET } = {}) {
  return createConnectHandler({ secret, keys, issuer: ISSUER, audience: AUDIENCE, fetchImpl });
}

test("a good code is traded and the browser gets the account and the assertion", async () => {
  const { pair, published } = await keypair();
  const assertion = await mint(pair);
  const saqr = saqrId({ assertion });
  const handler = await handlerWith({ keys: [{ kid: KID, jwk: published }], fetchImpl: saqr.fetchImpl });

  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123"));
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get("cache-control"), "no-store");
  const body = await answer.json();
  assert.deepEqual(body, { account: { id: "acct-42" }, assertion });

  // The trade carried the client and its secret, and the code, to Saqr ID.
  assert.equal(saqr.calls.length, 1);
  assert.equal(saqr.calls[0].url, `${ISSUER}/api/auth/connect/token`);
  assert.equal(saqr.calls[0].init.headers["X-Connect-Client"], "sadim-sync");
  assert.equal(saqr.calls[0].init.headers["X-Connect-Secret"], SECRET);
  assert.deepEqual(JSON.parse(saqr.calls[0].init.body), { code: "abc123" });
});

test("the same trade works as a POST, which is how an app that asks itself does it", async () => {
  const { pair, published } = await keypair();
  const assertion = await mint(pair);
  const saqr = saqrId({ assertion });
  const handler = await handlerWith({ keys: [{ kid: KID, jwk: published }], fetchImpl: saqr.fetchImpl });

  const answer = await handler(
    new Request("https://sync.saqrcorp.tech/connect/done", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "abc123" }),
    }),
  );
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).assertion, assertion);
});

test("a deployment with no connect secret says so instead of asking Saqr ID", async () => {
  const saqr = saqrId({ assertion: "unused" });
  for (const secret of [undefined, ""]) {
    const handler = createConnectHandler({ secret, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqr.fetchImpl });
    const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123"));
    assert.equal(answer.status, 503);
    assert.deepEqual(await answer.json(), { error: "connect_unavailable" });
  }
  assert.equal(saqr.calls.length, 0);
});

test("no code is a refusal here, before any request goes out", async () => {
  const saqr = saqrId({ assertion: "unused" });
  const handler = await handlerWith({ keys: [], fetchImpl: saqr.fetchImpl });
  for (const request of [
    new Request("https://sync.saqrcorp.tech/connect/done"),
    new Request("https://sync.saqrcorp.tech/connect/done", { method: "POST", body: "{}" }),
    new Request("https://sync.saqrcorp.tech/connect/done", { method: "POST", body: "not json" }),
  ]) {
    const answer = await handler(request);
    assert.equal(answer.status, 400);
    assert.deepEqual(await answer.json(), { error: "no_code" });
  }
  assert.equal(saqr.calls.length, 0);
});

test("a spent code and a wrong secret both read as invalid_code, because a code is spent either way", async () => {
  const saqr = saqrId({ status: 401 });
  const handler = await handlerWith({ keys: [], fetchImpl: saqr.fetchImpl });
  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=spent"));
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "invalid_code" });
});

test("Saqr ID unreachable is our failure, not the client's code", async () => {
  const handler = await handlerWith({ keys: [], fetchImpl: saqrId({ throws: true }).fetchImpl });
  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123"));
  assert.equal(answer.status, 502);
  assert.deepEqual(await answer.json(), { error: "issuer_unreachable" });
});

test("an assertion signed by a key Saqr ID does not publish is refused at the door", async () => {
  const published = await keypair();
  const other = await keypair();
  const assertion = await mint(other.pair);
  const handler = await handlerWith({
    keys: [{ kid: KID, jwk: published.published }],
    fetchImpl: saqrId({ assertion }).fetchImpl,
  });
  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123"));
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "signature" });
});

test("an assertion with a kid nobody published is refused", async () => {
  const { pair, published } = await keypair();
  const assertion = await mint(pair, { kid: "not-published" });
  const handler = await handlerWith({
    keys: [{ kid: KID, jwk: published }],
    fetchImpl: saqrId({ assertion }).fetchImpl,
  });
  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123"));
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "unknown_key" });
});

test("an expired assertion is refused even though its signature is good", async () => {
  const { pair, published } = await keypair();
  const assertion = await mint(pair, { exp: Math.floor(Date.now() / 1000) - 1 });
  const handler = await handlerWith({
    keys: [{ kid: KID, jwk: published }],
    fetchImpl: saqrId({ assertion }).fetchImpl,
  });
  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123"));
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "expired" });
});

test("one person's id paired with another person's assertion is not a trade", async () => {
  const { pair, published } = await keypair();
  const assertion = await mint(pair, { sub: "acct-99" });
  const handler = await handlerWith({
    keys: [{ kid: KID, jwk: published }],
    fetchImpl: saqrId({ id: "acct-42", assertion }).fetchImpl,
  });
  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123"));
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "subject" });
});

test("a method this route does not answer says so", async () => {
  const handler = await handlerWith({ keys: [], fetchImpl: saqrId({ assertion: "unused" }).fetchImpl });
  const answer = await handler(new Request("https://sync.saqrcorp.tech/connect/done", { method: "PUT" }));
  assert.equal(answer.status, 405);
});
