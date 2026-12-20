/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The other half of revocation: Saqr ID telling this server that an account
// must stop syncing. A signed POST, because the two run on different hosts
// and the call has to be verifiable without a session.
//
//   POST /__revoke
//   X-Sync-Timestamp: <unix seconds>
//   X-Sync-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>.<body>")>
//   {"sub":"<account id>","at":<unix seconds>,"reason":"account_deleted"}
//
// A revocation is idempotent: the same call twice leaves one row. The
// timestamp is checked so a captured call cannot be replayed a week later,
// and the signature covers the timestamp so it cannot be moved.

const MAX_SKEW_MS = 5 * 60_000;

const encoder = new TextEncoder();

function toHex(bytes) {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

function equalText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sign(secret, message) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return toHex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message))));
}

/** Exported so the Saqr ID side can be tested against the same function. */
export async function revokeSignature(secret, timestamp, body) {
  return `sha256=${await sign(secret, `${timestamp}.${body}`)}`;
}

export function createRevokeHandler({ db, secret, now = () => Date.now() }) {
  return async function handle(request) {
    if (request.method !== "POST") return Response.json({ error: "method" }, { status: 405 });

    const stamp = request.headers.get("X-Sync-Timestamp") ?? "";
    const given = request.headers.get("X-Sync-Signature") ?? "";
    const seconds = Number(stamp);
    if (!Number.isFinite(seconds) || Math.abs(now() - seconds * 1000) > MAX_SKEW_MS) {
      return Response.json({ error: "stale" }, { status: 401 });
    }

    const body = await request.text();
    const expected = await revokeSignature(secret, stamp, body);
    if (!equalText(expected, given)) return Response.json({ error: "signature" }, { status: 401 });

    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      return Response.json({ error: "body" }, { status: 400 });
    }
    const sub = parsed?.sub;
    if (typeof sub !== "string" || !sub) return Response.json({ error: "sub" }, { status: 400 });

    await db
      .prepare(
        `INSERT INTO revoked_accounts (uid, revoked_at) VALUES (?, ?)
         ON CONFLICT (uid) DO UPDATE SET revoked_at = excluded.revoked_at`,
      )
      .bind(sub, Number(parsed.at) || Math.floor(now() / 1000))
      .run();

    return new Response(null, { status: 204 });
  };
}
