#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Make /shield/updates.json, the feed the website's update log reads for its
// "SShield updates" section (docs/SHIELD.md section 8). Node only.
//
//   node tools/feed.mjs <out.json> <payload.json>...
//
// Each argument is a published manifest or emergency payload. The feed lists
// them newest first, at most 100, each with its notes in English and Arabic.
// The feed is public and unsigned: the log shows it, Sadim never reads it.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { emergencyNotes, updateNotes } from "../lib/rules.mjs";

export const FEED_MAX = 100;

export function feedEntry(payload) {
  if (Array.isArray(payload.lists)) {
    return {
      kind: "bundle",
      serial: payload.serial,
      issued: payload.issued,
      lists: payload.lists.map(l => ({ id: l.id, title: l.title, rules: l.rules })),
      notes: { en: updateNotes(payload, "en"), ar: updateNotes(payload, "ar") },
    };
  }
  return {
    kind: "emergency",
    serial: payload.serial,
    issued: payload.issued,
    expires: payload.expires,
    notes: { en: emergencyNotes(payload, "en"), ar: emergencyNotes(payload, "ar") },
  };
}

export function buildFeed(payloads, now = Date.now()) {
  const updates = payloads
    .map(feedEntry)
    .sort((a, b) => Date.parse(b.issued) - Date.parse(a.issued) || b.serial - a.serial)
    .slice(0, FEED_MAX);
  return { format: 1, generated: new Date(now).toISOString(), updates };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out, ...files] = process.argv.slice(2);
  if (!out || !files.length) {
    console.error("error: feed.mjs <out.json> <payload.json>...");
    process.exit(1);
  }
  const feed = buildFeed(files.map(f => JSON.parse(readFileSync(f, "utf8"))));
  writeFileSync(out, `${JSON.stringify(feed, null, 1)}\n`);
  console.log(`${feed.updates.length} updates`);
}
