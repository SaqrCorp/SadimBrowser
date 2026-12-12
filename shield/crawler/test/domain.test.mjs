/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { bestLookalike, distance, isMixedScript, lookalike, normalizeHost, skeleton, splitHost, toUnicodeLabel } from "../src/domain.mjs";
import { brand, brandsDoc } from "./helpers.mjs";

test("a host splits into registrable domain, suffix and sub-domains", () => {
  assert.deepEqual(
    (({ registrable, suffix, sub }) => ({ registrable, suffix, sub }))(splitHost("login.nbe.com.eg")),
    { registrable: "nbe.com.eg", suffix: "com.eg", sub: ["login"] }
  );
  const shared = splitHost("evil.pages.dev");
  assert.equal(shared.registrable, "evil.pages.dev");
  assert.equal(shared.shared, true);
  assert.equal(splitHost("a.b.example.com").registrable, "example.com");
  assert.equal(splitHost("203.0.113.9").ip, true);
});

test("hosts are normalised to lower-case ASCII, and junk is refused", () => {
  assert.equal(normalizeHost("HTTPS://Example.COM./path?q=1"), "example.com");
  assert.equal(normalizeHost("b\u00fccher.example"), "xn--bcher-kva.example");
  assert.equal(normalizeHost("localhost"), null);
  assert.equal(normalizeHost("not a host"), null);
  assert.equal(normalizeHost(42), null);
});

test("the skeleton folds look-alike letters, digits and pairs", () => {
  assert.equal(skeleton("paypa1"), skeleton("paypal"));
  assert.equal(skeleton("p\u0430ypal"), skeleton("paypal"));
  assert.equal(skeleton("rnicrosoft"), skeleton("microsoft"));
  assert.notEqual(skeleton("paypal"), skeleton("paypol"));
});

test("mixed Latin and Cyrillic letters are flagged, plain words are not", () => {
  assert.equal(isMixedScript("p\u0430ypal"), true);
  assert.equal(isMixedScript("paypal"), false);
  assert.equal(isMixedScript("\u0431\u0430\u043d\u043a"), false);
});

test("edit distance counts a swap of neighbours as one", () => {
  assert.equal(distance("kitten", "sitting"), 3);
  assert.equal(distance("paypal", "paypla"), 1);
  assert.equal(distance("same", "same"), 0);
});

test("look-alike kinds, strongest first", () => {
  const paypal = brand("paypal");
  assert.equal(lookalike("paypal.com", paypal), null);
  assert.equal(lookalike("www.paypal.com", paypal), null);
  assert.equal(lookalike("example.com", paypal), null);
  assert.equal(lookalike("paypa1.com", paypal).kind, "homoglyph");
  assert.equal(lookalike("paypall.com", paypal).kind, "typosquat");
  assert.equal(lookalike("paypal-login.xyz", paypal).kind, "brand-and-keyword");
  assert.equal(lookalike("paypal.top", paypal).kind, "brand-on-other-suffix");
  const nested = lookalike("paypal.com.secure-login.top", paypal);
  assert.equal(nested.kind, "official-domain-in-subdomain");
  assert.ok(nested.score >= 45);
});

test("a short brand word matches only as a whole word", () => {
  const nbe = brand("nbe");
  assert.equal(lookalike("nbe-secure-login.example", nbe).kind, "brand-and-keyword");
  assert.equal(lookalike("unbelievable.com", nbe), null);
  assert.equal(lookalike("snbe.com", nbe), null);
});

test("the best match over all brands is returned", () => {
  const hit = bestLookalike("secure-paypa1.com", brandsDoc.brands);
  assert.equal(hit.brand, "paypal");
  assert.equal(bestLookalike("my-garden-blog.com", brandsDoc.brands), null);
});

test("a punycode look-alike of a brand is caught after decoding", () => {
  const host = normalizeHost("p\u0430ypal.com");
  assert.match(host, /^xn--/);
  const hit = lookalike(host, brand("paypal"));
  assert.ok(hit, "found");
  assert.equal(hit.kind, "homoglyph");
  assert.ok(hit.score >= 45);
});

test("punycode is read without Node's url module, the way RFC 3492 says", () => {
  // "emarat" in Arabic, and the names RFC 3492 section 7.1 lists.
  assert.equal(toUnicodeLabel("xn--mgbaam7a8h"), "\u0627\u0645\u0627\u0631\u0627\u062a");
  assert.equal(toUnicodeLabel("xn--bcher-kva"), "b\u00fccher");
  assert.equal(toUnicodeLabel("plain"), "plain");
  assert.equal(toUnicodeLabel("xn--"), "xn--", "a label that is not valid punycode is left as it is");
  assert.equal(normalizeHost("b\u00fccher.example"), "xn--bcher-kva.example");
  assert.equal(normalizeHost("https://B\u00fccher.Example./x"), "xn--bcher-kva.example");
});

test("the files the Worker's browser script is joined from use no Node module", async () => {
  const { readFileSync } = await import("node:fs");
  for (const name of ["domain", "guard", "signals", "verdict", "capture", "interact", "collector", "obfuscation", "runner", "config", "lifecycle"]) {
    const text = readFileSync(new URL(`../src/${name}.mjs`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /from "node:|require\(/, name);
  }
});
