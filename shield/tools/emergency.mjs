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

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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
  for (let i = 0; i < rest.length; i += 2) {
    opts[rest[i].replace(/^--/, "")] = Number(rest[i + 1]);
  }
  if (!entriesFile || !out || !Number.isSafeInteger(opts.serial)) {
    throw new Error("emergency.mjs <entries.json> <out.json> --serial <n> [--hours <n>] [--rollout <percent>]");
  }
  const payload = buildEmergency(JSON.parse(readFileSync(entriesFile, "utf8")), opts);
  writeFileSync(out, `${JSON.stringify(payload, null, 1)}\n`);
  console.log(`emergency ${payload.serial}: ${payload.entries.length} rules, expires ${payload.expires}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
