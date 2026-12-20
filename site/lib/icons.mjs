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

// What a scene draws, not the box it was drawn in: the figures are inset in
// their viewBox by a margin of the panel's own colour, and one of them runs
// past it. A page that shows a scene wants the drawing, so the viewBox is the
// drawing's own bounds and the panel takes that ratio (owner, 2026-12-20).
function sceneBox(svg) {
  const xs = [];
  const ys = [];
  const add = (x, y, w = 0, h = 0) => {
    xs.push(x, x + w);
    ys.push(y, y + h);
  };
  for (const m of svg.matchAll(/<rect[^>]*\bx="(-?[\d.]+)"[^>]*\by="(-?[\d.]+)"[^>]*\bwidth="(-?[\d.]+)"[^>]*\bheight="(-?[\d.]+)"/g)) add(...m.slice(1).map(Number));
  for (const m of svg.matchAll(/<circle[^>]*\bcx="(-?[\d.]+)"[^>]*\bcy="(-?[\d.]+)"[^>]*\br="(-?[\d.]+)"/g)) {
    const [cx, cy, r] = m.slice(1).map(Number);
    add(cx - r, cy - r, 2 * r, 2 * r);
  }
  for (const m of svg.matchAll(/<line[^>]*\bx1="(-?[\d.]+)"[^>]*\by1="(-?[\d.]+)"[^>]*\bx2="(-?[\d.]+)"[^>]*\by2="(-?[\d.]+)"/g)) {
    const [x1, y1, x2, y2] = m.slice(1).map(Number);
    xs.push(x1, x2);
    ys.push(y1, y2);
  }
  const pad = 8;
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad));
  const y0 = Math.max(0, Math.floor(Math.min(...ys) - pad));
  const x1 = Math.ceil(Math.max(...xs) + pad);
  const y1 = Math.ceil(Math.max(...ys) + pad);
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

export function scene(name, dir) {
  const svg = readFileSync(join(REPO, SCENES, `${name}.svg`), "utf8").replace(/<!--[\s\S]*?-->\s*/g, "").trim();
  if (!svg.startsWith("<svg") || !svg.endsWith("</svg>") || /<(?:style|script|text|image|foreignObject|a)\b|href="(?!#)|url\((?!#)/.test(svg) || svg.split("<g data-world>").length !== 2) {
    throw new Error(`site scenes: ${name}.svg is not a plain scene`);
  }
  const box = sceneBox(svg);
  const framed = svg.replace(/viewBox="[^"]*"/, `viewBox="${box.x0} ${box.y0} ${box.w} ${box.h}"`);
  const marked = framed.replace("<svg", '<svg class="scene-art" aria-hidden="true" focusable="false"');
  if (dir !== "rtl") return marked;
  const mirror = box.x0 + box.w;
  return marked.replace("<g data-world>", `<g data-world transform="matrix(-1 0 0 1 ${mirror} 0)">`).replace(/<g data-keep="([\d.]+)"([^>]*)>/g, (tag, x, rest) => {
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
