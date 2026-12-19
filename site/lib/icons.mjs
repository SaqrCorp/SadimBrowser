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
  // The header: the language menu, the theme switch (the sun and moon are the
  // home page's own copies; the tick is the one Sadim draws beside a checked
  // menu row), Download and the phone's menu button.
  globe: `${SADIM}/globe.svg`,
  check: "theme/toolkit/themes/shared/icons/check.svg",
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

// The website's own drawings (docs/design/ILLUSTRATIONS.md section 10),
// inlined like the icons, hidden from screen readers. They carry no <style>
// (the site's policy has no inline styles): site.css colours their classes
// (.ill .s, .v, .t, .u, .f, .b) with the page's steel and violet, following
// the header's theme button as well as the system.
const DRAWINGS = "site/drawings";

// One drawing, with its own class for site.css to place it; a story plays
// its parts once as it comes into view (site.css, Motion).
export function art(name, cls, { story = false } = {}) {
  const source = readFileSync(join(REPO, DRAWINGS, `${name}.svg`), "utf8");
  const svg = source.slice(source.indexOf("<svg"), source.lastIndexOf("</svg>") + 6);
  if (!svg.startsWith("<svg") || /<style|<script|href=/.test(svg)) throw new Error(`site drawings: ${name}.svg is not a plain drawing`);
  return svg.replace("<svg", `<svg class="ill art ${cls}" aria-hidden="true" focusable="false"${story ? " data-story" : ""}`);
}

// The home page's scenes (site/scenes, docs/design/MOTION-GRAPHICS.md):
// fills in the site's colours (site.css, .scene-art), whose markup is the
// scene's last frame; site/scenes/<name>.js plays it (assets/motion.js).
// The words beside a scene carry its meaning, so screen readers skip it. A
// scene has no text, so one file serves both languages: right to left
// mirrors its world, and a part marked data-keep="x" (a check, the pointer)
// is mirrored back around x so it keeps its side.
const SCENES = "site/scenes";

export function scene(name, dir) {
  const svg = readFileSync(join(REPO, SCENES, `${name}.svg`), "utf8").replace(/<!--[\s\S]*?-->\s*/g, "").trim();
  if (!svg.startsWith("<svg") || !svg.endsWith("</svg>") || /<(?:style|script|text|image|foreignObject|a)\b|href="(?!#)|url\((?!#)/.test(svg) || svg.split("<g data-world>").length !== 2) {
    throw new Error(`site scenes: ${name}.svg is not a plain scene`);
  }
  const marked = svg.replace("<svg", '<svg class="scene-art" aria-hidden="true" focusable="false"');
  if (dir !== "rtl") return marked;
  const width = marked.match(/viewBox="0 0 ([\d.]+) [\d.]+"/)[1];
  return marked.replace("<g data-world>", `<g data-world transform="matrix(-1 0 0 1 ${width} 0)">`).replace(/<g data-keep="([\d.]+)"([^>]*)>/g, (tag, x, rest) => {
    if (rest.includes("transform=")) throw new Error(`site scenes: ${name}.svg moves a data-keep group`);
    return `<g data-keep="${x}" transform="matrix(-1 0 0 1 ${2 * Number(x)} 0)"${rest}>`;
  });
}

// One icon as markup; decorative, so screen readers skip it.
export function icon(name, cls = "") {
  if (!cache.has(name)) cache.set(name, load(name));
  const attrs = ` class="i${cls ? ` ${cls}` : ""}" aria-hidden="true" focusable="false"`;
  return cache.get(name).replace("<svg", `<svg${attrs}`);
}
