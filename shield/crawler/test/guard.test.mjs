/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { isPrivateAddress } from "../src/guard.mjs";
import { makeNetworkPolicy } from "../src/browser.mjs";
import { allowlist, brandsDoc, guard } from "./helpers.mjs";

test("top sites and brands' own sites can never be listed", () => {
  assert.match(guard("www.google.com"), /allowlist/);
  assert.match(guard("accounts.youtube.com"), /allowlist/);
  assert.match(guard("login.nbe.com.eg"), /allowlist/);
  assert.match(guard("sqr.workers.dev"), /allowlist/);
  assert.equal(guard.allowlisted("mail.google.com"), true);
  assert.equal(guard.allowlisted("evil-google.com"), false);
});

test("every brand's own domain is protected", () => {
  for (const b of brandsDoc.brands) {
    for (const d of b.domains) {
      assert.ok(guard(d), `${d} (${b.id}) is guarded`);
    }
  }
});

test("a suffix is never listed as a whole, a customer site is judged alone", () => {
  assert.match(guard("pages.dev"), /suffix/);
  assert.match(guard("github.io"), /suffix/);
  assert.match(guard("com.eg"), /suffix/);
  assert.equal(guard("evil-site.pages.dev"), null);
  assert.equal(guard("phish.example.com"), null);
});

test("government, education and local names need a person", () => {
  assert.match(guard("portal.gov.eg"), /government/);
  assert.match(guard("www.cs.example.edu"), /government/);
  assert.match(guard("printer.local"), /local/);
  assert.match(guard("localhost"), /usable|local/);
  assert.match(guard("10.0.0.7"), /private/);
  assert.equal(guard("8.8.8.8"), null);
});

test("the allowlist holds no hosting platform as a whole", () => {
  for (const d of allowlist.domains) {
    assert.doesNotMatch(d, /(^|\.)(pages\.dev|github\.io|vercel\.app|netlify\.app|herokuapp\.com|blogspot\.com|weebly\.com)$/, d);
  }
});

test("private, loopback and reserved addresses are recognised", () => {
  for (const a of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fd00::5", "::ffff:10.0.0.1"]) {
    assert.equal(isPrivateAddress(a), true, a);
  }
  // The three documentation ranges (192.0.2.0/24, 198.51.100.0/24,
  // 203.0.113.0/24) answer nothing on the public internet, so they count as
  // private: a name answering with one means the resolver is being steered
  // (2026-12-24). A public example is a real public address.
  for (const a of ["8.8.8.8", "172.32.0.1", "1.1.1.1", "2606:4700:4700::1111"]) {
    assert.equal(isPrivateAddress(a), false, a);
  }
});

test("an IPv4 address inside an IPv6 one counts as that address, in every spelling", () => {
  // A browser writes [::ffff:127.0.0.1] as [::ffff:7f00:1]; the policy reads the host from that URL.
  for (const a of ["::ffff:7f00:1", "::ffff:a9fe:a9fe", "0:0:0:0:0:ffff:7f00:1", "::127.0.0.1", "::7f00:1", "64:ff9b::7f00:1", "64:ff9b::a00:1", "64:ff9b:1::5", "2002:a00:1::1", "2001::1", "100::1", "fec0::1", "ff02::1", "2001:db8::1", "[::ffff:7f00:1]"]) {
    assert.equal(isPrivateAddress(a), true, a);
  }
  for (const a of ["::ffff:808:808", "::ffff:8.8.8.8", "64:ff9b::808:808", "2002:808:808::1", "2001:4860:4860::8888", "2a06:98c0:3600::103"]) {
    assert.equal(isPrivateAddress(a), false, a);
  }
  for (const a of ["1::2::3", "12345::1", "::ffff:300.1.1.1", "1:2:3:4:5:6:7:8:9"]) {
    assert.equal(isPrivateAddress(a), true, `${a} does not parse, so it is refused`);
  }
});

test("the browser's network policy refuses names that resolve inside the network", async () => {
  const resolve = async host => ({ "internal.example.test": [{ address: "10.0.0.5" }], "public.example.test": [{ address: "8.8.8.8" }], "mixed.example.test": [{ address: "8.8.8.8" }, { address: "127.0.0.1" }] })[host] ?? Promise.reject(new Error("ENOTFOUND"));
  const allow = makeNetworkPolicy(resolve);
  assert.equal(await allow("public.example.test"), true);
  assert.equal(await allow("internal.example.test"), false);
  assert.equal(await allow("mixed.example.test"), false);
  assert.equal(await allow("missing.example.test"), false);
  assert.equal(await allow("169.254.169.254"), false);
  assert.equal(await allow("localhost"), false);
  assert.equal(await allow(null), false);
});
