/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const TOKEN_URL = "https://wasl.saqrcorp.tech/api/auth/connect/token";
const MAX_BODY_BYTES = 2_048;
const REQUEST_TIMEOUT_MS = 8_000;
const CODE = /^[A-Za-z0-9._~-]{1,512}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

function answer(body, status) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function readBody(request) {
  const declared = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return null;
  }
  if (!request.body) {
    return new Uint8Array();
  }

  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Trade Saqr ID's one-use PKCE code on the server, where the Wasl client
 * secret stays private, then mint the short-lived Firefox Sync token.
 */
export function createConnectHandler({ tokens, connectSecret, fetchFn = fetch, tokenUrl = TOKEN_URL }) {
  return async function handle(request) {
    if (request.method !== "POST") {
      return answer({ error: "method_not_allowed" }, 405);
    }
    if (!connectSecret) {
      return answer({ error: "sync_connect_unavailable" }, 503);
    }
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
      return answer({ error: "content_type_required" }, 415);
    }

    let raw;
    try {
      raw = await readBody(request);
    } catch {
      return answer({ error: "request_body_unreadable" }, 400);
    }
    if (!raw) {
      return answer({ error: "request_too_large" }, 413);
    }

    let input;
    try {
      input = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return answer({ error: "invalid_json" }, 400);
    }
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      typeof input.code !== "string" ||
      !CODE.test(input.code) ||
      typeof input.codeVerifier !== "string" ||
      !VERIFIER.test(input.codeVerifier)
    ) {
      return answer({ error: "invalid_connect_request" }, 400);
    }

    let response;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      response = await fetchFn(tokenUrl, {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Connect-Client": "sadim-sync",
          "X-Connect-Secret": connectSecret,
        },
        body: JSON.stringify({ code: input.code, codeVerifier: input.codeVerifier }),
      });
    } catch {
      return answer({ error: "sync_connect_unavailable" }, 503);
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      if (response.status === 400 || response.status === 401) {
        return answer({ error: "connect_code_rejected" }, 401);
      }
      if (response.status === 429) {
        return answer({ error: "connect_rate_limited" }, 429);
      }
      return answer({ error: "sync_connect_unavailable" }, 503);
    }

    let identity;
    try {
      identity = await response.json();
    } catch {
      return answer({ error: "connect_invalid_response" }, 502);
    }
    if (
      typeof identity?.account?.id !== "string" ||
      !identity.account.id ||
      typeof identity.assertion !== "string" ||
      !identity.assertion
    ) {
      return answer({ error: "connect_invalid_response" }, 502);
    }

    let tokenResponse;
    try {
      tokenResponse = await tokens(
        new Request(new URL("/1.0/sync/1.5", request.url), {
          headers: { Authorization: `Bearer ${identity.assertion}` },
        }),
      );
    } catch {
      return answer({ error: "sync_token_unavailable" }, 503);
    }
    if (!tokenResponse.ok) {
      return answer({ error: "sync_token_unavailable" }, 503);
    }

    let token;
    try {
      token = await tokenResponse.json();
    } catch {
      return answer({ error: "sync_token_invalid_response" }, 502);
    }
    if (
      typeof token?.id !== "string" ||
      typeof token?.key !== "string" ||
      typeof token?.api_endpoint !== "string" ||
      token.uid !== identity.account.id
    ) {
      return answer({ error: "sync_token_invalid_response" }, 502);
    }
    return answer({ accountId: identity.account.id, token }, 200);
  };
}
