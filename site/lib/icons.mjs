// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Saqr Icons for the website's drawings of the browser, read from the very
// files the browser ships (docs/ICON-LICENSES.md), so a picture on the site
// shows the icon Sadim shows. Each is inlined as markup (no request, and the
// CSP allows it: an inline <svg> is not a script or a style). Firefox's icons
// draw in `context-fill`, which only Firefox understands; here they take the
// text colour of wherever they sit.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../..");

const FILES = {
  back: "theme/browser/themes/shared/icons/back.svg",
  forward: "theme/browser/themes/shared/icons/forward.svg",
  reload: "theme/toolkit/themes/shared/icons/reload.svg",
  sidebar: "theme/browser/themes/shared/icons/sidebar-expanded.svg",
  menu: "theme/browser/themes/shared/icons/menu.svg",
  puzzle: "theme/browser/themes/shared/sadim/icons/puzzle.svg",
  plus: "theme/toolkit/themes/shared/icons/plus.svg",
  close: "theme/toolkit/themes/shared/icons/close.svg",
  minus: "theme/toolkit/themes/shared/icons/minus.svg",
  square: "extensions/wasl/extension/icons/square.svg",
  lock: "theme/toolkit/themes/shared/icons/security.svg",
  tracking: "theme/browser/themes/shared/identity-block/tracking-protection.svg",
  shieldCheck: "theme/browser/themes/shared/sadim/privacy/shield-check.svg",
  search: "theme/toolkit/themes/shared/icons/search-glass.svg",
  globe: "theme/browser/themes/shared/sadim/icons/globe.svg",
  paperclip: "extensions/wasl/extension/icons/paperclip.svg",
  send: "extensions/wasl/extension/icons/arrow-up.svg",
  file: "extensions/wasl/extension/icons/file-text.svg",
  eye: "theme/toolkit/themes/shared/icons/eye.svg",
  download: "theme/browser/themes/shared/sadim/icons/download.svg",
  languages: "theme/browser/themes/shared/sadim/icons/languages.svg",
  // The theme switch: the home page's own copies (homepage/lib/icons/).
  sun: "homepage/lib/icons/sun.svg",
  moon: "homepage/lib/icons/moon.svg",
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

// One icon as markup; decorative, so screen readers skip it.
export function icon(name, cls = "") {
  if (!cache.has(name)) cache.set(name, load(name));
  const attrs = ` class="i${cls ? ` ${cls}` : ""}" aria-hidden="true" focusable="false"`;
  return cache.get(name).replace("<svg", `<svg${attrs}`);
}

export const ICON_NAMES = Object.keys(FILES);
