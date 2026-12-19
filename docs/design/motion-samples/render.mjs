// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Renders the motion samples beside this file to MP4 clips and stills:
//
//   PLAYWRIGHT_CORE=<folder> node docs/design/motion-samples/render.mjs [out] [sample ...]
//
// For each sample (sshield, tabs, tor), scheme (light, dark) and direction
// (ltr, rtl) it opens the page at 1120 by 960 in Chromium, steps
// window.seek() at 30 frames a second, writes the frames as PNG, encodes them
// with ffmpeg (H.264, yuv420p, no audio track, faststart) and keeps the last
// frame as PNG and WebP, the poster. Everything goes to the out folder
// (default /tmp/sadim-motion), never into the repository. CRF (default 23)
// sets the encoder's quality, WIDTH (default 1120) scales the clip down.
//
// Chromium comes from playwright-core: PLAYWRIGHT_CORE names a folder that
// holds its index.mjs (playwright's own works too), as site/scripts/social.mjs
// does. ffmpeg must be on the PATH.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.argv[2] || "/tmp/sadim-motion");
const NAMES = process.argv.slice(3).length ? process.argv.slice(3) : ["sshield", "tabs", "tor"];
const SCHEMES = (process.env.SCHEMES || "light,dark").split(",");
const DIRS = (process.env.DIRS || "ltr,rtl").split(",");
const FPS = 30;
const CRF = process.env.CRF || "23";
const WIDTH = Number(process.env.WIDTH || 1120);

async function playwright() {
  if (process.env.PLAYWRIGHT_CORE) return import(pathToFileURL(join(process.env.PLAYWRIGHT_CORE, "index.mjs")).href);
  return import("playwright-core");
}

const { chromium } = await playwright();
const browser = await chromium.launch({ channel: "chromium", headless: true });
const page = await browser.newPage({ viewport: { width: 1120, height: 960 }, deviceScaleFactor: 1 });
// motion.js warns when a timeline does not end on the frame the markup
// draws; that, or any script error, stops the render.
const problems = [];
page.on("console", (m) => ["warning", "error"].includes(m.type()) && problems.push(m.text()));
page.on("pageerror", (e) => problems.push(String(e)));

for (const name of NAMES) {
  for (const scheme of SCHEMES) {
    for (const dir of DIRS) {
      const id = `${name}-${scheme}-${dir}`;
      const frames = join(OUT, "frames", id);
      rmSync(frames, { recursive: true, force: true });
      mkdirSync(frames, { recursive: true });
      const url = `${pathToFileURL(join(HERE, `${name}.html`)).href}?render=1&scheme=${scheme}&dir=${dir}`;
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      if (problems.length) throw new Error(`${id}:\n${problems.join("\n")}`);
      const duration = await page.evaluate(() => window.DURATION);
      const count = Math.round((duration / 1000) * FPS);
      for (let i = 0; i <= count; i++) {
        await page.evaluate((ms) => window.seek(ms), (i * 1000) / FPS);
        await page.screenshot({ path: join(frames, `f${String(i).padStart(4, "0")}.png`) });
      }
      const last = join(frames, `f${String(count).padStart(4, "0")}.png`);
      const clip = join(OUT, `${id}.mp4`);
      const scale = WIDTH === 1120 ? [] : ["-vf", `scale=${WIDTH}:-2:flags=lanczos`];
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "f%04d.png"),
        ...scale, "-c:v", "libx264", "-preset", "veryslow", "-tune", "animation", "-crf", CRF,
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", clip]);
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", last, "-vf", `scale=${WIDTH}:-2:flags=lanczos`,
        join(OUT, `${id}-last.png`)]);
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", last, "-vf", `scale=${WIDTH}:-2:flags=lanczos`,
        "-c:v", "libwebp", "-quality", "82", join(OUT, `${id}-last.webp`)]);
      console.log(`${id}: ${count + 1} frames, ${duration} ms, mp4 ${statSync(clip).size} B, webp ${statSync(join(OUT, `${id}-last.webp`)).size} B`);
    }
  }
}
await browser.close();
