// SPDX-License-Identifier: Apache-2.0
// Ported from SaqrCorp/twlm-playground src-tauri/src/wasl/client.rs (Apache-2.0).
// Changed for Sadim: rewritten in JavaScript over fetch; the HTTP function is passed in so tests need no network.

import { fromResponse, waslError } from './errors.js';

/** Ordinary JSON answers (info, sign-in) are small. */
export const MAX_JSON_BYTES = 1024 * 1024;
export const REQUEST_TIMEOUT_MS = 30_000;

/** The header that names the ticket of a follow-up carrying a tool's result (Wasl's CLIENT_RESUME_HEADER). */
export const RESUME_HEADER = 'x-wasl-resume';

/**
 * Every request leaves with no cookies and without following redirects: a redirect could carry the bearer
 * token to another host. `resume` is the step id a follow-up names in RESUME_HEADER.
 */
export function requestInit({ method = 'GET', body, token, accept = 'application/json', signal, resume } = {}) {
  const headers = { Accept: accept };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (typeof resume === 'string' && resume) headers[RESUME_HEADER] = resume;
  return {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'omit',
    redirect: 'manual',
    cache: 'no-store',
    signal,
  };
}

export function isRedirect(response) {
  return response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400);
}

/** Read at most `max` bytes of a response body as text. */
export async function readCapped(response, max) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw waslError('bad_response', `The server's answer exceeds ${max} bytes.`);
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** A 2xx JSON body, or the gateway's refusal as an error. */
export async function jsonOrError(response) {
  if (isRedirect(response)) {
    throw waslError('bad_response', 'The server answered with a redirect. Check the server address.');
  }
  const text = await readCapped(response, MAX_JSON_BYTES);
  let value = null;
  try {
    value = text ? JSON.parse(text) : null;
  } catch {
    value = null;
  }
  if (response.ok) return value;
  throw fromResponse(response.status, value, response.headers.get('Retry-After'));
}

/** One JSON request to `url`, cut off after `timeoutMs`. */
export async function requestJson(fetchFn, url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchFn(url, requestInit({ ...options, signal: controller.signal }));
    return await jsonOrError(response);
  } catch (error) {
    if (controller.signal.aborted) throw waslError('timeout', 'The request timed out.');
    if (error && typeof error.code === 'string') throw error;
    throw waslError('unreachable', `Could not reach the server: ${error?.message ?? error}`);
  } finally {
    clearTimeout(timer);
  }
}
