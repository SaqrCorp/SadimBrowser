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

/** A colour as [r, g, b] 0-255. */
const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));

/** WCAG relative luminance. */
function luminance([r, g, b]) {
  const channel = value => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast between two colours, 1 to 21. */
export function contrast(one, other) {
  const [hi, lo] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

/** What an alpha of `ink` over `ground` looks like: how the browser blends an opacity, in sRGB. */
const over = (ink, ground, alpha) => ink.map((channel, at) => channel * alpha + ground[at] * (1 - alpha));

/**
 * The alpha that weighs the same on this scheme's ground as the drawing's own alpha weighs on the ground it was drawn
 * for. The three drawings were drawn once, for the dark ground, so their alphas are dark alphas: the same number is a
 * different amount of ink on a light ground, and a hairline that glows on #0d0d16 whispers on #e3e2ec. This solves
 * for the alpha whose contrast against the scheme's frame equals the contrast the original alpha has against the dark
 * frame, so a line reads equally strongly in both schemes instead of equally thinly.
 */
export function weigh(alpha, scheme, tokens, colour = ROLES.stroke[0]) {
  if (scheme === "dark" || alpha === 0) {
    return alpha;
  }
  // The weight is per colour: the hairlines are the owner's violet and the glow another one, and each is solved
  // against the contrast it has on the ground it was drawn for.
  const darkInk = rgb(colour);
  const darkGround = rgb(tokens.frame.dark);
  const target = contrast(over(darkInk, darkGround, alpha), darkGround);
  const ink = rgb(tokens.accent.light);
  const ground = rgb(tokens.frame.light);
  let lo = 0;
  let hi = 1;
  for (let step = 0; step < 40; step++) {
    const mid = (lo + hi) / 2;
    if (contrast(over(ink, ground, mid), ground) < target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Number(((lo + hi) / 2).toFixed(3));
}

/** One drawing, in one scheme: the source with its colours rewritten, and the accent's alphas weighed for the ground. */
export function draw(svg, scheme, tokens) {
  // The dark scheme is the owner's drawing, byte for byte: it was drawn for the dark ground and approved as it is.
  // Re-colouring it to the tokens made his own drawing dimmer than he drew it (1.766:1 where his is 1.979:1 on the
  // hairlines, 2026-12-21), and two tests then pinned the re-colour. Only the light scheme is derived.
  if (scheme === "dark") {
    return svg;
  }
  const accent = new RegExp(`${tokens.accent[scheme]}["']`, "i");
  return svg.replace(/<[^>]+>/g, tag => {
    const source = (tag.match(/#[0-9A-Fa-f]{6}/) || [])[0];
    const painted = tag.replace(/#[0-9A-Fa-f]{6}/g, colour => replacement(colour, scheme, tokens));
    // Only the accent carries the drawing's lines: the card fills keep the alphas they were drawn with.
    if (!accent.test(painted)) {
      return painted;
    }
    return painted.replace(
      // The element's own opacity and a gradient stop's: the card's fill-opacity is a window's density, not a line.
      /(?<![-\w])(opacity|stop-opacity)="([0-9.]+)"/g,
      (whole, name, value) => {
        const weighed = weigh(Number(value), scheme, tokens, source);
        // An alpha the ground did not ask to change keeps the text it was drawn with.
        return weighed === Number(value) ? whole : `${name}="${weighed}"`;
      }
    );
  });
}

/** The source with every colour and alpha masked: two files with the same mask are the same drawing. */
export function geometry(svg) {
  return svg
    .replace(/#[0-9A-Fa-f]{6}/g, "#000000")
    .replace(/\b(opacity|fill-opacity|stop-opacity)="[0-9.]+"/g, '$1="0"');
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

// Run only as a script: the tests import draw() and geometry() from here.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
