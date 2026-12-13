// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Fails when a line of text on the website draws into the line above or
// below it: the hamza, shadda and dots of one Arabic line touching the
// descenders of the line before. Arabic needs far more room between lines
// than Latin at the same size, and a line height that looks right in English
// collides in Arabic, so this measures the glyphs instead of trusting a
// number in site.css.
//
//   node site/tests/overlap.mjs [site/dist] [--shots <dir>]
//
// It serves the built site, opens every page in Chromium (playwright-core,
// the one package shield/crawler/package.json locks; `npm ci` and
// `npx playwright-core install chromium` there first) at 320, 390, 768 and
// 1280 pixels in light and dark, and splits every block of text (headings,
// paragraphs, list items, table cells, buttons) into its rendered lines. Each line's
// ink above and below the baseline is measured with the page's own faces
// (canvas measureText, actualBoundingBox), and two lines collide when the
// lower part of one and the upper part of the next take more than the
// distance between their baselines, less a gap of 4% of the font size. With
// --shots it also saves a picture of each page at the top.
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const shotsAt = args.indexOf("--shots");
const shotsDir = shotsAt >= 0 ? args.splice(shotsAt, 2)[1] : null;
const DIST = resolve(args[0] ?? join(REPO, "site/dist"));

const WIDTHS = [320, 390, 768, 1280];
const SCHEMES = ["light", "dark"];
// The share of the font size two lines must keep clear between them.
const GAP = 0.04;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};

function serve() {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = normalize(join(DIST, path));
    if (!file.startsWith(DIST)) file = DIST;
    try {
      if (statSync(file).isDirectory()) file = join(file, "index.html");
      statSync(file);
    } catch {
      file = join(DIST, path.startsWith("/en/") ? "en" : "ar", "404.html");
      res.statusCode = 404;
    }
    res.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

function pages() {
  const list = [];
  for (const lang of ["ar", "en"]) {
    list.push(`/${lang}/`, `/${lang}/download/`, `/${lang}/update-log/`, `/${lang}/404.html`, `/${lang}/privacy/`, `/${lang}/waitlist/`, ...["joined", "retry", "confirmed", "left", "expired", "leave"].map((page) => `/${lang}/waitlist/${page}/`));
    const log = readFileSync(join(DIST, lang, "update-log/index.html"), "utf8");
    for (const [, version] of log.matchAll(new RegExp(`href="/${lang}/update-log/([^/"]+)/"`, "g"))) {
      list.push(`/${lang}/update-log/${version}/`);
    }
  }
  return [...new Set(list)];
}

// Runs in the page: every block of text, its rendered lines and where two
// lines collide. Text is grouped by the box that lays out its lines (the
// nearest ancestor that is not inline), and each word's ink is measured in
// its own face and size, so a smaller label inside a heading counts as what
// it is.
function measure(gap) {
  const canvas = document.createElement("canvas").getContext("2d");
  const fontOf = (style) => `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const boxes = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.data.trim() || parent.closest("svg, script, style, [hidden], pre")) continue;
    let box = parent;
    while (box !== document.body && getComputedStyle(box).display.startsWith("inline") && getComputedStyle(box).display !== "inline-block") {
      box = box.parentElement;
    }
    const style = getComputedStyle(parent);
    if (style.visibility === "hidden") continue;
    canvas.font = fontOf(style);
    canvas.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    if (!boxes.has(box)) boxes.set(box, []);
    for (const match of node.data.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const m = canvas.measureText(match[0]);
      for (const rect of range.getClientRects()) {
        if (rect.width) boxes.get(box).push({ text: match[0], mid: rect.top + rect.height / 2, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent });
      }
    }
  }
  const found = [];
  for (const [box, words] of boxes) {
    const style = getComputedStyle(box);
    const size = parseFloat(style.fontSize);
    const height = parseFloat(style.lineHeight);
    if (!Number.isFinite(height) || words.length < 2) continue;
    const lines = [];
    for (const word of words) {
      let line = lines.find((l) => Math.abs(l.mid - word.mid) < height / 2);
      if (!line) lines.push((line = { mid: word.mid, words: [], up: 0, down: 0 }));
      line.words.push(word.text);
      line.up = Math.max(line.up, word.up);
      line.down = Math.max(line.down, word.down);
    }
    lines.sort((a, b) => a.mid - b.mid);
    for (let i = 1; i < lines.length; i++) {
      // Lines sit one line height apart, unless something taller in a line
      // (an icon, a button) pushes them further.
      const apart = lines[i].mid - lines[i - 1].mid;
      const pitch = apart > height * 1.15 ? apart : height;
      const used = lines[i - 1].down + lines[i].up;
      if (used > pitch - gap * size) {
        found.push({
          tag: box.tagName.toLowerCase() + (box.className && typeof box.className === "string" ? `.${box.className.split(" ")[0]}` : ""),
          size: Math.round(size * 10) / 10,
          lineHeight: Math.round((pitch / size) * 100) / 100,
          needs: Math.ceil((used / size + gap) * 100) / 100,
          lines: [lines[i - 1].words.join(" "), lines[i].words.join(" ")],
        });
      }
    }
  }
  return found;
}

async function playwright() {
  try {
    return await import("playwright-core");
  } catch {
    const require = createRequire(join(REPO, "shield/crawler/package.json"));
    return import(pathToFileURL(require.resolve("playwright-core")).href);
  }
}

const pw = await playwright();
const chromium = pw.chromium ?? pw.default.chromium;
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const problems = [];
let checked = 0;
for (const scheme of SCHEMES) {
  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: "reduce" });
    const page = await context.newPage();
    for (const path of pages()) {
      await page.goto(base + path, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      // Faces load as text that needs them comes into view.
      await page.evaluate(async () => {
        await Promise.all([...document.fonts].map((f) => f.load().catch(() => null)));
      });
      for (const p of await page.evaluate(measure, GAP)) problems.push({ path, width, scheme, ...p });
      if (shotsDir) {
        const name = `${path.replace(/^\/|\/$/g, "").replace(/[/.]/g, "-") || "root"}-${scheme}-${width}.png`;
        await page.screenshot({ path: join(shotsDir, name) });
      }
      checked++;
    }
    await context.close();
  }
}
await browser.close();
server.close();

for (const p of problems) {
  console.log(`${p.path} ${p.width}px ${p.scheme}: ${p.tag} ${p.size}px at line height ${p.lineHeight} needs ${p.needs}\n  ${p.lines[0]}\n  ${p.lines[1]}`);
}
console.log(`${checked} page views, ${problems.length} colliding line pairs`);
process.exit(problems.length ? 1 : 0);
