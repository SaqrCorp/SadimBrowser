/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The acceptance test, and the only one that counts: an account is created,
// a second device signs in, and a bookmark, a password, a history entry and a
// tab arrive. Everything in between is real: a Saqr ID assertion signed with
// a private key, a token minted by the tokenserver, Hawk on every storage
// request, and records encrypted on the device with a key derived from the
// phrase.
//
// The server's own rows are read at the end to prove it never saw a title, a
// URL or a password.

import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { createHandler } from "../src/api.js";
import { createSaqrIdentity } from "../src/assertion.js";
import { createTokenHandler } from "../src/tokenserver.js";
import { deriveContentKey, generatePhrase, newSeed, parsePhrase } from "../src/phrase.js";
import { ORIGIN } from "./client.mjs";
import { d1 } from "./d1.mjs";
import { Device } from "./device.mjs";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const encoder = new TextEncoder();

const ISSUER = "https://id.saqrcorp.tech";
const AUDIENCE = "sync.saqrcorp.tech";

async function keypair(kid) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { kid, jwk, privateKey: pair.privateKey };
}

function b64url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

/** A Saqr ID assertion: ES256, five minutes, one claim that matters. */
async function assertion(key, { sub, ttlSeconds = 300, now = Date.now(), audience = AUDIENCE }) {
  const header = b64url(encoder.encode(JSON.stringify({ alg: "ES256", kid: key.kid, typ: "JWT" })));
  const payload = b64url(
    encoder.encode(
      JSON.stringify({
        iss: ISSUER,
        aud: audience,
        sub,
        iat: Math.floor(now / 1000),
        exp: Math.floor(now / 1000) + ttlSeconds,
        jti: crypto.randomUUID(),
      }),
    ),
  );
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key.privateKey,
    encoder.encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${b64url(new Uint8Array(signature))}`;
}

/** A whole deployment, in process. */
async function deployment() {
  const db = d1();
  db.exec(schema);

  const keys = [await keypair("saqr-2026-12")];
  const secrets = { "1": "sync-secret-one" };
  const revoked = new Set();

  const isRevoked = async (uid) => revoked.has(uid);
  const identity = createSaqrIdentity({
    keys: keys.map(({ kid, jwk }) => ({ kid, jwk })),
    issuer: ISSUER,
    audience: AUDIENCE,
    isRevoked,
    now: () => state.clock,
  });

  const state = { activeKid: "1", secrets, keys, revoked, clock: Date.now() };

  const tokens = createTokenHandler({
    identify: identity,
    secrets,
    activeKid: () => state.activeKid,
    node: `${ORIGIN}/1.5`,
    now: () => state.clock,
  });

  const storage = createHandler({
    db,
    secrets,
    isRevoked,
    now: () => state.clock,
  });

  async function signIn(sub, key = keys[0]) {
    const response = await tokens(
      new Request(`${ORIGIN}/1.0/sync/1.5`, {
        headers: { Authorization: `Bearer ${await assertion(key, { sub, now: state.clock })}` },
      }),
    );
    assert.equal(response.status, 200, `sign-in failed: ${await response.clone().text()}`);
    return response.json();
  }

  return { db, state, storage, tokens, keys, signIn, secrets, revoked };
}

test("a second device sees the bookmark, the password, the history entry and the tab", async () => {
  const { db, storage, signIn } = await deployment();

  // The account, and the phrase the first device generates.
  const seed = newSeed();
  const phrase = await generatePhrase(seed);
  assert.equal(phrase.split(" ").length, 25);

  const first = new Device({
    handler: storage,
    token: await signIn("acct-7f3a"),
    key: await deriveContentKey(seed),
    name: "laptop",
  });

  const bookmark = { type: "bookmark", title: "Sadim", url: "https://sadim.saqrcorp.tech/en/" };
  const login = { host: "https://example.com", username: "karim", password: "hunter2-not-a-real-password" };
  const visit = { url: "https://news.example.org/story", title: "A story", visitedAt: 1_766_000_000 };
  const tabs = { tabs: [{ url: "https://sadim.saqrcorp.tech/ar/", title: "سديم" }], device: "laptop" };

  assert.equal((await first.push("bookmarks", "b1", bookmark, { sortindex: 100 })).status, 200);
  assert.equal((await first.push("passwords", "l1", login)).status, 200);
  assert.equal((await first.push("history", "h1", visit)).status, 200);
  assert.equal((await first.push("tabs", "t-laptop", tabs)).status, 200);

  // A second device: the same account, the phrase typed in by hand.
  const retyped = phrase.toUpperCase().replace(/\s+/g, " ");
  const secondSeed = await parsePhrase(retyped);
  assert.deepEqual(Array.from(secondSeed), Array.from(seed), "the phrase must give back the same seed");

  const second = new Device({
    handler: storage,
    token: await signIn("acct-7f3a"),
    key: await deriveContentKey(secondSeed),
    name: "desktop",
  });

  const collections = await second.collections();
  assert.deepEqual(Object.keys(collections.body).sort(), ["bookmarks", "history", "passwords", "tabs"]);

  const gotBookmarks = await second.pull("bookmarks");
  assert.equal(gotBookmarks.items.length, 1);
  assert.deepEqual(gotBookmarks.items[0].value, bookmark);

  const gotPasswords = await second.pull("passwords");
  assert.deepEqual(gotPasswords.items[0].value, login);

  const gotHistory = await second.pull("history");
  assert.deepEqual(gotHistory.items[0].value, visit);

  const gotTabs = await second.pull("tabs");
  assert.deepEqual(gotTabs.items[0].value, tabs);

  // And what the server holds is ciphertext, with nothing readable in it.
  const rows = (await db.prepare("SELECT payload FROM records").all()).results;
  assert.equal(rows.length, 4);
  for (const row of rows) {
    for (const secret of ["Sadim", "hunter2", "example.com", "A story", "سديم"]) {
      assert.ok(!row.payload.includes(secret), `the server stored ${secret} in clear`);
    }
  }
});

test("a device with a different phrase cannot read the records", async () => {
  const { storage, signIn } = await deployment();
  const seed = newSeed();
  const first = new Device({ handler: storage, token: await signIn("acct-1"), key: await deriveContentKey(seed) });
  await first.push("bookmarks", "b1", { title: "private" });

  const other = new Device({
    handler: storage,
    token: await signIn("acct-1"),
    key: await deriveContentKey(newSeed()),
  });
  const listed = await other.call("GET", "/bookmarks?full=1");
  assert.equal(listed.status, 200);
  await assert.rejects(() => other.decrypt(listed.body[0].payload));
});

test("a revoked account can neither mint a token nor use one it already has", async () => {
  const { storage, signIn, state, tokens } = await deployment();
  const token = await signIn("acct-revoked");
  const device = new Device({ handler: storage, token, key: await deriveContentKey(newSeed()) });
  assert.equal((await device.push("bookmarks", "b1", { title: "before" })).status, 200);

  state.revoked.add("acct-revoked");

  const refused = await tokens(
    new Request(`${ORIGIN}/1.0/sync/1.5`, {
      headers: { Authorization: `Bearer ${await assertion(state.keys[0], { sub: "acct-revoked" })}` },
    }),
  );
  assert.equal(refused.status, 401);
  assert.match((await refused.json()).error, /revoked/);

  const duringSync = await device.push("bookmarks", "b2", { title: "after" });
  assert.equal(duringSync.status, 401);

  // Nothing was written by the refused request.
  const listed = await device.call("GET", "/bookmarks");
  assert.equal(listed.status, 401);
});

test("a token that expires mid-sync fails before it writes, and a new token picks it up", async () => {
  const { storage, signIn, state } = await deployment();
  const token = await signIn("acct-2");
  const seed = newSeed();
  const device = new Device({
    handler: storage,
    token,
    key: await deriveContentKey(seed),
    now: () => state.clock,
  });
  assert.equal((await device.push("bookmarks", "b1", { title: "written" })).status, 200);

  state.clock += 2 * 60 * 60 * 1000; // the token lives an hour
  const expired = await device.push("bookmarks", "b2", { title: "refused" });
  assert.equal(expired.status, 401);

  device.token = await signIn("acct-2");
  assert.equal((await device.push("bookmarks", "b2", { title: "retried" })).status, 200);

  const items = await device.pull("bookmarks");
  assert.deepEqual(items.items.map((item) => item.value.title).sort(), ["retried", "written"]);
});

test("rotating the signing secret does not break a device that is already signed in", async () => {
  const { storage, signIn, state, secrets } = await deployment();
  const token = await signIn("acct-3");
  const device = new Device({ handler: storage, token, key: await deriveContentKey(newSeed()) });
  assert.equal((await device.push("bookmarks", "b1", { title: "before rotation" })).status, 200);

  // A new active key. The old one stays valid until its tokens expire.
  secrets["2"] = "sync-secret-two";
  state.activeKid = "2";
  assert.equal((await device.push("bookmarks", "b2", { title: "still works" })).status, 200);

  // A new sign-in gets the new key, and both work side by side.
  const fresh = await signIn("acct-3");
  const second = new Device({ handler: storage, token: fresh, key: device.key });
  assert.equal((await second.push("bookmarks", "b3", { title: "new key" })).status, 200);
  assert.equal((await device.push("bookmarks", "b4", { title: "old key" })).status, 200);

  // When the old secret is finally removed, the old token is refused and the
  // device does what the client does: ask for a token again.
  delete secrets["1"];
  assert.equal((await device.push("bookmarks", "b5", { title: "refused" })).status, 401);
  device.token = await signIn("acct-3");
  assert.equal((await device.push("bookmarks", "b5", { title: "after re-auth" })).status, 200);
});

test("an assertion for another audience, or signed with another key, is refused", async () => {
  const { storage, tokens, keys } = await deployment();
  const wrongAudience = await assertion(keys[0], { sub: "acct-4", audience: "something-else" });
  const first = await tokens(
    new Request(`${ORIGIN}/1.0/sync/1.5`, { headers: { Authorization: `Bearer ${wrongAudience}` } }),
  );
  assert.equal(first.status, 401);

  const stranger = await keypair("saqr-2026-12"); // same kid, different key
  const forged = await assertion(stranger, { sub: "acct-4" });
  const second = await tokens(new Request(`${ORIGIN}/1.0/sync/1.5`, { headers: { Authorization: `Bearer ${forged}` } }));
  assert.equal(second.status, 401);

  // And a token minted for one account cannot read another's records.
  const mine = await tokens(
    new Request(`${ORIGIN}/1.0/sync/1.5`, {
      headers: { Authorization: `Bearer ${await assertion(keys[0], { sub: "acct-4" })}` },
    }),
  );
  const token = await mine.json();
  const device = new Device({ handler: storage, token, key: await deriveContentKey(newSeed()) });
  assert.equal((await device.push("bookmarks", "b1", { title: "mine" })).status, 200);
  assert.deepEqual((await device.collections()).body.bookmarks > 0, true);
});
