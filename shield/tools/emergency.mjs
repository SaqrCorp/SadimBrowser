#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Make an unsigned emergency rules payload (docs/SHIELD.md section 6.3).
// Node only; no packages.
//
//   node shield/tools/emergency.mjs <entries.json> <out.json> --serial <n> [--hours <n>] [--rollout <percent>]
//
// entries.json: [{"rule": "||bad.example^", "reason": {"en": "...", "ar": "..."}}].
// An empty list is valid: publishing it withdraws every emergency rule.
// The payload lives for --hours (default 72, at most 14 days); the next
// bundle should carry any rule that must stay.

import { readFileSync, writeFileSync } from "node:fs";
import { FORMAT, parseEmergency } from "../../components/sadimshield/SadimShieldRules.sys.mjs";

export function buildEmergency(entries, { serial, hours = 72, rollout, now = Date.now() }) {
  const payload = {
    format: FORMAT,
    serial,
    issued: new Date(now).toISOString(),
    expires: new Date(now + hours * 3600e3).toISOString(),
    rules: entries.map(e => e.rule.trim()).join("\n"),
    entries: entries.map(e => ({ rule: e.rule.trim(), reason: e.reason })),
  };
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

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
