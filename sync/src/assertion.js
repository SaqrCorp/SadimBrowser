/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Saqr ID's assertion, as the sync server reads it: a short-lived signed
// statement that says one thing, "this is account <sub>", and nothing else.
// The sync server verifies it with Saqr ID's public key, so there is no call
// to Saqr ID on a request, and a revoked account is refused from a local list
// rather than by asking anyone.
//
// The shape is the token contract's (docs/SYNC-TOKEN.md): ES256, `iss`, `aud`,
// `sub`, `exp`, `iat`, `jti`, and no other claim that a storage server could
// want. ES256 because every runtime Sadim runs on can verify it, including a
// Worker's WebCrypto.

import { base64urlDecode } from "./token.js";

function decodeJson(part) {
  return JSON.parse(new TextDecoder().decode(base64urlDecode(part)));
}

/**
 * The keys in a JWKS document, in the shape `verifyAssertion` wants. Accepts
 * the published document (`{"keys": [...]}`, which is what Saqr ID serves at
 * /.well-known/jwks.json) and a bare array, because the Worker's variable is
 * whatever someone pasted into wrangler.toml. A key without a `kid` is dropped
 * rather than kept: nothing could ever select it.
 */
export function keysFromJwks(value) {
  let document = value;
  if (typeof value === "string") {
    try {
      document = JSON.parse(value);
    } catch {
      return [];
    }
  }
  const keys = Array.isArray(document) ? document : (document?.keys ?? []);
  return keys
    .filter((key) => key && typeof key.kid === "string" && key.kid && key.kty && key.x)
    .map((key) => ({ kid: key.kid, jwk: key }));
}

/**
 * `keys` is a JWKS-shaped list: `[{kid, jwk}]`. Returning a specific error
 * code rather than a boolean lets the caller answer 401 with a reason the
 * client's logs can use.
 */
export async function verifyAssertion(jwt, { keys, issuer, audience, now = Date.now() }) {
  if (typeof jwt !== "string" || jwt.split(".").length !== 3) {
    return { ok: false, code: "malformed" };
  }
  const [head, body, signature] = jwt.split(".");

  let header;
  let claims;
  try {
    header = decodeJson(head);
    claims = decodeJson(body);
  } catch {
    return { ok: false, code: "malformed" };
  }
  if (header.alg !== "ES256") return { ok: false, code: "algorithm" };

  const key = keys.find((candidate) => candidate.kid === header.kid);
  if (!key) return { ok: false, code: "unknown_key" };

  let cryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      "jwk",
      { ...key.jwk, alg: "ES256", ext: true },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
  } catch {
    return { ok: false, code: "bad_key" };
  }

  const valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    base64urlDecode(signature),
    new TextEncoder().encode(`${head}.${body}`),
  );
  if (!valid) return { ok: false, code: "signature" };

  if (issuer && claims.iss !== issuer) return { ok: false, code: "issuer" };
  if (audience) {
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audiences.includes(audience)) return { ok: false, code: "audience" };
  }
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) return { ok: false, code: "expired" };
  if (typeof claims.nbf === "number" && claims.nbf * 1000 > now + 60_000) return { ok: false, code: "not_yet" };
  if (typeof claims.sub !== "string" || !claims.sub) return { ok: false, code: "no_subject" };

  return { ok: true, sub: claims.sub, claims };
}

/**
 * The identity function the tokenserver calls: a bearer assertion in, an
 * opaque account id out. `isRevoked` is the local list; it is checked here so
 * a revoked account cannot even mint a sync token.
 */
export function createSaqrIdentity({ keys, issuer, audience, isRevoked = async () => false, now = () => Date.now() }) {
  return async function identify(request) {
    const header = request.headers.get("Authorization") ?? "";
    if (!header.startsWith("Bearer ")) return { ok: false, message: "no assertion" };

    const checked = await verifyAssertion(header.slice(7), { keys, issuer, audience, now: now() });
    if (!checked.ok) return { ok: false, message: `assertion rejected: ${checked.code}` };

    if (await isRevoked(checked.sub)) return { ok: false, message: "account revoked" };
    return { ok: true, uid: checked.sub, ent: checked.claims.ent };
  };
}
