/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { judge } from "../src/verdict.mjs";
import { cap, ctx, emptyHooks, passwordField } from "./helpers.mjs";

const phish = (over = {}) =>
  cap({
    host: "nbe-secure-login.example",
    finalHost: "nbe-secure-login.example",
    pageDomain: "nbe-secure-login.example",
    title: "National Bank of Egypt - Login",
    inputs: [passwordField],
    forms: [{ resolved: "https://api.telegram.org/bot1:2/sendMessage" }],
    ...over,
  });
const lure = "To continue press Win + R, then Ctrl+V and Enter. Verify you are human.";
const clipboard = () => ({ ...emptyHooks(), clipboard: [{ text: "powershell -w hidden -enc AAAA" }] });

test("a clean page is clean", () => {
  const r = judge(cap(), ctx());
  assert.equal(r.verdict, "clean");
  assert.equal(r.score, 0);
  assert.equal(r.high, false);
  assert.equal(r.status, "ok");
});

test("a look-alike login that sends passwords to a bot is malicious with high confidence", () => {
  const r = judge(phish(), ctx());
  assert.equal(r.verdict, "malicious");
  assert.equal(r.high, true);
  assert.ok(r.score >= 90);
  assert.deepEqual(r.signals.map(s => s.id).sort(), ["brand-impersonation", "credential-exfiltration", "lookalike-domain"]);
});

test("one decisive signal is enough on its own", () => {
  const r = judge(cap({ text: lure, hooks: clipboard() }), ctx());
  assert.equal(r.verdict, "malicious");
  assert.equal(r.high, true);
  assert.equal(r.signals[0].id, "clipboard-lure");
});

test("a visit that ends on another site cannot list the host it started from", () => {
  const away = judge(cap({ host: "hop.one.example", finalHost: "end.two.example", pageDomain: "two.example", text: lure, hooks: clipboard() }), ctx());
  assert.equal(away.verdict, "malicious");
  assert.equal(away.high, false);
  // Another host of the same site is the same site.
  assert.equal(judge(cap({ host: "site.test", text: lure, hooks: clipboard() }), ctx()).high, true);
});

test("a high score from weak signals alone is never malicious", () => {
  const chain = ["https://a.one.test/click.php?subid=1", "https://b.two.test/", "https://c.three.test/", "https://d.four.test/"].map((url, i) => ({ kind: "http", url, at: i }));
  const r = judge(cap({ chain, metaRefresh: "0;url=https://x.other.test/" }), ctx());
  assert.notEqual(r.verdict, "malicious");
  assert.equal(r.high, false);
});

test("a cloaking mismatch alone is suspicious and does not block", () => {
  const text = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
  const bot = { finalHost: "www.site.test", pageDomain: "site.test", hasPassword: false, downloads: 0, textLength: 40, text: "Welcome", status: 200 };
  const r = judge(cap({ text, inputs: [passwordField], botView: bot }), ctx());
  assert.equal(r.verdict, "suspicious");
  assert.equal(r.high, false);
});

test("a heavily tracked page is clean for blocking and heavy for privacy", () => {
  const tracker = h => /^t\d+\.test$/.test(h);
  const requests = Array.from({ length: 35 }, (_, i) => ({ host: `t${i}.test`, thirdParty: true }));
  const r = judge(cap({ requests }), ctx({ tracker }));
  assert.equal(r.verdict, "clean");
  assert.equal(r.privacy.level, "heavy");
  assert.ok(r.signals.every(s => s.blocking == false));
  assert.notEqual(r.verdict, "malicious");
});

test("an allowlisted host is clean whatever the page does", () => {
  const r = judge(cap({ host: "login.nbe.com.eg", finalHost: "login.nbe.com.eg", pageDomain: "nbe.com.eg", text: lure, hooks: clipboard() }), ctx());
  assert.equal(r.verdict, "clean");
  assert.equal(r.high, false);
  assert.match(r.overridden, /allowlist/);
});

test("a visit that could not load never confirms anything", () => {
  const r = judge(cap({ text: lure, hooks: clipboard(), error: "timeout" }), ctx());
  assert.equal(r.status, "inconclusive");
  assert.equal(r.reason, "timeout");
  assert.equal(r.verdict, "suspicious");
  assert.equal(r.high, false);
  assert.equal(judge(cap({ error: "dns", text: "" }), ctx()).status, "inconclusive");
  // Chrome's error page has text; a site that was not reached is not clean.
  assert.equal(judge(cap({ error: "net::ERR_CONNECTION_REFUSED", text: "This site can't be reached" }), ctx()).status, "inconclusive");
  assert.equal(judge(cap({ finalUrl: "chrome-error://chromewebdata/", text: "This site can't be reached" }), ctx()).status, "inconclusive");
});

test("a signal that throws is recorded and skipped, not fatal", () => {
  const r = judge({ ...cap(), inputs: null }, ctx());
  assert.equal(r.verdict, "clean");
  assert.ok(r.signals.some(s => s.id.startsWith("error-")));
});
