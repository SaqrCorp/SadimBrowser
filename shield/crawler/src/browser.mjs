/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// One visit to one site in a locked-down headless browser (docs/SHIELD-DETECTION.md
// section 4). The result is a plain object, a "capture", that signals.mjs
// reads; nothing here decides anything.
//
// The rules of a visit:
//   - a fresh context per site: no cookies, no storage, no service workers;
//   - no permission is granted, no dialog is answered, no form is submitted;
//   - only GET and HEAD leave the browser; any other request is recorded and
//     answered with an empty 204, so a skimmer's POST is seen and never sent;
//   - addresses on private networks are refused, by name and after DNS;
//   - a download is read for its hash and first bytes and then deleted;
//   - the visit stops at the first of its limits (config.mjs LIMITS).
// With `fixtures`, nothing touches the network at all: tests give each address
// a saved answer and every other address is refused.

import { createHash, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { chromium } from "playwright-core";
import { BOT_USER_AGENT, LIMITS } from "./config.mjs";
import { extractPage, installHooks } from "./collector.mjs";
import { hostOf, registrableDomain } from "./domain.mjs";
import { isPrivateAddress } from "./guard.mjs";

const TEST_PAN = "4111111111111111";

export async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ["--disable-extensions", "--disable-sync", "--disable-background-networking", "--disable-component-update", "--mute-audio", "--no-first-run"],
  });
}

/** The browser's own user agent with "Headless" taken out: what a visitor on Windows would send. */
export function visitorUserAgent(browser) {
  return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`;
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

/** A resolver that says whether a host may be visited. Results are kept for the visit. */
export function makeNetworkPolicy(resolve = host => lookup(host, { all: true })) {
  const verdicts = new Map();
  return async host => {
    if (!host) {
      return false;
    }
    if (!verdicts.has(host)) {
      verdicts.set(
        host,
        (async () => {
          if (/^[\d.]+$/.test(host) || host.includes(":")) {
            return !isPrivateAddress(host);
          }
          if (/\.(local|localhost|internal|lan|home|corp)$/.test(host) || !host.includes(".")) {
            return false;
          }
          try {
            const answers = await resolve(host);
            return answers.length > 0 && answers.every(a => !isPrivateAddress(a.address));
          } catch {
            return false;
          }
        })()
      );
    }
    return verdicts.get(host);
  };
}

function emptyHooks() {
  return {
    clipboard: [],
    decoded: [],
    canvas: [],
    fontsUsed: 0,
    wasm: [],
    workers: [],
    rtc: 0,
    audio: 0,
    hardwareReads: 0,
    battery: 0,
    opens: [],
    writes: [],
    dynamicScripts: [],
    submitsBlocked: 0,
  };
}

function mergeHooks(into, from) {
  for (const [k, v] of Object.entries(from ?? {})) {
    if (Array.isArray(v)) {
      into[k] = [...(into[k] ?? []), ...v].slice(0, 100);
    } else if (typeof v == "number") {
      into[k] = Math.max(into[k] ?? 0, v);
    }
  }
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

// ---- One visit -------------------------------------------------------------

/**
 * @param {import("playwright-core").Browser} browser
 * @param {string} url
 * @param {object} [options]
 * @param {string} [options.userAgent] The user agent to send.
 * @param {"full" | "lite"} [options.mode] "lite" does no clicking and no typing (the cloaking comparison).
 * @param {boolean} [options.interact] Click up to two "prove you are human" buttons.
 * @param {boolean} [options.probe] Type a marker into one field and watch where it goes.
 * @param {(url: string, request: object) => ({status?: number, headers?: object, body?: string | Buffer} | null)} [options.fixtures]
 * @param {(host: string) => Promise<boolean>} [options.allowHost] Overrides the network policy (tests).
 * @param {object} [options.meta] Copied into the capture.
 */
export async function captureSite(browser, url, options = {}) {
  const { userAgent = visitorUserAgent(browser), mode = "full", interact = true, probe = true, fixtures, meta = {} } = options;
  const allowHost = options.allowHost ?? makeNetworkPolicy();
  const startedAt = Date.now();
  const since = () => Date.now() - startedAt;

  const state = {
    requests: [],
    responses: [],
    scriptBodies: [],
    scriptChars: 0,
    assets: [],
    downloads: [],
    popups: [],
    dialogs: [],
    navLog: [],
    clicks: [],
    firstClickAt: null,
    refused: 0,
  };
  const pending = [];

  const context = await browser.newContext({
    userAgent,
    viewport: { width: 1366, height: 768 },
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "light",
    acceptDownloads: true,
    serviceWorkers: "block",
    permissions: [],
    javaScriptEnabled: true,
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" },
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
      postData: (request.postData() ?? "").slice(0, LIMITS.maxPostDataChars),
    });
    try {
      if (!/^https?:\/\//i.test(target) || state.requests.length > LIMITS.maxRequests) {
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
      if (!(await allowHost(hostOf(target)))) {
        state.refused++;
        return await route.abort("blockedbyclient");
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
        if (mode == "full" && (type == "script" || /javascript/.test(record.contentType)) && state.scriptBodies.length < LIMITS.maxScripts && state.scriptChars < LIMITS.maxScriptChars) {
          const body = await response.body();
          const text = body.toString("utf8").slice(0, LIMITS.maxScriptChars / 4);
          state.scriptChars += text.length;
          state.scriptBodies.push({ src: record.url, text, bytes: body.length, sha256: sha256(body) });
        } else if (mode == "full" && type == "image" && state.assets.length < 40) {
          const body = await response.body();
          if (body.length <= 200_000) {
            state.assets.push({ url: record.url, bytes: body.length, sha256: sha256(body) });
          }
        }
      })().catch(() => {})
    );
  });

  const wire = page => {
    page.on("dialog", dialog => {
      state.dialogs.push(dialog.message().slice(0, 200));
      dialog.dismiss().catch(() => {});
    });
    page.on("download", download => {
      pending.push(
        (async () => {
          const record = { url: download.url().slice(0, 600), filename: download.suggestedFilename().slice(0, 200), at: since(), afterClick: state.firstClickAt != null && since() >= state.firstClickAt };
          try {
            const stream = await download.createReadStream();
            const hash = createHash("sha256");
            let bytes = 0;
            let head = Buffer.alloc(0);
            for await (const chunk of stream) {
              bytes += chunk.length;
              if (head.length < 16) {
                head = Buffer.concat([head, chunk]).subarray(0, 16);
              }
              hash.update(chunk);
              if (bytes > LIMITS.maxDownloadBytes) {
                record.truncated = true;
                stream.destroy();
                await download.cancel().catch(() => {});
                break;
              }
            }
            record.bytes = bytes;
            record.sha256 = hash.digest("hex");
            record.magic = head.toString("hex");
          } catch (e) {
            record.error = String(e.message ?? e).slice(0, 120);
          }
          await download.delete().catch(() => {});
          state.downloads.push(record);
        })().catch(() => {})
      );
    });
  };

  context.on("page", async page => {
    wire(page);
    // A page another page opened is a pop-up: record it and close it soon.
    if (await page.opener().catch(() => null)) {
      state.popups.push({ url: page.url().slice(0, 600), at: since() });
      setTimeout(() => page.close().catch(() => {}), 1_000).unref();
    }
  });
  await context.addInitScript(installHooks);

  const capture = {
    v: 1,
    url,
    mode,
    userAgent,
    meta,
    status: null,
    error: null,
    partial: false,
  };

  const run = async () => {
    const page = await context.newPage();
    mainPage = page;
    page.on("framenavigated", frame => {
      if (frame == page.mainFrame()) {
        state.navLog.push({ kind: "nav", url: frame.url().slice(0, 600), at: since() });
      }
    });

    try {
      const response = await page.goto(url, { timeout: LIMITS.navigationMs, waitUntil: "load" });
      capture.status = response?.status() ?? null;
    } catch (e) {
      const message = String(e.message ?? e);
      // A navigation that turns into a download is not a failure; the download is recorded.
      if (!/Download is starting/i.test(message)) {
        capture.error = /Timeout/i.test(message) ? "timeout" : /ERR_NAME_NOT_RESOLVED/.test(message) ? "dns" : /net::/.test(message) ? message.match(/net::[A-Z_]+/)?.[0] ?? "network" : "navigation";
      }
    }
    await page.waitForLoadState("networkidle", { timeout: LIMITS.settleMs }).catch(() => {});
    await page.waitForTimeout(400).catch(() => {});

    let dom = null;
    try {
      dom = await page.evaluate(extractPage, LIMITS);
    } catch {
      capture.error ??= "no-document";
    }

    // One interaction a lure asks for, only when the page's own words ask for it.
    if (mode == "full" && interact && dom && /not a robot|verify you are human|human verification|captcha|verification steps|press\s+(win|windows)|ctrl\s*\+\s*v/i.test(dom.text)) {
      const candidates = dom.clickables.filter(c => !c.inForm && /verify|human|robot|captcha|continue|fix|i'?m not|i am not|allow/i.test(c.text)).slice(0, LIMITS.maxClicks);
      for (const c of candidates) {
        state.firstClickAt ??= since();
        state.clicks.push(c.text);
        await page.mouse.click(c.x, c.y).catch(() => {});
        await page.waitForTimeout(800).catch(() => {});
      }
      if (candidates.length) {
        dom = (await page.evaluate(extractPage, LIMITS).catch(() => null)) ?? dom;
      }
    }

    // One marker typed into one field, never submitted. A script that sends it away is a keylogger.
    const probeResult = { done: false, needles: [], hits: [] };
    if (mode == "full" && probe && dom?.inputs.some(i => i.visible && /^(text|email|tel|password|search|number)$/.test(i.type))) {
      const cardIndex = dom.inputs.findIndex(i => i.visible && (/^cc-/.test(i.autocomplete) || /card|cc-?num|cvv|cvc|pan/i.test(`${i.name} ${i.id} ${i.placeholder}`)));
      const index = cardIndex >= 0 ? cardIndex : dom.inputs.findIndex(i => i.visible && /^(text|email|tel|password|search)$/.test(i.type));
      if (index >= 0) {
        const marker = `sshp${randomBytes(4).toString("hex")}`;
        const text = cardIndex >= 0 ? TEST_PAN : marker;
        const focused = await page.evaluate(i => {
          const el = document.querySelectorAll("input,textarea")[i];
          if (!el) {
            return false;
          }
          el.focus();
          return true;
        }, index).catch(() => false);
        if (focused) {
          const from = state.requests.length;
          await page.keyboard.type(text, { delay: 15 }).catch(() => {});
          await page.keyboard.press("Tab").catch(() => {});
          await page.waitForTimeout(LIMITS.probeMs).catch(() => {});
          probeResult.done = true;
          probeResult.kind = cardIndex >= 0 ? "card" : "text";
          probeResult.needles = [text];
          const encoded = [text, encodeURIComponent(text), Buffer.from(text).toString("base64").replace(/=+$/, "")];
          for (const r of state.requests.slice(from)) {
            const where = encoded.some(n => r.url.includes(n)) ? "url" : encoded.some(n => r.postData.includes(n)) ? "body" : null;
            if (where) {
              probeResult.hits.push({ url: r.url.slice(0, 300), host: r.host, method: r.method, where });
            }
          }
        }
      }
    }

    capture.hooks = await readHooks(page);
    capture.dom = dom;
    capture.probe = probeResult;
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
        }, LIMITS.siteBudgetMs);
      }),
    ]);
    await Promise.allSettled(pending);
  } finally {
    clearTimeout(timer);
    await context.close().catch(() => {});
  }

  return assemble(capture, state, since());
}

// ---- Assembling the capture ------------------------------------------------

function assemble(capture, state, ms) {
  const finalUrl = capture.finalUrl ?? capture.url;
  const finalHost = hostOf(finalUrl) ?? hostOf(capture.url);
  const pageDomain = registrableDomain(finalHost ?? "");
  const dom = capture.dom ?? { title: "", lang: "", dir: "", text: "", inputs: [], forms: [], images: [], icons: [], iframes: [], links: [], scripts: [], metaRefresh: "", bitb: [], clickables: [] };
  const hooks = capture.hooks ?? emptyHooks();
  const dynamic = new Map(hooks.dynamicScripts.filter(s => s.src).map(s => [s.src, s.dynamic]));

  const requests = state.requests.map(r => ({ ...r, thirdParty: Boolean(r.host) && registrableDomain(r.host) != pageDomain }));

  const scripts = [
    ...dom.scripts.filter(s => !s.src && s.length).map(s => ({ src: "", host: finalHost, inline: true, dynamic: false, thirdParty: false, bytes: s.length, text: s.text })),
    ...state.scriptBodies.map(s => {
      const host = hostOf(s.src);
      return { src: s.src, host, inline: false, dynamic: dynamic.get(s.src) ?? false, thirdParty: Boolean(host) && registrableDomain(host) != pageDomain, bytes: s.bytes, sha256: s.sha256, text: s.text };
    }),
  ];

  // The order the browser went through: HTTP redirects, then each document it ended up in.
  const chain = [];
  for (const step of state.navLog) {
    const last = chain[chain.length - 1];
    if (!last || last.url != step.url || step.kind == "http") {
      chain.push(step);
    }
  }

  return {
    ...capture,
    host: hostOf(capture.url),
    finalHost,
    pageDomain,
    finalUrl,
    title: dom.title,
    lang: dom.lang,
    text: dom.text,
    inputs: dom.inputs,
    forms: dom.forms,
    images: dom.images,
    icons: dom.icons,
    iframes: dom.iframes,
    links: dom.links,
    metaRefresh: dom.metaRefresh,
    bitb: dom.bitb,
    scripts,
    requests,
    refused: state.refused,
    responses: state.responses.length,
    assets: state.assets,
    chain,
    hooks,
    probe: capture.probe ?? { done: false, needles: [], hits: [] },
    downloads: state.downloads,
    popups: state.popups,
    dialogs: state.dialogs,
    clicks: state.clicks,
    ms,
    dom: undefined,
  };
}

/** What the cloaking check keeps from the second, crawler-labelled visit. */
export function botView(capture) {
  return {
    finalUrl: capture.finalUrl,
    finalHost: capture.finalHost,
    pageDomain: capture.pageDomain,
    status: capture.status,
    error: capture.error,
    title: capture.title,
    text: capture.text.slice(0, 3_000),
    textLength: capture.text.length,
    hasPassword: capture.inputs.some(i => i.type == "password"),
    forms: capture.forms.length,
    downloads: capture.downloads.length,
    hops: capture.chain.length,
  };
}

/**
 * The whole analysis of one address: the visit as a visitor, then the same
 * address as a crawler that says what it is.
 */
export async function visit(browser, url, options = {}) {
  const full = await captureSite(browser, url, options);
  if (options.cloak === false || full.error == "dns") {
    return full;
  }
  const lite = await captureSite(browser, url, { ...options, mode: "lite", userAgent: BOT_USER_AGENT, interact: false, probe: false });
  return { ...full, botView: botView(lite) };
}
