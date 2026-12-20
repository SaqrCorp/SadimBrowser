/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Sync 1.5 tokens: the storage server never stores a session. A token is a
// plaintext and a secret derived from it, and the plaintext carries the only
// facts the storage server needs: who the user is, when the token dies.
// Same shape as Mozilla's tokenserver (Tokenlib::get_token_and_derived_secret
// in syncstorage-rs), so a token minted here verifies the same way.

const encoder = new TextEncoder();

/** base64url without padding, the token's own encoding. */
export function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64urlDecode(text) {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacSha256(keyBytes, messageBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, messageBytes));
}

/** The Hawk key for a token id: HMAC-SHA256(shared secret, token id). */
export async function deriveSecret(tokenId, sharedSecret) {
  const mac = await hmacSha256(encoder.encode(sharedSecret), encoder.encode(tokenId));
  return base64url(mac);
}

/**
 * Mint a token. `claims` is what the storage server needs and nothing more:
 * the user id, the node it belongs to, and an expiry in seconds.
 */
export async function mintToken(claims, sharedSecret, kid = "1") {
  const id = base64url(encoder.encode(JSON.stringify({ ...claims, kid })));
  return { id, key: await deriveSecret(id, sharedSecret), claims: { ...claims, kid } };
}

/**
 * Read a token id back. Throws `{status, message}` on anything the storage
 * server must refuse, so the caller can answer 401 without guessing why.
 */
export function readToken(tokenId, now = Date.now()) {
  let claims;
  try {
    claims = JSON.parse(new TextDecoder().decode(base64urlDecode(tokenId)));
  } catch {
    throw Object.assign(new Error("token is not readable"), { status: 401 });
  }
  if (!claims || typeof claims.uid !== "string" || !claims.uid) {
    throw Object.assign(new Error("token has no user"), { status: 401 });
  }
  if (typeof claims.expires !== "number" || claims.expires * 1000 <= now) {
    throw Object.assign(new Error("token is expired"), { status: 401 });
  }
  return claims;
}
