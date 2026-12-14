// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Draws the website's link preview cards and icons into site/assets/social/,
// which site/build.mjs copies into site/dist/ (hashed, except /favicon.ico
// and /apple-touch-icon.png, which browsers ask for by name). Run by hand
// when the mark, the faces or the words on a card change, and commit the
// output:
//
//   node site/scripts/social.mjs [--github <file.png>]
//
// It renders in Chromium (playwright-core, the package shield/crawler locks:
// `npm ci` and `npx playwright-core install chromium` there first, or point
// PLAYWRIGHT_CORE at another copy's folder). The site builder itself needs
// no package, so the deploy never needs a browser.
//
// What it writes:
//   card-ar.png, card-en.png  1200 x 630, og:image and twitter:image, one per
//                             language. Words from site/lib/copy.mjs.
//   card-both.png             1200 x 630, both languages, for the addresses
//                             that pick a language in the browser (/, ...)
//   icon-32.png, icon-48.png, icon-192.png, icon-512.png
//                             the gradient mark on a clear square (the app
//                             icon, branding/sadim/default*.png)
//   icon-maskable-512.png     the mark inside the maskable safe circle, on white
//   apple-touch-icon.png      180 x 180, the mark on white, opaque
//   favicon.ico               16, 32 and 48 pixel PNGs in one ICO
// With --github, also a 1280 x 640 picture for the repository's social
// preview (GitHub, Settings, General), which is uploaded by hand, never
// committed.
//
// Cards follow docs/DESIGN.md: Sadim's dark violet surface, the mark lifted
// for a dark ground (brand/sadim/sadim-mark-dark.svg), Sora and IBM Plex Sans
// Arabic, no gradient but the mark's, no Saqr Tech colour. Everything sits at
// least 80 pixels from the sides and 64 from the top and bottom, inside the
// 1080 x 566 area every platform shows uncropped.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COPY } from "../lib/copy.mjs";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = dirname(SITE);
const OUT = join(SITE, "assets/social");
const FONTS = join(REPO, "theme/toolkit/themes/shared/sadim/fonts");

// The dark page and tint of site/assets/site.css.
const INK = "#ececee";
const MUTED = "#a8adb6";
const STEEL = "#899caf";
const LILAC = "#a795c1";
const SURFACE = "#221b2f";

async function playwright() {
  if (process.env.PLAYWRIGHT_CORE) return import(pathToFileURL(join(process.env.PLAYWRIGHT_CORE, "index.mjs")).href);
  try {
    return await import("playwright-core");
  } catch {
    const require = createRequire(join(REPO, "shield/crawler/package.json"));
    return import(pathToFileURL(require.resolve("playwright-core")).href);
  }
}

const dataUrl = (file, type) => `data:${type};base64,${readFileSync(file).toString("base64")}`;
const svgUrl = (name) => dataUrl(join(REPO, "brand/sadim", name), "image/svg+xml");

// The site's faces, with the Arabic face enlarged as tokens.css does.
const FACES = `
@font-face { font-family: "Sora"; font-weight: 400; src: url("${dataUrl(join(FONTS, "sora-latin-400-normal.woff2"), "font/woff2")}"); }
@font-face { font-family: "Sora"; font-weight: 600; src: url("${dataUrl(join(FONTS, "sora-latin-600-normal.woff2"), "font/woff2")}"); }
@font-face { font-family: "Plex Arabic"; font-weight: 400; src: url("${dataUrl(join(FONTS, "ibm-plex-sans-arabic-arabic-400-normal.woff2"), "font/woff2")}");
  unicode-range: U+0600-06FF, U+FB50-FDFF, U+FE70-FEFC; size-adjust: 130%; ascent-override: 75%; descent-override: 22%; line-gap-override: 0%; }
@font-face { font-family: "Plex Arabic"; font-weight: 600; src: url("${dataUrl(join(FONTS, "ibm-plex-sans-arabic-arabic-600-normal.woff2"), "font/woff2")}");
  unicode-range: U+0600-06FF, U+FB50-FDFF, U+FE70-FEFC; size-adjust: 130%; ascent-override: 75%; descent-override: 22%; line-gap-override: 0%; }
`;

// The card's words, all from copy.mjs: the name, the hero's line ("Pages
// load. Ads don't."), the title's words after the name ("a browser that
// blocks ads and trackers") and the byline. shareAlt and shareAltBoth say
// the same for screen readers.
export function cardWords(lang) {
  const t = COPY[lang];
  const sub = t.titleRelease.slice(t.titleRelease.indexOf(": ") + 2);
  return {
    name: t.name,
    line: t.heroLine,
    sub: `${sub.charAt(0).toUpperCase()}${sub.slice(1)}.`,
    by: t.shareBy,
  };
}

function cardHtml(lang, { width = 1200, height = 630, name } = {}) {
  const w = cardWords(lang);
  const rtl = lang === "ar";
  return `<!doctype html>
<html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<style>
${FACES}
* { box-sizing: border-box; margin: 0; }
html, body { width: ${width}px; height: ${height}px; }
body {
  background: ${SURFACE};
  color: ${INK};
  font-family: "Sora", "Plex Arabic", sans-serif;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 72px;
  padding: 72px 96px;
}
.text { display: flex; flex-direction: column; gap: 28px; }
.name { font-size: 48px; font-weight: 600; color: ${LILAC}; line-height: 1.2; }
.line { font-size: ${rtl ? 56 : 66}px; font-weight: 600; line-height: ${rtl ? 1.65 : 1.14}; text-wrap: balance; letter-spacing: ${rtl ? 0 : "-0.01em"}; }
.sub { font-size: ${rtl ? 26 : 30}px; font-weight: 400; color: ${MUTED}; line-height: ${rtl ? 1.7 : 1.4}; text-wrap: balance; }
.by { font-size: 26px; font-weight: 400; color: ${STEEL}; margin-top: 12px; }
.mark { height: ${Math.round(height * 0.6)}px; width: auto; display: block; }
</style>
</head>
<body>
<div class="text">
<p class="name">${name ?? w.name}</p>
<p class="line">${w.line}</p>
<p class="sub">${w.sub}</p>
<p class="by">${w.by}</p>
</div>
<img class="mark" src="${svgUrl("sadim-mark-dark.svg")}" alt="">
</body>
</html>`;
}

// Both languages, centred so neither reads as the other's translation: the
// two names are the headline, then each language's line and the byline.
function bothHtml() {
  const [ar, en] = [cardWords("ar"), cardWords("en")];
  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<style>
${FACES}
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; }
body {
  background: ${SURFACE};
  color: ${INK};
  font-family: "Sora", "Plex Arabic", sans-serif;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 64px 96px;
}
.mark { height: 168px; width: auto; display: block; margin-bottom: 28px; }
.name { font-size: 76px; font-weight: 600; line-height: 1.25; margin-bottom: 20px; }
.line { font-size: 34px; color: ${MUTED}; line-height: 1.5; }
.line[lang="ar"] { font-size: 30px; line-height: 1.7; }
.by { font-size: 24px; color: ${STEEL}; margin-top: 24px; }
</style>
</head>
<body>
<img class="mark" src="${svgUrl("sadim-mark-dark.svg")}" alt="">
<p class="name">${en.name} · <span lang="ar">${ar.name}</span></p>
<p class="line">${en.line}</p>
<p class="line" lang="ar" dir="rtl">${ar.line}</p>
<p class="by">${en.by} · <span lang="ar">${ar.by}</span></p>
</body>
</html>`;
}

// The gradient mark centred on a square: `share` of the side is the mark's
// height; `ground` fills the square or leaves it clear.
function iconHtml(size, { share, ground = null }) {
  return `<!doctype html>
<html><head><style>
* { margin: 0; }
html, body { width: ${size}px; height: ${size}px; background: ${ground ?? "transparent"}; }
body { display: grid; place-items: center; }
img { height: ${(size * share).toFixed(2)}px; width: auto; display: block; }
</style></head>
<body><img src="${svgUrl("sadim-mark.svg")}" alt=""></body></html>`;
}

// An ICO whose images are PNGs (Windows Vista and every current browser).
function ico(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, bytes }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, at);
    header.writeUInt8(size >= 256 ? 0 : size, at + 1);
    header.writeUInt8(0, at + 2);
    header.writeUInt8(0, at + 3);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(bytes.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += bytes.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.bytes)]);
}

async function render(browser, html, width, height, { clear = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const bytes = await page.screenshot({ type: "png", omitBackground: clear });
  await page.close();
  return bytes;
}

async function main() {
  const args = process.argv.slice(2);
  const githubAt = args.indexOf("--github");
  const github = githubAt >= 0 ? resolve(args[githubAt + 1]) : null;
  const pw = await playwright();
  const chromium = pw.chromium ?? pw.default.chromium;
  const browser = await chromium.launch();
  mkdirSync(OUT, { recursive: true });
  const save = (name, bytes) => {
    writeFileSync(join(OUT, name), bytes);
    console.log(`${name} ${bytes.length} bytes`);
  };
  for (const lang of ["ar", "en"]) save(`card-${lang}.png`, await render(browser, cardHtml(lang), 1200, 630));
  save("card-both.png", await render(browser, bothHtml(), 1200, 630));
  const clear = (size) => render(browser, iconHtml(size, { share: 0.94 }), size, size, { clear: true });
  for (const size of [32, 48, 192, 512]) save(`icon-${size}.png`, await clear(size));
  // The maskable safe zone is a circle 80% of the side across; the mark's box
  // (0.63 as wide as tall) fits inside it at 60% of the side.
  save("icon-maskable-512.png", await render(browser, iconHtml(512, { share: 0.6, ground: "#ffffff" }), 512, 512));
  save("apple-touch-icon.png", await render(browser, iconHtml(180, { share: 0.7, ground: "#ffffff" }), 180, 180));
  const small = await Promise.all([16, 32, 48].map(async (size) => ({ size, bytes: await clear(size) })));
  save("favicon.ico", ico(small));
  if (github) {
    const bytes = await render(browser, cardHtml("en", { width: 1280, height: 640, name: `${COPY.en.name} · <span lang="ar">${COPY.ar.name}</span>` }), 1280, 640);
    writeFileSync(github, bytes);
    console.log(`${github} ${bytes.length} bytes`);
  }
  await browser.close();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
