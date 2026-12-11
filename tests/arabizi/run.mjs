/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Scores the Arabizi converter against phrase lists: node tests/arabizi/run.mjs
// Each .tsv line is "<arabizi>\t<arabic>". A phrase counts when every word
// matches after hamza forms of alef (أ إ آ) are read as ا, as search engines
// do; the strict count keeps them apart. "--rules" turns the word table off.
import { readFileSync, mkdtempSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "../../international/browser/components/urlbar/sadim");
const rulesOnly = process.argv.includes("--rules");

// The modules import each other by moz-src: URLs; load copies with relative ones.
const tmp = mkdtempSync(join(tmpdir(), "arabizi-"));
copyFileSync(join(src, "ArabiziWords.sys.mjs"), join(tmp, "ArabiziWords.mjs"));
if (rulesOnly) {
  writeFileSync(join(tmp, "ArabiziWords.mjs"), "export const ARABIZI_WORDS = new Map();\n");
}
writeFileSync(
  join(tmp, "Arabizi.mjs"),
  readFileSync(join(src, "Arabizi.sys.mjs"), "utf8").replace(
    /moz-src:\/\/\/browser\/components\/urlbar\/sadim\/ArabiziWords\.sys\.mjs/,
    "./ArabiziWords.mjs"
  )
);
const { convertArabizi, looksLikeArabizi } = await import(join(tmp, "Arabizi.mjs"));

const loose = s => s.replace(/[أإآ]/g, "ا");
// The held-out scores measured on 2026-12-11 with the word table; a change
// that lowers either fails. Raise them when the converter improves.
const FLOOR = { "heldout.tsv": { phrases: 6, words: 37 } };
let failed = false;
for (const file of ["dev.tsv", "heldout.tsv"]) {
  const rows = readFileSync(join(here, file), "utf8").trim().split("\n").map(l => l.split("\t"));
  let strict = 0, phrases = 0, words = 0, wordTotal = 0, detected = 0;
  for (const [input, want] of rows) {
    const got = convertArabizi(input);
    if (got == want) strict++;
    if (loose(got) == loose(want)) phrases++;
    else console.log(`  ${file}: ${input} -> ${got} (want ${want})`);
    const g = loose(got).split(" "), w = loose(want).split(" ");
    wordTotal += w.length;
    words += w.filter((x, i) => g[i] == x).length;
    if (looksLikeArabizi(input)) detected++;
  }
  console.log(`${file}${rulesOnly ? " (rules only)" : ""}: ${phrases}/${rows.length} phrases, ${strict}/${rows.length} strict, ${words}/${wordTotal} words, offered for ${detected}/${rows.length}`);
  const floor = !rulesOnly && FLOOR[file];
  if (floor && (phrases < floor.phrases || words < floor.words)) {
    console.log(`${file}: below the floor of ${floor.phrases} phrases and ${floor.words} words`);
    failed = true;
  }
}

// Queries that must never get the row.
const english = ["mp3 player", "h264 codec", "web3", "3d printer", "covid19", "iphone 15", "github.com",
  "weather today", "best pizza", "a4 paper", "b2b", "f1 results", "ps5", "q3 2026 report", "the walking dead",
  "who is dua lipa", "taylor swift", "ana de armas", "la la land", "bas relief"];
const wrong = english.filter(looksLikeArabizi);
console.log(`English and other queries offered the row: ${wrong.length}/${english.length}${wrong.length ? " " + wrong.join(", ") : ""}`);
if (wrong.length) failed = true;
process.exit(failed ? 1 : 0);
