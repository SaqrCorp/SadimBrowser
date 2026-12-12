/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The sponsored shortcut's rules: signature, list checks, matching, the
// sensitive-topic filter and when an ad may show at all.
// Run: node --test sponsored/tests/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  CATEGORIES,
  MAX_LIST_BYTES,
  PINNED_KEYS,
  SENSITIVE_TOPICS,
  TEST_PUBLIC_KEY,
  addFewer,
  allowed,
  checkCampaign,
  eligible,
  parseFewer,
  parseList,
  pick,
  position,
  readCapped,
  verifyEnvelope,
  whyScope,
} from "../SadimSponsoredRules.mjs";
import { rawPublicKey, signPayload, testPrivateKey } from "../../scripts/sponsored-sign.mjs";

const TODAY = "2027-01-15";
const IMAGE = "data:image/png;base64,iVBORw0KGgo=";
const TEST_LIST = readFileSync(new URL("../test/campaigns.json", import.meta.url), "utf8").trim();

function campaign(extra = {}) {
  return {
    id: "c1",
    sponsor: "Sponsor",
    title: "Title",
    url: "https://shop.example/",
    image: IMAGE,
    start: "2027-01-01",
    end: "2027-01-31",
    countries: [],
    languages: [],
    category: "travel",
    placements: ["newtab"],
    weight: 1,
    ...extra,
  };
}

function payload(campaigns, extra = {}) {
  return { v: 1, issued: "2027-01-01", expires: "2027-02-01", campaigns, ...extra };
}

const PROD = { test: false };

test("the TEST key comes from the published seed and is never pinned", () => {
  assert.equal(rawPublicKey(testPrivateKey()), TEST_PUBLIC_KEY);
  assert.ok(!PINNED_KEYS.includes(TEST_PUBLIC_KEY));
});

test("the committed test list verifies only with the TEST key, and only in test mode", async () => {
  const verified = await verifyEnvelope(TEST_LIST, [TEST_PUBLIC_KEY]);
  assert.ok(verified);
  assert.equal(parseList(verified.payload, { test: true, today: TODAY }).campaigns.length, 2);
  assert.equal(parseList(verified.payload, { test: false, today: TODAY }).campaigns.length, 0);
  assert.equal(await verifyEnvelope(TEST_LIST, PINNED_KEYS), null);
});

test("a changed payload, a wrong key or a malformed envelope does not verify", async () => {
  const { privateKey } = generateKeyPairSync("ed25519");
  const other = generateKeyPairSync("ed25519").privateKey;
  const text = signPayload(privateKey, JSON.stringify(payload([campaign()])));
  assert.ok(await verifyEnvelope(text, [rawPublicKey(privateKey)]));
  assert.equal(await verifyEnvelope(text, [rawPublicKey(other)]), null);
  assert.equal(await verifyEnvelope(text, []), null);

  const envelope = JSON.parse(text);
  const changed = payload([campaign({ url: "https://evil.example/" })]);
  envelope.payload = Buffer.from(JSON.stringify(changed)).toString("base64");
  assert.equal(await verifyEnvelope(JSON.stringify(envelope), [rawPublicKey(privateKey)]), null);

  for (const bad of ["", "{", "[]", '{"v":2}', JSON.stringify({ v: 1, payload: "x", signature: 3 })]) {
    assert.equal(await verifyEnvelope(bad, [rawPublicKey(privateKey)]), null);
  }
  assert.equal(await verifyEnvelope("x".repeat(300 * 1024), [rawPublicKey(privateKey)]), null);
});

test("a list that expired, is not yet issued or is older than the one held is refused", () => {
  assert.ok(parseList(payload([campaign()]), { ...PROD, today: TODAY }));
  assert.equal(parseList(payload([campaign()], { expires: "2027-01-14" }), { ...PROD, today: TODAY }), null);
  assert.equal(parseList(payload([campaign()], { issued: "2027-01-16" }), { ...PROD, today: TODAY }), null);
  assert.equal(parseList(payload([campaign()]), { ...PROD, today: TODAY, newerThan: "2027-01-02" }), null);
  assert.equal(parseList({ ...payload([]), v: 2 }, { ...PROD, today: TODAY }), null);
});

test("sensitive topics and unknown categories are refused", () => {
  for (const topic of ["health", "wellbeing", "news", "budget", "parenting"]) {
    assert.ok(SENSITIVE_TOPICS.includes(topic), `${topic} is Wasl's`);
  }
  for (const topic of SENSITIVE_TOPICS) {
    assert.ok(!CATEGORIES.includes(topic));
    assert.equal(checkCampaign(campaign({ category: topic }), PROD), null);
  }
  assert.equal(checkCampaign(campaign({ category: "crypto" }), PROD), null);
  assert.ok(checkCampaign(campaign(), PROD));
});

test("only https links with no user name, and only small inline images", () => {
  for (const url of ["http://shop.example/", "https://user:pw@shop.example/", "javascript:alert(1)", "shop.example"]) {
    assert.equal(checkCampaign(campaign({ url }), PROD), null, url);
  }
  for (const image of [
    "https://cdn.example/a.png",
    "data:image/gif;base64,R0lGOD==",
    "data:text/html;base64,PGI+",
    `data:image/png;base64,${"A".repeat(40 * 1024)}`,
  ]) {
    assert.equal(checkCampaign(campaign({ image }), PROD), null, image.slice(0, 30));
  }
});

test("other campaign fields are checked", () => {
  const bad = [
    { id: "Bad Id" },
    { sponsor: "" },
    { title: "x".repeat(41) },
    { start: "2027-02-01" },
    { countries: ["SAU"] },
    { languages: ["arabic"] },
    { placements: [] },
    { placements: ["urlbar"] },
    { weight: 0 },
    { weight: 1.5 },
  ];
  for (const extra of bad) {
    assert.equal(checkCampaign(campaign(extra), PROD), null, JSON.stringify(extra));
  }
  const c = checkCampaign(campaign({ countries: ["sa"], languages: ["AR"] }), PROD);
  assert.deepEqual([c.countries, c.languages], [["SA"], ["ar"]]);
});

test("production refuses test campaigns; the test file accepts nothing else", () => {
  const flagged = campaign({ title: "TEST Travel", test: true });
  assert.equal(checkCampaign(flagged, PROD), null);
  assert.ok(checkCampaign(flagged, { test: true }));
  assert.equal(checkCampaign(campaign({ test: true }), { test: true }), null, "a test campaign says TEST in its title");
  assert.equal(checkCampaign(campaign({ title: "TEST Travel" }), { test: true }), null, "the test file takes only flagged campaigns");
});

test("matching by country and language happens on the device", () => {
  const campaigns = [
    checkCampaign(campaign({ id: "sa-ar", countries: ["SA"], languages: ["ar"] }), PROD),
    checkCampaign(campaign({ id: "eg", countries: ["EG"] }), PROD),
    checkCampaign(campaign({ id: "en", languages: ["en"] }), PROD),
    checkCampaign(campaign({ id: "all" }), PROD),
    checkCampaign(campaign({ id: "old", end: "2027-01-10" }), PROD),
  ];
  const ids = options => eligible({ campaigns, today: TODAY, ...options }).map(c => c.id);
  assert.deepEqual(ids({ country: "SA", language: "ar" }), ["sa-ar", "all"]);
  assert.deepEqual(ids({ country: "EG", language: "ar" }), ["eg", "all"]);
  assert.deepEqual(ids({ country: "US", language: "en" }), ["en", "all"]);
  assert.deepEqual(ids({ country: "", language: "" }), ["all"]);
  assert.deepEqual(ids({ country: "SA", language: "ar", placement: "urlbar" }), []);
});

test("a regional campaign shows only when the reader turned regional sponsored shortcuts on", () => {
  // Owner, 2026-12-11: defaults are international for everyone, including
  // readers in MENA; regional ads are opt-in (sadim.regional.sponsored.enabled).
  const campaigns = [
    checkCampaign(campaign({ id: "ramadan", countries: ["SA"], languages: ["ar"], regional: true }), PROD),
    checkCampaign(campaign({ id: "sa-ar", countries: ["SA"], languages: ["ar"] }), PROD),
    checkCampaign(campaign({ id: "all", regional: false }), PROD),
  ];
  assert.equal(campaigns[0].regional, true);
  assert.equal(campaigns[1].regional, false);
  const ids = options => eligible({ campaigns, today: TODAY, country: "SA", language: "ar", ...options }).map(c => c.id);
  assert.deepEqual(ids({}), ["sa-ar", "all"], "off by default, even for a reader in Saudi Arabia");
  assert.deepEqual(ids({ regional: false }), ["sa-ar", "all"]);
  assert.deepEqual(ids({ regional: true }), ["ramadan", "sa-ar", "all"]);
  assert.deepEqual(ids({ regional: true, country: "US", language: "en" }), ["all"], "turning it on does not skip matching");
  assert.equal(pick({ campaigns: [campaigns[0]], today: TODAY, country: "SA", language: "ar" }), null);
  assert.equal(checkCampaign(campaign({ regional: "yes" }), PROD), null, "regional must be true or false");
});

test("fewer like this, hidden sponsors and the user's own sites are skipped", () => {
  const campaigns = [
    checkCampaign(campaign({ id: "trip", category: "travel" }), PROD),
    checkCampaign(campaign({ id: "shoe", category: "shopping", url: "https://shoes.example/" }), PROD),
  ];
  const fewer = addFewer("{}", "travel", TODAY);
  assert.deepEqual(fewer, { travel: "2027-02-14" });
  assert.deepEqual(parseFewer(JSON.stringify({ ...fewer, health: "2030-01-01", food: 3 })), fewer);
  assert.deepEqual(parseFewer("not json"), {});
  const ids = options => eligible({ campaigns, today: TODAY, ...options }).map(c => c.id);
  assert.deepEqual(ids({ fewer }), ["shoe"]);
  assert.deepEqual(ids({ fewer: { travel: "2027-01-14" } }), ["trip", "shoe"], "fewer lasts 30 days");
  assert.deepEqual(ids({ exclude: c => c.url.includes("shoes") }), ["trip"]);
});

test("at most one ad, the same all day, spread by weight", () => {
  const campaigns = ["a", "b", "c"].map((id, i) => checkCampaign(campaign({ id, weight: [1, 2, 7][i] }), PROD));
  assert.equal(pick({ campaigns: [], today: TODAY }), null);
  const first = pick({ campaigns, today: TODAY, seed: "s1" });
  assert.equal(pick({ campaigns, today: TODAY, seed: "s1" }).id, first.id);
  const counts = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 3000; i++) {
    counts[pick({ campaigns, today: TODAY, seed: `seed-${i}` }).id]++;
  }
  assert.ok(counts.c > counts.b && counts.b > counts.a, JSON.stringify(counts));
  assert.ok(counts.a > 150, JSON.stringify(counts));
});

test("an ad shows only when every condition holds", () => {
  const yes = { enabled: true, shortcutsShown: true, permanentPrivate: false, kids: false, hasList: true };
  assert.equal(allowed(yes), true);
  assert.equal(allowed({ ...yes, enabled: false }), false, "the switch is off");
  assert.equal(allowed({ ...yes, shortcutsShown: false }), false, "shortcuts are hidden");
  assert.equal(allowed({ ...yes, permanentPrivate: true }), false, "always-private mode");
  assert.equal(allowed({ ...yes, kids: true }), false, "a child's profile");
  assert.equal(allowed({ ...yes, hasList: false }), false, "no verified list");
  assert.equal(allowed({}), false);
});

test("the ad goes after the user's sites and never past the sixth place", () => {
  assert.deepEqual([0, 3, 5, 12].map(position), [1, 4, 6, 6]);
});

test("why this ad names what it was matched on", () => {
  const c = extra => checkCampaign(campaign(extra), PROD);
  assert.equal(whyScope(c({ countries: ["SA"], languages: ["ar"] })), "both");
  assert.equal(whyScope(c({ countries: ["SA"] })), "country");
  assert.equal(whyScope(c({ languages: ["ar"] })), "language");
  assert.equal(whyScope(c()), "none");
});

/** A response whose body arrives in the given chunks (text or bytes), with a content-length only when given. */
function chunkedResponse(chunks, headers = {}) {
  const state = { cancelled: false, pulled: 0 };
  const body = new ReadableStream({
    pull(controller) {
      if (state.pulled == chunks.length) {
        controller.close();
        return;
      }
      const chunk = chunks[state.pulled++];
      controller.enqueue(typeof chunk == "string" ? new TextEncoder().encode(chunk) : chunk);
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { response: new Response(body, { headers }), state };
}

test("the list is read whole up to the cap, Arabic split across chunks included", async () => {
  const bytes = new TextEncoder().encode("{\"name\":\"إعلان\"}");
  const { response } = chunkedResponse([bytes.slice(0, 10), bytes.slice(10)]);
  assert.equal(await readCapped(response), "{\"name\":\"إعلان\"}");
  const exact = chunkedResponse(["a".repeat(MAX_LIST_BYTES)]);
  assert.equal((await readCapped(exact.response)).length, MAX_LIST_BYTES);
});

test("a list past the cap stops downloading, with or without content-length", async () => {
  const half = "a".repeat(MAX_LIST_BYTES / 2);
  const unsized = chunkedResponse([half, half, "a", half]);
  await assert.rejects(readCapped(unsized.response), /too large/);
  assert.equal(unsized.state.cancelled, true);

  const declared = chunkedResponse([half], { "content-length": String(MAX_LIST_BYTES + 1) });
  await assert.rejects(readCapped(declared.response), /too large/);
  assert.equal(declared.state.cancelled, true);

  const understated = chunkedResponse([half, half, half], { "content-length": "10" });
  await assert.rejects(readCapped(understated.response), /too large/);
  assert.equal(understated.state.cancelled, true);
});
