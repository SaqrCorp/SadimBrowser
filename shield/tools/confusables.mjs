#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Print the UTS39 table of lib/lookalike.mjs and crawler/src/domain.mjs from
// Unicode's confusables.txt (UTS #39, Unicode License v3, NOTICE). Node only;
// no packages; reads a local copy, never the network.
//
//   curl -fsSLO https://www.unicode.org/Public/18.0.0/security/confusables.txt
//   node tools/confusables.mjs confusables.txt
//
// The tables were made from version 18.0.0 (dated 2026-08-06); a newer
// version is read the same way from its own folder, and NOTICE names it.
//
// It keeps a pair when the target is one Latin small letter or digit and the
// source, as lib/lookalike.mjs reads it (NFKC, lower case, marks removed), is
// one character that is not ASCII and is either a letter of a script a domain
// name may use (SCRIPTS) or a decimal digit of any script in the Basic
// Multilingual Plane. A character's own pair wins over a pair it gets by
// normalisation, a letter target over a digit target. Paste the output into
// both files: test/lookalike.test.mjs checks that they agree.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const SCRIPTS = ["Latin", "Cyrillic", "Greek", "Armenian", "Georgian", "Cherokee", "Hebrew", "Arabic"];

const fold = ch => ch.normalize("NFKC").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const inScripts = ch => SCRIPTS.some(s => new RegExp(`^\\p{Script=${s}}$`, "u").test(ch));

/** {target: sources} from the text of confusables.txt. */
export function table(text) {
  const direct = new Map();
  const folded = new Map();
  for (const line of text.split("\n")) {
    const m = /^([0-9A-F]{4,6}) ;\t([0-9A-F ]+?) ;\tMA\b/.exec(line);
    if (!m) {
      continue;
    }
    const source = String.fromCodePoint(parseInt(m[1], 16));
    const target = String.fromCodePoint(...m[2].split(" ").map(h => parseInt(h, 16)));
    const key = fold(source);
    if (!/^[a-z0-9]$/.test(target) || [...key].length != 1 || key.charCodeAt(0) < 0x80) {
      continue;
    }
    if (!(/^\p{L}$/u.test(key) && inScripts(key)) && !(/^\p{Nd}$/u.test(key) && key.codePointAt(0) <= 0xffff)) {
      continue;
    }
    const into = key == source ? direct : folded;
    const had = into.get(key);
    if (had === undefined || (/\d/.test(had) && /[a-z]/.test(target))) {
      into.set(key, target);
    }
  }
  for (const [key, target] of folded) {
    if (!direct.has(key)) {
      direct.set(key, target);
    }
  }
  const out = {};
  for (const [key, target] of [...direct].sort((a, b) => a[0].codePointAt(0) - b[0].codePointAt(0))) {
    out[target] = (out[target] ?? "") + key;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

const escape = s => [...s].map(ch => `\\u${ch.codePointAt(0).toString(16).padStart(4, "0")}`).join("");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file] = process.argv.slice(2);
  if (!file) {
    console.error("usage: node tools/confusables.mjs <confusables.txt>");
    process.exit(1);
  }
  const text = readFileSync(file, "utf8");
  const version = /^# Version: (\S+)/m.exec(text)?.[1] ?? "?";
  const date = /^# Date: (\d{4}-\d{2}-\d{2})/m.exec(text)?.[1] ?? "?";
  console.log(`// UTS #39 confusables.txt ${version} (${date}), tools/confusables.mjs.`);
  console.log("const UTS39 = {");
  for (const [target, sources] of Object.entries(table(text))) {
    console.log(`  ${/^\d/.test(target) ? JSON.stringify(target) : target}: "${escape(sources)}",`);
  }
  console.log("};");
}
