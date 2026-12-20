/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Who is asking. Today: a Sync token minted by our own tokenserver, verified
// by Hawk. Later: the same shape, with the token obtained from Saqr ID.
//
// Everything above this file asks one question, `identify(...)`, and gets one
// answer, `{ uid }`. Nothing else in the storage server knows how a person was
// proved, which is the point: swapping the token for a Saqr ID exchange is a
// change here and nowhere else.

import { verifyHawk } from "./hawk.js";
import { deriveSecret, readToken } from "./token.js";

export async function identify({ authorization, method, url, body, sharedSecret, secrets, isRevoked, now }) {
  if (!authorization || !authorization.startsWith("Hawk ")) {
    return { ok: false, status: 401, message: "no Hawk authorization" };
  }
  const header = authorization.slice(5);
  const idMatch = /id="([^"]+)"/.exec(header);
  if (!idMatch) return { ok: false, status: 401, message: "no token id" };

  let claims;
  try {
    claims = readToken(idMatch[1], now ?? Date.now());
  } catch (error) {
    return { ok: false, status: error.status ?? 401, message: error.message };
  }

  const table = secrets ?? { "1": sharedSecret };
  const secret = table[claims.kid ?? "1"];
  if (!secret) return { ok: false, status: 401, message: `no secret for key id ${claims.kid}` };

  const key = await deriveSecret(idMatch[1], secret);
  const verified = await verifyHawk({ authorization, method, url, body, key, now });
  if (!verified.ok) return verified;

  if (isRevoked && (await isRevoked(claims.uid))) {
    return { ok: false, status: 401, message: "account revoked" };
  }

  return { ok: true, uid: claims.uid, node: claims.node ?? null, claims };
}
