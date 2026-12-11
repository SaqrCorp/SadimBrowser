// SPDX-License-Identifier: Apache-2.0
// Ported from SaqrCorp/twlm-playground src-tauri/src/wasl/sse.rs (Apache-2.0).
// Changed for Sadim: rewritten in JavaScript for a WebExtension.

/**
 * Server-sent events from `/api/chat`: `data: <json>` lines, events split by a blank line. Only JSON objects
 * with a string `type` are passed on.
 */

/** No single event is this large; a buffer that grows past it is not SSE. */
export const MAX_EVENT_CHARS = 2 * 1024 * 1024;

function parseBlock(block) {
  const data = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => (line[5] === ' ' ? line.slice(6) : line.slice(5)));
  if (!data.length) return null;
  try {
    const value = JSON.parse(data.join('\n'));
    return value && typeof value === 'object' && !Array.isArray(value) && typeof value.type === 'string' ? value : null;
  } catch {
    return null;
  }
}

export class SseParser {
  #buffer = '';

  /** The events completed by this chunk of text. Throws when an event grows past MAX_EVENT_CHARS. */
  push(chunk) {
    this.#buffer += chunk;
    const events = [];
    for (;;) {
      const match = /\r?\n\r?\n/.exec(this.#buffer);
      if (!match) break;
      const event = parseBlock(this.#buffer.slice(0, match.index));
      this.#buffer = this.#buffer.slice(match.index + match[0].length);
      if (event) events.push(event);
    }
    if (this.#buffer.length > MAX_EVENT_CHARS) {
      throw Object.assign(new Error('The answer stream sent an event that is too large.'), { code: 'bad_response' });
    }
    return events;
  }

  /** The last event, when the stream ends without a trailing blank line. */
  finish() {
    const block = this.#buffer;
    this.#buffer = '';
    return parseBlock(block);
  }
}
