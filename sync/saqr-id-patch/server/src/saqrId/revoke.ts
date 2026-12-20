/**
 * Telling Sadim's sync server that an account must stop syncing.
 *
 * Called when a Saqr ID is deleted, and when its access to the sync product is
 * removed on /account/apps. The sync server checks its revocation list on every
 * request, so this call takes effect on the next sync rather than when a token
 * expires; it is signed because the two services run on different hosts and
 * there is no session between them.
 *
 *   POST <SYNC_REVOKE_URL>
 *   X-Sync-Timestamp: <unix seconds>
 *   X-Sync-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>.<body>")>
 *   {"sub":"<account id>","at":<unix seconds>,"reason":"account_deleted"}
 *
 * The receiving end is worker/sync/src/revoke.js in SaqrCorp/SadimBrowser, and
 * its tests use the same signature function this file exports, so the two
 * cannot drift without a test failing on one side.
 */
import type { Settings } from '../env.ts';

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

/** The signature the sync server checks. Exported so a test can build the same one. */
export async function revokeSignature(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${body}`));
  return `sha256=${toHex(new Uint8Array(mac))}`;
}

export type RevokeReason = 'account_deleted' | 'access_removed';

/**
 * Best effort, three tries, never thrown: a deletion must not fail because the
 * sync server was restarting. A revocation that never lands is bounded by the
 * assertion's five minutes and the sync token's hour, which is the whole reason
 * both are short.
 */
export async function notifySyncRevoked(
  settings: Settings,
  uid: string,
  reason: RevokeReason,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  const target = settings.syncRevoke;
  if (!target) return false;

  const at = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ sub: uid, at, reason });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await revokeSignature(target.secret, timestamp, body);
    try {
      const response = await fetchFn(target.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sync-Timestamp': timestamp, 'X-Sync-Signature': signature },
        body,
      });
      if (response.ok) return true;
      // 4xx is our mistake, not the network's: trying again cannot fix it.
      if (response.status >= 400 && response.status < 500) return false;
    } catch {
      // fall through to the next attempt
    }
    await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
  }
  return false;
}
