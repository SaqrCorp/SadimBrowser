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

test("the 2025 kits' habits are named: invisible fillers, debugger traps, blocked developer keys", () => {
  const hidden = analyzeScript(`var c="${"\u3164\uFFA0".repeat(30)}";new Proxy({},{get:(t,k)=>k});`);
  assert.equal(hidden.score, 15);
  assert.match(hidden.features[0], /60 invisible Hangul filler characters/);
  assert.equal(analyzeScript("setInterval(()=>{debugger},50);").score, 10);
  assert.equal(analyzeScript('(function(){}).constructor("debugger").call("action");').score, 10);
  const keys = "document.onkeydown=function(e){if(e.keyCode==123)return false;if(e.ctrlKey&&e.shiftKey&&e.keyCode==73)return false;};";
  assert.equal(analyzeScript(keys).score, 5);
  // One filler in Korean text, the word in a message, F12 alone: nothing.
  assert.equal(analyzeScript('var s="\u3164";console.log("open the debugger");if(e.keyCode==123){help()}').score, 0);
  // The word in a timer's message or comment, or in code after the timer: nothing.
  assert.equal(analyzeScript('setTimeout(()=>console.log("debugger"),0);').score, 0);
  assert.equal(analyzeScript("setTimeout(function(){/* no debugger here */ tick()},0);").score, 0);
  assert.equal(analyzeScript("setTimeout(()=>{tick()},0);function x(){debugger}").score, 0);
  assert.equal(analyzeScript("setTimeout(()=>tick(),0);function x(){debugger}").score, 0);
  assert.equal(analyzeScript("setInterval(function(){if(open){debugger}},100);").score, 10);
  // The statement handed to the timer as a string to run counts; a string
  // that only mentions the word does not.
  assert.equal(analyzeScript('setInterval("debugger", 50);').score, 10);
  assert.equal(analyzeScript("setTimeout('debugger;', 100);").score, 10);
  assert.equal(analyzeScript("setTimeout(\"console.log('debugger')\", 0);").score, 0);
  // Timer calls inside a string or a comment are not code.
  assert.equal(analyzeScript('const message = "setTimeout(()=>{debugger},0)";').score, 0);
  assert.equal(analyzeScript("// setInterval(()=>{debugger},50)\ntick();").score, 0);
  assert.equal(analyzeScript("/* setTimeout(function(){debugger},0) */ tick();").score, 0);
  assert.equal(analyzeScript("const m = 'setInterval(\"debugger\", 50)';").score, 0);
  assert.equal(analyzeScript("var t=`it's`;setTimeout(()=>{debugger},0);").score, 10);
  // Tycoon 2FA's mix is enough for the signal, which needs 25.
  assert.ok(analyzeScript(`var c="${"\u3164".repeat(40)}";setInterval(()=>{debugger},50);${keys}`).score >= 25);
});

test("a long random-looking string is an encoded blob, a long sentence is not", () => {
  const blob = analyzeScript(`var x="${randomBytes(900).toString("base64")}";`);
  assert.ok(blob.features.some(f => /encoded blob/.test(f)));
  const prose = analyzeScript(`var x="${"TheQuickBrownFoxJumpsOverTheLazyDog".repeat(40)}";`);
  assert.equal(prose.score, 0);
  const flat = analyzeScript(`var x="${"A".repeat(2000)}";`);
  assert.equal(flat.score, 0);
});
