/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Hawk 1.0 header authentication, server side, as the Sync client sends it
// (services/common/hawk.js in Firefox, and `hawk` in syncstorage-rs).
//
// The MAC covers the method, the resource (path with its query), the host and
// port, the timestamp, the nonce, an optional payload hash and an optional
// ext. Nothing else is signed, so every one of those has to come from the
// request itself and not from anything a caller can forget to pass.

import { base64url } from "./token.js";

const MAX_SKEW_MS = 60_000;

/** Seen nonces, to refuse a replay inside the skew window. Per isolate. */
const seen = new Map();

function pruneNonces(now) {
  for (const [nonce, at] of seen) {
    if (now - at > MAX_SKEW_MS) seen.delete(nonce);
  }
}

/** Split `Hawk id="a", ts="1"` into `{id: "a", ts: "1"}`. */
export function parseHawkHeader(header) {
  if (typeof header !== "string" || !header.startsWith("Hawk ")) return null;
  const out = {};
  const pattern = /([a-zA-Z]+)="([^"]*)"/g;
  let match;
  while ((match = pattern.exec(header.slice(5)))) out[match[1]] = match[2];
  return out;
}

/** The string Hawk signs. Exported so a test can build the same one. */
export function hawkNormalizedString({ ts, nonce, method, resource, host, port, hash, ext }) {
  return [
    "hawk.1.header",
    ts,
    nonce,
    method.toUpperCase(),
    resource,
    host,
    String(port),
    hash || "",
    ext || "",
    "",
  ].join("\n");
}

async function hmac(key, text) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(text))));
}

async function payloadHash(body) {
  const digest = await crypto.subtle.digest("SHA-256", body);
  return base64url(new Uint8Array(digest));
}

function equalText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verify a request. Returns `{ok: true}` or `{ok: false, status, message}`.
 * `body` is the raw request body as bytes, needed only when the client sent a
 * payload hash; the Sync client sends one for POST and PUT.
 */
export async function verifyHawk({ authorization, method, url, body, key, now = Date.now() }) {
  const header = parseHawkHeader(authorization);
  if (!header || !header.id || !header.mac || !header.ts || !header.nonce) {
    return { ok: false, status: 401, message: "missing or malformed Hawk header" };
  }

  const ts = Number(header.ts);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > MAX_SKEW_MS) {
    return { ok: false, status: 401, message: "timestamp outside the allowed window" };
  }

  pruneNonces(now);
  const nonceKey = `${header.id}\u0000${header.nonce}`;
  if (seen.has(nonceKey)) {
    return { ok: false, status: 401, message: "nonce already used" };
  }

  let hash = "";
  if (header.hash !== undefined) {
    if (!body) return { ok: false, status: 401, message: "hash given without a body" };
    hash = await payloadHash(body);
    if (!equalText(hash, header.hash)) {
      return { ok: false, status: 401, message: "payload hash does not match" };
    }
  }

  const target = new URL(url);
  const resource = target.pathname + target.search;
  const port = target.port || (target.protocol === "https:" ? "443" : "80");
  const normalized = hawkNormalizedString({
    ts: header.ts,
    nonce: header.nonce,
    method,
    resource,
    host: target.hostname,
    port,
    hash,
    ext: header.ext,
  });

  const mac = await hmac(key, normalized);
  if (!equalText(mac, header.mac)) {
    return { ok: false, status: 401, message: "bad mac" };
  }

  seen.set(nonceKey, now);
  return { ok: true };
}

/** A test-only reset, so one test's nonces cannot fail another's. */
export function forgetNonces() {
  seen.clear();
}
