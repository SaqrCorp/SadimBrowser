#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Writes Sadim's built-in theme folders from components/sadimaddons/palettes.json:
 * for each theme its picture in Add-ons and themes (preview.svg, 680 x 92, the
 * size Firefox's own previews have), its tile in Settings, Appearance
 * (swatch.svg, 120 x 80), its 32 px icon (icon.svg), and, for every theme but
 * the default one, its manifest and its name and description in English and
 * Arabic (_locales/). Each picture carries the light and the dark set and
 * follows the page's colour scheme, as the theme does.
 *
 *   node scripts/make-theme-art.mjs           write the folders
 *   node scripts/make-theme-art.mjs --check   exit 1 if a file differs
 *
 * tests/appearance runs the check, so a palette change and its pictures land
 * together. No packages: Node's own fs only.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COMPONENT = join(REPO, "components/sadimaddons");
const MPL_XML = `<!-- This Source Code Form is subject to the terms of the Mozilla Public
   - License, v. 2.0. If a copy of the MPL was not distributed with this
   - file, You can obtain one at http://mozilla.org/MPL/2.0/. -->`;

export function loadPalettes() {
  return JSON.parse(readFileSync(join(COMPONENT, "palettes.json"), "utf8"));
}

/**
 * The tones of Settings and the built-in pages for one set (light or dark) of a theme, as tokens.css names them
 * (--sadim-canvas, --sadim-card, --sadim-row, --sadim-row-hover, --sadim-row-active, --sadim-hairline):
 * on light the canvas is the deck and cards are raised; on dark the canvas is halfway from the frame to the page and
 * cards are the deck. A row inside a card, its hover, its press and the hairline step from the card toward the frame on
 * light (30%, 55%, 80%, 85%), keeping the theme's tint, and toward the text on dark (4%, 8%, 12%, 9%).
 * appearance.css writes these out per theme; tests/appearance checks them.
 */
export function pageTones(set, scheme) {
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, share) =>
    "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * share).toString(16).padStart(2, "0")).join("");
  const canvas = scheme === "light" ? set.deck : mix(set.frame, set.page, 0.5);
  const card = scheme === "light" ? set.raised : set.deck;
  const [toward, steps] = scheme === "light" ? [set.frame, [0.3, 0.55, 0.8, 0.85]] : [set.text, [0.04, 0.08, 0.12, 0.09]];
  const [row, hover, active, hairline] = steps.map(share => mix(card, toward, share));
  return { canvas, card, row, "row-hover": hover, "row-active": active, hairline };
}

function style(theme) {
  const rules = set =>
    [
      `.frame{fill:${set.frame}}`,
      `.deck{fill:${set.deck}}`,
      `.page{fill:${set.page}}`,
      `.text{fill:${set.text}}`,
      `.muted{fill:${set.textMuted}}`,
      `.accent{fill:${set.accent}}`,
      `.primary{fill:${set.primary}}`,
      `.line{fill:none;stroke:${set.lineStrong}}`,
    ].join("");
  return `<style>${rules(theme.light)}@media (prefers-color-scheme: dark){${rules(theme.dark)}}</style>`;
}

/** A browser window across the card: tabs on the frame, the toolbar and the chosen tab on the deck, then the page. */
function preview(theme) {
  return `${MPL_XML}
<svg xmlns="http://www.w3.org/2000/svg" width="680" height="92" viewBox="0 0 680 92">
  ${style(theme)}
  <rect class="frame" width="680" height="92"/>
  <path class="deck" d="M24 34V16a8 8 0 0 1 8-8h160a8 8 0 0 1 8 8v18z"/>
  <rect class="text" x="44" y="19" width="104" height="4" rx="2"/>
  <rect class="muted" x="224" y="19" width="104" height="4" rx="2"/>
  <rect class="deck" y="34" width="680" height="30"/>
  <circle class="muted" cx="36" cy="49" r="5"/>
  <rect class="frame" x="60" y="40" width="560" height="18" rx="9"/>
  <rect class="text" x="80" y="47" width="180" height="4" rx="2"/>
  <circle class="muted" cx="644" cy="49" r="5"/>
  <rect class="page" y="64" width="680" height="28"/>
  <rect class="text" x="60" y="76" width="220" height="4" rx="2"/>
  <rect class="accent" x="292" y="76" width="88" height="4" rx="2"/>
  <rect class="primary" x="560" y="71" width="60" height="14" rx="7"/>
</svg>
`;
}

/** The same window, small, for the theme tiles in Settings, Appearance. */
function swatch(theme) {
  return `${MPL_XML}
<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80">
  ${style(theme)}
  <rect class="frame" width="120" height="80"/>
  <path class="deck" d="M8 18V10a4 4 0 0 1 4-4h40a4 4 0 0 1 4 4v8z"/>
  <rect class="text" x="14" y="11" width="28" height="3" rx="1.5"/>
  <rect class="muted" x="64" y="11" width="28" height="3" rx="1.5"/>
  <rect class="deck" y="18" width="120" height="18"/>
  <rect class="frame" x="8" y="22" width="104" height="10" rx="5"/>
  <rect class="page" y="36" width="120" height="44"/>
  <rect class="text" x="12" y="46" width="64" height="4" rx="2"/>
  <rect class="muted" x="12" y="55" width="88" height="3" rx="1.5"/>
  <rect class="accent" x="12" y="63" width="36" height="3" rx="1.5"/>
  <rect class="primary" x="84" y="62" width="24" height="10" rx="5"/>
</svg>
`;
}

/** 32 px: the frame, the deck and the accent, for the theme's menus and its detail page. */
function icon(theme) {
  return `${MPL_XML}
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  ${style(theme)}
  <rect class="frame" x="1" y="1" width="30" height="30" rx="6"/>
  <path class="deck" d="M1 13h30v12a6 6 0 0 1-6 6H7a6 6 0 0 1-6-6z"/>
  <circle class="accent" cx="16" cy="21" r="5"/>
  <rect class="line" x="1.5" y="1.5" width="29" height="29" rx="5.5"/>
</svg>
`;
}

function manifest(theme, version) {
  return `${JSON.stringify(
    {
      manifest_version: 2,
      browser_specific_settings: { gecko: { id: theme.id } },
      name: "__MSG_themeName__",
      description: "__MSG_themeDescription__",
      author: "Sadim",
      version,
      default_locale: "en",
      icons: { 32: "icon.svg" },
      theme: { properties: { color_scheme: "system" } },
    },
    null,
    2
  )}\n`;
}

function messages(strings) {
  return `${JSON.stringify(
    {
      themeName: { message: strings.name },
      themeDescription: { message: strings.description },
    },
    null,
    2
  )}\n`;
}

/** Every file this script owns, as [path relative to the repository, contents]. */
export function themeFiles(palettes = loadPalettes()) {
  const files = [];
  for (const theme of palettes.themes) {
    const dir = `components/sadimaddons/themes/${theme.name}`;
    files.push([`${dir}/preview.svg`, preview(theme)]);
    files.push([`${dir}/swatch.svg`, swatch(theme)]);
    files.push([`${dir}/icon.svg`, icon(theme)]);
    if (theme.id == "default-theme@mozilla.org") {
      continue;
    }
    files.push([`${dir}/manifest.json`, manifest(theme, palettes.version)]);
    files.push([`${dir}/_locales/en/messages.json`, messages(theme.en)]);
    files.push([`${dir}/_locales/ar/messages.json`, messages(theme.ar)]);
  }
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) == fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [path, contents] of themeFiles()) {
    const file = join(REPO, path);
    const current = existsSync(file) ? readFileSync(file, "utf8") : null;
    if (current === contents) {
      continue;
    }
    if (check) {
      console.error(`stale: ${path}`);
      stale++;
      continue;
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, contents);
    console.log(`wrote ${path}`);
  }
  if (stale) {
    console.error("run node scripts/make-theme-art.mjs and commit the result");
    process.exit(1);
  }
}
