// SPDX-License-Identifier: Apache-2.0
// Ported from SaqrCorp/twlm-playground src-tauri/src/wasl/chat.rs (Apache-2.0).
// Changed for Sadim: rewritten in JavaScript over fetch; no app tools yet (docs/ARCHITECTURE.md section 5).

/**
 * One streamed answer from `POST /api/chat`. The request is a temporary chat (`temporary: true`) with no
 * personalization, memory, project, time zone or region, so the server keeps nothing of it and learns nothing
 * the user did not type or attach. A run ends at `done` or `error`, when the user stops it, or after
 * IDLE_TIMEOUT_MS without a byte from the server.
 */

import { jsonOrError, requestInit } from './client.js';
import { waslError } from './errors.js';
import { SseParser } from './sse.js';

export const CONNECT_TIMEOUT_MS = 10_000;
/** The gateway's own model idle limit is 90 s, and a busy model may queue for up to 45 s before that. */
export const IDLE_TIMEOUT_MS = 120_000;
/** Far above any answer the gateway's output caps allow. */
export const MAX_STREAM_BYTES = 32 * 1024 * 1024;
/** The gateway's CHAT_LIMITS.requestTurns. */
export const MAX_TURNS = 400;
export const MAX_REQUEST_CHARS = 2_000_000;

/** Lets Wasl pick an online model. */
export const AUTO_MODEL = 'auto';

/** Null when the request can be sent, or the reason it cannot. */
export function validate(params) {
  const { model, messages, locale, chatId } = params ?? {};
  if (typeof model !== 'string' || !model || model.length > 100) return 'Choose a Wasl model.';
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_TURNS) {
    return 'A request needs between 1 and 400 messages.';
  }
  if (messages.some((turn) => (turn?.role !== 'user' && turn?.role !== 'assistant') || typeof turn.text !== 'string')) {
    return 'Messages are from the user or the assistant.';
  }
  if (messages.reduce((sum, turn) => sum + turn.text.length, 0) > MAX_REQUEST_CHARS) return 'The request is too long.';
  if (locale !== 'en' && locale !== 'ar') return 'Unknown locale.';
  if (chatId !== undefined && (typeof chatId !== 'string' || !chatId || chatId.length > 100)) return 'Invalid chat id.';
  return null;
}

/** The request body: always temporary, never web search, never personal data. */
export function chatBody(params) {
  const body = {
    model: params.model,
    messages: params.messages.map(({ role, text }) => ({ role, text })),
    locale: params.locale,
    webSearch: false,
    temporary: true,
  };
  if (params.chatId) body.chatId = params.chatId;
  return body;
}

/**
 * Stream one answer. `onEvent` gets each event object; the promise resolves when the stream ended with
 * `done` or `error` and rejects with the error shape otherwise. `signal` stops the run.
 */
export async function streamChat(fetchFn, server, token, params, onEvent, signal) {
  const problem = validate(params);
  if (problem) throw waslError('bad_request', problem);
  if (!token) throw waslError('not_connected', 'No Wasl session.');

  const controller = new AbortController();
  let reason = null;
  const stop = (code, message) => {
    reason ??= waslError(code, message);
    controller.abort();
  };
  const onAbort = () => stop('aborted', 'Stopped.');
  if (signal?.aborted) throw waslError('aborted', 'Stopped.');
  signal?.addEventListener('abort', onAbort, { once: true });
  let timer = setTimeout(() => stop('timeout', 'The server did not answer within 10 seconds.'), CONNECT_TIMEOUT_MS);
  const idle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stop('timeout', 'The server sent nothing for 120 seconds.'), IDLE_TIMEOUT_MS);
  };

  let drained = false;
  try {
    let response;
    try {
      response = await fetchFn(
        `${server}/api/chat`,
        requestInit({ method: 'POST', body: chatBody(params), token, accept: 'text/event-stream', signal: controller.signal }),
      );
    } catch (error) {
      throw reason ?? waslError('unreachable', `Could not reach the server: ${error?.message ?? error}`);
    }
    idle();
    if (!response.ok) await jsonOrError(response);
    if (!response.body) throw waslError('bad_response', 'The answer had no body.');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser();
    let received = 0;
    let ended = false;
    const send = (event) => {
      if (event.type === 'done' || event.type === 'error') ended = true;
      onEvent(event);
    };
    for (;;) {
      let next;
      try {
        next = await reader.read();
      } catch (error) {
        throw reason ?? waslError('incomplete', `The connection closed: ${error?.message ?? error}`);
      }
      if (next.done) {
        drained = true;
        break;
      }
      idle();
      received += next.value.byteLength;
      if (received > MAX_STREAM_BYTES) throw waslError('bad_response', 'The answer stream is larger than the panel accepts.');
      for (const event of parser.push(decoder.decode(next.value, { stream: true }))) send(event);
    }
    const last = parser.finish();
    if (last) send(last);
    if (!ended) throw reason ?? waslError('incomplete', 'The connection closed before the answer finished.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    // A run that stopped before the server closed the stream closes the connection.
    if (!drained) controller.abort();
  }
}
