#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Keys and signatures for SShield's bundles and emergency rules
// (docs/SHIELD.md section 6). Node's own crypto only; no packages.
//
//   node shield/tools/sign.mjs keygen <private-key.pem>
//       Make an Ed25519 key. Prints the public key for PINNED_KEYS in
//       components/sadimshield/SadimShieldRules.sys.mjs. The private key goes
//       only into the shield environment's secret SADIM_SHIELD_SIGNING_KEY
//       (docs/SHIELD.md section 11): never into a file of this repository.
//   node shield/tools/sign.mjs sign <private-key.pem|--test> <payload.json> <out.json>
//       Sign a manifest or emergency payload into the envelope Sadim
//       downloads. --test signs with the public TEST key, which Sadim accepts
//       only with sadim.shield.testKey set.
//   node shield/tools/sign.mjs verify <envelope.json> [--test]
//       Check the signature and the payload as Sadim would, now.
//   node shield/tools/sign.mjs test-key
//       Print the TEST key's public half.

import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import {
  LIMITS,
  PINNED_KEYS,
  TEST_KEY_SEED,
  TEST_PUBLIC_KEY,
  parseEmergency,
  parseManifest,
  verifyEnvelope,
} from "../../components/sadimshield/SadimShieldRules.sys.mjs";

// PKCS #8 header for a raw 32-byte Ed25519 seed (RFC 8410).
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");

export function testPrivateKey() {
  const seed = createHash("sha256").update(TEST_KEY_SEED).digest();
  return createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, seed]), format: "der", type: "pkcs8" });
}

export function rawPublicKey(privateKey) {
  // The last 32 bytes of the SPKI encoding are the raw key.
  const spki = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  return spki.subarray(spki.length - 32).toString("base64");
}

export function signPayload(privateKey, payload) {
  // Plain JSON with no stray whitespace is what gets signed.
  const data = Buffer.from(JSON.stringify(payload), "utf8");
  return JSON.stringify({
    v: 1,
    payload: data.toString("base64"),
    signature: sign(null, data, privateKey).toString("base64"),
  });
}

/** Verify an envelope as Sadim would; returns a line to print, or throws. */
export async function verifyFile(text, { test = false, now = Date.now() } = {}) {
  const verified = await verifyEnvelope(
    text.trim(),
    test ? [TEST_PUBLIC_KEY] : PINNED_KEYS,
    LIMITS.manifestBytes
  );
  if (!verified) {
    throw new Error(test ? "the TEST key does not verify this file" : "no pinned key verifies this file");
  }
  const p = verified.payload;
  if ("lists" in p) {
    parseManifest(p, { now });
    return `ok: bundle ${p.serial}, ${p.lists.length} lists, expires ${p.expires}`;
  }
  parseEmergency(p, { now });
  return `ok: emergency ${p.serial}, ${p.entries.length} rules, expires ${p.expires}`;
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
      writeFileSync(out, `${signPayload(key, JSON.parse(readFileSync(payloadFile, "utf8")))}\n`);
      break;
    }
    case "verify": {
      const [file, flag] = args;
      if (!file) {
        fail("verify <envelope.json> [--test]");
      }
      try {
        console.log(await verifyFile(readFileSync(file, "utf8"), { test: flag === "--test" }));
      } catch (e) {
        fail(e.message);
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
