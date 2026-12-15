// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * "Sign in with Saqr ID" (SaqrCorp/Wasl docs/SAQR_ID.md): Sadim signs in to the user's Saqr ID once, for the whole
 * browser, on Saqr ID's own site (client "sadim"), with a PKCE handoff (RFC 7636), so Saqr ID runs its own sign-in
 * (Google or email) and its own bot check, and the add-on never sees a password. The Wasl panel uses the session it
 * gives, and Settings shows its name and email (features/SadimSaqrId.sys.mjs).
 *
 * 1. The background makes a verifier and a state, and keeps both in memory only.
 * 2. It opens `<saqr id>/connect?client=sadim&state=...&code_challenge=...&code_challenge_method=S256` in a tab of a
 *    normal window. A browser already signed in to Saqr ID asks once ("Continue as ..."), then never again.
 * 3. The page ends on `<wasl>/connect/done#code=...&state=...` or `<wasl>/connect/done#error=access_denied&state=...`
 *    (Saqr ID keeps Wasl's done address); a done page on Saqr ID's own origin is accepted too.
 * 4. The background reads that fragment (connectResult), checks the state, closes the tab, and trades the code and
 *    the verifier for a session token at `POST <saqr id>/api/auth/connect/token` (exchangeCode).
 *
 * With a stand-in gateway set in the panel (`http://localhost:8787`), every step stays on that gateway.
 *
 * Nothing here uses a browser API, so the tests run it in Node.
 */

import { DEFAULT_SERVER, SAQR_ID_ORIGIN } from './address.js';
import { requestJson } from './client.js';
import { waslError } from './errors.js';

/** The connect page's client name, which Saqr ID shows on its consent screen. */
export const CONNECT_CLIENT = 'sadim';
/** How long the background waits for the user on Saqr ID's site. */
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

/** Where the sign-in runs: Saqr ID for Wasl's own service, or a stand-in gateway's own pages. */
export function accountOrigin(server) {
  return server === DEFAULT_SERVER ? SAQR_ID_ORIGIN : server;
}

/** The origins whose done page may end a sign-in: Wasl's and Saqr ID's for Wasl's service, else the gateway's. */
function doneOrigins(server) {
  return server === DEFAULT_SERVER ? [DEFAULT_SERVER, SAQR_ID_ORIGIN] : [server];
}

/** The page on Saqr ID's site that signs the user in and asks them to allow Sadim. */
export function connectUrl(server, state, challenge) {
  const query = new URLSearchParams({ client: CONNECT_CLIENT, state, code_challenge: challenge, code_challenge_method: 'S256' });
  return `${accountOrigin(server)}/connect?${query}`;
}

/** Saqr ID's sign-out page, which ends its own session on the web for Sadim's client. */
export function signOutPageUrl() {
  return `${SAQR_ID_ORIGIN}/signout?${new URLSearchParams({ client: CONNECT_CLIENT })}`;
}

/** Where the connect page ends, with the answer in the fragment. `server` is an origin without a trailing slash. */
export function isConnectDone(url, server) {
  if (typeof url !== 'string' || typeof server !== 'string') return false;
  return doneOrigins(server).some((origin) => url.startsWith(`${origin}/connect/done#`));
}

/** `base` itself, or an address under it: a deeper path, a query or a fragment. */
function under(url, base) {
  return url === base || (url.startsWith(base) && /^[/?#]/.test(url.slice(base.length)));
}

/**
 * The sign-in's pages, where the add-on never runs page code and browse mode never goes: the connect pages, and
 * every page of Saqr ID's site (its account page can remove access or sign out everywhere).
 */
export function isConnectPage(url, server) {
  if (typeof url !== 'string' || typeof server !== 'string') return false;
  return under(url, SAQR_ID_ORIGIN) || doneOrigins(server).some((origin) => under(url, `${origin}/connect`));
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
 * Trade the one-time code and the verifier for a session token, at Saqr ID (or the stand-in gateway). No cookies,
 * no redirects (client.js), so the answer can only come from that address. A 400 or 401 is an expired, used or
 * wrong code: `invalid_code`; a 429 is `too_many_attempts`.
 */
export async function exchangeCode(fetchFn, server, code, codeVerifier) {
  if (!isVerifier(codeVerifier)) throw waslError('bad_request', 'No code verifier.');
  let answer;
  try {
    answer = await requestJson(fetchFn, `${accountOrigin(server)}/api/auth/connect/token`, { method: 'POST', body: { code, codeVerifier } });
  } catch (error) {
    if (error?.status === 400 || error?.status === 401) {
      throw waslError('invalid_code', String(error.message ?? ''), { status: error.status });
    }
    throw error;
  }
  return sessionFrom(answer);
}

/**
 * End the session on Wasl's server (the same sessions as Saqr ID), best effort: the add-on forgets the token either
 * way. Saqr ID's own session on the web ends only on its sign-out page (signOutPageUrl).
 */
export async function signOut(fetchFn, server, session) {
  if (session?.kind !== 'account' || !session.token) return;
  await requestJson(fetchFn, `${server}/api/auth/logout`, { method: 'POST', body: {}, token: session.token }).catch(() => {});
}
