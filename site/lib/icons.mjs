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
  close: "theme/toolkit/themes/shared/icons/close.svg",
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

// What each scene draws, measured rather than guessed: `getBBox()` of the root
// in Chromium 149 on 2026-12-20, padded by 8 px. The source viewBox is
// 0 0 1120 960 and the drawings do not all fit it - the shield one runs 62 px
// past the right edge and 70 px past the bottom, and the tabs pointer starts
// 116 px outside on the left - so framing a figure to its source viewBox cuts
// it (owner, 2026-12-20). A page shows the drawing, so the figure takes these
// bounds and the panel takes their ratio.
//
// The numbers are data, not a re-measure: the build cannot run a browser. The
// guard below fails the build if a redrawn scene puts a rect, circle or line
// outside its box, which is what a new drawing would do first.
const SCENE_BOX = {
  sshield: { x: 88, y: 142, w: 1102, h: 896 },
  tabs: { x: -124, y: 68, w: 1152, h: 843 },
  tor: { x: 4, y: 162, w: 1084, h: 646 },
};

function sceneBox(name, svg) {
  const box = SCENE_BOX[name];
  // Definitions are drawn nowhere on their own: a symbol's own coordinates say
  // nothing about where it lands, so they are not measured.
  const drawn = svg.replace(/<defs>[\s\S]*?<\/defs>/g, "");
  if (!box) throw new Error(`site scenes: ${name} has no measured box in icons.mjs`);
  const inside = (x, y) => x >= box.x - 0.5 && x <= box.x + box.w + 0.5 && y >= box.y - 0.5 && y <= box.y + box.h + 0.5;
  const check = (tag, x, y, w = 0, h = 0) => {
    for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
      if (!inside(px, py)) throw new Error(`site scenes: ${name} draws outside its measured box at ${px},${py} (${tag}); re-measure SCENE_BOX`);
    }
  };
  for (const m of drawn.matchAll(/<rect[^>]*\bx="(-?[\d.]+)"[^>]*\by="(-?[\d.]+)"[^>]*\bwidth="(-?[\d.]+)"[^>]*\bheight="(-?[\d.]+)"/g)) check("rect", ...m.slice(1).map(Number));
  for (const m of drawn.matchAll(/<circle[^>]*\bcx="(-?[\d.]+)"[^>]*\bcy="(-?[\d.]+)"[^>]*\br="(-?[\d.]+)"/g)) {
    const [cx, cy, r] = m.slice(1).map(Number);
    check("circle", cx - r, cy - r, 2 * r, 2 * r);
  }
  for (const m of drawn.matchAll(/<line[^>]*\bx1="(-?[\d.]+)"[^>]*\by1="(-?[\d.]+)"[^>]*\bx2="(-?[\d.]+)"[^>]*\by2="(-?[\d.]+)"/g)) {
    const [x1, y1, x2, y2] = m.slice(1).map(Number);
    check("line", Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  }
  return box;
}

export function scene(name, dir) {
  const svg = readFileSync(join(REPO, SCENES, `${name}.svg`), "utf8").replace(/<!--[\s\S]*?-->\s*/g, "").trim();
  if (!svg.startsWith("<svg") || !svg.endsWith("</svg>") || /<(?:style|script|text|image|foreignObject|a)\b|href="(?!#)|url\((?!#)/.test(svg) || svg.split("<g data-world>").length !== 2) {
    throw new Error(`site scenes: ${name}.svg is not a plain scene`);
  }
  const box = sceneBox(name, svg);
  const framed = svg.replace(/viewBox="[^"]*"/, `viewBox="${box.x} ${box.y} ${box.w} ${box.h}"`);
  const marked = framed.replace("<svg", '<svg class="scene-art" aria-hidden="true" focusable="false"');
  if (dir !== "rtl") return marked;
  const mirror = box.x + box.w;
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
