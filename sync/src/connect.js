/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The connect flow, both ends of it, and the reason the connect secret lives
// here rather than in the browser.
//
//   GET /connect/start                  makes a state and a PKCE verifier, keeps
//                                       the verifier, and sends the browser to
//                                       Saqr ID's page with the matching
//                                       challenge
//   GET /connect/done?code=&state=       the address Saqr ID returns to
//   POST /connect/done {"code","state"}  the same, for an app that asks itself
//
// Saqr ID's page asks for PKCE: the code it issues is bound to a challenge,
// and the trade only succeeds if it is given a verifier whose SHA-256 is that
// challenge. So somebody has to hold the verifier between the redirect out and
// the redirect back. It is held here, in one short-lived row keyed by state,
// not in a cookie: a cookie is lost between a phone and a desktop, and this
// flow starts on one and can finish on the other.
//
// The trade itself is server to server, because a secret a browser holds is a
// secret everyone holds. The browser only ever receives the result: the
// account's id and a short-lived assertion the tokenserver will verify.

import { verifyAssertion } from "./assertion.js";

const CLIENT = "sadim-sync";
const CLIENT_HEADER = "X-Connect-Client";
const SECRET_HEADER = "X-Connect-Secret";
const MAX_BODY_BYTES = 2048;
/** How long a started sign-in may take to come back. Saqr ID's code lives 5 minutes. */
const STATE_MINUTES = 10;

function json(body, status, headers = {}) {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

function b64url(bytes) {
  let out = "";
  for (const byte of new Uint8Array(bytes)) out += String.fromCharCode(byte);
  return btoa(out).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** 32 random bytes as base64url: 43 characters, inside PKCE's 43 to 128 unreserved ones. */
function randomToken() {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** RFC 7636's S256: base64url of the SHA-256 of the verifier, never padded. */
export async function challengeFor(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64url(digest);
}

/**
 * The row that holds a started sign-in. `db` is D1 (or the SQLite shim the
 * tests use), the same as the store's.
 */
export function createConnectStartHandler({
  db,
  issuer = "https://id.saqrcorp.tech",
  now = () => Date.now(),
  random = randomToken,
}) {
  return async function handle(request) {
    if (request.method !== "GET") return json({ error: "method" }, 405);

    const state = random();
    const verifier = random();
    const challenge = await challengeFor(verifier);

    // Old rows are dropped on the way past rather than by a job: a state that
    // has expired could never be traded anyway, and this keeps the table small
    // without a schedule of its own.
    await db
      .prepare("DELETE FROM connect_verifiers WHERE created_at < ?")
      .bind(now() - STATE_MINUTES * 60_000)
      .run();
    await db
      .prepare("INSERT INTO connect_verifiers (state, verifier, created_at) VALUES (?, ?, ?)")
      .bind(state, verifier, now())
      .run();

    const to = new URL(`${issuer}/connect`);
    to.searchParams.set("client", CLIENT);
    to.searchParams.set("state", state);
    to.searchParams.set("code_challenge", challenge);
    to.searchParams.set("code_challenge_method", "S256");
    return new Response(null, { status: 302, headers: { location: to.toString(), "cache-control": "no-store" } });
  };
}

/** The code and the state, from the query of a GET or the body of a POST. */
async function requestFrom(request) {
  if (request.method === "GET") {
    const q = new URL(request.url).searchParams;
    return { code: q.get("code") ?? "", state: q.get("state") ?? "", error: q.get("error") ?? "" };
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) return { code: "", state: "", error: "" };
  try {
    const body = JSON.parse(text || "{}");
    return {
      code: typeof body?.code === "string" ? body.code : "",
      state: typeof body?.state === "string" ? body.state : "",
      error: typeof body?.error === "string" ? body.error : "",
    };
  } catch {
    return { code: "", state: "", error: "" };
  }
}

/**
 * `secret` is SYNC_CONNECT_SECRET, the one Saqr ID holds for this client.
 * `keys`, `issuer` and `audience` are the same three the tokenserver verifies
 * with, so there is one place that decides what a real assertion is.
 */
export function createConnectDoneHandler({
  db,
  secret,
  keys = [],
  issuer = "https://id.saqrcorp.tech",
  audience = "sync.saqrcorp.tech",
  fetchImpl = fetch,
  now = () => Date.now(),
}) {
  return async function handle(request) {
    if (request.method !== "GET" && request.method !== "POST") return json({ error: "method" }, 405);
    // No secret, no trade: an unconfigured deployment says so instead of
    // sending a request Saqr ID would refuse anyway.
    if (typeof secret !== "string" || secret.length === 0) return json({ error: "connect_unavailable" }, 503);

    const { code, state, error } = await requestFrom(request);
    // Cancel on Saqr ID's page is an outcome, not a mistake: it comes back as
    // ?error=access_denied, and saying "no_code" to it would read like a bug.
    if (!code && error) return json({ error: error === "access_denied" ? "cancelled" : "sign_in_failed" }, 401);
    if (!code) return json({ error: "no_code" }, 400);
    if (!state) return json({ error: "no_state" }, 400);

    // One use, and only for a sign-in this server started: the verifier is
    // taken out of the table by the same statement that reads it.
    const row = await db
      .prepare("DELETE FROM connect_verifiers WHERE state = ? RETURNING verifier, created_at")
      .bind(state)
      .first();
    if (!row || now() - row.created_at > STATE_MINUTES * 60_000) return json({ error: "unknown_state" }, 401);

    let answer;
    try {
      answer = await fetchImpl(`${issuer}/api/auth/connect/token`, {
        method: "POST",
        headers: { "content-type": "application/json", [CLIENT_HEADER]: CLIENT, [SECRET_HEADER]: secret },
        body: JSON.stringify({ code, codeVerifier: row.verifier }),
      });
    } catch {
      return json({ error: "issuer_unreachable" }, 502);
    }

    if (!answer.ok) {
      // A code is spent by the trade, so a wrong secret, a code already used
      // and a code that expired all look the same from here: the client starts
      // again. A refusal to answer at all is ours, not the code's.
      if (answer.status === 400 || answer.status === 401) return json({ error: "invalid_code" }, 401);
      if (answer.status === 503) return json({ error: "sync_unavailable" }, 503);
      return json({ error: "issuer_error" }, 502);
    }

    let identity;
    try {
      identity = await answer.json();
    } catch {
      return json({ error: "issuer_error" }, 502);
    }

    const id = identity?.account?.id;
    const assertion = identity?.assertion;
    if (typeof id !== "string" || !id || typeof assertion !== "string" || !assertion) {
      return json({ error: "issuer_error" }, 502);
    }

    const checked = await verifyAssertion(assertion, { keys, issuer, audience, now: now() });
    if (!checked.ok) return json({ error: "assertion_rejected", code: checked.code }, 401);
    // The statement has to be about the account that came with it: an answer
    // that pairs one person's id with another's assertion is not a trade.
    if (checked.sub !== id) return json({ error: "assertion_rejected", code: "subject" }, 401);

    return json({ account: { id }, assertion });
  };
}
