/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { makeHostPolicy, resolveHost } from "../src/network.mjs";

const answering = table => async host => table[host] ?? null;

test("the answer decides, not the name: a wildcard-DNS name that resolves private is refused", async () => {
  // 127.0.0.1.nip.io, localtest.me and 10.0.0.1.sslip.io are public-looking
  // names that answer with the address whoever made them chose.
  const policy = makeHostPolicy(
    answering({
      "127.0.0.1.nip.io": ["127.0.0.1"],
      "localtest.me": ["127.0.0.1"],
      "10.0.0.1.sslip.io": ["10.0.0.1"],
      "evil-bank.example": ["93.184.216.34"],
    })
  );
  for (const host of ["127.0.0.1.nip.io", "localtest.me", "10.0.0.1.sslip.io"]) {
    assert.equal(await policy(host), "private", host);
  }
  assert.equal(await policy("evil-bank.example"), "public", "an ordinary public host still passes");
});

test("one private answer is enough: a name with a public and a private address is refused", async () => {
  const policy = makeHostPolicy(answering({ "mixed.example": ["93.184.216.34", "10.0.0.7"], "v6.example": ["2606:2800:220:1::1"], "local6.example": ["::1"] }));
  assert.equal(await policy("mixed.example"), "private");
  assert.equal(await policy("local6.example"), "private");
  assert.equal(await policy("v6.example"), "public");
});

test("no answer is not a yes: an unresolved name is unknown, and asked once", async () => {
  let asked = 0;
  const policy = makeHostPolicy(async () => {
    asked++;
    return null;
  });
  assert.equal(await policy("slow.example"), "unknown");
  assert.equal(await policy("slow.example"), "unknown");
  assert.equal(asked, 1, "a verdict is kept for the run");
  assert.equal(await policy(""), "private");
});

test("a local name, a bare label and a literal address are settled without asking the resolver", async () => {
  let asked = 0;
  const policy = makeHostPolicy(async () => {
    asked++;
    return ["93.184.216.34"];
  });
  for (const host of ["printer.local", "box.lan", "intranet", "127.0.0.1", "10.1.2.3", "::1", "fe80::1", "169.254.1.1", "[::1]"]) {
    assert.equal(await policy(host), "private", host);
  }
  assert.equal(asked, 0);
  assert.equal(await policy("8.8.8.8"), "public");
});

test("the resolver asks for A and AAAA over DNS-over-HTTPS and reads only address records", async () => {
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push({ url, accept: init.headers.accept });
    const body =
      new URL(url).searchParams.get("type") == "A"
        ? { Status: 0, Answer: [{ name: "evil.example.", type: 5, data: "alias.example." }, { name: "evil.example.", type: 1, data: "93.184.216.34" }] }
        : { Status: 0, Answer: [{ name: "evil.example.", type: 28, data: "2606:2800:220:1::1" }] };
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/dns-json" } });
  };
  assert.deepEqual(await resolveHost("evil.example", fetchImpl), ["93.184.216.34", "2606:2800:220:1::1"]);
  assert.deepEqual(
    asked.map(a => new URL(a.url).searchParams.get("type")),
    ["A", "AAAA"]
  );
  assert.match(asked[0].url, /^https:\/\/cloudflare-dns\.com\/dns-query\?name=evil\.example&type=A$/);
  assert.equal(asked[0].accept, "application/dns-json");
});

test("a resolver that fails, errors or says NXDOMAIN answers nothing at all", async () => {
  const reply = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
  assert.equal(await resolveHost("gone.example", reply({ Status: 3 })), null, "NXDOMAIN");
  assert.equal(await resolveHost("broken.example", reply({ Status: 2 })), null, "SERVFAIL");
  assert.equal(await resolveHost("down.example", reply({}, 500)), null);
  assert.equal(
    await resolveHost("throwing.example", async () => {
      throw new TypeError("fetch failed");
    }),
    null
  );
  assert.deepEqual(await resolveHost("empty.example", reply({ Status: 0 })), [], "a name with no address record");
});
