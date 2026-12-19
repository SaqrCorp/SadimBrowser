#!/usr/bin/env node
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Renders the redesign round: every screen of directions A and B in English and Arabic, light and dark, at the
// Today captures' size; then one contact sheet per screen (Today, A, B side by side) and how many pixels each
// direction changes against Today.
//
//   node docs/design/redesign-2026-12/tools/render.mjs --today <capture.py's --out> [--only frame-h,newtab]
//
// Needs playwright-core (the one shield/crawler/package.json locks) or PLAYWRIGHT_MODULE pointing at a
// Playwright entry file, with its Chromium installed, and the network for the live page in the frame (Wikipedia's
// article on nebulae, taken at the exact size of each direction's page). The page is drawn in the faces Sadim
// would draw it in on the same machine, so only the frame differs from Today: fontconfig's sans-serif and serif,
// and IBM Plex Sans Arabic first for Arabic (settings/prefs.js, font.name-list.sans-serif.ar), from the copy in
// theme/. Writes the renders, the page pictures and the full-size sheets to scratch/ (ignored by git), and the
// sheets git keeps to sheets/<screen>.webp: at most half size, each under 250 KB. A pixel counts as changed when any
// channel differs by more than 16 of 255.
//
// <capture.py's --out> may hold facts.json, {"en-light": {"time": "2:21", "count": "5"}, ...}: the clock and
// SShield's count each Today capture shows, so a mockup's row shows the same.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROUND = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = resolve(ROUND, "../../..");
const SCRATCH = join(ROUND, "scratch");
const SHEETS = join(ROUND, "sheets");
const WEB = "/" + ROUND.slice(REPO.length + 1).split("\\").join("/");
const W = 1366;
const H = 768;
const MAX_BYTES = 250 * 1000;

const SCREENS = {
  "frame-h": "1. The frame with a page open, tabs above the address bar",
  "frame-v": "1. The frame with a page open, tabs in the sidebar",
  newtab: "2. The new tab",
  wasl: "3. The Wasl panel beside a page",
  menus: "4. The main menu and the page's context menu",
  settings: "5. Settings home",
  firstrun: "6. First run",
};
const DIRS = { a: "A, Ink", b: "B, Rooms" };
const ROWS = [
  ["en", "light", "English, light"],
  ["en", "dark", "English, dark"],
  ["ar", "light", "Arabic, light"],
  ["ar", "dark", "Arabic, dark"],
];
const PAGES = {
  en: "https://en.wikipedia.org/wiki/Nebula",
  ar: "https://ar.wikipedia.org/wiki/%D8%B3%D8%AF%D9%8A%D9%85",
};
const QUIET = "#siteNotice, #centralNotice, .cn-fundraising { display: none !important; }";

function args() {
  const out = { only: Object.keys(SCREENS), sheets: true };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--today") out.today = resolve(argv[++i]);
    else if (argv[i] === "--only") out.only = argv[++i].split(",");
    else if (argv[i] === "--no-sheets") out.sheets = false;
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  if (!out.today) throw new Error("--today <dir> is required: the folder tools/capture.py wrote");
  return out;
}

// Chromium draws blank some icons Firefox draws: ICO files whose directory gives every entry as 256 px. Hand it the
// PNG inside instead: the one nearest 16 px, the entry Firefox shows in a tab at 1x (Wikipedia's has a white ground).
function icoToPng(url) {
  const match = /^data:image\/(?:x-icon|vnd\.microsoft\.icon);base64,(.+)$/.exec(url ?? "");
  if (!match) return url;
  const ico = Buffer.from(match[1], "base64");
  let best = null;
  for (let i = 0; i < ico.readUInt16LE(4) && 22 + 16 * i <= ico.length; i++) {
    const size = ico.readUInt32LE(14 + 16 * i);
    const offset = ico.readUInt32LE(18 + 16 * i);
    const png = ico.subarray(offset, offset + size);
    if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) continue;
    const width = png.readUInt32BE(16);
    const score = width >= 16 ? width - 16 : 1000 + 16 - width;
    if (!best || score < best.score) best = { png, score };
  }
  return best ? `data:image/png;base64,${best.png.toString("base64")}` : url;
}

// The Today captures and the facts the mockups read: tab titles and icons, the picture of the day.
async function copyToday(src) {
  const dst = join(SCRATCH, "today");
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src)) {
    if (/\.(png|json)$/.test(name)) copyFileSync(join(src, name), join(dst, name));
  }
  const facts = join(src, "facts.json");
  const out = existsSync(facts) ? JSON.parse(readFileSync(facts, "utf8")) : {};
  // Only a capture that took the new tab saves its picture; the mockups draw an empty ground without one.
  if (!existsSync(join(src, "picture.json"))) return out;
  const picture = JSON.parse(readFileSync(join(src, "picture.json"), "utf8"));
  const bytes = readFileSync(join(src, picture.file));
  const ext = bytes[0] === 0xff && bytes[1] === 0xd8 ? ".jpg" : bytes[0] === 0x89 ? ".png" : ".webp";
  copyFileSync(join(src, picture.file), join(dst, `picture${ext}`));
  picture.file = `picture${ext}`;
  writeFileSync(join(dst, "picture.json"), JSON.stringify(picture, null, 1));
  return out;
}

// The capture cannot read the icons some sites name as SVG, and some sites name another icon for a dark system.
// For each colour scheme, open the tab's page and take the icon it names, an SVG first as Firefox prefers it; an
// SVG's own colour scheme rules are settled for that scheme. Writes tabs-<lang>-<theme>.json for the mockups.
async function tabIcons(browser) {
  const dst = join(SCRATCH, "today");
  for (const lang of ["en", "ar"]) {
    const file = join(dst, `tabs-${lang}.json`);
    if (!existsSync(file)) continue;
    for (const theme of ["light", "dark"]) {
      const tabs = JSON.parse(readFileSync(file, "utf8"));
      const context = await browser.newContext({ colorScheme: theme });
      for (const tab of tabs) {
        tab.icon = icoToPng(tab.icon);
        if (tab.icon || !tab.url) continue;
        const page = await context.newPage();
        try {
          await page.goto(tab.url, { waitUntil: "load", timeout: 30000 });
          const href = await page.evaluate(() => {
            const links = [...document.querySelectorAll('link[rel~="icon"]')];
            const svg = links.find(link => link.type === "image/svg+xml" || /\.svg(\?|$)/.test(link.href));
            return (svg ?? links[0])?.href ?? new URL("/favicon.ico", location.href).href;
          });
          const res = await context.request.get(href, { timeout: 10000 });
          const type = (res.headers()["content-type"] || "").split(";")[0];
          if (res.ok() && type.startsWith("image/")) {
            let body = await res.body();
            if (type === "image/svg+xml") {
              body = Buffer.from(
                body
                  .toString("utf8")
                  .replace(/@media\s*\(prefers-color-scheme:\s*dark\)/g, theme === "dark" ? "@media all" : "@media not all")
                  .replace(/@media\s*\(prefers-color-scheme:\s*light\)/g, theme === "dark" ? "@media not all" : "@media all")
              );
            }
            tab.icon = icoToPng(`data:${type};base64,${body.toString("base64")}`);
          }
        } catch {
          // The mockup draws Nour's mark for Nour and a globe for any other tab without an icon.
        }
        await page.close();
      }
      await context.close();
      writeFileSync(join(dst, `tabs-${lang}-${theme}.json`), JSON.stringify(tabs, null, 1));
    }
  }
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

function serve() {
  const server = createServer((req, res) => {
    const file = normalize(join(REPO, decodeURIComponent(new URL(req.url, "http://localhost").pathname)));
    if (!file.startsWith(REPO + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  return new Promise(done => server.listen(0, "127.0.0.1", () => done(server)));
}

async function playwright() {
  if (process.env.PLAYWRIGHT_MODULE) return import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  try {
    return await import("playwright-core");
  } catch {
    const require = createRequire(join(REPO, "shield/crawler/package.json"));
    return import(pathToFileURL(require.resolve("playwright-core")).href);
  }
}

// Sadim's faces for web pages, as Firefox picks them on this machine: Chromium reads generic families from its own
// settings, so name them, and give it IBM Plex Sans Arabic through a fontconfig file that adds the copy in theme/.
function fontconfig() {
  const dir = join(SCRATCH, "fonts");
  mkdirSync(dir, { recursive: true });
  const src = join(REPO, "theme/toolkit/themes/shared/sadim/fonts");
  for (const name of readdirSync(src)) if (/^IBMPlexSansArabic-.*\.ttf$/.test(name)) copyFileSync(join(src, name), join(dir, name));
  const file = join(SCRATCH, "fonts.conf");
  writeFileSync(
    file,
    `<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">\n<fontconfig>\n` +
      `  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>\n  <dir>${dir.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</dir>\n</fontconfig>\n`
  );
  return file;
}

function family(pattern, fallback) {
  try {
    return execFileSync("fc-match", ["-f", "%{family[0]}", pattern], { encoding: "utf8" }).trim() || fallback;
  } catch {
    return fallback;
  }
}

const FACES = {
  fontFamilies: { standard: family("sans-serif", "sans-serif"), sansSerif: family("sans-serif", "sans-serif"), serif: family("serif", "serif"), fixed: family("monospace", "monospace") },
  forScripts: [
    {
      script: "Arab",
      fontFamilies: { standard: "IBM Plex Sans Arabic", sansSerif: "IBM Plex Sans Arabic", serif: family("serif:lang=ar", "serif") },
    },
  ],
};

// The live page at one size, taken afresh once per run so it matches the Today captures. Light only: Wikipedia
// keeps its light pages in a dark system for a visitor who has not chosen otherwise, as the Today captures show.
const pictures = new Map();
async function sitePicture(browser, lang, width, height) {
  const key = `${lang}-${width}x${height}`;
  if (!pictures.has(key)) {
    const file = join(SCRATCH, "pages", `${key}.png`);
    mkdirSync(dirname(file), { recursive: true });
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: lang === "ar" ? "ar" : "en-US" });
    const page = await context.newPage();
    await (await context.newCDPSession(page)).send("Page.setFontFamilies", FACES);
    await page.goto(PAGES[lang], { waitUntil: "load", timeout: 90000 });
    await page.addStyleTag({ content: QUIET });
    await page.waitForLoadState("networkidle").catch(() => null);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: file });
    await context.close();
    pictures.set(key, `${WEB}/scratch/pages/${key}.png`);
  }
  return pictures.get(key);
}

async function renderAll(browser, base, only, facts) {
  const rects = {};
  mkdirSync(join(SCRATCH, "out"), { recursive: true });
  for (const [lang, theme] of ROWS) {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: theme, locale: lang === "ar" ? "ar" : "en-US" });
    for (const screen of only) {
      for (const dir of Object.keys(DIRS)) {
        const page = await context.newPage();
        const params = new URLSearchParams({ dir, screen, lang, theme, ...(facts[`${lang}-${theme}`] ?? {}) });
        await page.goto(`${base}${WEB}/mockups/index.html?${params}`);
        await page.waitForFunction(() => window.mockupReady || window.mockupError, null, { timeout: 60000 });
        const error = await page.evaluate(() => window.mockupError);
        if (error) throw new Error(`${dir} ${screen} ${lang} ${theme}: ${error}`);
        const rect = await page.evaluate(() => window.pageRect);
        if (rect) await page.evaluate(url => window.setPage(url), await sitePicture(browser, lang, rect.width, rect.height));
        await page.screenshot({ path: join(SCRATCH, "out", `${dir}-${screen}-${lang}-${theme}.png`) });
        rects[`${dir}-${screen}-${lang}-${theme}`] = rect;
        await page.close();
        process.stdout.write(".");
      }
    }
    await context.close();
  }
  process.stdout.write("\n");
  return rects;
}

// Share of pixels that changed, over the whole screen and outside the mockup's page (the frame alone).
async function diffs(browser, base, only, rects) {
  const context = await browser.newContext({ viewport: { width: 400, height: 300 } });
  const page = await context.newPage();
  writeFileSync(join(SCRATCH, "blank.html"), "<!DOCTYPE html><title>diff</title>");
  await page.goto(`${base}${WEB}/scratch/blank.html`);
  const result = {};
  for (const screen of only) {
    for (const dir of Object.keys(DIRS)) {
      for (const [lang, theme] of ROWS) {
        const key = `${dir}-${screen}-${lang}-${theme}`;
        result[key] = await page.evaluate(
          async ({ a, b, rect, W, H }) => {
            const pixels = async src => {
              const img = new Image();
              img.src = src;
              await img.decode();
              const canvas = document.createElement("canvas");
              canvas.width = W;
              canvas.height = H;
              const g = canvas.getContext("2d");
              g.drawImage(img, 0, 0);
              return g.getImageData(0, 0, W, H).data;
            };
            const [x, y] = await Promise.all([pixels(a), pixels(b)]);
            let all = 0;
            let out = 0;
            let outTotal = 0;
            for (let p = 0, n = 0; p < x.length; p += 4, n++) {
              const changed = Math.abs(x[p] - y[p]) > 16 || Math.abs(x[p + 1] - y[p + 1]) > 16 || Math.abs(x[p + 2] - y[p + 2]) > 16;
              if (changed) all++;
              if (rect) {
                const px = n % W;
                const py = (n / W) | 0;
                if (px < rect.x || px >= rect.x + rect.width || py < rect.y || py >= rect.y + rect.height) {
                  outTotal++;
                  if (changed) out++;
                }
              }
            }
            return { all: all / (W * H), frame: rect ? out / outTotal : null };
          },
          { a: `${WEB}/scratch/today/${screen}-${lang}-${theme}.png`, b: `${WEB}/scratch/out/${key}.png`, rect: rects[key], W, H }
        );
      }
    }
  }
  await context.close();
  return result;
}

function sheetHtml(screen) {
  const font = weight => `@font-face { font-family: Sora; font-weight: ${weight}; src: url("/theme/toolkit/themes/shared/sadim/fonts/sora-latin-${weight}-normal.woff2"); }`;
  const cell = src => `<img src="${src}" alt="">`;
  const rows = ROWS.map(
    ([lang, theme, label]) =>
      `<div class="row">${label}</div>${cell(`${WEB}/scratch/today/${screen}-${lang}-${theme}.png`)}${Object.keys(DIRS)
        .map(dir => cell(`${WEB}/scratch/out/${dir}-${screen}-${lang}-${theme}.png`))
        .join("")}`
  ).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${font(400)} ${font(600)}
html, body { margin: 0; background: #e9e8ee; color: #16151b; font: 18px/1.3 Sora, sans-serif; }
.sheet { display: grid; grid-template-columns: repeat(3, ${W}px); gap: 18px 24px; inline-size: max-content; padding: 30px 28px 28px; }
h1 { grid-column: 1 / -1; margin: 0 0 6px; font-size: 40px; font-weight: 600; }
.col { font-size: 26px; font-weight: 600; }
.row { grid-column: 1 / -1; margin-block-start: 10px; font-size: 22px; color: #5b5f6d; }
img { display: block; inline-size: ${W}px; block-size: ${H}px; box-shadow: 0 0 0 1px rgba(0, 0, 0, .1); }
</style></head><body><div class="sheet"><h1>${SCREENS[screen]}</h1><div class="col">Today, build 16e5252</div>${Object.values(DIRS)
    .map(name => `<div class="col">${name}</div>`)
    .join("")}${rows}</div></body></html>`;
}

async function sheets(browser, base, only) {
  mkdirSync(SHEETS, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const made = {};
  for (const screen of only) {
    const html = join(SCRATCH, `sheet-${screen}.html`);
    writeFileSync(html, sheetHtml(screen));
    await page.goto(`${base}${WEB}/scratch/sheet-${screen}.html`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(i => i.decode()));
    });
    const box = await page.evaluate(() => {
      const r = document.querySelector(".sheet").getBoundingClientRect();
      return { width: Math.ceil(r.width), height: Math.ceil(r.height) };
    });
    await page.setViewportSize(box);
    const full = join(SCRATCH, "out", `sheet-${screen}.png`);
    await page.screenshot({ path: full });
    const encoded = await page.evaluate(
      async ({ src, max }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const encode = (scale, type, quality) => {
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const g = canvas.getContext("2d");
          g.imageSmoothingQuality = "high";
          g.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL(type, quality);
        };
        const size = url => Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4);
        let best = null;
        for (const scale of [0.5, 0.45, 0.4]) {
          for (let quality = 0.9; quality >= 0.3; quality -= 0.04) {
            const url = encode(scale, "image/webp", quality);
            best = { url, scale, quality };
            if (size(url) <= max) return { ...best, jpeg: encode(1, "image/jpeg", 0.86) };
          }
        }
        return { ...best, jpeg: encode(1, "image/jpeg", 0.86) };
      },
      { src: `${WEB}/scratch/out/sheet-${screen}.png`, max: MAX_BYTES }
    );
    const webp = Buffer.from(encoded.url.split(",")[1], "base64");
    writeFileSync(join(SHEETS, `${screen}.webp`), webp);
    writeFileSync(join(SCRATCH, "out", `sheet-${screen}.jpg`), Buffer.from(encoded.jpeg.split(",")[1], "base64"));
    made[screen] = { bytes: webp.length, scale: encoded.scale, quality: Number(encoded.quality.toFixed(2)) };
  }
  await context.close();
  return made;
}

const options = args();
const facts = await copyToday(options.today);
const pw = await playwright();
const chromium = pw.chromium ?? pw.default.chromium;
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ env: { ...process.env, FONTCONFIG_FILE: fontconfig() } });
try {
  await tabIcons(browser);
  const rects = await renderAll(browser, base, options.only, facts);
  const changed = await diffs(browser, base, options.only, rects);
  // --only keeps the other screens' figures from the last full run
  const diffFile = join(SCRATCH, "out", "diff.json");
  const kept = existsSync(diffFile) ? JSON.parse(readFileSync(diffFile, "utf8")) : {};
  writeFileSync(diffFile, JSON.stringify({ ...kept, ...changed }, null, 1));
  const pct = v => (v == null ? "" : `${(v * 100).toFixed(0)}%`);
  console.log("| Screen | Row | A, whole screen | A, outside the page | B, whole screen | B, outside the page |");
  console.log("| --- | --- | --- | --- | --- | --- |");
  for (const screen of options.only) {
    for (const [lang, theme, label] of ROWS) {
      const a = changed[`a-${screen}-${lang}-${theme}`];
      const b = changed[`b-${screen}-${lang}-${theme}`];
      console.log(`| ${screen} | ${label} | ${pct(a.all)} | ${pct(a.frame)} | ${pct(b.all)} | ${pct(b.frame)} |`);
    }
  }
  if (options.sheets) console.log(JSON.stringify(await sheets(browser, base, options.only)));
} finally {
  await browser.close();
  server.close();
}
