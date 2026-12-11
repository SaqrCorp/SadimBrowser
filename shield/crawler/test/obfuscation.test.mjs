/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { analyzeScript, shannon } from "../src/obfuscation.mjs";

const ids = n => Array.from({ length: n }, (_, i) => `var _0x${(0x1a00 + i).toString(16)}=${i};`).join("");

test("entropy is zero for one letter and two bits for four equal letters", () => {
  assert.equal(shannon(""), 0);
  assert.equal(shannon("aaaa"), 0);
  assert.equal(shannon("abcd"), 2);
});

test("ordinary and minified code scores nothing", () => {
  const minified = "function a(b,c){return b.map(function(d){return d*c}).filter(Boolean)}var e=a([1,2,3],2);console.log(e);".repeat(40);
  assert.equal(analyzeScript(minified).score, 0);
  assert.equal(analyzeScript("").score, 0);
});

test("generated identifiers, a packer and decode-then-run are each named", () => {
  assert.ok(analyzeScript(ids(30)).features.some(f => /_0x1a2b/.test(f)));
  assert.equal(analyzeScript(ids(5)).score, 0);
  assert.ok(analyzeScript("eval(function(p,a,c,k,e,d){return p}('0',1,1,'a'.split('|'),0,{}))").features.some(f => /packed/.test(f)));
  const run = analyzeScript('eval(atob("YWxlcnQoMSk="))');
  assert.equal(run.score, 25);
  assert.ok(run.features[0].includes("decoded and run"));
});

test("a long random-looking string is an encoded blob, a long sentence is not", () => {
  const blob = analyzeScript(`var x="${randomBytes(900).toString("base64")}";`);
  assert.ok(blob.features.some(f => /encoded blob/.test(f)));
  const prose = analyzeScript(`var x="${"TheQuickBrownFoxJumpsOverTheLazyDog".repeat(40)}";`);
  assert.equal(prose.score, 0);
  const flat = analyzeScript(`var x="${"A".repeat(2000)}";`);
  assert.equal(flat.score, 0);
});
