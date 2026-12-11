/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The look-alike warning's matcher and its brand data
// (docs/SHIELD.md section 12.7). Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { domainToASCII, domainToUnicode } from "node:url";
import { BRANDS, ALLOWED } from "../../components/sadimshield/SadimShieldBrands.sys.mjs";
import {
  distance,
  makeMatcher,
  punycodeDecode,
  readable,
  skeleton,
} from "../../components/sadimshield/SadimShieldLookalike.sys.mjs";
import { EXCLUDED_TOKENS, build } from "../../shield/tools/brands.mjs";

const json = path => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));

// A small public suffix list: enough for the hosts below.
const TWO = new Set(
  "com.eg gov.eg org.eg com.sa gov.sa com.ae gov.ae com.qa com.kw co.uk com.au org.uk github.io".split(" ")
);
const registrable = host => {
  const labels = host.split(".");
  return labels.slice(-(TWO.has(labels.slice(-2).join(".")) ? 3 : 2)).join(".");
};
const matcher = makeMatcher({ brands: BRANDS, allowed: ALLOWED, registrable });
const kind = host => {
  const hit = matcher.check(host);
  return hit ? `${hit.brand.id}:${hit.kind}` : null;
};

test("the browser's brand file is the generator's output", () => {
  assert.equal(readFileSync(new URL("../../components/sadimshield/SadimShieldBrands.sys.mjs", import.meta.url), "utf8"), build());
});

test("only verified brands reach the browser, with everyday words left out", () => {
  const doc = json("shield/crawler/data/brands.json");
  const verified = doc.brands.filter(b => b.verified.length).map(b => b.id);
  assert.ok(BRANDS.length > 60);
  for (const b of BRANDS) {
    assert.ok(verified.includes(b.id), b.id);
    assert.ok(b.tokens.length && b.domains.length, b.id);
    for (const t of b.tokens) {
      assert.ok(t.length >= 3 && !EXCLUDED_TOKENS.includes(t), `${b.id}: ${t}`);
    }
  }
  for (const id of ["nbe", "alrajhi", "banquemisr", "paypal", "stc", "fawry"]) {
    assert.ok(BRANDS.some(b => b.id == id), id);
  }
  assert.ok(ALLOWED.includes("google.com") && !ALLOWED.some(d => d.startsWith(".")));
});

test("brands.json separates what was checked from what was not", () => {
  const doc = json("shield/crawler/data/brands.json");
  for (const b of doc.brands) {
    const verified = b.verified.map(v => v.domain);
    assert.deepEqual([...b.domains].sort(), [...verified, ...b.unverified].sort(), `${b.id}: domains = verified + unverified`);
    assert.equal(new Set(b.domains).size, b.domains.length, b.id);
    for (const v of b.verified) {
      assert.match(v.date, /^\d{4}-\d{2}-\d{2}$/, `${b.id}: ${v.domain}`);
      assert.ok(!Number.isNaN(Date.parse(v.date)));
      assert.match(v.source, /^https:\/\//);
      assert.ok(v.evidence.length > 10, `${b.id}: ${v.domain} says how it was checked`);
      // The page that shows it is on one of the brand's own domains.
      const page = registrable(new URL(v.source).hostname);
      assert.ok(b.domains.some(d => registrable(d) == page), `${b.id}: ${v.domain} source ${v.source}`);
    }
  }
  // Domains found wrong in the first list stay out.
  const all = new Set(doc.brands.flatMap(b => b.domains));
  for (const wrong of ["snb.com.sa", "ta.sa", "nbk.com.eg", "ube.com.eg"]) {
    assert.ok(!all.has(wrong), wrong);
  }
});

test("punycode decodes the way the platform does", () => {
  assert.equal(punycodeDecode("bcher-kva"), "b\u00fccher");
  assert.equal(readable("xn--e1afmkfd"), "\u043f\u0440\u0438\u043c\u0435\u0440");
  assert.equal(readable("xn--mgbh0fb"), "\u0645\u062b\u0627\u0644");
  assert.equal(readable("Example"), "example");
  assert.equal(punycodeDecode("a\u00e9"), null);
  assert.equal(readable("xn--"), "xn--");
  for (const text of ["p\u0430ypal", "m\u00fcnchen", "\u4f8b\u3048", "\u0645\u062b\u0627\u0644-test", "nbe-\u043b\u043e\u0433\u0438\u043d"]) {
    const ascii = domainToASCII(`${text}.com`).split(".")[0];
    assert.ok(ascii.startsWith("xn--"), text);
    assert.equal(readable(ascii), domainToUnicode(`${ascii}.com`).split(".")[0]);
  }
});

test("skeleton and distance", () => {
  assert.equal(skeleton("p\u0430ypa1"), skeleton("paypal"));
  assert.equal(skeleton("rnicrosoft"), skeleton("microsoft"));
  assert.equal(skeleton("pay-pal"), skeleton("paypal"));
  assert.equal(skeleton("n0b"), skeleton("nob"));
  assert.notEqual(skeleton("finance"), skeleton("binance"));
  assert.equal(distance("kitten", "sitten"), 1);
  assert.equal(distance("ab", "ba"), 1);
  assert.equal(distance("abc", "abc"), 0);
  assert.ok(distance("abcdefgh", "ab") > 2);
});

test("it names imitations of Egyptian, Saudi and global brands", () => {
  const cases = {
    // homoglyphs: digits and letters of other scripts
    "paypa1.com": "paypal:homoglyph",
    "xn--pypal-4ve.com": "paypal:homoglyph",
    "rnicrosoft.com": "microsoft:homoglyph",
    "banquemlsr.com": "banquemisr:homoglyph",
    "paypa1-login.com": "paypal:homoglyph",
    // the brand's domain placed where a reader looks first
    "paypal.com.account-check.net": "paypal:embedded",
    "login.nbe.com.eg.secure-pay.top": "nbe:embedded",
    "alrajhibank.com.sa.verify.xyz": "alrajhi:embedded",
    // the brand split by hyphens
    "wells-fargo.com": "wellsfargo:hyphenated",
    "pay-pal.net": "paypal:hyphenated",
    // the token as a hyphen part
    "nbe-login.com": "nbe:hyphen",
    "secure-paypal.com": "paypal:hyphen",
    "fawry-pay-eg.com": "fawry:hyphen",
    "alrajhibank-ksa.com": "alrajhi:hyphen",
    // a long token inside a longer word, and one slip from one
    "mastercardrewards.com": "mastercard:contained",
    "instagramm.com": "instagram:contained",
    "telegramm.com": "telegram:typosquat",
  };
  for (const [host, want] of Object.entries(cases)) {
    assert.equal(kind(host), want, host);
  }
});

test("it leaves alone the brands' own sites, the allowed sites and ordinary words", () => {
  const quiet = [
    "paypal.com", "www.paypal.com", "login.paypal.com", "paypal.me",
    "nbe.com.eg", "www.nbe.com.eg", "banquemisr.com", "tawakkalna.sdaia.gov.sa", "x.sdaia.gov.sa",
    "alahli.com", "google.com", "accounts.google.com", "mail.google.com", "youtube.com", "github.io",
    // the brand's label under another suffix: too many real regional sites
    "paypal.example", "nbe.example", "binance.example", "fawry.net",
    // words that are close to a brand but are not it
    "finance.com", "binary.com", "instant.com", "wikipedia.org", "example.com", "bbc.co.uk",
    "telegraph.co.uk", "stcroix.com", "paypalm.com", "mastercrafts.com",
    // not a name
    "127.0.0.1", "localhost", "[::1]", "10.0.0.1", "",
  ];
  for (const host of quiet) {
    assert.equal(kind(host), null, host);
  }
  // A customer's page on a shared host is judged by its own label: the
  // suffix list makes paypal-demo the registrable name.
  assert.equal(kind("paypal-demo.github.io"), "paypal:hyphen");
  assert.equal(kind("my-notes.github.io"), null);
});

test("every own and allowed domain stays quiet, under any sub-domain", () => {
  for (const b of BRANDS) {
    for (const d of b.domains) {
      for (const host of [d, `www.${d}`, `a.b.${d}`]) {
        assert.equal(kind(host), null, host);
      }
    }
  }
  for (const d of ALLOWED) {
    assert.equal(kind(`www.${d}`), null, d);
  }
});

test("it needs the brand's token whole, not a piece of a word", () => {
  // A three letter token matches only as a whole hyphen part.
  assert.equal(kind("nbexyz.com"), null);
  assert.equal(kind("anbar-news.com"), null);
  assert.equal(kind("nbe-egypt.com"), "nbe:hyphenated");
  assert.equal(kind("nbe-cards.com"), "nbe:hyphen");
  assert.equal(kind("my-nbe.com"), "nbe:hyphen");
  // A short brand does not trigger the long-token rules.
  assert.equal(kind("paypals.com"), null);
  assert.equal(kind("paypalx.org"), null);
});

test("the matcher survives a suffix list that fails", () => {
  const m = makeMatcher({
    brands: BRANDS,
    allowed: [],
    registrable: () => {
      throw new Error("no suffix");
    },
  });
  assert.equal(m.check("paypa1.com")?.kind, "homoglyph");
  assert.equal(m.check("paypal.com"), null);
});
