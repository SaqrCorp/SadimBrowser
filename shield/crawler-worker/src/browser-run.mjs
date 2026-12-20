/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// One call to Browser Run (SaqrCorp/SShield-Extended's docs/DETECTION.md section 10.4). The Worker
// sends the runner's source and the targets to the browser binding's
// script(), which runs it in an isolated Worker connected to a browser. The
// pages are opened, read and judged there (crawler/src/runner.mjs);
// only a small JSON result comes back, so the Worker's 10 ms of CPU is not
// spent on pages.

import { RUNNER } from "../../crawler/src/config.mjs";
import { RUN } from "./limits.mjs";
import { RUNNER_SOURCE } from "./generated/runner-source.mjs";

/** The provider's "you used today's browser minutes" answer (HTTP 429). */
export const DAY_LIMIT = /browser time limit/i;

/** The source one run sends: the runner with this run's targets in place of the placeholder. */
export function sourceFor(targets, windowMs, concurrency = RUN.concurrency) {
  const input = JSON.stringify({ targets, windowMs, concurrency });
  return RUNNER_SOURCE.replace("__INPUT__", () => input);
}

/**
 * @param {{script: Function, closeSession: Function}} binding The Browser Run binding.
 * @param {{host: string, url: string, source?: string, meta?: object}[]} targets
 * @param {{sliceMs: number}} options The time this run reserved, overhead included.
 * @returns {Promise<{ok: true, results: object[], usedMs: number} | {ok: false, status: number, dayLimit: boolean, message: string, usedMs: number}>}
 */
export async function visitInBrowser(binding, targets, { sliceMs }) {
  const startedAt = Date.now();
  if (typeof binding?.script != "function") {
    // The Worker has no browser binding, or this plan's binding has no script().
    return { ok: false, status: 0, dayLimit: false, message: "the Browser Run binding has no script() method", usedMs: 0 };
  }
  // No page starts later than a whole site's budget (and the runner's last wait) before the script's timeout,
  // so one slow site cannot time the script out and lose every result of the run.
  const timeoutMs = Math.min(120_000, Math.max(20_000, sliceMs - 5_000));
  const windowMs = Math.max(5_000, timeoutMs - RUNNER.siteBudgetMs - RUNNER.drainMs - 2_000);
  let sessionId = null;
  try {
    const response = await binding.script(sourceFor(targets, windowMs), { library: "playwright", timeout: timeoutMs, keepAlive: 10_000 });
    sessionId = response.headers.get("cf-browser-session-id");
    const header = Number(response.headers.get("x-browser-ms-used"));
    const wall = Date.now() - startedAt;
    const usedMs = Math.max(wall, Number.isFinite(header) ? header : 0);
    const text = await response.text();
    if (!response.ok) {
      return { ok: false, status: response.status, dayLimit: response.status == 429 && DAY_LIMIT.test(text), message: text.slice(0, 300), usedMs };
    }
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return { ok: false, status: 502, dayLimit: false, message: "the browser's answer was not JSON", usedMs };
    }
    if (!body?.success || !Array.isArray(body.result)) {
      return { ok: false, status: 502, dayLimit: false, message: "the browser's answer had no results", usedMs };
    }
    return { ok: true, results: body.result, usedMs };
  } catch (e) {
    return { ok: false, status: 0, dayLimit: false, message: String(e?.message ?? e).slice(0, 300), usedMs: Date.now() - startedAt };
  } finally {
    // The session counts browser time until it ends: close it now, not after its idle timeout.
    if (sessionId) {
      await binding.closeSession(sessionId).catch(() => {});
    }
  }
}
