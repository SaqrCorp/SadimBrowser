#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Copies the owner's three drawings into the new tab's package, and checks that they are still his.
 *
 *   node scripts/make-home-backgrounds.mjs           write the three files
 *   node scripts/make-home-backgrounds.mjs --check   exit 1 if a file differs
 *
 * The drawings are the owner's (brand/sadim/backgrounds, his own hand, 2026-12-20), and the page ships them as he
 * drew them: the build packages homepage/lib/, so the three files are copied there and nothing in them is touched.
 * Until 2026-12-21 this script also wrote a light and a dark copy of each drawing from tokens.css, and the light copy
 * kept none of his four colours: a white ground, the windows at 0.012 opacity, his drawing gone (dev2.5 row ف14).
 * The scheme is not read here at all now: one drawing, in his palette, in either window.
 */

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(REPO, "brand/sadim/backgrounds");
const OUT = join(REPO, "homepage/lib/backgrounds");

function main() {
  const check = process.argv.includes("--check");
  const sources = readdirSync(SOURCE).filter(name => name.endsWith(".svg")).sort();
  let differs = 0;
  for (const name of sources) {
    const drawing = readFileSync(join(SOURCE, name));
    let shipped = null;
    try {
      shipped = readFileSync(join(OUT, name));
    } catch {}
    if (shipped !== null && shipped.equals(drawing)) {
      continue;
    }
    differs++;
    if (!check) {
      writeFileSync(join(OUT, name), drawing);
    }
  }
  if (check && differs) {
    console.error(`${differs} background file(s) are not the owner's drawings; run node scripts/make-home-backgrounds.mjs`);
    process.exit(1);
  }
  if (!check) {
    console.log(`${sources.length} drawings copied from brand/sadim/backgrounds`);
  }
}

main();
