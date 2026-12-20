/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The acceptance flow against a DEPLOYED server, over the network.
//
// `e2e.test.mjs` proves the protocol with the handlers in process. This proves
// the deployment: a real assertion opens the deployed tokenserver, Hawk is
// signed for the deployed host, records go over HTTPS, a second device reads
// them back, and the D1 rows can then be read to prove the server never saw a
// title, a URL or a password.
//
// It needs a private key the deployed Worker trusts, which is never in this
// repository. The operator generates a key, adds its public half to
// SAQR_ID_JWKS in wrangler.toml, deploys, and passes the file here:
//
//   SYNC_STAGING_KEY=/path/to/key.json node test/live.mjs [origin]
//
// key.json is {"kid":"...","priv":<a P-256 JWK with "d">}. Without it the run
// stops rather than pretending a missing key is a pass.
//
// WHAT A GREEN RUN MEANS: the flow end to end against the deployed server. What
// it does not mean: that the issuer key works, because this key is not Saqr
// ID's. The run that counts is the one with a real Saqr ID assertion.

import { readFileSync } from "node:fs";
import { hawkHeaders } from "./client.mjs";
import { Device } from "./device.mjs";
import { deriveContentKey, generatePhrase, newSeed } from "../src/phrase.js";

const LIVE = (process.argv[2] ?? process.env.SYNC_ORIGIN ?? "https://sync.saqrcorp.tech").replace(/\/$/, "");
const ISSUER = "https://id.saqrcorp.tech";
const AUDIENCE = "sync.saqrcorp.tech";
const KEY_FILE = process.env.SYNC_STAGING_KEY;
const enc = new TextEncoder();
const b64url = (bytes) => Buffer.from(bytes).toString("base64url");

if (!KEY_FILE) {
  console.error("SYNC_STAGING_KEY is not set: this run needs a private key the deployed Worker trusts.");
  console.error("Generate one, add its public half to SAQR_ID_JWKS, deploy, then point SYNC_STAGING_KEY at the file.");
  process.exit(2);
}

const { kid, priv } = JSON.parse(readFileSync(KEY_FILE, "utf8"));
const key = await crypto.subtle.importKey(
  "jwk",
  { kty: "EC", crv: "P-256", x: priv.x, y: priv.y, d: priv.d, alg: "ES256", key_ops: ["sign"] },
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign"],
);

/** A Saqr ID assertion: ES256, five minutes, one claim that matters. */
async function assertion(sub, { signKey = key, assertionKid = kid, aud = AUDIENCE } = {}) {
  const header = b64url(enc.encode(JSON.stringify({ alg: "ES256", kid: assertionKid, typ: "JWT" })));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(
    enc.encode(JSON.stringify({ iss: ISSUER, aud, sub, iat: now, exp: now + 300, jti: crypto.randomUUID() })),
  );
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signKey, enc.encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(signature))}`;
}

async function signIn(sub) {
  const response = await fetch(`${LIVE}/1.0/sync/1.5`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await assertion(sub)}` },
  });
  const text = await response.text();
  if (response.status !== 200) throw new Error(`sign-in ${response.status}: ${text}`);
  return JSON.parse(text);
}

/** A device whose requests leave the process, signed for the deployed host. */
class LiveDevice extends Device {
  async call(method, path, body) {
    const url = `${LIVE}/1.5${path}`;
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const auth = await hawkHeaders({ token: this.token, method, url, body: payload, timestamp: this.now() });
    const response = await fetch(url, {
      method,
      headers: { ...(payload ? { "Content-Type": "application/json" } : {}), ...auth },
      body: payload,
    });
    this.calls += 1;
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: response.status, headers: response.headers, body: json, text };
  }
}

const results = [];
function say(ok, what) {
  results.push({ ok, what });
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
}

console.log(`Live acceptance against ${LIVE}`);
console.log("Label: the flow proven end to end; the issuer key NOT proven (this assertion is staging-signed).\n");

const sub = `acct-live-${Date.now().toString(36)}`;
const token = await signIn(sub);
say(Boolean(token.id && token.key && token.uid === sub), `tokenserver issued a token for ${sub} (api_endpoint ${token.api_endpoint})`);

const forged = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const forgedResponse = await fetch(`${LIVE}/1.0/sync/1.5`, {
  method: "POST",
  headers: { Authorization: `Bearer ${await assertion(sub, { signKey: forged.privateKey, assertionKid: "not-a-key" })}` },
});
say(forgedResponse.status === 401, `a forged assertion is refused (${forgedResponse.status})`);

const wrongAudience = await fetch(`${LIVE}/1.0/sync/1.5`, {
  method: "POST",
  headers: { Authorization: `Bearer ${await assertion(sub, { aud: "someone.else" })}` },
});
say(wrongAudience.status === 401, `an assertion for another audience is refused (${wrongAudience.status})`);

const seed = newSeed();
const phrase = await generatePhrase(seed);
const first = new LiveDevice({ handler: null, token, key: await deriveContentKey(seed), name: "laptop" });
const bookmark = { type: "bookmark", title: "Sadim", url: "https://sadim.saqrcorp.tech/en/" };
const login = { host: "https://example.com", username: "karim", password: "hunter2-not-a-real-password" };
const visit = { url: "https://news.example.org/story", title: "A story", visitedAt: 1_766_000_000 };
const tabs = { tabs: [{ url: "https://sadim.saqrcorp.tech/ar/", title: "سديم" }], device: "laptop" };
for (const [collection, id, value, options] of [
  ["bookmarks", "b1", bookmark, { sortindex: 100 }],
  ["passwords", "l1", login, {}],
  ["history", "h1", visit, {}],
  ["tabs", "t-laptop", tabs, {}],
]) {
  const response = await first.push(collection, id, value, options);
  say(response.status === 200, `push ${collection}/${id} -> ${response.status}`);
}

const info = await first.collections();
say(
  info.status === 200 && ["bookmarks", "passwords", "history", "tabs"].every((name) => name in info.body),
  `info/collections lists the four (${info.status})`,
);

const second = new LiveDevice({ handler: null, token: await signIn(sub), key: await deriveContentKey(seed), name: "phone" });
const read = {
  bookmarks: (await second.pull("bookmarks")).items,
  passwords: (await second.pull("passwords")).items,
  history: (await second.pull("history")).items,
  tabs: (await second.pull("tabs")).items,
};
say(read.bookmarks[0]?.value?.title === bookmark.title, `second device reads the bookmark (${read.bookmarks.length} item)`);
say(read.passwords[0]?.value?.password === login.password, `second device reads the password (${read.passwords.length} item)`);
say(read.history[0]?.value?.title === visit.title, `second device reads the history entry (${read.history.length} item)`);
say(read.tabs[0]?.value?.tabs?.[0]?.title === "سديم", `second device reads the tab (${read.tabs.length} item)`);

const bare = await fetch(`${LIVE}/1.5/info/collections`);
say(bare.status === 401, `an unsigned storage request is refused (${bare.status})`);

console.log(`\nuid: ${sub}\nphrase words: ${phrase.split(" ").length}`);
console.log(`
The server's own rows are the other half of the proof. Read them with:
  npx wrangler d1 execute sadim-sync --remote --command "SELECT user_id, collection, id, length(payload) AS payload_bytes, instr(payload,'Sadim') AS has_sadim, instr(payload,'hunter2') AS has_hunter2, instr(payload,'example.com') AS has_example_com, instr(payload,'A story') AS has_a_story FROM records WHERE user_id='${sub}' ORDER BY collection, id" --json
Every has_* column must be 0. Delete the account afterwards:
  npx wrangler d1 execute sadim-sync --remote --command "DELETE FROM records WHERE user_id='${sub}'; DELETE FROM collections WHERE user_id='${sub}'" --json`);

const failed = results.filter((result) => !result.ok);
console.log(failed.length === 0 ? "\nALL PASS (flow only: the issuer key is not proven)" : `\nFAILURES: ${failed.length}`);
process.exit(failed.length === 0 ? 0 : 1);
