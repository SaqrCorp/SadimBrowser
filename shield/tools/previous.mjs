#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Download the bundle SShield's server serves now, in the folder layout
// shield/tools/build.mjs reads for --previous (docs/SHIELD.md section 6.1), so
// the next bundle's change counts and drop guard compare against it. Also
// keeps the served emergency.json as it is when it is signed by a pinned key,
// not expired and carries rules, so the next deploy does not withdraw them.
// Node only; no packages.
//
//   node shield/tools/previous.mjs <dir> [server]
//
// <server> is sadim.shield.server of settings/prefs.js by default. Nothing is
// written when the server has no bundle yet (the first publish). A manifest
// that is not signed by a pinned key, or a file that does not match its hash,
// is an error: the next bundle must not build on it.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  LIMITS,
  PINNED_KEYS,
  parseEmergency,
  parseManifest,
  verifyEnvelope,
} from "../../components/sadimshield/SadimShieldRules.sys.mjs";
import { prefValue } from "../../scripts/check-protection.mjs";

async function get(server, path, fetchImpl, maxBytes) {
  const url = new URL(path, server).href;
  if (!url.startsWith("https://")) {
    throw new Error(`${url} is not https`);
  }
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(60_000) });
  if (response.status == 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  const text = await response.text();
  if (Buffer.byteLength(text) > maxBytes) {
    throw new Error(`${url} is over ${maxBytes} bytes`);
  }
  return text;
}

/** The served emergency file's text when it is still in force and has entries, else null. */
async function carriedEmergency({ server, keys, fetchImpl, now }) {
  const text = await get(server, "emergency.json", fetchImpl, LIMITS.emergencyBytes * 2);
  if (text === null) {
    return null;
  }
  const verified = await verifyEnvelope(text.trim(), keys, LIMITS.emergencyBytes * 2);
  if (!verified) {
    throw new Error("the served emergency file is not signed by a pinned key");
  }
  try {
    parseEmergency(verified.payload, { now });
  } catch {
    return null;
  }
  return verified.payload.entries.length ? text : null;
}

/**
 * Write the served bundle's payload and list files into `dir`, and
 * emergency.json when one is in force. Returns the manifest, or null when the
 * server has no bundle.
 */
export async function fetchPrevious({ server, dir, keys = PINNED_KEYS, fetchImpl = fetch, now = Date.now() }) {
  const envelope = await get(server, "manifest.json", fetchImpl, LIMITS.manifestBytes);
  if (envelope === null) {
    return null;
  }
  const verified = await verifyEnvelope(envelope.trim(), keys, LIMITS.manifestBytes);
  if (!verified) {
    throw new Error("the served manifest is not signed by a pinned key");
  }
  const manifest = verified.payload;
  // As of its own issue time: an old bundle is still a fine thing to compare
  // with, so a pause in publishing never stops the next publish.
  parseManifest(manifest, { now: Date.parse(manifest.issued) });
  const files = [];
  for (const list of manifest.lists) {
    const text = await get(server, list.path, fetchImpl, LIMITS.dangerousListBytes);
    if (text === null) {
      throw new Error(`the served list ${list.id} is missing`);
    }
    if (Buffer.byteLength(text) != list.bytes || createHash("sha256").update(text).digest("hex") != list.sha256) {
      throw new Error(`the served list ${list.id} does not match its manifest`);
    }
    files.push([list.path, text]);
  }
  const emergency = await carriedEmergency({ server, keys, fetchImpl, now });
  for (const [path, text] of files) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  if (emergency !== null) {
    writeFileSync(join(dir, "emergency.json"), emergency);
  }
  writeFileSync(join(dir, "manifest.payload.json"), `${JSON.stringify(manifest, null, 1)}\n`);
  return manifest;
}

async function main([dir, server = prefValue(readFileSync("settings/prefs.js", "utf8"), "sadim.shield.server")]) {
  if (!dir || !server) {
    throw new Error("previous.mjs <dir> [server]");
  }
  mkdirSync(dir, { recursive: true });
  const manifest = await fetchPrevious({ server, dir });
  console.log(manifest ? `previous bundle ${manifest.serial}, issued ${manifest.issued}` : "no bundle published yet");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`error: ${e.message}`);
    process.exit(1);
  });
}
