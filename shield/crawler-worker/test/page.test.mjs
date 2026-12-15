/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { REPORT_URL } from "../../lib/hosts.mjs";
import { handle } from "../src/index.mjs";
import { csp, renderForm, renderResult } from "../src/page.mjs";
import { NOW, makeDb } from "./helpers.mjs";

// The report form's public origin (server.json through lib/hosts.mjs), where GET /report answers without a redirect.
const ORIGIN = new URL(REPORT_URL).origin;
const get = (path, env = {}) => handle(new Request(`${ORIGIN}${path}`), { DB: makeDb(), ...env }, { now: NOW });
const NONCE = "bm9uY2Utb25lLXR3bw==";

test("the report page is Arabic first, right to left, with English beside it", () => {
  const html = renderForm({ siteKey: "key", nonce: NONCE });
  assert.match(html, /^<!doctype html>\n<html lang="ar" dir="rtl">/);
  assert.match(html, /<h1><span lang="ar">[\u0600-\u06FF]/);
  assert.match(html, /<span lang="en" dir="ltr">Report a site<\/span>/);
  assert.ok(html.indexOf('lang="ar"') < html.indexOf('lang="en"'));
});

test("the page is a plain form with no script of ours; the only script is Turnstile's", () => {
  const html = renderForm({ siteKey: "key", nonce: NONCE });
  assert.match(html, /<form method="post" action="\/report">/);
  assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map(m => m[0]), ['<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer>']);
  assert.doesNotMatch(html, /<script[^>]*>[^<]+</, "no inline script");
  assert.doesNotMatch(html, /\son[a-z]+=|\sstyle=/, "no inline handlers or styles");
  const outside = [...html.matchAll(/\b(?:src|href|action)="(https?:\/\/[^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(outside.sort(), ["https://challenges.cloudflare.com/turnstile/v0/api.js", "https://github.com/SaqrCorp/SShield-Extended"]);
  assert.match(html, /<noscript>/);
  assert.match(html, /data-action="report"/);
});

test("the policy allows Turnstile and this request's style, and nothing else", () => {
  const policy = csp(NONCE);
  assert.match(policy, /^default-src 'none'; /);
  assert.match(policy, /script-src https:\/\/challenges\.cloudflare\.com;/);
  assert.match(policy, /frame-src https:\/\/challenges\.cloudflare\.com;/);
  assert.match(policy, new RegExp(`style-src 'nonce-${NONCE}'`));
  assert.match(policy, /form-action 'self'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.doesNotMatch(policy, /unsafe-|\*/);
});

test("the host is prefilled from ?site= only if it is a bare host, and escaped", () => {
  assert.match(renderForm({ siteKey: "k", site: "scam-bank.example", nonce: NONCE }), /value="scam-bank\.example"/);
  for (const bad of ["https://scam.example/login?x=1", 'a.example"><script>alert(1)</script>', "a.example/b", "user@a.example", "a.example:81", "a b.example", "localhost", "10.0.0.1"]) {
    const html = renderForm({ siteKey: "k", site: bad, nonce: NONCE });
    assert.match(html, /value=""/, bad);
    assert.doesNotMatch(html, /alert\(1\)/, bad);
  }
});

test("the input only accepts a host: its pattern refuses a path, a query and a scheme", () => {
  const pattern = new RegExp(`^(?:${/pattern="([^"]+)"/.exec(renderForm({ siteKey: "k", nonce: NONCE }))[1].replaceAll("\\\\", "\\")})$`);
  for (const good of ["example.com", "xn--mgbaam7a8h.example", "a-b.c-d.example."]) {
    assert.match(good, pattern);
  }
  for (const bad of ["https://example.com", "example.com/login", "example.com?a=b", "example.com#x", "user@example.com", "example", "exa mple.com"]) {
    assert.doesNotMatch(bad, pattern, bad);
  }
});

test("without a Turnstile site key the form is off, and says so", () => {
  const html = renderForm({ siteKey: "", nonce: NONCE });
  assert.doesNotMatch(html, /<form|challenges\.cloudflare\.com/);
  assert.match(html, /role="alert"/);
});

test("the privacy note says what is kept", () => {
  const html = renderForm({ siteKey: "k", nonce: NONCE });
  assert.match(html, /We keep only the site, the kind of report and the date/);
  assert.match(html, /salted hash for about two days/);
  assert.match(html, /نحتفظ بالموقع ونوع البلاغ وتاريخه فقط/);
});

test("GET /report sends a fresh nonce each time, no cookie, and takes the key from the Worker's variable", async () => {
  const env = { TURNSTILE_SITE_KEY: "0x4AAAAAAA-site" };
  const a = await get("/report?site=scam-bank.example", env);
  const b = await get("/report", env);
  assert.equal(a.status, 200);
  const nonce = r => /style-src 'nonce-([^']+)'/.exec(r.headers.get("content-security-policy"))[1];
  assert.notEqual(nonce(a), nonce(b));
  assert.equal(a.headers.get("set-cookie"), null);
  assert.equal(a.headers.get("x-frame-options"), "DENY");
  const html = await a.text();
  assert.match(html, /data-sitekey="0x4AAAAAAA-site"/);
  assert.match(html, /value="scam-bank\.example"/);
  assert.ok(html.includes(`<style nonce="${nonce(a)}">`));
});

test("a site key that tries to leave its attribute is escaped", () => {
  assert.doesNotMatch(renderForm({ siteKey: '"><img src=x onerror=alert(1)>', nonce: NONCE }), /<img/);
});

test("the result page has Arabic first and a way back after a refusal", () => {
  const bad = renderResult({ ok: false, key: "host_only", nonce: NONCE });
  assert.match(bad, /href="\/report"/);
  assert.match(bad, /role="alert"/);
  assert.doesNotMatch(renderResult({ ok: "dangerous", key: "ok_dangerous", nonce: NONCE }), /role="alert"/);
});
