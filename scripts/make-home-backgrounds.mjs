#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Writes the new tab's backgrounds from the owner's three drawings and the theme's palette.
 *
 *   node scripts/make-home-backgrounds.mjs           write the six files
 *   node scripts/make-home-backgrounds.mjs --check   exit 1 if a file differs
 *
 * The drawings are the owner's (brand/sadim/backgrounds, his own hand, 2026-12-20) and their geometry is not touched
 * here: every path, coordinate, radius and opacity is carried through byte for byte. Only the colours are rewritten,
 * once per scheme, from the tokens in theme/toolkit/themes/shared/sadim/tokens.css, so the ground follows the theme
 * like every other piece of Sadim's art instead of standing on a palette of its own.
 *
 * Why six files and not three with a media query: an SVG loaded as a CSS background image is its own document. It
 * cannot read the page's tokens, and the design's rule is that the artwork carries no @media of its own, so the
 * scheme is resolved by whoever draws it (SadimHome.mjs picks the file) and the palette is baked in here.
 *
 * The colours are the drawing's seven roles, read off the source files:
 *   ground: the three stops of the radial gradient, from the centre out
 *   fill:   the translucent windows laid over it
 *   glow:   the soft light behind them
 *   stroke: the hairlines that draw the windows and the links
 *   mark:   the small bright dots
 * Each role maps to a token, and the check below proves that nothing but a colour changed.
 */

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(REPO, "brand/sadim/backgrounds");
const OUT = join(REPO, "homepage/lib/backgrounds");
const TOKENS = join(REPO, "theme/toolkit/themes/shared/sadim/tokens.css");

/** The drawing's colours, as the files carry them, and the role each plays. */
const ROLES = {
  // ground, centre to edge, in the order the gradient stops read
  ground: ["#1E1832", "#241B3A", "#1D1730", "#141420", "#141520", "#15141D", "#0B0C10", "#0C0D12", "#0C0D11"],
  fill: ["#221A2F"],
  glow: ["#7C6BF0"],
  stroke: ["#B9A7F5"],
  mark: ["#EFE6FF"],
};

/**
 * The token each role becomes, per scheme. The ground runs card → canvas → frame as it goes from the centre out, which
 * is what makes a light theme's ground light and a dark theme's ground dark; the marks are the theme's text colour,
 * because on a dark ground they are the lightest thing and on a light one they have to be the darkest.
 */
const TOKEN = {
  ground: ["card", "canvas", "frame"],
  fill: "card",
  glow: "accent",
  stroke: "accent",
  mark: "text",
};

/** `--sadim-<name>: light-dark(#light, #dark);` from tokens.css, as { light, dark }. */
function palette() {
  const css = readFileSync(TOKENS, "utf8");
  const out = {};
  for (const name of ["card", "canvas", "frame", "accent", "text"]) {
    const found = css.match(new RegExp(`--sadim-${name}:\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)`));
    if (!found) {
      throw new Error(`tokens.css has no light-dark() pair for --sadim-${name}`);
    }
    out[name] = { light: found[1], dark: found[2] };
  }
  return out;
}

/** The replacement colour for one source colour, in one scheme. */
function replacement(colour, scheme, tokens) {
  const upper = colour.toUpperCase();
  for (const [role, colours] of Object.entries(ROLES)) {
    const at = colours.findIndex(c => c.toUpperCase() === upper);
    if (at === -1) {
      continue;
    }
    const token = TOKEN[role];
    const name = Array.isArray(token) ? token[Math.min(at, token.length - 1)] : token;
    return tokens[name][scheme];
  }
  throw new Error(`${colour} is not one of the drawing's colours; add it to ROLES rather than letting it through`);
}

/** One drawing, in one scheme: the source with only its colours rewritten. */
export function draw(svg, scheme, tokens) {
  return svg.replace(/#[0-9A-Fa-f]{6}/g, colour => replacement(colour, scheme, tokens));
}

/** The source with every colour masked: two files with the same mask are the same drawing. */
export function geometry(svg) {
  return svg.replace(/#[0-9A-Fa-f]{6}/g, "#000000");
}

function main() {
  const check = process.argv.includes("--check");
  const tokens = palette();
  const sources = readdirSync(SOURCE).filter(name => name.endsWith(".svg")).sort();
  let differs = 0;
  for (const name of sources) {
    const svg = readFileSync(join(SOURCE, name), "utf8");
    for (const scheme of ["light", "dark"]) {
      const out = draw(svg, scheme, tokens);
      // The drawing must be the same drawing: masking the colours of both sides must give one string.
      if (geometry(out) !== geometry(svg)) {
        throw new Error(`${name} (${scheme}): the drawing changed, not only its colours`);
      }
      const target = join(OUT, `${basename(name, ".svg")}-${scheme}.svg`);
      let current = null;
      try {
        current = readFileSync(target, "utf8");
      } catch {}
      if (current !== out) {
        differs++;
        if (!check) {
          writeFileSync(target, out);
        }
      }
    }
  }
  if (check && differs) {
    console.error(`${differs} background file(s) differ; run node scripts/make-home-backgrounds.mjs`);
    process.exit(1);
  }
  if (!check) {
    console.log(`${sources.length} drawings, ${sources.length * 2} files, palette from tokens.css`);
  }
}

main();
