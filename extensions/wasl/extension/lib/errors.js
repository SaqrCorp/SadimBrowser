// SPDX-License-Identifier: Apache-2.0
// Ported from SaqrCorp/twlm-playground src-tauri/src/wasl/error.rs and src/features/wasl/errorCodes.ts
// (Apache-2.0). Changed for Sadim: rewritten in JavaScript; message keys name _locales entries.

/**
 * The one error shape the background hands to the panel: `{ code, message, status?, resetsAt?, retryAfterMs? }`.
 * `code` is a Wasl gateway code passed through unchanged, or one of the add-on's own: `not_connected`,
 * `invalid_server`, `unreachable`, `timeout`, `bad_response`, `incomplete`, `aborted`, `http_error`,
 * `not_a_page`, `page_unreadable`, `no_selection`, the sign-in's `connect_denied`, `connect_closed`,
 * `connect_timeout`, `connect_state`, `connect_failed`, and browse mode's `browse_off` and `too_many_steps`. The panel turns the code into a sentence in the user's
 * language and keeps `message` as technical detail.
 */

export function waslError(code, message, extra = {}) {
  return { code, message, ...extra };
}

/** A refusal from the gateway: `{ "error": "<code>", "resetsAt"?: number }` and an optional Retry-After in seconds. */
export function fromResponse(status, body, retryAfter) {
  const raw = body && typeof body === 'object' ? body.error : undefined;
  const code = typeof raw === 'string' && raw.length <= 64 && /^[a-z_]+$/.test(raw) ? raw : 'http_error';
  const error = waslError(code, `The server answered HTTP ${status} (${code}).`, { status });
  if (Number.isSafeInteger(body?.resetsAt)) error.resetsAt = body.resetsAt;
  const seconds = Number.parseInt(retryAfter ?? '', 10);
  if (Number.isSafeInteger(seconds) && seconds >= 0) error.retryAfterMs = seconds * 1000;
  return error;
}

/** Any thrown value as the error shape. */
export function toWaslError(error) {
  if (error && typeof error === 'object' && typeof error.code === 'string') {
    return waslError(error.code, String(error.message ?? ''), pick(error));
  }
  return waslError('unreachable', `Could not reach the server: ${error?.message ?? error}`);
}

function pick(error) {
  const extra = {};
  for (const key of ['status', 'resetsAt', 'retryAfterMs']) if (Number.isSafeInteger(error[key])) extra[key] = error[key];
  return extra;
}

/** Error code -> the _locales message that says it. Anything else reads as errUnknown. */
export const ERROR_KEYS = {
  bad_request: 'errBadRequest',
  unknown_model: 'errUnknownModel',
  model_unreachable: 'errModelUnreachable',
  model_error: 'errModelError',
  vision_unsupported: 'errBadRequest',
  aborted: 'errAborted',
  withheld: 'errWithheld',
  too_long: 'errTooLong',
  too_many_requests: 'errTooManyRequests',
  model_offline: 'errModelOffline',
  model_busy: 'errModelBusy',
  quota_exceeded: 'errQuota',
  moderated: 'errModerated',
  service_busy: 'errServiceBusy',
  auth_required: 'errAuthRequired',
  email_unverified: 'errEmailUnverified',
  account_disabled: 'errAccountDisabled',
  invalid_code: 'errInvalidCode',
  too_many_attempts: 'errConnectFailed',
  connect_denied: 'errConnectDenied',
  connect_closed: 'errConnectClosed',
  connect_timeout: 'errConnectTimeout',
  connect_state: 'errConnectFailed',
  connect_failed: 'errConnectFailed',
  feature_off: 'errFeatureOff',
  accounts_off: 'errFeatureOff',
  not_connected: 'errNotConnected',
  invalid_server: 'errInvalidServer',
  unreachable: 'errUnreachable',
  timeout: 'errTimeout',
  bad_response: 'errBadResponse',
  incomplete: 'errIncomplete',
  not_a_page: 'errNotAPage',
  page_unreadable: 'errPageUnreadable',
  no_selection: 'errNoSelection',
  browse_off: 'errBrowseOff',
  too_many_steps: 'errTooManySteps',
};

/**
 * Codes that say Wasl is full or an allowance is spent, not that anything is broken: a quiet notice, never
 * the error colour (Wasl's docs/VOICE.md).
 */
export const CALM_CODES = new Set([
  'model_busy',
  'model_offline',
  'service_busy',
  'too_many_requests',
  'quota_exceeded',
  'aborted',
  'connect_denied',
  'connect_closed',
  'connect_timeout',
  'browse_off',
  'not_a_page',
  'no_selection',
]);

/** Codes where sending the same message again cannot work, so the notice offers no Try again (docs/VOICE.md). */
export const NO_RETRY_CODES = new Set([
  'quota_exceeded',
  'too_long',
  'not_connected',
  'auth_required',
  'email_unverified',
  'account_disabled',
  'aborted',
  'not_a_page',
  'no_selection',
  'connect_denied',
]);

export function canRetry(code) {
  return !NO_RETRY_CODES.has(code);
}

export function messageKey(code) {
  return Object.hasOwn(ERROR_KEYS, code) ? ERROR_KEYS[code] : 'errUnknown';
}
