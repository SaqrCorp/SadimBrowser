/**
 * The sync assertion: what Saqr ID tells Sadim's sync server about a person.
 *
 * One thing, and nothing else: "this is account <sub>", signed ES256, good for five minutes. No email, no name, no plan,
 * no device: a storage server needs none of it to store a bookmark, and a token that carries an email turns every
 * storage log into a directory of users.
 *
 * The contract is docs/SYNC-TOKEN.md in SaqrCorp/SadimBrowser. The public half is published at
 * GET /.well-known/jwks.json (saqrId/app.ts), which is the only thing the sync server reads to verify one - it never
 * calls back here.
 */
import type { Settings } from '../env.ts';

/** A published key: a JWK with the `kid` that names it (JsonWebKey itself has no `kid`). */
type PublishedJwk = JsonWebKey & { kid: string };

/**
 * The `aud` the sync server requires: its own address, so an assertion minted for anything else cannot be replayed at
 * it. A shape change gets a new `aud`, never a new meaning.
 */
export const SYNC_AUDIENCE = 'sync.saqrcorp.tech';

/** How long an assertion lives. Five minutes: long enough for one trade, short enough to forget. */
export const ASSERTION_SECONDS = 300;

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlJson(value: unknown): string {
  return base64url(encoder.encode(JSON.stringify(value)));
}

/** The public half of a signing key, as it is published. `d` is never read, so it can never be published. */
function publicJwk(kid: string, jwk: JsonWebKey): PublishedJwk {
  const { kty, crv, x, y } = jwk;
  return { kty, crv, x, y, kid, alg: 'ES256', use: 'sig' };
}

/**
 * The published key set: the key that signs now, then any key still in its rotation overlap. Empty when no key is
 * configured, which is the honest answer - a server with no keys refuses every assertion, and the deploy refuses to
 * ship one.
 */
export function syncJwks(settings: Settings): { keys: PublishedJwk[] } {
  const active = settings.syncAssertion;
  const keys: PublishedJwk[] = [];
  if (active) keys.push(publicJwk(active.kid, active.privateJwk));
  for (const previous of settings.syncPreviousKeys) {
    // A previous key wearing the active kid would publish two different keys under one name: the active one wins.
    if (active && previous.kid === active.kid) continue;
    keys.push(publicJwk(previous.kid, previous));
  }
  return { keys };
}

/**
 * Mint an assertion for one account. Returns null when no key is configured, so the caller answers
 * `sync_unavailable` rather than handing back an id it cannot vouch for.
 */
export async function mintSyncAssertion(uid: string, settings: Settings, now = Date.now()): Promise<string | null> {
  const configured = settings.syncAssertion;
  if (!configured) return null;

  const key = await crypto.subtle.importKey(
    'jwk',
    { ...configured.privateJwk, alg: 'ES256', ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const issued = Math.floor(now / 1000);
  const header = base64urlJson({ alg: 'ES256', kid: configured.kid, typ: 'JWT' });
  const payload = base64urlJson({
    iss: settings.saqrIdOrigin,
    aud: SYNC_AUDIENCE,
    sub: uid,
    iat: issued,
    exp: issued + ASSERTION_SECONDS,
    jti: crypto.randomUUID(),
  });
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(`${header}.${payload}`));
  return `${header}.${payload}.${base64url(new Uint8Array(signature))}`;
}
