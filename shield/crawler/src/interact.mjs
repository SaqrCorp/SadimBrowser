/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The two things a visit may do besides look (SaqrCorp/SShield-Extended's docs/DETECTION.md section
// 4): click up to two buttons that ask a visitor to prove they are human, and
// type one marker into one field, never submitted, to see whether a script
// sends it away. Shared by browser.mjs (the command line) and runner.mjs (the
// Cloudflare Worker's browser), so both do exactly the same. No Node-only API.

import { extractPage } from "./collector.mjs";

const TEST_PAN = "4111111111111111";
// The page's own words that ask for a click, in English and Arabic; "verify
// your identity" is the button of the device-code kits (SaqrCorp/SShield-Extended's docs/DETECTION.md 5.14).
const LURE_ASKS = /not a robot|verify you are human|human verification|captcha|verification steps|verify\s+(?:your\s+)?identity|press\s+(win|windows)|win(?:dows)?\s*\+\s*[rx]\b|ctrl\s*\+\s*v|لست\s+روبوت|(?:أنك|انك)\s+(?:إنسان|انسان)|خطوات\s+التحقق|التحقق\s+البشري/i;
const CLICKABLE = /verify|human|robot|captcha|continue|fix|i'?m not|i am not|allow|تحقق|التحقق|إنسان|انسان|روبوت|متابعة|استمرار|إصلاح/i;

/**
 * @param {object} page A Playwright page.
 * @param {object | null} dom What extractPage returned.
 * @param {{requests: object[], clicks: string[], firstClickAt: number | null}} state The visit's record; changed here.
 * @param {{limits: object, interact: boolean, probe: boolean, since: () => number, marker: string}} options
 * @returns {Promise<{dom: object | null, probe: {done: boolean, kind?: string, needles: string[], hits: object[]}}>}
 */
export async function clickAndProbe(page, dom, state, { limits, interact, probe, since, marker }) {
  // One interaction a lure asks for, only when the page's own words ask for it.
  if (interact && dom && LURE_ASKS.test(dom.text)) {
    const candidates = dom.clickables.filter(c => !c.inForm && CLICKABLE.test(c.text)).slice(0, limits.maxClicks);
    for (const c of candidates) {
      state.firstClickAt ??= since();
      state.clicks.push(c.text);
      await page.mouse.click(c.x, c.y).catch(() => {});
      await page.waitForTimeout(800).catch(() => {});
    }
    if (candidates.length) {
      dom = (await page.evaluate(extractPage, limits).catch(() => null)) ?? dom;
    }
  }

  // One marker typed into one field, never submitted. A script that sends it away is a keylogger.
  const result = { done: false, needles: [], hits: [] };
  if (probe && dom?.inputs.some(i => i.visible && /^(text|email|tel|password|search|number)$/.test(i.type))) {
    const cardIndex = dom.inputs.findIndex(i => i.visible && (/^cc-/.test(i.autocomplete) || /card|cc-?num|cvv|cvc|pan/i.test(`${i.name} ${i.id} ${i.placeholder}`)));
    const index = cardIndex >= 0 ? cardIndex : dom.inputs.findIndex(i => i.visible && /^(text|email|tel|password|search)$/.test(i.type));
    if (index >= 0) {
      const text = cardIndex >= 0 ? TEST_PAN : marker;
      const focused = await page
        .evaluate(i => {
          const el = document.querySelectorAll("input,textarea")[i];
          if (!el) {
            return false;
          }
          el.focus();
          return true;
        }, index)
        .catch(() => false);
      if (focused) {
        const from = state.requests.length;
        await page.keyboard.type(text, { delay: 15 }).catch(() => {});
        await page.keyboard.press("Tab").catch(() => {});
        await page.waitForTimeout(limits.probeMs).catch(() => {});
        result.done = true;
        result.kind = cardIndex >= 0 ? "card" : "text";
        result.needles = [text];
        const encoded = [text, encodeURIComponent(text), btoa(text).replace(/=+$/, "")];
        for (const r of state.requests.slice(from)) {
          const where = encoded.some(n => r.url.includes(n)) ? "url" : encoded.some(n => r.postData.includes(n)) ? "body" : null;
          if (where) {
            result.hits.push({ url: r.url.slice(0, 300), host: r.host, method: r.method, where });
          }
        }
      }
    }
  }
  return { dom, probe: result };
}
