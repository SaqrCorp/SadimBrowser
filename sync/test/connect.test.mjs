/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The connect flow, both ends, against a Saqr ID that behaves like the real
// one where it matters: it refuses a trade whose verifier does not hash to the
// challenge it issued the code for. That is the whole point of these tests.
// The first version of this route posted the code alone, and its stub accepted
// anything, so the suite was green while the flow could not complete a single
// sign-in. The stub below cannot be satisfied without a real verifier.

import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { challengeFor, createConnectDoneHandler, createConnectStartHandler } from "../src/connect.js";
import { d1 } from "./d1.mjs";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const ISSUER = "https://id.saqrcorp.tech";
const AUDIENCE = "sync.saqrcorp.tech";
const SECRET = "connect-secret-for-tests-0123456789";
const KID = "saqr-2026-12";
const START = "https://sync.saqrcorp.tech/connect/start";

function setup() {
  const db = d1();
  db.exec(schema);
  return db;
}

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

/**
 * Saqr ID's trade, as strict as the real one about PKCE: the challenge it
 * issued the code for is given here, and a request whose verifier does not
 * hash to it is a 400, exactly as routes/connect.ts answers. A stub that
 * accepts anything is a test that cannot fail, so this one refuses.
 */
function saqrId({ challenge, id = "acct-42", assertion, status = 200, throws = false, onRequest } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body ?? "{}");
    calls.push({ url, init, body });
    if (onRequest) onRequest(body);
    if (throws) throw new Error("no route");
    if (status !== 200) return Response.json({ error: "invalid_code" }, { status });
    if (typeof body.codeVerifier !== "string" || !body.codeVerifier) {
      return Response.json({ error: "bad_request" }, { status: 400 });
    }
    if (challenge !== undefined && (await challengeFor(body.codeVerifier)) !== challenge) {
      return Response.json({ error: "bad_request" }, { status: 400 });
    }
    return Response.json({ account: { id }, assertion });
  };
  return { calls, fetchImpl };
}

async function startFlow(db, { now } = {}) {
  const start = createConnectStartHandler({ db, issuer: ISSUER, ...(now ? { now } : {}) });
  const answer = await start(new Request(START));
  assert.equal(answer.status, 302);
  const location = new URL(answer.headers.get("location"));
  return {
    location,
    state: location.searchParams.get("state"),
    challenge: location.searchParams.get("code_challenge"),
    answer,
  };
}

test("a start sends the browser to Saqr ID with a state and a real S256 challenge", async () => {
  const db = setup();
  const { location, state, challenge } = await startFlow(db);

  assert.equal(`${location.origin}${location.pathname}`, `${ISSUER}/connect`);
  assert.equal(location.searchParams.get("client"), "sadim-sync");
  assert.equal(location.searchParams.get("code_challenge_method"), "S256");
  assert.match(state, /^[A-Za-z0-9_-]{32,256}$/);
  assert.match(challenge, /^[A-Za-z0-9_-]{43}$/);

  // The challenge is not decorative: the verifier it was made from is the one
  // this server kept, and nobody else could produce it.
  const row = await db.prepare("SELECT verifier FROM connect_verifiers WHERE state = ?").bind(state).first();
  assert.ok(row, "the start must keep a verifier for the state it sends out");
  assert.equal(await challengeFor(row.verifier), challenge);
});

test("the whole flow completes, and the trade carries the verifier that matches the challenge", async () => {
  const db = setup();
  const { pair, published } = await keypair();
  const assertion = await mint(pair);
  const { state, challenge } = await startFlow(db);

  let traded = null;
  const saqr = saqrId({ challenge, assertion, onRequest: (body) => (traded = body) });
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [{ kid: KID, jwk: published }],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqr.fetchImpl,
  });

  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get("cache-control"), "no-store");
  assert.deepEqual(await answer.json(), { account: { id: "acct-42" }, assertion });

  // What went to Saqr ID: the client, its secret, the code, and a verifier
  // whose SHA-256 is the challenge the browser was sent out with.
  assert.equal(saqr.calls.length, 1);
  assert.equal(saqr.calls[0].url, `${ISSUER}/api/auth/connect/token`);
  assert.equal(saqr.calls[0].init.headers["X-Connect-Client"], "sadim-sync");
  assert.equal(saqr.calls[0].init.headers["X-Connect-Secret"], SECRET);
  assert.equal(traded.code, "abc123");
  assert.equal(await challengeFor(traded.codeVerifier), challenge);
});

test("a trade without a verifier is refused by Saqr ID, and this route reports it as a failed code", async () => {
  // The bug this suite missed: the route posting the code alone. The stub here
  // is the real one's shape - no verifier, no trade - so the failure surfaces.
  const db = setup();
  const { state } = await startFlow(db);
  const saqr = saqrId({ challenge: "x".repeat(43), assertion: "unused" });
  const done = createConnectDoneHandler({ db, secret: SECRET, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqr.fetchImpl });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "invalid_code" });
});

test("a state is good once: the second arrival with the same state is refused", async () => {
  const db = setup();
  const { pair, published } = await keypair();
  const assertion = await mint(pair);
  const { state, challenge } = await startFlow(db);
  const saqr = saqrId({ challenge, assertion });
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [{ kid: KID, jwk: published }],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqr.fetchImpl,
  });

  const first = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.equal(first.status, 200);
  const second = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.equal(second.status, 401);
  assert.deepEqual(await second.json(), { error: "unknown_state" });
  assert.equal(saqr.calls.length, 1, "a spent state must not reach Saqr ID at all");
});

test("a state this server never made is refused, so a stranger cannot use it to trade", async () => {
  const db = setup();
  const saqr = saqrId({ assertion: "unused" });
  const done = createConnectDoneHandler({ db, secret: SECRET, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqr.fetchImpl });
  const answer = await done(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123&state=not-a-state"));
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "unknown_state" });
  assert.equal(saqr.calls.length, 0);
});

test("a sign-in that took longer than the state's life is refused", async () => {
  const db = setup();
  let clock = Date.now();
  const { state } = await startFlow(db, { now: () => clock });
  clock += 11 * 60_000;
  const saqr = saqrId({ assertion: "unused" });
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqr.fetchImpl,
    now: () => clock,
  });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "unknown_state" });
});

test("a start clears states that are already past their life, without a job of its own", async () => {
  const db = setup();
  let clock = Date.now();
  const first = await startFlow(db, { now: () => clock });
  clock += 11 * 60_000;
  await startFlow(db, { now: () => clock });
  const gone = await db.prepare("SELECT verifier FROM connect_verifiers WHERE state = ?").bind(first.state).first();
  assert.equal(gone, null);
});

test("the same trade works as a POST, which is how an app that asks itself does it", async () => {
  const db = setup();
  const { pair, published } = await keypair();
  const assertion = await mint(pair);
  const { state, challenge } = await startFlow(db);
  const saqr = saqrId({ challenge, assertion });
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [{ kid: KID, jwk: published }],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqr.fetchImpl,
  });
  const answer = await done(
    new Request("https://sync.saqrcorp.tech/connect/done", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "abc123", state }),
    }),
  );
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).assertion, assertion);
});

test("a deployment with no connect secret says so instead of asking Saqr ID", async () => {
  const db = setup();
  const saqr = saqrId({ assertion: "unused" });
  for (const secret of [undefined, ""]) {
    const done = createConnectDoneHandler({ db, secret, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqr.fetchImpl });
    const answer = await done(new Request("https://sync.saqrcorp.tech/connect/done?code=abc123&state=whatever"));
    assert.equal(answer.status, 503);
    assert.deepEqual(await answer.json(), { error: "connect_unavailable" });
  }
  assert.equal(saqr.calls.length, 0);
});

test("no code or no state is a refusal here, before any request goes out", async () => {
  const db = setup();
  const saqr = saqrId({ assertion: "unused" });
  const done = createConnectDoneHandler({ db, secret: SECRET, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqr.fetchImpl });
  const cases = [
    ["https://sync.saqrcorp.tech/connect/done?state=abc", { error: "no_code" }],
    ["https://sync.saqrcorp.tech/connect/done?code=abc", { error: "no_state" }],
  ];
  for (const [url, expected] of cases) {
    const answer = await done(new Request(url));
    assert.equal(answer.status, 400);
    assert.deepEqual(await answer.json(), expected);
  }
  assert.equal(saqr.calls.length, 0);
});

test("Cancel on Saqr ID's page comes back as cancelled, not as a missing code", async () => {
  const db = setup();
  const saqr = saqrId({ assertion: "unused" });
  const done = createConnectDoneHandler({ db, secret: SECRET, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqr.fetchImpl });
  const cancelled = await done(new Request("https://sync.saqrcorp.tech/connect/done?error=access_denied&state=whatever"));
  assert.equal(cancelled.status, 401);
  assert.deepEqual(await cancelled.json(), { error: "cancelled" });
  const failed = await done(new Request("https://sync.saqrcorp.tech/connect/done?error=interaction_required&state=whatever"));
  assert.deepEqual(await failed.json(), { error: "sign_in_failed" });
  assert.equal(saqr.calls.length, 0);
});

test("a spent code and a wrong secret both read as invalid_code, because a code is spent either way", async () => {
  const db = setup();
  const { state } = await startFlow(db);
  const saqr = saqrId({ status: 401 });
  const done = createConnectDoneHandler({ db, secret: SECRET, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqr.fetchImpl });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=spent&state=${state}`));
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "invalid_code" });
});

test("Saqr ID unreachable is our failure, not the client's code", async () => {
  const db = setup();
  const { state } = await startFlow(db);
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqrId({ throws: true }).fetchImpl,
  });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.equal(answer.status, 502);
  assert.deepEqual(await answer.json(), { error: "issuer_unreachable" });
});

test("an assertion signed by a key Saqr ID does not publish is refused at the door", async () => {
  const db = setup();
  const published = await keypair();
  const other = await keypair();
  const assertion = await mint(other.pair);
  const { state, challenge } = await startFlow(db);
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [{ kid: KID, jwk: published.published }],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqrId({ challenge, assertion }).fetchImpl,
  });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "signature" });
});

test("an assertion with a kid nobody published is refused", async () => {
  const db = setup();
  const { pair, published } = await keypair();
  const assertion = await mint(pair, { kid: "not-published" });
  const { state, challenge } = await startFlow(db);
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [{ kid: KID, jwk: published }],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqrId({ challenge, assertion }).fetchImpl,
  });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "unknown_key" });
});

test("an expired assertion is refused even though its signature is good", async () => {
  const db = setup();
  const { pair, published } = await keypair();
  const assertion = await mint(pair, { exp: Math.floor(Date.now() / 1000) - 1 });
  const { state, challenge } = await startFlow(db);
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [{ kid: KID, jwk: published }],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqrId({ challenge, assertion }).fetchImpl,
  });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "expired" });
});

test("one person's id paired with another person's assertion is not a trade", async () => {
  const db = setup();
  const { pair, published } = await keypair();
  const assertion = await mint(pair, { sub: "acct-99" });
  const { state, challenge } = await startFlow(db);
  const done = createConnectDoneHandler({
    db,
    secret: SECRET,
    keys: [{ kid: KID, jwk: published }],
    issuer: ISSUER,
    audience: AUDIENCE,
    fetchImpl: saqrId({ id: "acct-42", challenge, assertion }).fetchImpl,
  });
  const answer = await done(new Request(`https://sync.saqrcorp.tech/connect/done?code=abc123&state=${state}`));
  assert.deepEqual(await answer.json(), { error: "assertion_rejected", code: "subject" });
});

test("a method these routes do not answer says so", async () => {
  const db = setup();
  const start = createConnectStartHandler({ db, issuer: ISSUER });
  assert.equal((await start(new Request(START, { method: "POST" }))).status, 405);
  const done = createConnectDoneHandler({ db, secret: SECRET, keys: [], issuer: ISSUER, audience: AUDIENCE, fetchImpl: saqrId({}).fetchImpl });
  assert.equal((await done(new Request("https://sync.saqrcorp.tech/connect/done", { method: "PUT" }))).status, 405);
});
