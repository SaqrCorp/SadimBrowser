#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The release gate for dangerous-site protection (docs/SECURITY.md H1): no
// release ships without it. Node 24 only; no
// packages. release.yml's first job runs it before anything is built:
//
//   SAFEBROWSING_KEY=... node scripts/check-protection.mjs [--manifest <file>]
//
// It passes when either is true:
//
//   1. Google Safe Browsing is built in: the SADIM_SAFEBROWSING_KEY secret is
//      set (as SAFEBROWSING_KEY) and mozconfigs/common passes the key file
//      to configure. Optional, on top of SShield, once Google's terms allow
//      commercial use.
//   2. SShield's own list is live: settings/prefs.js turns SShield and its
//      dangerous-site warning on, and the bundle on SShield's server is
//      signed by a key in PINNED_KEYS, issued within the last 7 days, not
//      expired, and has a dangerous list with entries whose file matches its
//      hash (docs/SHIELD.md section 12).
//
// --manifest reads the signed manifest from a file instead of the server (the
// list files are then read beside it). Prints GitHub ::error lines for every
// reason it fails and exits 1.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  LIMITS,
  PINNED_KEYS,
  parseManifest,
  verifyEnvelope,
} from "../components/sadimshield/SadimShieldRules.sys.mjs";

export const MAX_LIST_AGE_DAYS = 7;
const DAY = 86400e3;

/** settings/prefs.js's value for a preference, or undefined. */
export function prefValue(prefsText, name) {
  const escaped = name.replace(/\./g, "\\.");
  const m = new RegExp(`^pref\\("${escaped}",\\s*(.+?)\\);`, "m").exec(prefsText);
  return m ? JSON.parse(m[1]) : undefined;
}

/** Is Google Safe Browsing built into this release? */
export function safeBrowsingBuiltIn({ key, mozconfig }) {
  if (!key) {
    return { ok: false, reason: "The SADIM_SAFEBROWSING_KEY repository secret is not set." };
  }
  if (!mozconfig.includes("--with-google-safebrowsing-api-keyfile")) {
    return {
      ok: false,
      reason:
        "SADIM_SAFEBROWSING_KEY is set, but mozconfigs/common does not pass --with-google-safebrowsing-api-keyfile, so the key never reaches the build.",
    };
  }
  return { ok: true };
}

/**
 * Is SShield's dangerous list live? `read(path)` returns a file of the
 * bundle as a string (manifest.json, then each list's path).
 */
export async function sshieldListLive({ prefsText, read, keys = PINNED_KEYS, now = Date.now() }) {
  for (const [name, want] of [
    ["sadim.shield.enabled", true],
    ["sadim.shield.dangerous", true],
  ]) {
    if (prefValue(prefsText, name) !== want) {
      return { ok: false, reason: `settings/prefs.js does not set ${name} to ${want}.` };
    }
  }
  if (!keys.length) {
    return {
      ok: false,
      reason:
        "PINNED_KEYS in components/sadimshield/SadimShieldRules.sys.mjs is empty, so no SShield list can be verified (docs/SHIELD.md 6.2).",
    };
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
      reason: `SShield's bundle ${manifest.serial} was issued ${Math.floor(age)} days ago; the gate wants one from the last ${MAX_LIST_AGE_DAYS} days.`,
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
  // A bundle that is missing a list says so in its manifest. It still passes
  // the gate - the rest of the dangerous category is live - but it is reported
  // as degraded, never as a clean pass, so a gap cannot hide behind a green
  // run (2026-12-23).
  const omitted = Array.isArray(manifest.omitted) ? manifest.omitted : [];
  return {
    ok: true,
    note: `SShield bundle ${manifest.serial} from ${manifest.issued}: ${dangerous
      .map(l => `${l.id} ${l.rules}`)
      .join(", ")}${omitted.length ? ` (degraded: ${omitted.map(o => `${o.id} ${o.kept ? "stale" : "missing"}`).join(", ")})` : ""}`,
    omitted,
  };
}

/** Both checks; passes when either does. */
export async function checkProtection({ key, mozconfig, prefsText, read, keys, now }) {
  const google = safeBrowsingBuiltIn({ key, mozconfig });
  const sshield = await sshieldListLive({ prefsText, read, keys, now });
  return { ok: google.ok || sshield.ok, google, sshield };
}

function reader(manifestFile, server) {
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
  const prefsText = readFileSync("settings/prefs.js", "utf8");
  const server = prefValue(prefsText, "sadim.shield.server") ?? "";
  const result = await checkProtection({
    key: process.env.SAFEBROWSING_KEY ?? "",
    mozconfig: readFileSync("mozconfigs/common", "utf8"),
    prefsText,
    read: reader(manifestFile, server),
  });
  if (result.google.ok) {
    console.log("Google Safe Browsing is built in.");
  }
  if (result.sshield.ok) {
    console.log(`SShield's dangerous list is live. ${result.sshield.note}`);
    for (const o of result.sshield.omitted ?? []) {
      console.log(
        `::warning title=Degraded bundle::SShield's bundle is missing ${o.id} (${o.reason}). The rest of the dangerous list is live; the bundle says so in its manifest.`
      );
    }
  }
  if (!result.ok) {
    console.log(
      `::error title=No dangerous-site protection::This release would ship without warnings on phishing sites, so nothing was built, signed or published. Either: ${result.sshield.reason} Or: ${result.google.reason} Fix one as docs/RELEASING-UPDATES.md section 4 describes and run the release again.`
    );
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch(e => {
    console.log(`::error title=Protection check failed::${e.message}`);
    process.exit(1);
  });
}
