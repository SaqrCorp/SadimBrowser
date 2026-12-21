#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Is SShield's dangerous list live? Node 24, no packages.
//
//   node tools/check-live.mjs [--manifest <file>] [--publishing-hours <n>]
//
// Passes when the bundle on the server in server.json (or the manifest file
// given, with its list files beside it) is signed by a key in PINNED_KEYS,
// was issued in the last 7 days, has not expired, and has a dangerous list
// with entries whose file matches its hash (docs/SHIELD.md section 12).
// A client's release gate runs the same check; the Sadim browser's is
// scripts/check-protection.mjs in SaqrCorp/SadimBrowser. Prints a GitHub
// ::error line with the reason and exits 1 when it fails.
//
// --publishing-hours is the check for a feed that stopped: the publish job runs
// every 6 hours, GitHub drops scheduled runs when it is busy, and a bundle that
// is days old still answers 200, so the 7-day rule alone says nothing for a
// week. The live check passes it; a release gate does not, because a release
// may legitimately be built against a bundle issued yesterday.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LIMITS, PINNED_KEYS, parseManifest, verifyEnvelope } from "../lib/rules.mjs";

export const MAX_LIST_AGE_DAYS = 7;
const DAY = 86400e3;

/**
 * `read(path)` returns a file of the bundle as a string (manifest.json, then
 * each list's path).
 */
export async function listLive({ read, keys = PINNED_KEYS, now = Date.now(), publishingHours = 0 }) {
  if (!keys.length) {
    return { ok: false, reason: "PINNED_KEYS in lib/rules.mjs is empty, so no SShield list can be verified (docs/SHIELD.md 6.2)." };
  }
  let envelope;
  try {
    envelope = await read("manifest.json");
  } catch (e) {
    return { ok: false, reason: `SShield's manifest could not be read: ${e.message}.` };
  }
  const verified = await verifyEnvelope(envelope.trim(), keys, LIMITS.manifestBytes);
  if (!verified) {
    return { ok: false, reason: "SShield's manifest is not signed by a pinned key." };
  }
  const manifest = verified.payload;
  try {
    parseManifest(manifest, { now });
  } catch (e) {
    return { ok: false, reason: `SShield's manifest is refused: ${e.message}.` };
  }
  const age = (now - Date.parse(manifest.issued)) / DAY;
  if (age > MAX_LIST_AGE_DAYS) {
    return {
      ok: false,
      reason: `SShield's bundle ${manifest.serial} was issued ${Math.floor(age)} days ago; the check wants one from the last ${MAX_LIST_AGE_DAYS} days.`,
    };
  }
  if (publishingHours && (now - Date.parse(manifest.issued)) / 3600e3 > publishingHours) {
    const hours = Math.floor((now - Date.parse(manifest.issued)) / 3600e3);
    return {
      ok: false,
      reason: `SShield's bundle ${manifest.serial} was issued ${hours} hours ago; publishing runs every 6 hours and this check wants one from the last ${publishingHours}, so the publish job has stopped or GitHub is dropping its scheduled runs (SaqrCorp/SShield-Extended's docs/OPERATIONS.md).`,
    };
  }
  const dangerous = manifest.lists.filter(l => l.category == "dangerous" && l.rules > 0);
  if (!dangerous.length) {
    return { ok: false, reason: `SShield's bundle ${manifest.serial} has no dangerous list with entries.` };
  }
  for (const list of dangerous) {
    let text;
    try {
      text = await read(list.path);
    } catch (e) {
      return { ok: false, reason: `SShield's list ${list.id} could not be read: ${e.message}.` };
    }
    const hash = createHash("sha256").update(text).digest("hex");
    if (Buffer.byteLength(text) != list.bytes || hash != list.sha256) {
      return { ok: false, reason: `SShield's list ${list.id} does not match its manifest.` };
    }
    if (!text.split("\n").some(l => l.trim() && !/^[#!]/.test(l.trim()))) {
      return { ok: false, reason: `SShield's list ${list.id} has no entries.` };
    }
  }
  return {
    ok: true,
    note: `bundle ${manifest.serial} from ${manifest.issued}: ${dangerous.map(l => `${l.id} ${l.rules}`).join(", ")}`,
  };
}

export function reader(manifestFile, server) {
  if (manifestFile) {
    const dir = dirname(manifestFile);
    return async path => readFileSync(path == "manifest.json" ? manifestFile : join(dir, path), "utf8");
  }
  return async path => {
    const url = new URL(path, server).href;
    if (!url.startsWith("https://")) {
      throw new Error(`${url} is not https`);
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      throw new Error(`${url} answered ${response.status}`);
    }
    return response.text();
  };
}

async function main(argv) {
  const manifestFile = argv[0] == "--manifest" ? argv[1] : null;
  const at = argv.indexOf("--publishing-hours");
  const publishingHours = at < 0 ? 0 : Number(argv[at + 1]);
  if (at >= 0 && !(publishingHours > 0)) {
    throw new Error("--publishing-hours needs a number of hours");
  }
  const { server } = JSON.parse(readFileSync(new URL("../server.json", import.meta.url), "utf8"));
  const result = await listLive({ read: reader(manifestFile, server), publishingHours });
  if (!result.ok) {
    console.log(`::error title=SShield's list is not live::${result.reason}`);
    process.exit(1);
  }
  console.log(`SShield's dangerous list is live: ${result.note}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => {
    console.log(`::error title=Check failed::${e.message}`);
    process.exit(1);
  });
}
