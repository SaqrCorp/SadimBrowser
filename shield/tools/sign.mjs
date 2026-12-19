#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Keys and signatures for SShield's bundles and emergency rules
// (docs/SHIELD.md section 6). Node's own crypto only; no packages.
//
//   node tools/sign.mjs keygen <private-key.pem>
//       Make an Ed25519 key. Prints the public key for PINNED_KEYS in
//       lib/rules.mjs. The private key goes
//       only into the shield environment's secret SADIM_SHIELD_SIGNING_KEY
//       (docs/SHIELD.md section 11): never into a file of this repository.
//   node tools/sign.mjs sign <private-key.pem|env:NAME|--test> <payload.json> <out.json>
//       Sign a manifest or emergency payload into the envelope Sadim
//       downloads. --test signs with the public TEST key, which Sadim accepts
//       only with sadim.shield.testKey set. env:NAME reads the key file's
//       text from the environment variable NAME, so the publish workflow
//       never writes the key to disk. Any other key must be the PEM
//       file keygen wrote and its public half must be in PINNED_KEYS; if not,
//       it stops and says which, without printing the key.
//   node tools/sign.mjs verify <envelope.json> [--test]
//       Check the signature and the payload as Sadim would, now.
//   node tools/sign.mjs test-key
//       Print the TEST key's public half.

import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  LIMITS,
  PINNED_KEYS,
  TEST_KEY_SEED,
  TEST_PUBLIC_KEY,
  parseEmergency,
  parseManifest,
  verifyEnvelope,
} from "../lib/rules.mjs";

// PKCS #8 header for a raw 32-byte Ed25519 seed (RFC 8410).
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");

// What a signing key must be, said in every error about one. In the publish
// workflow the key is read from the secret SADIM_SHIELD_SIGNING_KEY through
// the environment (env:KEY), never from a file.
const KEY_FORMAT =
  "The key must be the whole file `node tools/sign.mjs keygen` wrote: an unencrypted PKCS #8 Ed25519 key, " +
  "from the line -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----. In the publish workflow it comes from " +
  "the secret SADIM_SHIELD_SIGNING_KEY: paste the file's text into it as it is, both armour lines included.";

/**
 * Reads a signing key from the text of a key file, or throws an error that
 * says what is wrong with it without repeating any of it. Line endings
 * written as CRLF or as the two characters \n (a secret pasted from a JSON
 * string) are read as newlines, and whitespace inside the base64 body is
 * ignored; nothing else is guessed.
 */
export function readPrivateKey(text) {
  let pem = String(text).trim();
  if (/^(["']).*\1$/s.test(pem)) {
    pem = pem.slice(1, -1).trim();
  }
  pem = pem.replace(/\\r/g, "").replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  if (!pem) {
    throw new Error(`the signing key is empty. ${KEY_FORMAT}`);
  }
  const armour = /^-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----$/.exec(pem);
  if (!armour) {
    if (/^[A-Za-z0-9+/]{43}=$/.test(pem) && Buffer.from(pem, "base64").length === 32) {
      const what = PINNED_KEYS.includes(pem) ? "the public key in PINNED_KEYS" : "a raw 32-byte key";
      throw new Error(`the signing key is 44 base64 characters, ${what}, not a private key file. ${KEY_FORMAT}`);
    }
    const lines = pem.split("\n").length;
    throw new Error(
      `the signing key is not a PEM file: its text (${pem.length} characters, ${lines} lines) does not run from a ` +
        `-----BEGIN ...----- line to the matching -----END ...----- line. ${KEY_FORMAT}`
    );
  }
  const [, label, body] = armour;
  if (label === "PUBLIC KEY") {
    throw new Error(`the signing key is a public key (BEGIN PUBLIC KEY). ${KEY_FORMAT}`);
  }
  if (label === "ENCRYPTED PRIVATE KEY") {
    throw new Error(`the signing key is encrypted with a passphrase (BEGIN ENCRYPTED PRIVATE KEY). ${KEY_FORMAT}`);
  }
  if (label !== "PRIVATE KEY") {
    throw new Error(`the signing key is a "${label}" file, not PKCS #8. ${KEY_FORMAT}`);
  }
  const base64 = body.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error(`the signing key's body between its armour lines is not base64. ${KEY_FORMAT}`);
  }
  let key;
  try {
    key = createPrivateKey({ key: Buffer.from(base64, "base64"), format: "der", type: "pkcs8" });
  } catch {
    throw new Error(`the signing key's body does not decode as a PKCS #8 private key (it may be cut short). ${KEY_FORMAT}`);
  }
  if (key.asymmetricKeyType !== "ed25519") {
    throw new Error(`the signing key is a ${key.asymmetricKeyType} key; SShield signs with Ed25519. ${KEY_FORMAT}`);
  }
  return key;
}

/**
 * Throws unless the key's public half is in `pinned`: a bundle signed by any
 * other key is refused by every client, so it is not worth signing.
 */
export function assertPinned(privateKey, pinned = PINNED_KEYS) {
  const half = rawPublicKey(privateKey);
  if (!pinned.includes(half)) {
    throw new Error(
      `the signing key's public half ${half} is not in PINNED_KEYS in lib/rules.mjs, so no client would accept what ` +
        "it signs. Use the key whose public half is pinned there (the one SaqrCorp/SadimBrowser's shield environment " +
        "signs the live lists with), or pin a new key first: a new key needs a client release before it is used."
    );
  }
}

/**
 * The text of the key `source` names: env:NAME is the environment variable
 * NAME (an unset or empty one is an empty key, which readPrivateKey refuses),
 * anything else a file.
 */
export function keyText(source, env = process.env) {
  const name = /^env:([A-Za-z_][A-Za-z0-9_]*)$/.exec(source)?.[1];
  return name ? (env[name] ?? "") : readFileSync(source, "utf8");
}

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
  if (process.env.GITHUB_ACTIONS === "true") {
    // An annotation on the run's summary, not only a line in the log.
    console.log(`::error title=tools/sign.mjs::${message.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}`);
  }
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
        fail("sign <private-key.pem|env:NAME|--test> <payload.json> <out.json>");
      }
      let key;
      if (keyFile === "--test") {
        key = testPrivateKey();
      } else {
        try {
          key = readPrivateKey(keyText(keyFile));
          assertPinned(key);
        } catch (e) {
          fail(e.message);
        }
      }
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
