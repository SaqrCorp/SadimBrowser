// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Saqr Icons for the website, read from the very files the browser ships
// (docs/ICON-LICENSES.md), so the site draws the icon Sadim draws for the
// same thing. Each is inlined as markup (no request, and the CSP allows it:
// an inline <svg> is not a script or a style). Firefox's icons draw in
// `context-fill`, which only Firefox understands; here they take the text
// colour of wherever they sit.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../..");
const SADIM = "theme/browser/themes/shared/sadim/icons";

const FILES = {
  // The header: the language menu, the theme switch (the home page's own
  // copies), Download and the phone's menu button.
  globe: `${SADIM}/globe.svg`,
  check: "homepage/lib/icons/check.svg",
  sun: "homepage/lib/icons/sun.svg",
  moon: "homepage/lib/icons/moon.svg",
  download: `${SADIM}/download.svg`,
  menu: "theme/browser/themes/shared/icons/menu.svg",
  // The download page and links.
  keyRound: `${SADIM}/key-round.svg`,
  chevron: `${SADIM}/chevron-right.svg`,
  // A phone's way to the download page: send the link, or copy it.
  mail: `${SADIM}/mail.svg`,
  copy: `${SADIM}/copy.svg`,
  // The waitlist's features: the bookmarks sync starts with, and the VPN's
  // server.
  bookmark: `${SADIM}/bookmark.svg`,
  server: "vpn/icons/server.svg",
  // The home page's clips: pause and play.
  pause: `${SADIM}/pause.svg`,
  play: `${SADIM}/play.svg`,
};

const cache = new Map();

function load(name) {
  const file = FILES[name];
  if (!file) throw new Error(`site icons: no icon named ${name}`);
  const source = readFileSync(join(REPO, file), "utf8");
  const svg = source.slice(source.indexOf("<svg"), source.lastIndexOf("</svg>") + 6);
  if (!svg.startsWith("<svg") || !svg.includes('viewBox="0 0 24 24"')) throw new Error(`site icons: ${file} is not a 24 px Saqr icon`);
  return svg
    .replace(/\s(?:width|height)="\d+"/g, "")
    .replace(/\s(?:stroke|fill)-opacity="context-(?:fill|stroke)-opacity"/g, "")
    .replace(/="context-(?:fill|stroke)"/g, '="currentColor"');
}

// Sadim's own drawings (docs/design/ILLUSTRATIONS.md), the very files the
// browser's error pages show, inlined like the icons. Each file colours
// itself with an inner <style>, which the site's policy (style-src 'self')
// would block, so the style goes and site.css colours the same classes
// (.ill .s, .v, .t, .u, .f) with the page's steel and violet, following the
// header's theme button as well as the system.
const DRAWINGS = "theme/toolkit/themes/shared/sadim/illustrations";
// The website's own drawings (docs/design/ILLUSTRATIONS.md, Website): the
// same line and classes, drawn for the site's pages only, so they carry no
// <style> of their own.
const SITE_DRAWINGS = "site/drawings";

function inline(dir, name, cls) {
  const source = readFileSync(join(REPO, dir, `${name}.svg`), "utf8");
  const svg = source.slice(source.indexOf("<svg"), source.lastIndexOf("</svg>") + 6).replace(/<style>[\s\S]*?<\/style>/, "");
  if (!svg.startsWith("<svg") || /<style|<script|href=/.test(svg)) throw new Error(`site drawings: ${name}.svg is not a plain drawing`);
  // The size comes from site.css: only the root's width and height go, never a shape's.
  const open = svg.slice(0, svg.indexOf(">") + 1);
  const root = open.replace(/\s(?:width|height)="\d+"/g, "").replace("<svg", `<svg class="ill${cls ? ` ${cls}` : ""}" aria-hidden="true" focusable="false"`);
  return root + svg.slice(open.length);
}

export function drawing(name) {
  return inline(DRAWINGS, name, "");
}

// One of the website's drawings, with its own class for site.css to place it.
export function art(name, cls) {
  return inline(SITE_DRAWINGS, name, `art ${cls}`);
}

// One icon as markup; decorative, so screen readers skip it.
export function icon(name, cls = "") {
  if (!cache.has(name)) cache.set(name, load(name));
  const attrs = ` class="i${cls ? ` ${cls}` : ""}" aria-hidden="true" focusable="false"`;
  return cache.get(name).replace("<svg", `<svg${attrs}`);
}
