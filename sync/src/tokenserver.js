/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The tokenserver: the one request a Sync client makes before it can store
// anything. It answers with a token id, the key that signs for it, and the
// storage endpoint to use, which is the whole of Mozilla's tokenserver
// response as far as the client is concerned.
//
// The token is not stored anywhere. It is a plaintext (who, until when) and a
// key derived from it, so any number of storage servers can verify it with the
// same shared secret and no table. That is the piece of Brave's design worth
// keeping, and it is why a free tier can carry users without a session store.

import { mintToken } from "./token.js";

/**
 * `identify` is the only thing that knows how a person was proved. Today it is
 * a stub that reads a bearer token; when Saqr ID is wired in, it exchanges the
 * code for an account and returns `{ok: true, uid}` the same way.
 */
export function createTokenHandler({ identify, sharedSecret, secrets, activeKid = "1", node, ttlSeconds = 3600, now = () => Date.now() }) {
  return async function handle(request) {
    const who = await identify(request);
    if (!who?.ok) {
      return Response.json(
        { code: 401, error: who?.message ?? "unauthorized" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const table = secrets ?? { "1": sharedSecret };
    const kid = typeof activeKid === "function" ? activeKid() : activeKid;
    const secret = table[kid];
    if (!secret) throw new Error(`no secret for active key id ${kid}`);

    const token = await mintToken(
      // `ent` is the account's grant from Saqr ID, when its assertion carries one; without it the token has
      // the free floor (limits.js, limitsFor).
      { uid: who.uid, node, expires: Math.floor(now() / 1000) + ttlSeconds, ...(who.ent ? { ent: who.ent } : {}) },
      secret,
      kid,
    );

    return Response.json(
      { id: token.id, key: token.key, api_endpoint: node, uid: who.uid },
      { headers: { "Cache-Control": "no-store" } },
    );
  };
}

/**
 * A stand-in identity: a fixed set of bearer tokens, so the storage server can
 * be built and tested before Saqr ID is wired in. Nothing here is a credential
 * for anything real; the production Worker must not use it.
 */
export function stubIdentity(tokens) {
  return async function identify(request) {
    const header = request.headers.get("Authorization") ?? "";
    if (!header.startsWith("Bearer ")) return { ok: false, message: "no bearer token" };
    const uid = tokens[header.slice(7)];
    if (!uid) return { ok: false, message: "unknown bearer token" };
    return { ok: true, uid };
  };
}
