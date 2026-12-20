/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The receiving end of the connect flow, and the reason the connect secret
// lives here rather than in the browser: Saqr ID's page sends the browser back
// to this host with a code, and this Worker trades that code at Saqr ID for an
// assertion. A secret in a browser is a secret everyone has, so the trade is
// server to server and the browser only ever sees the result.
//
//   GET  /connect/done?code=<code>       (the page Saqr ID returns to)
//   POST /connect/done  {"code":"..."}   (the same trade, for an app that asks)
//
// What comes back is exactly what the token contract says a client needs and
// nothing more: {"account":{"id":...},"assertion":"<JWT>"}. The assertion is
// verified here before it is handed on, so a Saqr ID that answered with a
// statement signed by a key it does not publish, or with the wrong subject,
// fails at the door rather than at the tokenserver.

import { verifyAssertion } from "./assertion.js";

const CLIENT = "sadim-sync";
const CLIENT_HEADER = "X-Connect-Client";
const SECRET_HEADER = "X-Connect-Secret";
const MAX_BODY_BYTES = 2048;

function json(body, status, headers = {}) {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

/** The code, from the query of a GET or the body of a POST. Never from a header. */
async function codeFrom(request) {
  if (request.method === "GET") return new URL(request.url).searchParams.get("code") ?? "";
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) return "";
  try {
    const body = JSON.parse(text || "{}");
    return typeof body?.code === "string" ? body.code : "";
  } catch {
    return "";
  }
}

/**
 * `secret` is SYNC_CONNECT_SECRET, the one Saqr ID holds for this client.
 * `keys`, `issuer` and `audience` are the same three the tokenserver verifies
 * with, so there is one place that decides what a real assertion is.
 */
export function createConnectHandler({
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

    const code = await codeFrom(request);
    if (!code) return json({ error: "no_code" }, 400);

    let answer;
    try {
      answer = await fetchImpl(`${issuer}/api/auth/connect/token`, {
        method: "POST",
        headers: { "content-type": "application/json", [CLIENT_HEADER]: CLIENT, [SECRET_HEADER]: secret },
        body: JSON.stringify({ code }),
      });
    } catch {
      return json({ error: "issuer_unreachable" }, 502);
    }

    if (!answer.ok) {
      // A code is spent by the trade, so a wrong secret, a code already used
      // and a code that expired all look the same from here: the client asks
      // for a new one. A refusal to answer at all is ours, not the code's.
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
