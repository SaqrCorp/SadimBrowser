/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The sponsors document: nothing unsigned is drawn, a tampered byte draws nothing, and only live https campaigns of
// the documented shape reach the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SPONSOR_MAX,
  SPONSOR_TITLE_MAX,
  liveSponsors,
  sponsorsFrom,
  sponsorsToDraw,
  verifySigned,
} from "../lib/SadimHomeSponsors.mjs";

const encoder = new TextEncoder();

async function pair() {
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { privateKey: keys.privateKey, jwk: await crypto.subtle.exportKey("jwk", keys.publicKey) };
}

async function signed(text, privateKey) {
  const bytes = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, encoder.encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

const DOC = JSON.stringify({
  version: 1,
  campaigns: [
    { id: "a", title: "A sponsor", url: "https://sponsor.example/a", starts: 0, ends: 4102444800000, sponsor: "Example" },
  ],
});

test("a document signed with the key is verified, and one byte changed is not", async () => {
  const { privateKey, jwk } = await pair();
  const signature = await signed(DOC, privateKey);
  assert.equal(await verifySigned(DOC, signature, jwk), true);
  assert.equal(await verifySigned(`${DOC} `, signature, jwk), false, "a changed byte");
  assert.equal(await verifySigned(DOC, signature, { ...jwk, x: jwk.y }), false, "another key");
  assert.equal(await verifySigned(DOC, "", jwk), false, "no signature");
  assert.equal(await verifySigned(DOC, signature, null), false, "no key");
  assert.equal(await verifySigned("", signature, jwk), false, "no document");
});

test("nothing unsigned is ever drawn", async () => {
  const { jwk } = await pair();
  assert.deepEqual(await sponsorsToDraw(DOC, "", jwk), []);
  assert.deepEqual(await sponsorsToDraw(DOC, "bm90IGEgc2lnbmF0dXJl", jwk), []);
  assert.deepEqual(await sponsorsToDraw("", "", null), []);
});

test("a signed document draws its live campaigns, and only those", async () => {
  const { privateKey, jwk } = await pair();
  const now = 1_766_000_000_000;
  const text = JSON.stringify({
    campaigns: [
      { id: "live", title: "Live", url: "https://a.example/1", starts: now - 1000, ends: now + 1000 },
      { id: "past", title: "Past", url: "https://a.example/2", starts: 0, ends: now - 1 },
      { id: "later", title: "Later", url: "https://a.example/3", starts: now + 1000, ends: now + 2000 },
      { id: "http", title: "Not https", url: "http://a.example/4", starts: 0, ends: now + 1000 },
      { id: "long", title: "x".repeat(SPONSOR_TITLE_MAX + 1), url: "https://a.example/5", starts: 0, ends: now + 1000 },
      { id: "notitle", url: "https://a.example/6", starts: 0, ends: now + 1000 },
    ],
  });
  const signature = await signed(text, privateKey);
  const drawn = await sponsorsToDraw(text, signature, jwk, now);
  assert.deepEqual(drawn.map(c => c.id), ["live"]);
});

test("the shape is the only thing read, and it is capped", () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, title: `C${i}`, url: `https://a.example/${i}` }));
  const campaigns = sponsorsFrom(JSON.stringify({ campaigns: many }));
  assert.equal(campaigns.length, SPONSOR_MAX);
  assert.equal(campaigns[0].starts, 0);
  assert.equal(campaigns[0].ends, Number.MAX_SAFE_INTEGER);
  // Junk is an empty list, never a throw.
  assert.deepEqual(sponsorsFrom("not json"), []);
  assert.deepEqual(sponsorsFrom("null"), []);
  assert.deepEqual(sponsorsFrom(JSON.stringify({ campaigns: "no" })), []);
  assert.deepEqual(sponsorsFrom(""), []);
});

test("live is live: the ends are inclusive and the clock is the caller's", () => {
  const campaign = { id: "a", starts: 10, ends: 20 };
  assert.deepEqual(liveSponsors([campaign], 10), [campaign]);
  assert.deepEqual(liveSponsors([campaign], 20), [campaign]);
  assert.deepEqual(liveSponsors([campaign], 21), []);
  assert.deepEqual(liveSponsors([campaign], 9), []);
  assert.deepEqual(liveSponsors(null, 10), []);
});

// Row 6: the path, not only the rules. The page has one place that draws the strip, it starts hidden, it asks
// sponsorsToDraw (verify, then live), and anything else - a document that does not verify, an empty one, a throw -
// leaves the strip hidden rather than drawing what it could not prove.
test('row 6: the strip is drawn only from sponsorsToDraw, and starts hidden', async () => {
  const page = readFileSync(new URL("../lib/SadimHome.mjs", import.meta.url), "utf8");
  const start = page.indexOf('async function renderSponsors()');
  assert.ok(start > -1, 'renderSponsors is in the page');
  const body = page.slice(start, page.indexOf('\n}\n', start));
  assert.ok(body.indexOf('sponsorStrip.hidden = true') < body.indexOf('sponsorsToDraw('), 'hidden before it asks');
  assert.match(body, /await sponsorsToDraw\(document\.payload, document\.signature, document\.key\)/);
  assert.ok(body.lastIndexOf('sponsorStrip.hidden = false') > body.indexOf('if (!campaigns.length)'), 'shown only with campaigns');
  const strip = page.slice(page.indexOf('const sponsorStrip ='), page.indexOf('\n', page.indexOf('const sponsorStrip =')));
  assert.match(strip, /hidden: true/, 'the strip is hidden in the markup');

  const { privateKey, jwk } = await pair();
  const signature = await signed(DOC, privateKey);
  assert.equal((await sponsorsToDraw(DOC, signature, jwk)).length, 1, 'a live signed campaign draws');
  assert.equal((await sponsorsToDraw(DOC, await signed(`${DOC} `, privateKey), jwk)).length, 0, 'a changed byte draws nothing');
  assert.equal((await sponsorsToDraw(DOC, signature, { ...jwk, x: jwk.y })).length, 0, 'another key draws nothing');
});
