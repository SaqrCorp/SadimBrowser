#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Make an unsigned emergency rules payload (docs/SHIELD.md section 6.3).
// Node only; no packages.
//
//   node tools/emergency.mjs <entries.json> <out.json> --serial <n> [--hours <n>] [--rollout <percent>]
//
// entries.json: [{"rule": "||bad.example^", "reason": {"en": "...", "ar": "..."}}].
// An entry may name a dangerous site instead of a rule: {"dangerous":
// "login-bank.example"} for a whole host, or {"dangerous":
// "https://host.example/path"} for one link, which is hashed as the
// dangerous lists hash links. Those get the dangerous-site warning page
// (docs/SHIELD.md 12.3).
// An empty list is valid: publishing it withdraws every emergency rule.
// The payload lives for --hours (default 72, at most 14 days); the next
// bundle should carry any rule that must stay.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { FORMAT, parseEmergency } from "../lib/rules.mjs";
import { cleanHost, linkHash, linkKey, normalLink } from "./dangerous.mjs";

/** A dangerous entry as a list line: a host, or a link's "=" hash. */
export function dangerousLine(entry) {
  const text = entry.trim();
  if (text.includes("://")) {
    const link = normalLink(text);
    const key = link && linkKey(link.href);
    if (!key) {
      throw new Error(`not an http or https link: ${text}`);
    }
    return linkHash(key);
  }
  const host = cleanHost(text);
  if (!host || !host.includes(".")) {
    throw new Error(`not a host: ${text}`);
  }
  return host;
}

/**
 * The emergency file as a folder the engine's canary check can read: its rules
 * as a list, its dangerous entries as a dangerous list, and a canary on the
 * first host among them (docs/SHIELD.md section 6.3).
 *
 * This is the 30-minute path, the one that must not fail quietly: an urgent
 * site is worth nothing if it reaches clients as a file the engine does not
 * stop. The check runs before the file is signed, in the same job.
 */
export function emergencyCheck(payload) {
  const files = new Map();
  const lists = [];
  const add = (id, category, text) => {
    if (!text || !text.trim()) {
      return;
    }
    const hash = createHash("sha256").update(text).digest("hex");
    files.set(hash, text);
    lists.push({ id, category, trusted: false, path: `files/${hash}.txt` });
  };
  add("emergency", "ads", payload.rules);
  add("emergency-dangerous", "dangerous", payload.dangerous);
  const host = firstDangerousHost(payload.dangerous);
  return {
    manifest: { lists },
    files,
    canaries: {
      block: host ? [{ list: "emergency-dangerous", url: `https://${host}/`, source: "https://example.com/", type: "document" }] : [],
      allow: [{ url: "https://example.com/", source: "https://example.com/", type: "document" }],
    },
  };
}

/** The first host among an emergency file's dangerous entries. */
export function firstDangerousHost(dangerous) {
  for (const line of String(dangerous ?? "").split("\n")) {
    const host = line.trim();
    if (!host || host.startsWith("=") || host.startsWith("#")) {
      continue;
    }
    if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(host)) {
      return host;
    }
  }
  return null;
}

/** Write emergencyCheck's folder where the canary example reads it. */
export function writeEmergencyCheck(dir, payload) {
  const { manifest, files, canaries } = emergencyCheck(payload);
  mkdirSync(join(dir, "files"), { recursive: true });
  for (const list of manifest.lists) {
    writeFileSync(join(dir, list.path), files.get(list.path.slice("files/".length, -".txt".length)));
  }
  writeFileSync(join(dir, "manifest.payload.json"), `${JSON.stringify(manifest, null, 1)}\n`);
  writeFileSync(join(dir, "canaries.json"), `${JSON.stringify(canaries, null, 1)}\n`);
  return { lists: manifest.lists.length, canaries: canaries.block.length };
}

export function buildEmergency(entries, { serial, hours = 72, rollout, now = Date.now() }) {
  entries.forEach((e, i) => {
    if (typeof e?.rule != "string" && typeof e?.dangerous != "string") {
      throw new Error(`entry ${i + 1} needs a "rule" or a "dangerous" string`);
    }
  });
  const payload = {
    format: FORMAT,
    serial,
    issued: new Date(now).toISOString(),
    expires: new Date(now + hours * 3600e3).toISOString(),
    rules: entries
      .filter(e => e.rule !== undefined)
      .map(e => e.rule.trim())
      .join("\n"),
    entries: entries.map(e =>
      e.rule !== undefined
        ? { rule: e.rule.trim(), reason: e.reason }
        : { dangerous: dangerousLine(e.dangerous), reason: e.reason }
    ),
  };
  const dangerous = payload.entries.filter(e => e.dangerous !== undefined).map(e => e.dangerous);
  if (dangerous.length) {
    payload.dangerous = dangerous.join("\n");
  }
  if (rollout !== undefined) {
    payload.rollout = rollout;
  }
  return parseEmergency(payload, { now });
}

function main([entriesFile, out, ...rest]) {
  const opts = {};
  let verify = null;
  for (let i = 0; i < rest.length; i += 2) {
    if (rest[i] == "--verify") {
      verify = rest[++i];
    } else {
      opts[rest[i].replace(/^--/, "")] = Number(rest[i + 1]);
    }
  }
  if (!entriesFile || !out || !Number.isSafeInteger(opts.serial)) {
    throw new Error("emergency.mjs <entries.json> <out.json> --serial <n> [--hours <n>] [--rollout <percent>]");
  }
  const payload = buildEmergency(JSON.parse(readFileSync(entriesFile, "utf8")), opts);
  writeFileSync(out, `${JSON.stringify(payload, null, 1)}\n`);
  console.log(`emergency ${payload.serial}: ${payload.entries.length} rules, expires ${payload.expires}`);
  if (verify) {
    const written = writeEmergencyCheck(verify, payload);
    console.log(`wrote ${written.lists} lists and ${written.canaries} canaries to ${verify} for the engine check`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
