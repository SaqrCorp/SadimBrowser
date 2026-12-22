/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createConnectHandler } from "../src/connect.js";

const SECRET = "a-connect-secret-that-is-never-sent-to-the-browser";
const INPUT = { code: "single-use-code", codeVerifier: "v".repeat(43) };
const IDENTITY = {
  account: { id: "account-1" },
  assertion: "signed-short-lived-assertion",
};
const TOKEN = {
  id: "token-id",
  key: "token-key",
  api_endpoint: "https://sync.test/1.5",
  uid: "account-1",
};

function request(body = INPUT, headers = { "Content-Type": "application/json" }, method = "POST") {
  return new Request("https://sync.test/__connect", {
    method,
    headers,
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
}

function tokenResponse(overrides = {}) {
  return Response.json({ ...TOKEN, ...overrides });
}

test("the connect code is traded server-side and the assertion never reaches the client", async () => {
  let traded;
  let minted;
  const handler = createConnectHandler({
    connectSecret: SECRET,
    fetchFn: async (url, options) => {
      traded = { url, options };
      return Response.json(IDENTITY);
    },
    tokens: async req => {
      minted = req;
      return tokenResponse();
    },
  });

  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { accountId: "account-1", token: TOKEN });
  assert.equal(traded.url, "https://wasl.saqrcorp.tech/api/auth/connect/token");
  assert.equal(traded.options.method, "POST");
  assert.equal(traded.options.redirect, "error");
  assert.equal(traded.options.headers["X-Connect-Client"], "sadim-sync");
  assert.equal(traded.options.headers["X-Connect-Secret"], SECRET);
  assert.deepEqual(JSON.parse(traded.options.body), INPUT);
  assert.equal(minted.headers.get("Authorization"), `Bearer ${IDENTITY.assertion}`);
  assert.equal(minted.url, "https://sync.test/1.0/sync/1.5");
});

test("missing server credentials fail closed without contacting the issuer", async () => {
  let calls = 0;
  const handler = createConnectHandler({
    tokens: async () => tokenResponse(),
    fetchFn: async () => {
      calls++;
      return Response.json(IDENTITY);
    },
  });
  const response = await handler(request());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "sync_connect_unavailable" });
  assert.equal(calls, 0);
});

test("the endpoint rejects malformed and oversized requests before the issuer call", async () => {
  let calls = 0;
  const handler = createConnectHandler({
    connectSecret: SECRET,
    tokens: async () => tokenResponse(),
    fetchFn: async () => {
      calls++;
      return Response.json(IDENTITY);
    },
  });

  assert.equal((await handler(request({}, {}, "GET"))).status, 405);
  assert.equal((await handler(request(INPUT, { "Content-Type": "text/plain" }))).status, 415);
  assert.equal((await handler(request({ code: "x", codeVerifier: "short" }))).status, 400);
  const tooLarge = await handler(
    new Request("https://sync.test/__connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "x".repeat(3_000), codeVerifier: "v".repeat(43) }),
    }),
  );
  assert.equal(tooLarge.status, 413);
  assert.equal(calls, 0);
});

test("issuer failures are mapped to safe, retryable client errors", async () => {
  for (const [upstream, expected] of [
    [400, 401],
    [401, 401],
    [429, 429],
    [500, 503],
  ]) {
    const handler = createConnectHandler({
      connectSecret: SECRET,
      tokens: async () => tokenResponse(),
      fetchFn: async () => new Response("private issuer diagnostics", { status: upstream }),
    });
    const response = await handler(request());
    assert.equal(response.status, expected);
    assert.doesNotMatch(await response.text(), /private issuer diagnostics/);
  }
});

test("issuer outages and invalid issuer responses do not produce a success-shaped token", async () => {
  const unavailable = createConnectHandler({
    connectSecret: SECRET,
    tokens: async () => tokenResponse(),
    fetchFn: async () => {
      throw new Error("network detail");
    },
  });
  assert.equal((await unavailable(request())).status, 503);

  const malformed = createConnectHandler({
    connectSecret: SECRET,
    tokens: async () => tokenResponse(),
    fetchFn: async () => Response.json({ account: { id: "account-1" } }),
  });
  assert.equal((await malformed(request())).status, 502);

  const mismatched = createConnectHandler({
    connectSecret: SECRET,
    tokens: async () => tokenResponse({ uid: "other-account" }),
    fetchFn: async () => Response.json(IDENTITY),
  });
  assert.equal((await mismatched(request())).status, 502);
});
