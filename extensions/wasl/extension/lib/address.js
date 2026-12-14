// SPDX-License-Identifier: Apache-2.0
// Ported from SaqrCorp/twlm-playground src-tauri/src/wasl/address.rs (Apache-2.0).
// Changed for Sadim: rewritten in JavaScript for a WebExtension.

/** Which Wasl server addresses the panel accepts, and where Saqr ID lives. */

export const DEFAULT_SERVER = 'https://wasl.sqr.workers.dev';
/**
 * Saqr ID's own site (SaqrCorp/Wasl docs/SAQR_ID.md): the same accounts and sessions as Wasl's service at
 * DEFAULT_SERVER. Sadim's sign-in runs there; a stand-in gateway set in the panel keeps its own sign-in pages.
 */
export const SAQR_ID_ORIGIN = 'https://id.sqr.workers.dev';

function isLoopback(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '::1') return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

/**
 * https on any host, or plain http only on the loopback interface (a Wasl gateway run on this computer).
 * The address is reduced to its origin, so a pasted link to a page on the server still names the server.
 * Returns the origin, or null for an address the panel refuses.
 */
export function normalizeServer(input) {
  let url;
  try {
    url = new URL(String(input ?? '').trim());
  } catch {
    return null;
  }
  const allowed = url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback(url.hostname));
  if (!allowed || !url.hostname || url.username || url.password) return null;
  return url.origin;
}
