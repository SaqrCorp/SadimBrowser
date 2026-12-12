// SPDX-License-Identifier: Apache-2.0
// Ported from SaqrCorp/twlm-playground src-tauri/src/wasl/chat.rs (Apache-2.0).
// Changed for Sadim: rewritten in JavaScript over fetch; Sadim's app tools (lib/browse.js) when browse mode is on.

/**
 * One streamed answer from `POST /api/chat`. The request is a temporary chat (`temporary: true`) with no
 * personalization, memory, project, time zone or region, so the server keeps nothing of it and learns nothing
 * the user did not type or attach. A run ends at `done` or `error`, when the user stops it, or after
 * IDLE_TIMEOUT_MS without a byte from the server.
 *
 * With browse mode on, the request also declares Sadim's app tools (`appTools`). A follow-up after a tool ran
 * carries its result (`clientResult`, with the step id in the `x-wasl-resume` header) and, from the second
 * follow-up on, the earlier results in order (`appSteps`), as Wasl's contract asks.
 */

import { APP_TOOL_LIMITS, CLIENT_RESULT_CHARS } from './browse.js';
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
  const { appTools, appSteps, clientResult } = params;
  if (appTools !== undefined && (!Array.isArray(appTools) || !appTools.length || appTools.length > APP_TOOL_LIMITS.tools)) {
    return 'Invalid app tools.';
  }
  if (appSteps !== undefined) {
    if (!appTools || !Array.isArray(appSteps) || !appSteps.length || appSteps.length > APP_TOOL_LIMITS.steps - 1) return 'Invalid app steps.';
    if (!appSteps.every(isStep)) return 'Invalid app steps.';
  }
  if (clientResult !== undefined) {
    if (!appTools || !isStep(clientResult) || typeof clientResult.stepId !== 'string' || !clientResult.stepId || clientResult.stepId.length > 64) {
      return 'Invalid tool result.';
    }
  }
  if (appSteps !== undefined && clientResult === undefined) return 'Earlier steps come with a result.';
  return null;
}

/** One tool call that ran: the call as Wasl sent it, whether it worked, and what the model reads. */
function isStep(step) {
  return (
    Boolean(step) &&
    typeof step.call?.name === 'string' &&
    step.call.name.startsWith('app_') &&
    step.call.args !== null &&
    typeof step.call.args === 'object' &&
    !Array.isArray(step.call.args) &&
    typeof step.ok === 'boolean' &&
    typeof step.output === 'string' &&
    step.output.length <= CLIENT_RESULT_CHARS
  );
}

/** The request body: always temporary, never web search, never personal data; app tools only when the caller passes them. */
export function chatBody(params) {
  const body = {
    model: params.model,
    messages: params.messages.map(({ role, text }) => ({ role, text })),
    locale: params.locale,
    webSearch: false,
    temporary: true,
  };
  if (params.chatId) body.chatId = params.chatId;
  if (params.appTools) body.appTools = params.appTools;
  if (params.appSteps?.length) {
    body.appSteps = params.appSteps.map(({ call, ok, output }) => ({ call: { name: call.name, args: call.args }, ok, output }));
  }
  if (params.clientResult) {
    const { stepId, call, ok, output } = params.clientResult;
    body.clientResult = { stepId, call: { name: call.name, args: call.args }, ok, output };
  }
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
        requestInit({
          method: 'POST',
          body: chatBody(params),
          token,
          accept: 'text/event-stream',
          signal: controller.signal,
          resume: params.clientResult?.stepId,
        }),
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
