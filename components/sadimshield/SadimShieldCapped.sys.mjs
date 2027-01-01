/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Sadim's own, not SShield's: the browser caps a bundle download while it
// streams. scripts/sync-sshield.mjs regenerates SadimShieldRules.sys.mjs from
// SShield-Extended, so a helper that only the browser needs lives here.

/**
 * Reads a response body, stopping at maxBytes. Returns the bytes, or null
 * when the body is longer than maxBytes. A body over the limit is cancelled
 * as soon as it passes the limit, so a server that sends no Content-Length
 * cannot make the browser hold an unbounded body in memory.
 *
 * @param {Response} response
 * @param {number} maxBytes
 * @returns {Promise<Uint8Array|null>}
 */
export async function readCapped(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length > maxBytes ? null : bytes;
  }
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}
