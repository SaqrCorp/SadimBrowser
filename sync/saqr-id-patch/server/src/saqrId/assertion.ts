/**
 * The sync assertion: what Saqr ID tells Sadim's sync server about a person.
 *
 * One thing, and nothing else: "this is account <sub>", signed ES256, good for
 * five minutes. No email, no name, no plan, no device: a storage server needs
 * none of it to store a bookmark, and a token that carries an email turns every
 * storage log into a directory of users.
 *
 * The contract this implements is docs/SYNC-TOKEN.md in SaqrCorp/SadimBrowser
 * (worker/sync/docs/SYNC-TOKEN.md once the worker lands there). The public half
 * is published at GET /.well-known/jwks.json, which is the only thing the sync
 * server reads to verify one.
 */
import type { Settings } from '../env.ts';

/** The `aud` the sync server requires. A shape change gets a new one, never a new meaning. */
export const SYNC_AUDIENCE = 'sadim-sync';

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

/**
 * The signing key, when one is configured. `SAQR_ID_ASSERTION_KEY` is a private
 * JWK as JSON (EC, P-256, with `d`); `SAQR_ID_ASSERTION_KID` names it. Without
 * both, no assertion is minted and the sync trade says `sync_unavailable`,
 * which is the safe direction: a client that cannot prove itself syncs nothing.
 */
export function assertionKey(settings: Settings): { kid: string; privateJwk: JsonWebKey } | null {
  const configured = settings.syncAssertion;
  return configured ?? null;
}

/** The public half, as a JWKS document. `d` never leaves the private JWK. */
export function syncJwks(settings: Settings): { keys: JsonWebKey[] } {
  const configured = assertionKey(settings);
  if (!configured) return { keys: [] };
  const { kty, crv, x, y } = configured.privateJwk as JsonWebKey & { kty: string; crv: string; x: string; y: string };
  return {
    keys: [{ kty, crv, x, y, kid: configured.kid, alg: 'ES256', use: 'sig' }],
  };
}

/**
 * Mint an assertion for one account. Returns null when no key is configured, so
 * the caller can answer `sync_unavailable` rather than minting something the
 * sync server would refuse anyway.
 */
export async function mintSyncAssertion(uid: string, settings: Settings, now = Date.now()): Promise<string | null> {
  const configured = assertionKey(settings);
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
