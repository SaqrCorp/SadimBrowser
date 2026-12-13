#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Keys and signatures for Sadim's sponsored list (internal monetization notes).
// Node's own crypto only; no packages.
//
//   node scripts/sponsored-sign.mjs keygen <private-key.pem>
//       Make an Ed25519 key. Prints the public key for PINNED_KEYS in
//       sponsored/SadimSponsoredRules.mjs. Keep the private key off this
//       repository and off any server that serves the list.
//   node scripts/sponsored-sign.mjs sign <private-key.pem|--test> <payload.json> <out.json>
//       Sign a payload into the envelope Sadim downloads. --test signs with
//       the public TEST key, which Sadim accepts only from the test file pref.
//   node scripts/sponsored-sign.mjs verify <envelope.json> [--test]
//       Check the signature and every campaign as Sadim would, for today.
//   node scripts/sponsored-sign.mjs test-key
//       Print the TEST key's public half.

import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import {
  PINNED_KEYS,
  TEST_KEY_SEED,
  TEST_PUBLIC_KEY,
  parseList,
  utcDay,
  verifyEnvelope,
} from "../sponsored/SadimSponsoredRules.mjs";

// PKCS #8 header for a raw 32-byte Ed25519 seed (RFC 8410).
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");

export function testPrivateKey() {
  const seed = createHash("sha256").update(TEST_KEY_SEED).digest();
  return createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519, seed]),
    format: "der",
    type: "pkcs8",
  });
}

export function rawPublicKey(privateKey) {
  // The last 32 bytes of the SPKI encoding are the raw key.
  const spki = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  return spki.subarray(spki.length - 32).toString("base64");
}

export function signPayload(privateKey, payloadText) {
  const data = Buffer.from(payloadText, "utf8");
  return JSON.stringify({
    v: 1,
    payload: data.toString("base64"),
    signature: sign(null, data, privateKey).toString("base64"),
  });
}

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

async function main([command, ...args]) {
  switch (command) {
    case "keygen": {
      const [out] = args;
      if (!out) {
        fail("keygen <private-key.pem>");
      }
      const { privateKey } = generateKeyPairSync("ed25519");
      writeFileSync(out, privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
      console.log(rawPublicKey(privateKey));
      break;
    }
    case "sign": {
      const [keyFile, payloadFile, out] = args;
      if (!keyFile || !payloadFile || !out) {
        fail("sign <private-key.pem|--test> <payload.json> <out.json>");
      }
      const key = keyFile === "--test" ? testPrivateKey() : createPrivateKey(readFileSync(keyFile));
      // Re-serialise so the signed bytes are plain JSON with no stray whitespace.
      const payload = JSON.stringify(JSON.parse(readFileSync(payloadFile, "utf8")));
      writeFileSync(out, `${signPayload(key, payload)}\n`);
      break;
    }
    case "verify": {
      const [file, flag] = args;
      if (!file) {
        fail("verify <envelope.json> [--test]");
      }
      const test = flag === "--test";
      const verified = await verifyEnvelope(readFileSync(file, "utf8").trim(), test ? [TEST_PUBLIC_KEY] : PINNED_KEYS);
      if (!verified) {
        fail("no pinned key verifies this list");
      }
      const list = parseList(verified.payload, { test, today: utcDay() });
      if (!list) {
        fail("the list is malformed, not yet issued or expired");
      }
      const dropped = verified.payload.campaigns.length - list.campaigns.length;
      console.log(`ok: ${list.campaigns.length} campaigns, ${dropped} dropped, expires ${list.expires}`);
      if (dropped) {
        process.exit(1);
      }
      break;
    }
    case "test-key":
      console.log(rawPublicKey(testPrivateKey()));
      break;
    default:
      fail("keygen | sign | verify | test-key");
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main(process.argv.slice(2));
}
