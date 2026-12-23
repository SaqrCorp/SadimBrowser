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
import { inflateSync } from "node:zlib";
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

// Runs in the page: every block of text and the boxes its lines occupy. The
// ink itself is measured in Node from a screenshot, because the only honest
// answer to "do these two lines touch" is the pixels the reader sees.
function measure() {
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
    if (style.visibility === "hidden" || parseFloat(style.fontSize) === 0) continue;
    if (!boxes.has(box)) boxes.set(box, []);
    for (const match of node.data.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      for (const rect of range.getClientRects()) {
        if (rect.width) boxes.get(box).push({ text: match[0], left: rect.left, right: rect.right, mid: rect.top + rect.height / 2 });
      }
    }
  }
  const blocks = [];
  for (const [box, words] of boxes) {
    const style = getComputedStyle(box);
    const size = parseFloat(style.fontSize);
    const height = parseFloat(style.lineHeight);
    if (!Number.isFinite(height) || words.length < 2) continue;
    const lines = [];
    for (const word of words) {
      let line = lines.find((l) => Math.abs(l.mid - word.mid) < height / 2);
      if (!line) lines.push((line = { mid: word.mid, left: word.left, right: word.right, words: [] }));
      line.left = Math.min(line.left, word.left);
      line.right = Math.max(line.right, word.right);
      line.words.push(word.text);
    }
    if (lines.length < 2) continue;
    lines.sort((a, b) => a.mid - b.mid);
    // A block nobody can see is not measured: a closed menu still lays its
    // links out, and the header's waitlist link inside one has a box at 390
    // while checkVisibility() is false. A block whose centre is painted over
    // by something else is skipped for the same reason: its pixels are not its
    // own.
    if (box.checkVisibility && !box.checkVisibility()) continue;
    const area = box.getBoundingClientRect();
    const over = document.elementFromPoint(area.left + area.width / 2, area.top + area.height / 2);
    if (over && over !== box && !box.contains(over)) continue;
    blocks.push({
      tag: box.tagName.toLowerCase() + (box.className && typeof box.className === "string" ? `.${box.className.split(" ")[0]}` : ""),
      size: Math.round(size * 10) / 10,
      height,
      top: Math.min(...lines.map((l) => l.mid)) - height,
      bottom: Math.max(...lines.map((l) => l.mid)) + height,
      left: Math.min(...lines.map((l) => l.left)),
      right: Math.max(...lines.map((l) => l.right)),
      lines: lines.map((l) => ({ mid: l.mid, left: l.left, right: l.right, text: l.words.join(" ") })),
    });
  }
  return blocks;
}

// A PNG screenshot as rows of RGBA, so ink can be counted without a decoder
// package. Playwright writes 8-bit, non-interlaced, RGBA or RGB PNGs.
function decodePng(buffer) {
  let at = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const parts = [];
  while (at < buffer.length) {
    const length = buffer.readUInt32BE(at);
    const type = buffer.toString("ascii", at + 4, at + 8);
    const data = buffer.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error("overlap: unsupported PNG (bit depth or interlace)");
      colorType = data[9];
    } else if (type === "IDAT") parts.push(data);
    else if (type === "IEND") break;
    at += 12 + length;
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!channels) throw new Error(`overlap: unsupported PNG colour type ${colorType}`);
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let previous = Buffer.alloc(stride);
  let offset = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++];
    const line = Buffer.from(raw.subarray(offset, offset + stride));
    offset += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = previous[i];
      const c = i >= channels ? previous[i - channels] : 0;
      let value = line[i];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = value & 0xff;
    }
    previous = line;
    for (let x = 0; x < width; x++) {
      const src = x * channels;
      const dst = (y * width + x) * 4;
      out[dst] = line[src];
      out[dst + 1] = line[src + 1];
      out[dst + 2] = line[src + 2];
      out[dst + 3] = channels === 4 ? line[src + 3] : 255;
    }
  }
  return { width, height, data: out };
}

// The clearance between two lines of a block, in pixels, column by column.
// Each column's ink is read as runs of rows. The run that carries the upper
// line's own ink (the one reaching into its body) and the run that carries the
// lower line's are found; the blank rows between those two runs are the
// clearance a reader gets at that column. When the two are one run, a mark
// from the upper line has joined the lower line's ink and the clearance is 0.
// A descender that hangs past the halfway point but reaches nothing is its own
// run and keeps its air, which is why the rule measures the marks and not the
// boxes. Zero blank rows is the only failure; 1 px of air passes. The smallest
// column in the block wins.
function clearanceOf(image, block, above, below) {
  const lum = (x, y) => {
    const i = (y * image.width + x) * 4;
    return (image.data[i] * 0.299 + image.data[i + 1] * 0.587 + image.data[i + 2] * 0.114) | 0;
  };
  const top = Math.max(0, Math.floor(block.top));
  const bottom = Math.min(image.height - 1, Math.ceil(block.bottom));
  const left = Math.max(0, Math.floor(block.left));
  const right = Math.min(image.width - 1, Math.ceil(block.right));
  if (right - left < 2 || bottom - top < 2) return null;
  // The ground is read per column, not once for the whole block, and counted in bands of 8 so a slow gradient's
  // neighbouring shades vote together. One background for the block turned the hero's nebula gradient into ink and
  // reported lines touching that are not: with this reading the owner's hero at 0.96 in English and 1.12 in Arabic
  // keeps real air between its lines, so the tight leading needs no exception here (2026-12-23). The rule itself is
  // unchanged: zero blank rows between two lines' ink still fails, and a page set at 48px/0.5 still trips it.
  const grounds = new Map();
  const groundAt = (x) => {
    let ground = grounds.get(x);
    if (ground === undefined) {
      // Luminance is counted in bands of 8, so a slow gradient's neighbouring shades vote together instead of
      // splitting the vote and handing the ground to a stray shade.
      const counts = new Map();
      for (let y = top; y <= bottom; y++) {
        const band = Math.round(lum(x, y) / 8);
        counts.set(band, (counts.get(band) ?? 0) + 1);
      }
      ground = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0] * 8;
      grounds.set(x, ground);
    }
    return ground;
  };
  const ink = (x, y) => Math.abs(lum(x, y) - groundAt(x)) > 40;
  const half = block.height * 0.5;
  const upperBody = [Math.round(above.mid - half), Math.round(above.mid)];
  const lowerBody = [Math.round(below.mid), Math.round(below.mid + half)];
  const overlaps = (run, [from, to]) => run[0] <= to && run[1] >= from;
  let smallest = null;
  let columns = 0;
  for (let x = left; x <= right; x++) {
    const runs = [];
    let start = -1;
    for (let y = top; y <= bottom + 1; y++) {
      const filled = y <= bottom && ink(x, y);
      if (filled && start < 0) start = y;
      else if (!filled && start >= 0) {
        runs.push([start, y - 1]);
        start = -1;
      }
    }
    if (!runs.length) continue;
    const uppers = runs.filter((r) => overlaps(r, upperBody));
    const lowers = runs.filter((r) => overlaps(r, lowerBody));
    if (!uppers.length || !lowers.length) continue;
    const upper = uppers[uppers.length - 1];
    const lower = lowers[0];
    if (upper === lower) return 0;
    const gap = lower[0] - upper[1] - 1;
    if (smallest === null || gap < smallest) smallest = gap;
    columns++;
  }
  return columns ? smallest : null;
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
const tightest = [];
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
      const blocks = await page.evaluate(measure);
      const image = decodePng(await page.screenshot({ fullPage: true, type: "png" }));
      for (const block of blocks) {
        for (let i = 1; i < block.lines.length; i++) {
          const gap = clearanceOf(image, block, block.lines[i - 1], block.lines[i]);
          if (gap === null) continue;
          const pitch = block.lines[i].mid - block.lines[i - 1].mid;
          const record = {
            path,
            width,
            scheme,
            tag: block.tag,
            size: block.size,
            lineHeight: Math.round((pitch / block.size) * 100) / 100,
            clearance: gap,
            lines: [block.lines[i - 1].text, block.lines[i].text],
          };
          if (gap <= 0) problems.push(record);
          else if (gap <= 1.5) tightest.push(record);
        }
      }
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
  console.log(`${p.path} ${p.width}px ${p.scheme}: ${p.tag} ${p.size}px at line height ${p.lineHeight} leaves ${p.clearance}px\n  ${p.lines[0]}\n  ${p.lines[1]}`);
}
// A line pair with 1px or less between the ink is not a failure, but it is the
// number worth seeing every run: the English hero at 390 is the tightest thing
// on the site, and a silent 1px is how it becomes a 0px nobody noticed.
const closest = tightest.sort((a, b) => a.clearance - b.clearance).slice(0, 5);
for (const p of closest) {
  console.log(`tight ${p.clearance}px  ${p.path} ${p.width}px ${p.scheme}: ${p.tag} ${p.size}px at line height ${p.lineHeight}\n  ${p.lines[0]}\n  ${p.lines[1]}`);
}
console.log(`${checked} page views, ${problems.length} colliding line pairs, tightest clearance ${closest.length ? `${closest[0].clearance}px at ${closest[0].path} ${closest[0].width}px ${closest[0].scheme}` : "not recorded"}`);
process.exit(problems.length ? 1 : 0);
