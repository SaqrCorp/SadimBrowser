// SPDX-License-Identifier: Apache-2.0
// Ported from SaqrCorp/twlm-playground src-tauri/src/wasl/auth.rs (Apache-2.0).
// Changed for Sadim: rewritten in JavaScript over fetch; no Turnstile token, which an add-on page cannot get.

/**
 * Sign-in, two-step verification, guest sessions and sign-out against a Wasl gateway, as a desktop client
 * (`client: "desktop"`, bearer tokens). When the server publishes a Firebase config, the email and password
 * are first checked with Firebase's REST API and the ID token is exchanged at `/api/auth/firebase`; if
 * Firebase does not know them, they go to `/api/auth/login`. A server that asks for its security check
 * answers `turnstile_required`, which the panel explains (docs/ARCHITECTURE.md section 5).
 */

import { readCapped, requestInit, requestJson } from './client.js';
import { waslError } from './errors.js';

const FIREBASE_SIGN_IN = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword';

const badResponse = (what) => waslError('bad_response', `The server's ${what} answer had an unexpected shape.`);

/** A LoginResponse: a session, or the challenge for a second factor. */
export function finish(answer) {
  const challenge = answer?.twoFactor?.challenge;
  if (typeof challenge === 'string' && challenge) {
    return { status: 'two_factor', challenge, expiresAt: answer.twoFactor.expiresAt };
  }
  const token = answer?.token;
  const email = answer?.account?.email;
  if (typeof token !== 'string' || !token || token.length > 512 || typeof email !== 'string') throw badResponse('sign-in');
  const name = typeof answer.account.name === 'string' ? answer.account.name : '';
  return { status: 'signed_in', session: { kind: 'account', token, email, name } };
}

async function firebaseIdToken(fetchFn, apiKey, email, password) {
  if (typeof apiKey !== 'string' || !apiKey || apiKey.length > 100 || !/^[\w-]+$/.test(apiKey)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let response;
  let value = null;
  try {
    response = await fetchFn(
      `${FIREBASE_SIGN_IN}?key=${apiKey}`,
      requestInit({ method: 'POST', body: { email, password, returnSecureToken: true }, signal: controller.signal }),
    );
    value = JSON.parse((await readCapped(response, 256 * 1024)) || 'null');
  } catch {
    // Firebase unreachable or unreadable: the Wasl password path may still work.
    if (!response?.ok) return null;
  } finally {
    clearTimeout(timer);
  }
  if (response.ok) {
    if (typeof value?.idToken !== 'string') throw waslError('bad_response', 'Firebase answered without an ID token.');
    return value.idToken;
  }
  const reason = String(value?.error?.message ?? '');
  if (reason.startsWith('TOO_MANY_ATTEMPTS_TRY_LATER')) throw waslError('too_many_attempts', `Firebase: ${reason}`);
  if (reason.startsWith('USER_DISABLED')) throw waslError('account_disabled', `Firebase: ${reason}`);
  return null;
}

export async function signIn(fetchFn, server, email, password) {
  email = String(email ?? '').trim();
  password = String(password ?? '');
  if (!email || !password || email.length > 320 || password.length > 1024) {
    throw waslError('invalid_credentials', 'Enter an email address and a password.');
  }
  const info = await requestJson(fetchFn, `${server}/api/info`);
  const idToken = await firebaseIdToken(fetchFn, info?.firebase?.apiKey, email, password);
  if (idToken) {
    const answer = await requestJson(fetchFn, `${server}/api/auth/firebase`, {
      method: 'POST',
      body: { idToken, intent: 'login', client: 'desktop' },
    });
    return finish(answer);
  }
  const answer = await requestJson(fetchFn, `${server}/api/auth/login`, {
    method: 'POST',
    body: { email, password, client: 'desktop' },
  });
  return finish(answer);
}

export async function secondFactor(fetchFn, server, challenge, code) {
  const answer = await requestJson(fetchFn, `${server}/api/auth/login/2fa`, {
    method: 'POST',
    body: { challenge, code: String(code ?? '').replace(/\s/g, '') },
  });
  return finish(answer);
}

export async function startGuest(fetchFn, server) {
  const status = await requestJson(fetchFn, `${server}/api/guest/session`, { method: 'POST', body: { client: 'desktop' } });
  const token = status?.token;
  if (typeof token !== 'string' || !token.startsWith('guest.') || token.length > 512) throw badResponse('guest session');
  return { kind: 'guest', token, expiresAt: Number.isSafeInteger(status.expiresAt) ? status.expiresAt : undefined };
}

/** End the session on the server, best effort. */
export async function signOut(fetchFn, server, session) {
  if (session?.kind !== 'account') return;
  await requestJson(fetchFn, `${server}/api/auth/logout`, { method: 'POST', body: {}, token: session.token }).catch(() => {});
}
