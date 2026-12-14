// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * "Sign in with Saqr ID" (SaqrCorp/Wasl docs/SAQR_ID.md): the panel signs in to the user's Saqr ID through Wasl's
 * Connect page, with a PKCE handoff (RFC 7636), so Wasl's website runs its own sign-in (Google or email) and its own
 * bot check, and the add-on never sees a password.
 *
 * 1. The background makes a verifier and a state, and keeps both in memory only.
 * 2. It opens `<wasl>/connect?client=sadim&state=...&code_challenge=...&code_challenge_method=S256` in a tab.
 * 3. The user signs in there if needed and presses Allow or Cancel. The page ends on `<wasl>/connect/done#code=...&state=...`
 *    or `<wasl>/connect/done#error=access_denied&state=...`.
 * 4. The background reads that fragment (connectResult), checks the state, closes the tab, and trades the code and
 *    the verifier for a session token at `POST <wasl>/api/auth/connect/token` (exchangeCode).
 *
 * Nothing here uses a browser API, so the tests run it in Node.
 */

import { requestJson } from './client.js';
import { waslError } from './errors.js';

/** The connect page's client name, which Wasl's website shows on its consent screen. */
export const CONNECT_CLIENT = 'sadim';
/** How long the background waits for the user on Wasl's website. */
export const CONNECT_TIMEOUT_MS = 10 * 60_000;
/** 32 random bytes: a 43-character verifier, the shortest RFC 7636 allows and 256 bits of chance. */
const VERIFIER_BYTES = 32;
/** 24 random bytes: a 32-character state. */
const STATE_BYTES = 24;
const MAX_CODE_CHARS = 512;
const MAX_TOKEN_CHARS = 512;

/** Bytes as base64url without padding (RFC 4648 section 5). */
export function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomText(bytes, cryptoImpl) {
  const buffer = new Uint8Array(bytes);
  cryptoImpl.getRandomValues(buffer);
  return base64url(buffer);
}

/** A PKCE code verifier: 43 characters of base64url from crypto.getRandomValues. */
export function makeVerifier(cryptoImpl = globalThis.crypto) {
  return randomText(VERIFIER_BYTES, cryptoImpl);
}

/** The state that ties the connect page's answer to this request: 32 random base64url characters. */
export function makeState(cryptoImpl = globalThis.crypto) {
  return randomText(STATE_BYTES, cryptoImpl);
}

/** RFC 7636 verifier: 43 to 128 characters of [A-Za-z0-9-._~]. */
export function isVerifier(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._~-]{43,128}$/.test(value);
}

/** S256: base64url(SHA-256(verifier)) without padding. */
export async function challengeFor(verifier, cryptoImpl = globalThis.crypto) {
  if (!isVerifier(verifier)) throw waslError('bad_request', 'The code verifier must be 43 to 128 base64url characters.');
  const digest = await cryptoImpl.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** The page on Wasl's website that signs the user in and asks them to allow Sadim. */
export function connectUrl(server, state, challenge) {
  const query = new URLSearchParams({ client: CONNECT_CLIENT, state, code_challenge: challenge, code_challenge_method: 'S256' });
  return `${server}/connect?${query}`;
}

/** Where the connect page ends, with the answer in the fragment. `server` is an origin without a trailing slash. */
export function isConnectDone(url, server) {
  return typeof url === 'string' && typeof server === 'string' && url.startsWith(`${server}/connect/done#`);
}

/** Wasl's own connect pages, where the add-on never runs page code. */
export function isConnectPage(url, server) {
  if (typeof url !== 'string' || typeof server !== 'string') return false;
  const base = `${server}/connect`;
  return url === base || (url.startsWith(base) && /^[/?#]/.test(url.slice(base.length)));
}

/** Equal strings, compared without stopping at the first difference. */
function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * The connect page's answer, read from the done address's fragment: `{ code }` when the user allowed Sadim, or an
 * error shape: `connect_denied` (Cancel), `connect_state` (an answer to another request), `connect_failed` (anything
 * else). The fragment never reaches a server, so the code is not in Wasl's or anyone's request logs.
 */
export function connectResult(url, server, expectedState) {
  if (!isConnectDone(url, server)) return { error: waslError('connect_failed', 'Not the connect page.') };
  const params = new URLSearchParams(url.slice(url.indexOf('#') + 1));
  if (!sameText(params.get('state') ?? '', expectedState)) {
    return { error: waslError('connect_state', 'The connect page answered another request.') };
  }
  const error = params.get('error');
  if (error === 'access_denied') return { error: waslError('connect_denied', 'The user chose Cancel on the connect page.') };
  if (error) return { error: waslError('connect_failed', `The connect page answered ${error.slice(0, 64)}.`) };
  const code = params.get('code') ?? '';
  if (!code || code.length > MAX_CODE_CHARS || !/^[A-Za-z0-9._~-]+$/.test(code)) {
    return { error: waslError('connect_failed', 'The connect page gave no usable code.') };
  }
  return { code };
}

/** A token answer: `{ account: { email, name? }, token }`. */
export function sessionFrom(answer) {
  const token = answer?.token;
  const email = answer?.account?.email;
  if (typeof token !== 'string' || !token || token.length > MAX_TOKEN_CHARS || typeof email !== 'string') {
    throw waslError('bad_response', "The server's sign-in answer had an unexpected shape.");
  }
  const name = typeof answer.account.name === 'string' ? answer.account.name.slice(0, 200) : '';
  return { kind: 'account', token, email: email.slice(0, 320), name };
}

/**
 * Trade the one-time code and the verifier for a session token. No cookies, no redirects (client.js), so the
 * answer can only come from the Wasl address. A 400 or 401 is an expired, used or wrong code: `invalid_code`.
 */
export async function exchangeCode(fetchFn, server, code, codeVerifier) {
  if (!isVerifier(codeVerifier)) throw waslError('bad_request', 'No code verifier.');
  let answer;
  try {
    answer = await requestJson(fetchFn, `${server}/api/auth/connect/token`, { method: 'POST', body: { code, codeVerifier } });
  } catch (error) {
    if (error?.status === 400 || error?.status === 401) {
      throw waslError('invalid_code', String(error.message ?? ''), { status: error.status });
    }
    throw error;
  }
  return sessionFrom(answer);
}

/** End the session on the server, best effort: the add-on forgets the token either way. */
export async function signOut(fetchFn, server, session) {
  if (session?.kind !== 'account' || !session.token) return;
  await requestJson(fetchFn, `${server}/api/auth/logout`, { method: 'POST', body: {}, token: session.token }).catch(() => {});
}
