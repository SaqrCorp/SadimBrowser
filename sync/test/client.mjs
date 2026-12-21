/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A client that behaves like Firefox's Sync client on the wire: it mints a
// token, signs Hawk over exactly the fields the protocol signs, and speaks
// the storage API. Nothing here is imported by the server; it exists so the
// tests fail when the server and the protocol disagree.

import { base64url, mintToken } from "../src/token.js";

const encoder = new TextEncoder();

export const SHARED_SECRET = "test-shared-secret-not-a-real-one";
export const ORIGIN = "https://sync.test";

export async function tokenFor(uid, { expiresInSeconds = 3600, ent } = {}) {
  const claims = { uid, node: "sync.test", expires: Math.floor(Date.now() / 1000) + expiresInSeconds };
  // The tokenserver copies the assertion's grant into the token it mints (src/tokenserver.js)
  if (ent) claims.ent = ent;
  return mintToken(claims, SHARED_SECRET);
}

async function hmac(key, text) {
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(text))));
}

async function sha256Base64url(bytes) {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

let nonceCounter = 0;

/** Sign a request the way Hawk 1.0 says, and return the headers to send. */
export async function hawkHeaders({ token, method, url, body, ext, timestamp = Date.now() }) {
  const target = new URL(url);
  const resource = target.pathname + target.search;
  const port = target.port || (target.protocol === "https:" ? "443" : "80");
  const nonce = `nonce-${(nonceCounter += 1)}-${Math.random().toString(36).slice(2, 8)}`;
  const bodyBytes = body ? (typeof body === "string" ? encoder.encode(body) : new Uint8Array(body)) : null;
  const hash = bodyBytes ? await sha256Base64url(bodyBytes) : "";

  const normalized = [
    "hawk.1.header",
    String(timestamp),
    nonce,
    method.toUpperCase(),
    resource,
    target.hostname,
    port,
    hash,
    ext ?? "",
    "",
  ].join("\n");

  const mac = await hmac(token.key, normalized);
  const attributes = [`id="${token.id}"`, `ts="${timestamp}"`, `nonce="${nonce}"`];
  if (bodyBytes) attributes.push(`hash="${hash}"`);
  if (ext) attributes.push(`ext="${ext}"`);
  attributes.push(`mac="${mac}"`);
  return { Authorization: `Hawk ${attributes.join(", ")}` };
}

/** A small client over the Worker's fetch handler. */
export function client(handler, { uid = "user-1", token } = {}) {
  const state = { uid, token };

  async function call(method, path, { body, headers = {}, token: override, signed = true } = {}) {
    const url = `${ORIGIN}/1.5${path}`;
    const payload = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
    const auth = signed
      ? await hawkHeaders({ token: override ?? state.token, method, url, body: payload })
      : {};
    const response = await handler(
      new Request(url, {
        method,
        headers: { ...(payload ? { "Content-Type": "application/json" } : {}), ...auth, ...headers },
        body: payload,
      }),
    );
    const text = await response.text();
    let json;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: response.status, headers: response.headers, body: json, text };
  }

  return {
    state,
    get: (path, options) => call("GET", path, options),
    put: (path, body, options) => call("PUT", path, { body, ...options }),
    post: (path, body, options) => call("POST", path, { body, ...options }),
    del: (path, options) => call("DELETE", path, options),
    call,
  };
}
