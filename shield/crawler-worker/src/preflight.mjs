/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Is the host answering at all? Phishing hosts are taken down within hours, so
// most of a queue is dead by the time it is read. One plain request tells
// that for nothing: browser minutes are only spent on hosts that answer.
// The request carries the crawler's honest user agent and reads no body.

import { BOT_USER_AGENT } from "../../crawler/src/config.mjs";
import { RUN } from "./limits.mjs";

/**
 * @param {string} host
 * @param {Function} [fetchImpl]
 * @param {number} [timeoutMs]
 * @param {(host: string) => Promise<string>} [allowHost] What may be done with
 *   the host (network.mjs). Asked again here, after the queue's own check, so
 *   no request leaves for a name that answers with a private address even if
 *   a caller forgot to ask.
 * @returns {Promise<{alive: boolean, status?: number, reason?: string}>}
 */
export async function preflight(host, fetchImpl = fetch, timeoutMs = RUN.preflightTimeoutMs, allowHost = null) {
  if (allowHost && (await allowHost(host)) != "public") {
    return { alive: false, reason: "not-public" };
  }
  try {
    const res = await fetchImpl(`https://${host}/`, {
      method: "GET",
      redirect: "manual",
      headers: { "user-agent": BOT_USER_AGENT, accept: "text/html,*/*;q=0.5" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    await res.body?.cancel().catch(() => {});
    return { alive: true, status: res.status };
  } catch (e) {
    return { alive: false, reason: /timeout|abort/i.test(String(e?.name ?? e)) ? "timeout" : "unreachable" };
  }
}

/** Preflight many hosts, six at a time (a Worker waits on six connections at once). */
export async function preflightAll(hosts, fetchImpl = fetch, allowHost = null) {
  const out = new Map();
  for (let i = 0; i < hosts.length; i += 6) {
    const group = hosts.slice(i, i + 6);
    const results = await Promise.all(group.map(h => preflight(h, fetchImpl, RUN.preflightTimeoutMs, allowHost)));
    group.forEach((h, j) => out.set(h, results[j]));
  }
  return out;
}
