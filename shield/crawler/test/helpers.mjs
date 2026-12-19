/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Shared by the crawler's tests. Nothing here touches the network.

import { readFileSync } from "node:fs";
import { makeGuard } from "../src/guard.mjs";
import { makeContext } from "../src/verdict.mjs";

const data = name => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));

export const NOW = Date.parse("2026-12-11T12:00:00Z");
export const brandsDoc = data("brands.json");
export const allowlist = data("allowlist.json");
export const miners = data("miners.json");
export const guard = makeGuard(allowlist, brandsDoc);
export const brand = id => brandsDoc.brands.find(b => b.id == id);

/** Hosts the fake tracker list knows: anything under tracker.test or metrics.test. */
export const tracker = host => /(^|\.)(tracker|metrics)\.test$/.test(host);

export function ctx(extra = {}) {
  return makeContext({ brands: brandsDoc.brands, guard, tracker, miners, now: NOW, ...extra });
}

export function emptyHooks() {
  return { clipboard: [], decoded: [], canvas: [], fontsUsed: 0, wasm: [], workers: [], rtc: 0, audio: 0, hardwareReads: 0, battery: 0, opens: [], writes: [], dynamicScripts: [], submitsBlocked: 0, fullscreen: 0, keyboardLock: 0, pointerLock: 0, notifications: 0, filePicker: 0 };
}

/** A capture of an ordinary, harmless page; each test changes what it needs. */
export function cap(over = {}) {
  return {
    v: 1,
    url: "https://www.site.test/",
    mode: "full",
    meta: {},
    status: 200,
    error: null,
    partial: false,
    host: "www.site.test",
    finalHost: "www.site.test",
    pageDomain: "site.test",
    finalUrl: "https://www.site.test/",
    title: "Site home",
    lang: "en",
    text: "Welcome to our site. Read the latest news and offers from our team in Cairo and Riyadh.",
    inputs: [],
    forms: [],
    images: [],
    icons: [],
    iframes: [],
    links: [],
    metaRefresh: "",
    bitb: [],
    scripts: [],
    requests: [],
    refused: 0,
    responses: 1,
    assets: [],
    chain: [{ kind: "nav", url: "https://www.site.test/", at: 10 }],
    hooks: emptyHooks(),
    probe: { done: false, needles: [], hits: [] },
    downloads: [],
    popups: [],
    dialogs: [],
    clicks: [],
    ms: 100,
    ...over,
  };
}

export const passwordField = { type: "password", name: "pass", id: "", autocomplete: "current-password", placeholder: "", visible: true, form: 0 };
export const cardField = { type: "text", name: "cardnumber", id: "", autocomplete: "cc-number", placeholder: "", visible: true, form: 0 };
