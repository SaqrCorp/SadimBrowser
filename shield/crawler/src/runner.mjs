/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The visit as the Cloudflare Worker runs it (SaqrCorp/SShield-Extended's docs/DETECTION.md section
// 10.4). The Worker hands Browser Run's /script one script that holds this
// file and the files it imports (crawler-worker/build/bundle.mjs joins them),
// so the whole analysis happens inside the browser's own runtime: the capture
// is built, the signals and the verdict run, and only a small result comes
// back. The Worker's 10 ms of CPU per run goes to the database, not to pages.
//
// Same rules as browser.mjs, with these differences (each is a limit of the
// free plan or of the runtime, listed in the design document):
//   - one visit as the crawler, with the honest user agent: Browser Run marks
//     its requests as automated anyway, so there is no second, "visitor" load
//     and no cloaking comparison;
//   - names are not resolved here (no DNS in the runtime): the Worker checked
//     the host before it spent browser time, and this refuses any request to
//     an address or to a local name;
//   - a download is recorded by name and address and never read or kept
//     (the context does not accept downloads).
//
// No Node-only API: it runs in Browser Run's isolated Worker.

import { assemble, emptyHooks, mergeHooks } from "./capture.mjs";
import { extractPage, installHooks } from "./collector.mjs";
import { BOT_USER_AGENT, RUNNER } from "./config.mjs";
import { hostOf } from "./domain.mjs";
import { makeGuard } from "./guard.mjs";
import { clickAndProbe } from "./interact.mjs";
import { judge, makeContext } from "./verdict.mjs";

/** An address or a local name is never requested by the Worker's browser. */
export function refusedHost(host) {
  if (!host) {
    return true;
  }
  if (/^[\d.]+$/.test(host) || host.includes(":")) {
    return true;
  }
  return !host.includes(".") || /\.(local|localhost|internal|lan|home|corp)$/.test(host);
}

async function readHooks(page) {
  const merged = emptyHooks();
  for (const frame of page.frames()) {
    try {
      mergeHooks(merged, await frame.evaluate(() => (window.__sshield ? JSON.parse(JSON.stringify(window.__sshield)) : null)));
    } catch {
      // A frame that went away has nothing to say.
    }
  }
  return merged;
}

function randomMarker() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `sshp${[...bytes].map(b => b.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * One visit, as a capture (the shape signals.mjs reads).
 *
 * @param {object} browser A Playwright browser.
 * @param {string} url
 * @param {{fixtures?: Function, meta?: object, limits?: object}} [options] `fixtures` answers every address from memory (tests).
 */
export async function captureOne(browser, url, { fixtures, meta = {}, limits = RUNNER } = {}) {
  const startedAt = Date.now();
  const since = () => Date.now() - startedAt;
  const state = { requests: [], responses: [], scriptBodies: [], scriptChars: 0, assets: [], downloads: [], popups: [], dialogs: [], navLog: [], clicks: [], firstClickAt: null, refused: 0 };
  const pending = [];

  const context = await browser.newContext({
    userAgent: BOT_USER_AGENT,
    viewport: { width: 1280, height: 720 },
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "light",
    acceptDownloads: false,
    serviceWorkers: "block",
    permissions: [],
    ignoreHTTPSErrors: true,
  });
  let mainPage = null;

  await context.route("**/*", async route => {
    const request = route.request();
    const target = request.url();
    const method = request.method();
    state.requests.push({
      url: target.slice(0, 600),
      host: hostOf(target),
      method,
      type: request.resourceType(),
      navigation: request.isNavigationRequest(),
      at: since(),
      postData: (request.postData() ?? "").slice(0, limits.maxPostDataChars),
    });
    try {
      if (!/^https?:\/\//i.test(target) || state.requests.length > limits.maxRequests || refusedHost(hostOf(target))) {
        state.refused++;
        return await route.abort("blockedbyclient");
      }
      if (method != "GET" && method != "HEAD" && method != "OPTIONS") {
        // Never let a page send anything: the request is recorded above.
        return request.isNavigationRequest() ? await route.abort("blockedbyclient") : await route.fulfill({ status: 204, body: "" });
      }
      if (fixtures) {
        const answer = fixtures(target, { method, type: request.resourceType(), headers: request.headers() });
        if (!answer) {
          state.refused++;
          return await route.abort("blockedbyclient");
        }
        return await route.fulfill({ status: answer.status ?? 200, headers: answer.headers ?? { "content-type": "text/html; charset=utf-8" }, body: answer.body ?? "" });
      }
      return await route.continue();
    } catch {
      // The page or the context closed under the request.
    }
  });

  context.on("response", response => {
    pending.push(
      (async () => {
        const request = response.request();
        const headers = response.headers();
        const type = request.resourceType();
        const record = { url: request.url().slice(0, 600), status: response.status(), type, contentType: (headers["content-type"] ?? "").slice(0, 120), location: (headers.location ?? "").slice(0, 600) };
        state.responses.push(record);
        if (request.isNavigationRequest() && request.frame() == mainPage?.mainFrame() && record.status >= 300 && record.status < 400) {
          state.navLog.push({ kind: "http", url: record.url, status: record.status, to: record.location, at: since() });
        }
        if (record.status >= 300 && record.status < 400) {
          return;
        }
        if ((type == "script" || /javascript/.test(record.contentType)) && state.scriptBodies.length < limits.maxScripts && state.scriptChars < limits.maxScriptChars) {
          const text = (await response.text()).slice(0, limits.maxScriptChars / 4);
          state.scriptChars += text.length;
          state.scriptBodies.push({ src: record.url, text, bytes: text.length, sha256: "" });
        }
      })().catch(() => {})
    );
  });

  const noteDownload = (address, filename) => {
    const url = String(address).slice(0, 600);
    if (!state.downloads.some(d => d.url == url)) {
      state.downloads.push({ url, filename: String(filename).slice(0, 200), at: since(), afterClick: state.firstClickAt != null && since() >= state.firstClickAt, bytes: 0, sha256: "", magic: "" });
    }
  };

  context.on("page", async page => {
    page.on("dialog", dialog => {
      state.dialogs.push(dialog.message().slice(0, 200));
      dialog.dismiss().catch(() => {});
    });
    page.on("download", download => noteDownload(download.url(), download.suggestedFilename()));
    // A page another page opened is a pop-up: record it and close it soon.
    if (await page.opener().catch(() => null)) {
      state.popups.push({ url: page.url().slice(0, 600), at: since() });
      setTimeout(() => page.close().catch(() => {}), 1_000);
    }
  });
  await context.addInitScript(installHooks);

  const capture = { v: 1, url, mode: "full", userAgent: BOT_USER_AGENT, meta, status: null, error: null, partial: false };

  const run = async () => {
    const page = await context.newPage();
    mainPage = page;
    page.on("framenavigated", frame => {
      if (frame == page.mainFrame()) {
        state.navLog.push({ kind: "nav", url: frame.url().slice(0, 600), at: since() });
      }
    });
    try {
      const response = await page.goto(url, { timeout: limits.navigationMs, waitUntil: "load" });
      capture.status = response?.status() ?? null;
    } catch (e) {
      const message = String(e.message ?? e);
      if (/Download is starting/i.test(message)) {
        // A navigation that turns into a download is not a failure; it is recorded.
        noteDownload(url, new URL(url).pathname.split("/").pop() || "download");
      } else {
        capture.error = /Timeout/i.test(message) ? "timeout" : /ERR_NAME_NOT_RESOLVED/.test(message) ? "dns" : /net::/.test(message) ? (message.match(/net::[A-Z_]+/)?.[0] ?? "network") : "navigation";
      }
    }
    await page.waitForLoadState("networkidle", { timeout: limits.settleMs }).catch(() => {});
    await page.waitForTimeout(300).catch(() => {});

    let dom = null;
    try {
      dom = await page.evaluate(extractPage, limits);
    } catch {
      capture.error ??= "no-document";
    }
    const acted = await clickAndProbe(page, dom, state, { limits, interact: true, probe: true, since, marker: randomMarker() });
    capture.hooks = await readHooks(page);
    capture.dom = acted.dom;
    capture.probe = acted.probe;
    capture.finalUrl = page.url();
  };

  let timer;
  try {
    const running = run().catch(e => {
      capture.error ??= "crash";
      capture.crash = String(e?.message ?? e).slice(0, 200);
    });
    await Promise.race([
      running,
      new Promise(resolve => {
        timer = setTimeout(() => {
          capture.partial = true;
          capture.error ??= "budget";
          resolve();
        }, limits.siteBudgetMs);
      }),
    ]);
    // Bodies still being read get a short wait, never an open-ended one.
    let drain;
    await Promise.race([Promise.allSettled(pending), new Promise(resolve => (drain = setTimeout(resolve, limits.drainMs)))]);
    clearTimeout(drain);
  } finally {
    clearTimeout(timer);
    await context.close().catch(() => {});
  }
  return assemble(capture, state, since());
}

/** The part of a verdict the Worker keeps: small, and enough for the lifecycle and the evidence. */
export function compactResult(verdict) {
  return {
    verdict: verdict.verdict,
    score: verdict.score,
    high: verdict.high,
    status: verdict.status,
    reason: verdict.reason,
    overridden: verdict.overridden,
    privacy: verdict.privacy?.level,
    signals: verdict.signals.slice(0, 12).map(s => ({ id: s.id, strength: s.strength, score: s.score, blocking: s.blocking, evidence: s.evidence.slice(0, 3).map(e => String(e).slice(0, 240)) })),
  };
}

/**
 * Visit the targets and judge each, with the rules of the command line. Up to
 * `concurrency` pages are open at once in the one browser (tabs: the free plan
 * counts browser time per browser, not per page).
 *
 * @param {object} browser A Playwright browser.
 * @param {{host: string, url: string, source?: string, meta?: object}[]} targets
 * @param {{brands: {brands: object[]}, allowlist: object, miners: object}} data The files of crawler/data.
 * @param {{deadlineAt?: number, concurrency?: number, fixtures?: Function}} [options] No visit starts after `deadlineAt` (a time in ms).
 * @returns {Promise<{host: string, url: string, finalUrl?: string, ms?: number, skipped?: boolean, error?: string, result?: object}[]>}
 */
export async function runVisits(browser, targets, data, { deadlineAt = Infinity, concurrency = 1, fixtures } = {}) {
  const guard = makeGuard(data.allowlist, data.brands);
  const base = makeContext({ brands: data.brands.brands, guard, tracker: null, miners: data.miners });
  const out = new Array(targets.length);
  let next = 0;
  const worker = async () => {
    while (next < targets.length) {
      const i = next++;
      const target = targets[i];
      if (Date.now() > deadlineAt) {
        out[i] = { host: target.host, url: target.url, skipped: true };
        continue;
      }
      try {
        const cap = await captureOne(browser, target.url, { fixtures, meta: { source: target.source ?? "", ...(target.meta ?? {}) } });
        const verdict = judge(cap, { ...base, now: Date.now() });
        out[i] = { host: target.host, url: target.url, finalUrl: cap.finalUrl, ms: cap.ms, result: compactResult(verdict) };
      } catch (e) {
        out[i] = { host: target.host, url: target.url, error: String(e?.message ?? e).slice(0, 200) };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, targets.length)) }, worker));
  return out;
}
