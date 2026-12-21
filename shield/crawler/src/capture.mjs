/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The shape of a capture and how one is put together (SaqrCorp/SShield-Extended's docs/DETECTION.md
// section 4). Pure functions with no Node-only import: browser.mjs (the
// command line) and runner.mjs (the Cloudflare Worker's browser) both build
// their captures here, so the signals read one shape whichever visited.

import { hostOf, registrableDomain } from "./domain.mjs";

export function emptyHooks() {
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
    fullscreen: 0,
    keyboardLock: 0,
    pointerLock: 0,
    notifications: 0,
    filePicker: 0,
  };
}

export function mergeHooks(into, from) {
  for (const [k, v] of Object.entries(from ?? {})) {
    if (Array.isArray(v)) {
      into[k] = [...(into[k] ?? []), ...v].slice(0, 100);
    } else if (typeof v == "number") {
      into[k] = Math.max(into[k] ?? 0, v);
    }
  }
}

// ---- Assembling the capture ------------------------------------------------

export function assemble(capture, state, ms) {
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

