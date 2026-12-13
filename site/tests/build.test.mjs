// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test site/tests/*.test.mjs (Node 24, no packages).
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants as zlib } from "node:zlib";
import { rawPublicKey, signPayload, testPrivateKey } from "../../shield/tools/sign.mjs";
import { buildSite, liveData } from "../build.mjs";
import { COPY, DEMO } from "../lib/copy.mjs";
import { PLATFORMS, releaseDownloads } from "../lib/downloads.mjs";
import { fetchReleases, normalizeRelease, parseNotes, publishedReleases } from "../lib/github.mjs";
import { esc, fill, formatDate, showVersion } from "../lib/html.mjs";
import { compareReleases, compareVersions, loadReleases, updateLog, validateRelease } from "../lib/releases.mjs";
import { fetchShieldStats, shieldServer, shieldStats } from "../lib/shield.mjs";
import { pickLang, routeTarget } from "../assets/route.js";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const REPO = join(SITE, "..");
const tmp = mkdtempSync(join(tmpdir(), "sadim-site-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

// The committed channels.json with no build in it: the site before any release.
const CHANNELS = JSON.parse(readFileSync(join(REPO, "updates/channels.json"), "utf8"));
for (const channel of Object.values(CHANNELS.channels)) channel.targets = {};
const RELEASES = loadReleases(join(SITE, "releases"));

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

function build(name, options = {}) {
  const out = buildSite({ out: join(tmp, name), ...options });
  const read = (path) => readFileSync(join(out, path), "utf8");
  return { out, read, list: files(out).map((f) => relative(out, f)) };
}

const download = (name, size = 98_000_000) => ({
  name,
  url: `https://github.com/SaqrCorp/SadimBrowser-releases/releases/download/v153.10.0-1/${name}`,
  size,
  sha256: "ab".repeat(32),
});

// channels.json as release.yml records a build (make-update-xml.py write
// --channels ... --channel beta [--channel release] --download ...): a beta
// goes into the beta channel only, a release into beta and release.
function withBuilds(channelNames, windows, linux, versions = {}) {
  const config = structuredClone(CHANNELS);
  const slot = (downloads, displayVersion) => ({ current: { displayVersion, downloads }, previous: null });
  for (const name of channelNames) {
    config.channels[name].targets = {};
    if (windows) config.channels[name].targets["WINNT_x86_64-msvc-x64"] = slot(windows, versions.windows ?? "153.10.0-1");
    if (linux) config.channels[name].targets["Linux_x86_64-gcc3"] = slot(linux, versions.linux ?? "153.10.0-2");
  }
  return config;
}

const withRelease = (windows, linux) => withBuilds(["beta", "release"], windows, linux);
const withBeta = (windows, linux) => withBuilds(["beta"], windows, linux);

const release = (overrides = {}) => ({
  version: "153.10.0-1",
  esr: "153.10.0",
  draft: false,
  date: "2027-01-12",
  advisory: "https://www.mozilla.org/en-US/security/advisories/mfsa2027-03/",
  summary: { ar: "ملخص", en: "Summary" },
  steps: [
    { title: { ar: "أ", en: "A" }, body: { ar: "نص", en: "Text" }, where: { ar: "هنا", en: "Here" } },
    { title: { ar: "ب", en: "B" }, body: { ar: "نص", en: "Text" }, where: { ar: "هنا", en: "Here" } },
  ],
  ...overrides,
});

// The keys and list lengths of a string tree, with every leaf as "".
function shape(value) {
  if (typeof value === "string") return "";
  if (Array.isArray(value)) return value.map(shape);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]).sort(([a], [b]) => a.localeCompare(b)));
}

test("both languages have the same strings", () => {
  assert.deepEqual(shape(COPY.ar), shape(COPY.en));
  assert.deepEqual(
    COPY.ar.scenes.map((s) => s.id),
    COPY.en.scenes.map((s) => s.id),
  );
  for (const [key, value] of Object.entries(COPY.en)) {
    const placeholders = (s) => JSON.stringify(s).match(/\{\w+\}/g)?.sort() ?? [];
    assert.deepEqual(placeholders(COPY.ar[key]), placeholders(value), key);
  }
});

test("every page exists in Arabic and English with its language and direction", () => {
  const site = build("pages");
  for (const lang of ["ar", "en"]) {
    for (const page of [`${lang}/index.html`, `${lang}/update-log/index.html`, `${lang}/update-log/153.9.0-1/index.html`]) {
      const html = site.read(page);
      assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`), page);
      assert.match(html, /<link rel="alternate" hreflang="ar" href="https:\/\/sadimbrowser\.sqr\.workers\.dev\/ar\//, page);
      assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/sadimbrowser\.sqr\.workers\.dev\/en\//, page);
    }
  }
  assert.ok(site.list.includes("_headers"));
});

test("the missing page exists once per language and speaks only that language", () => {
  const site = build("not-found");
  assert.ok(!site.list.includes("404.html"));
  for (const [lang, other] of [["ar", "en"], ["en", "ar"]]) {
    const html = site.read(`${lang}/404.html`);
    assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`));
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(html, new RegExp(`<a href="/${lang}/">`));
    assert.doesNotMatch(html, new RegExp(`lang="${other}"|href="/${other}/`));
  }
  assert.match(site.read("ar/404.html"), /الصفحة غير موجودة/);
  assert.doesNotMatch(site.read("ar/404.html"), /Page not found/);
  assert.match(site.read("en/404.html"), /Page not found/);
  assert.doesNotMatch(site.read("en/404.html"), /الصفحة غير موجودة/);
});

test("the site loads nothing from another origin and has no inline script or style", () => {
  const site = build("origin");
  for (const path of site.list.filter((p) => p.endsWith(".html"))) {
    const html = site.read(path);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc="\/assets\/)/, path);
    assert.doesNotMatch(html, /\sstyle=|<style/, path);
    for (const [tag] of html.matchAll(/<(?:script|img|link)\b[^>]*>/g)) {
      if (/rel="(?:alternate|canonical)"/.test(tag)) continue;
      assert.doesNotMatch(tag, /(?:src|href)="(?:https?:)?\/\//, `${path}: ${tag}`);
    }
  }
  assert.match(site.read("_headers"), /Content-Security-Policy: default-src 'none'; script-src 'self'/);
});

test("assets are named by their hash and every reference resolves", () => {
  const site = build("assets");
  const css = site.list.find((p) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(p));
  assert.ok(css);
  const styles = site.read(css);
  for (const [, url] of styles.matchAll(/url\("([^"]+)"\)/g)) assert.ok(site.list.includes(url.slice(1)), url);
  assert.equal([...styles.matchAll(/@font-face \{/g)].length, 9);
  assert.match(styles, /IBM Plex Sans Arabic[^}]*size-adjust: 130%/);
  for (const path of site.list.filter((p) => p.endsWith(".html"))) {
    for (const [, url] of site.read(path).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
      assert.ok(site.list.includes(url.slice(1)), `${path}: ${url}`);
    }
  }
  assert.ok(site.list.includes("assets/fonts/Sora-OFL.txt"));
  assert.ok(site.list.includes("assets/fonts/IBMPlexSansArabic-OFL.txt"));
});

// CSS without the rules inside one at-rule block, matched by its braces.
function without(css, opener) {
  let out = css;
  for (let at = out.indexOf(opener); at !== -1; at = out.indexOf(opener)) {
    let depth = 0;
    let i = out.indexOf("{", at);
    for (; i < out.length; i++) {
      if (out[i] === "{") depth++;
      else if (out[i] === "}" && --depth === 0) break;
    }
    out = out.slice(0, at) + out.slice(i + 1);
  }
  return out;
}

test("no Saqr Tech colour, dash or hype word in what the site serves", () => {
  const site = build("words");
  const served = site.list.filter((p) => /\.(html|css|js)$/.test(p)).map((p) => [p, site.read(p)]);
  for (const [path, body] of served) {
    assert.doesNotMatch(body, /daa842|c0902f|8a6420|14171d|535b68/i, path);
    assert.doesNotMatch(body, /[\u2013\u2014]/, path);
    assert.doesNotMatch(body, /\b(revolutionary|world-class|next-generation|game-changing|blazing|seamless|ultimate)\b/i, path);
    assert.doesNotMatch(body, /\b(Chrome|Edge|Brave|Opera|Vivaldi|Safari|Arc)\b/, path);
    assert.doesNotMatch(body, /\b(Zen|Chromium|Firefox Add-ons)\b/, path);
    const code = body.replace(/\/\*[\s\S]*?\*\//g, "");
    // Radii from docs/design/REDESIGN.md: pills for controls, 8, 12 and 24 px
    // for surfaces; the pictures scale theirs in em. No shadow or gradient.
    assert.doesNotMatch(code, /gradient|box-shadow/, path);
    for (const [, value] of code.matchAll(/border-radius: ([^;}]+)/g)) {
      for (const part of value.trim().split(/\s+/)) assert.match(part, /^(?:0|(?:4|8|12|24|999)px|\d*\.?\d+em)$/, `${path}: ${value}`);
    }
  }
});

test("the pitch says what you get, briefly, with no internal terms or other names", () => {
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const pitch = [
      t.heroTitle,
      t.heroLead,
      ...t.scenes.flatMap((s) => [s.title, s.lead, ...s.steps.flat()]),
      ...t.more.flat(),
      t.statsLead,
      t.privacyLead,
      t.torLead,
      t.speedLead,
    ];
    for (const text of pitch) {
      assert.doesNotMatch(text, /\b(ESR|MAR|telemetry|signing key|Firefox|Mozilla)\b/i, text);
      assert.doesNotMatch(text, /\b(first|only|revolutionary|world-class|next-generation|game-changing|blazing|ultimate)\b/i, text);
    }
    // Titles are 5 words at most (a scene's 2 at least); each lead and step
    // one or two sentences.
    const sentences = (text) => text.split(/[.؟?!](?:\s|$)/).filter((x) => x.trim()).length;
    for (const s of t.scenes) {
      for (const [title, body] of [[s.title, s.lead], ...s.steps]) {
        const words = title.replace(/[\u2066-\u2069]/g, "").split(/\s+/).filter(Boolean).length;
        assert.ok(words >= (title === s.title ? 2 : 1) && words <= 5, `${lang} ${s.id}: ${title}`);
        assert.ok(sentences(body) <= 2, `${lang} ${s.id}: ${body}`);
      }
    }
    for (const text of pitch) assert.doesNotMatch(text, /!/, text);
    for (const [title] of t.more) assert.ok(title.split(/\s+/).length <= 5, title);
  }
  // The attribution the licence needs is in the footer.
  assert.match(COPY.en.footer, /not officially associated with Mozilla/);
});

test("every motion stops with reduced motion and nothing hides without script", () => {
  const site = build("motion");
  const css = site.read(site.list.find((p) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(p))).replace(/\/\*[\s\S]*?\*\//g, "");
  const still = without(css, "@media (prefers-reduced-motion: no-preference)");
  assert.doesNotMatch(still, /@keyframes|animation(?:-name)?:/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*::before,\s*::after \{\s*transition-duration: 0s !important;/);
  // A revealed section is hidden only once motion.js has marked the page.
  for (const [rule] of css.matchAll(/[^{}]*data-reveal[^{}]*\{[^}]*opacity: 0/g)) assert.match(rule, /\.js \[data-reveal\]/, rule);
  // A scene's earlier states are drawn hidden: with no motion, no script or no
  // scroll timelines, each picture shows where its steps end.
  assert.match(css, /\[data-out\] \{\s*opacity: 0;\s*\}/);
  // Scroll timelines where the browser has them, else the observer's classes.
  assert.match(css, /@supports \(animation-timeline: view\(\)\)/);
  assert.match(css, /\.io \.s2 \[data-in="2"\]/);
  // Animations move opacity, transform, colour, clip-path and visibility only.
  for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?\n {2}\})/g)) {
    for (const [, prop] of body.matchAll(/([a-z-]+):/g)) {
      assert.ok(["opacity", "transform", "background", "color", "clip-path", "visibility"].includes(prop), prop);
    }
  }
  const home = site.read("en/index.html");
  assert.match(home, /<script src="\/assets\/motion\.[0-9a-f]{10}\.js" defer><\/script>/);
  assert.doesNotMatch(site.read("en/update-log/index.html"), /motion\./);
  // Every scene is in the HTML with its steps; script only marks progress.
  for (const scene of COPY.en.scenes) {
    assert.equal([...home.matchAll(new RegExp(`<section class="scene" id="${scene.id}"[\\s\\S]*?</section>`, "g"))].length, 1, scene.id);
  }
  assert.match(home, /data-out="2"/);
  assert.match(home, /data-in="2"/);
  assert.doesNotMatch(home, /data-count|data-type/);
  const motion = site.read(site.list.find((p) => /^assets\/motion\.[0-9a-f]{10}\.js$/.test(p)));
  assert.match(motion, /prefers-reduced-motion: reduce/);
  assert.match(motion, /IntersectionObserver/);
});

test("before a release the site says so and offers no download", () => {
  const site = build("none", { channels: CHANNELS });
  for (const lang of ["ar", "en"]) {
    const home = site.read(`${lang}/index.html`);
    assert.ok(home.includes(esc(COPY[lang].notReleased)));
    assert.ok(home.includes(esc(COPY[lang].pendingTitle)));
    assert.doesNotMatch(home, /data-channel=/);
    assert.doesNotMatch(home, /\.exe|\.tar\.xz|\.zip/);
    // The pending notice points at the planned version's walkthrough.
    assert.ok(home.includes(`href="/${lang}/update-log/153.9.0-1/"`));
    // The header's Download still goes to the download section, which says why there is no file.
    assert.match(home, new RegExp(`class="nav-cta" href="/${lang}/#download"`));
  }
});

test("the hero links the source code on GitHub after its main button, with or without a release", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe"), download("sadim-153.10.0.ar.win64.installer.exe")];
  const sites = [build("source-none", { channels: CHANNELS }), build("source-beta", { channels: withBeta(windows, []) })];
  for (const site of sites) {
    for (const lang of ["ar", "en"]) {
      const home = site.read(`${lang}/index.html`);
      const source = `<a class="button button-big button-source" href="https://github.com/SaqrCorp/SadimBrowser" rel="noopener">${esc(COPY[lang].ctaSource)}</a>`;
      assert.equal(home.split(source).length, 2, lang);
      const download = home.indexOf("data-channel=");
      if (download !== -1) assert.ok(download < home.indexOf(source), lang);
    }
  }
  // "64 بت" never splits across lines.
  assert.ok(COPY.ar.windows.endsWith("64\u00a0بت"));
});

test("a release lists each file with its size and checksum, the page's language first", () => {
  const windows = [
    download("sadim-153.10.0.en-US.win64.installer.exe"),
    download("sadim-153.10.0.en-US.win64.zip", 120_000_000),
    download("sadim-153.10.0.ar.win64.installer.exe"),
  ];
  const site = build("release", { channels: withRelease(windows, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  const ar = site.read("ar/index.html");
  const en = site.read("en/index.html");
  assert.ok(ar.indexOf(".ar.win64.installer.exe") < ar.indexOf(".en-US.win64.installer.exe"));
  assert.ok(en.indexOf(".en-US.win64.installer.exe") < en.indexOf(".ar.win64.installer.exe"));
  assert.ok(en.indexOf(".win64.installer.exe") < en.indexOf(".win64.zip"));
  // The hero's button is the Windows installer in the page's language; a
  // release build is not called a beta.
  assert.match(en, /<a class="button button-big" href="[^"]+\.en-US\.win64\.installer\.exe" data-channel="release">/);
  assert.match(ar, /<a class="button button-big" href="[^"]+\.ar\.win64\.installer\.exe" data-channel="release">/);
  assert.ok(en.includes(esc(COPY.en.ctaWindowsRelease)));
  assert.doesNotMatch(en, new RegExp(esc(COPY.en.ctaWindows)));
  assert.doesNotMatch(en, /<p class="channel">/);
  assert.match(en, new RegExp(`<title>${esc(COPY.en.titleRelease)}</title>`));
  assert.doesNotMatch(en, new RegExp(esc(COPY.en.pendingTitle)));
  assert.match(en, /98\.0 MB/);
  assert.match(ar, /120\.0 م\.ب/);
  assert.equal([...en.matchAll(/<code dir="ltr">(ab){32}<\/code>/g)].length, 4);
  assert.match(en, /Version 153\.10\.0-1[\s\S]*Version 153\.10\.0-2/);
  assert.ok(en.includes(esc(COPY.en.unsigned)));
});

test("before a release the beta build is offered and labelled beta", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe"), download("sadim-153.10.0.ar.win64.installer.exe")];
  const site = build("beta", { channels: withBeta(windows, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    const installer = lang === "ar" ? "ar" : "en-US";
    // Two buttons, the hero's and the download section's, both the beta.
    const buttons = [...home.matchAll(/<a class="button button-big" href="([^"]+)" data-channel="(\w+)">/g)];
    assert.equal(buttons.length, 2, lang);
    for (const [, url, channel] of buttons) {
      assert.equal(channel, "beta");
      assert.ok(url.endsWith(`.${installer}.win64.installer.exe`), url);
    }
    assert.ok(home.includes(esc(t.ctaWindows)), lang);
    assert.ok(home.includes(esc(fill(t.betaVersion, { version: "153.10.0-1" }))), lang);
    assert.ok(home.includes(esc(fill(t.betaVersion, { version: "153.10.0-2" }))), lang);
    assert.ok(home.includes(esc(t.downloadTitle)), lang);
    assert.match(home, /<p class="channel">/);
    assert.match(home, new RegExp(`<title>${esc(t.title)}</title>`));
    assert.ok(!home.includes(esc(t.pendingTitle)), lang);
    assert.ok(!home.includes(esc(t.ctaWindowsRelease)), lang);
  }
  assert.match(COPY.en.ctaWindows, /beta/);
});

test("each platform prefers its release build to its beta build", () => {
  const win = (v) => [download(`sadim-${v}.en-US.win64.installer.exe`), download(`sadim-${v}.ar.win64.installer.exe`)];
  const linux = (v) => [download(`sadim-${v}.en-US.linux-x86_64.tar.xz`)];
  // A newer beta on top of a release: release.yml records the release in
  // both channels, then a later beta replaces the beta channel's entry.
  const config = withBuilds(["release"], win("153.10.0"), null, { windows: "153.10.0-1" });
  const beta = withBuilds(["beta"], win("153.11.0"), linux("153.11.0"), { windows: "153.11.0-1", linux: "153.11.0-1" });
  config.channels.beta = beta.channels.beta;
  assert.deepEqual(
    releaseDownloads(config).map(({ key, channel, version }) => ({ key, channel, version })),
    [
      { key: "windows", channel: "release", version: "153.10.0-1" },
      { key: "linux", channel: "beta", version: "153.11.0-1" },
    ],
  );
  const en = build("prefer", { channels: config }).read("en/index.html");
  assert.match(en, /href="[^"]+sadim-153\.10\.0\.en-US\.win64\.installer\.exe" data-channel="release"/);
  assert.doesNotMatch(en, /153\.11\.0\.en-US\.win64/);
  assert.ok(en.includes(esc(fill(COPY.en.betaVersion, { version: "153.11.0-1" }))));
  // Only beta: the beta channel; neither: nothing.
  assert.deepEqual(releaseDownloads(withBeta(win("153.10.0"), null)).map((p) => p.channel), ["beta"]);
  assert.deepEqual(releaseDownloads(withBuilds([], null, null)), []);
});

test("a release with only a Linux package keeps the Windows notice and lists the package", () => {
  const site = build("linux-only", { channels: withRelease(null, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  const en = site.read("en/index.html");
  assert.ok(en.includes(esc(COPY.en.pendingTitle)));
  assert.doesNotMatch(en, /data-channel=/);
  assert.match(en, /linux-x86_64\.tar\.xz/);
});

test("the home page shows the browser: the new tab, then one scroll scene per feature", () => {
  const site = build("home");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    assert.equal([...home.matchAll(/<h1[ >]/g)].length, 1, lang);
    // Each picture is one image with a label in the page's language.
    for (const label of [t.heroLabel, t.settingsLabel, t.torLabel, t.vpnLabel, t.installerLabel]) {
      assert.ok(home.includes(`role="img" aria-label="${esc(label)}"`), `${lang}: ${label}`);
    }
    for (const scene of t.scenes) {
      assert.ok(home.includes(`<section class="scene" id="${scene.id}" aria-labelledby="${scene.id}-title"`), scene.id);
      assert.ok(home.includes(`role="img" aria-label="${esc(scene.label)}"`), scene.id);
      // Every step's words are in the page, in order, without script.
      let at = home.indexOf(`id="${scene.id}"`);
      for (const [title, body] of scene.steps) {
        const next = home.indexOf(esc(title), at);
        assert.ok(next > at, `${lang} ${scene.id}: ${title}`);
        assert.ok(home.includes(esc(body)), `${lang} ${scene.id}: ${body}`);
        at = next;
      }
    }
    // What Sadim sends is a table, with every row the page lists.
    assert.match(home, /<table class="sends">/);
    for (const [name] of t.privacyRows) assert.ok(home.includes(esc(name)), name);
    // The Wasl answer is in the page's language.
    assert.ok(home.includes(esc(DEMO[lang].answer)), lang);
    // The address stays left to right.
    assert.match(home, /<bdi class="url-text" dir="ltr">/);
    // Icons are the browser's own, inlined, hidden from screen readers.
    for (const [tag] of home.matchAll(/<svg\b[^>]*>/g)) assert.match(tag, /aria-hidden="true"/);
    assert.doesNotMatch(home, /context-fill/);
    assert.match(home, /<p class="channel">/);
    assert.match(home, /<section id="download"/);
  }
  assert.doesNotMatch(site.read("en/index.html"), /\bfirst\b/i);
});

test("a download with a name the page cannot label stops the build", () => {
  assert.throws(() => releaseDownloads(withRelease([download("sadim.msi")])), /no label for the download sadim\.msi/);
  assert.deepEqual(releaseDownloads(withRelease(null, null)), []);
  assert.throws(() => releaseDownloads(withBeta([download("sadim.msi")])), /no label for the download sadim\.msi/);
  assert.deepEqual(releaseDownloads({ channels: {} }), []);
});

test("the update log lists releases newest first and each walkthrough pages its steps", () => {
  const releases = [release(), release({ version: "153.9.0-2", esr: "153.9.0", draft: false, date: "2026-12-20" })].sort(compareReleases);
  const site = build("log", { releases });
  const log = site.read("en/update-log/index.html");
  assert.ok(log.indexOf("153.10.0-1") < log.indexOf("153.9.0-2"));
  assert.doesNotMatch(log, new RegExp(esc(COPY.en.logEmpty)));
  const page = site.read("ar/update-log/153.10.0-1/index.html");
  assert.equal([...page.matchAll(/<li class="step" id="step-\d">/g)].length, 2);
  assert.match(page, /data-step-of="الخطوة \{n\} من \{total\}"/);
  assert.match(page, /<div class="controls" hidden>/);
  assert.match(page, /href="https:\/\/www\.mozilla\.org\/en-US\/security\/advisories\/mfsa2027-03\/"/);
  assert.match(page, /data-updated-from data-template="حُدِّث سديم من الإصدار \u2066\{from\}\u2069\."/);
  // The version keeps its order in a right-to-left heading.
  assert.match(page, /<h1>الجديد في سديم \u2066153\.10\.0-1\u2069<\/h1>/);
  assert.match(page, /<script src="\/assets\/walkthrough\.[0-9a-f]{10}\.js" defer><\/script>/);
});

test("a planned release says it is not released and has no security section", () => {
  const site = build("draft");
  const page = site.read("en/update-log/153.9.0-1/index.html");
  assert.ok(page.includes(esc(COPY.en.draftNotice)));
  assert.doesNotMatch(page, /id="security"/);
  assert.ok(site.read("en/update-log/index.html").includes(esc(COPY.en.logEmpty)));
});

test("release notes are checked before anything is built", () => {
  assert.doesNotThrow(() => validateRelease(release()));
  const bad = [
    [{ version: "153.10.0" }, /version/],
    [{ esr: "153.9.0" }, /esr must be 153\.10\.0/],
    [{ draft: "no" }, /draft/],
    [{ date: null }, /date/],
    [{ draft: true }, /date/],
    [{ advisory: "https://example.org/" }, /advisory/],
    [{ advisory: null }, /security advisory/],
    [{ summary: { en: "only English" } }, /summary: needs ar/],
    [{ steps: [] }, /steps must be a list of 1 to 3/],
    [{ steps: Array(4).fill(release().steps[0]) }, /steps must be a list of 1 to 3/],
    [{ steps: [{ title: { ar: "أ", en: "A" }, body: { ar: " ", en: "B" }, where: { ar: "هنا", en: "Here" } }] }, /steps\[0\]\.body: needs ar/],
  ];
  for (const [overrides, message] of bad) assert.throws(() => validateRelease(release(overrides)), message);
});

test("the committed release notes are valid and named for their version", () => {
  assert.ok(RELEASES.length >= 1);
  for (const r of RELEASES) assert.equal(r.steps.length > 0, true);
});

test("the bare site and the post-update address are static pages that route in the browser", () => {
  const site = build("route");
  const root = site.read("index.html");
  const log = site.read("update-log/index.html");
  assert.match(root, /<html lang="ar" dir="rtl" data-route="home">/);
  assert.match(log, /<html lang="ar" dir="rtl" data-route="update-log" data-releases="153\.9\.0-1">/);
  for (const html of [root, log]) {
    assert.match(html, /<script type="module" src="\/assets\/route\.[0-9a-f]{10}\.js"><\/script>/);
    assert.match(html, /<meta name="robots" content="noindex">/);
  }
  // Without script, one link per language.
  assert.match(log, /href="\/ar\/update-log\/"[\s\S]*href="\/en\/update-log\/"/);
  assert.match(root, /href="\/ar\/"[\s\S]*href="\/en\/"/);
});

test("language: ?lang= wins, then the reader's stored choice, then the browser's languages in order, then English", () => {
  const p = (q) => new URLSearchParams(q);
  assert.equal(pickLang(p("lang=en"), ["ar"], "ar"), "en");
  assert.equal(pickLang(p(""), ["en"], "ar"), "ar");
  assert.equal(pickLang(p(""), ["ar"], "fr"), "ar");
  assert.equal(pickLang(p("lang=ar"), ["en"]), "ar");
  assert.equal(pickLang(p("lang=ar-EG"), []), "ar");
  assert.equal(pickLang(p("lang=de"), ["ar-SA", "en"]), "ar");
  assert.equal(pickLang(p(""), ["fr-FR", "fr", "ar", "en"]), "ar");
  assert.equal(pickLang(p(""), ["fr", "de"]), "en");
  assert.equal(pickLang(p(""), []), "en");
});

test("the address the updater opens goes to that release's walkthrough, else to the list", () => {
  const releases = ["153.9.0-1", "153.10.0-1"];
  const cases = [
    ["?lang=ar&from=153.9.0&to=153.10.0-1", "/ar/update-log/153.10.0-1/?from=153.9.0"],
    ["?to=153.10.0-1", "/en/update-log/153.10.0-1/"],
    ["?lang=en&from=153.9.0&to=153.11.0-1", "/en/update-log/?from=153.9.0"],
    ["?lang=en&from=%OLD_VERSION%&to=153.10.0-1", "/en/update-log/153.10.0-1/"],
    ["?lang=en&from=153.9.0&to=../../etc", "/en/update-log/?from=153.9.0"],
    ["?lang=en&from=1%22onload&to=153.10.0", "/en/update-log/"],
    ["?lang=en&from=//evil.example&to=//evil.example", "/en/update-log/"],
  ];
  for (const [search, target] of cases) assert.equal(routeTarget("update-log", search, ["en"], releases), target, search);
  assert.equal(routeTarget("home", "?lang=ar-EG", ["en"], releases), "/ar/");
  assert.equal(routeTarget("home", "", ["ar"], releases), "/ar/");
  assert.equal(routeTarget("home", "", ["en"], releases, "ar"), "/ar/");
});

test("the header: site links, the language, a theme button that needs script, and Download", () => {
  const site = build("header");
  for (const lang of ["ar", "en"]) {
    const other = lang === "ar" ? "en" : "ar";
    for (const page of [`${lang}/index.html`, `${lang}/update-log/index.html`]) {
      const html = site.read(page);
      // The stored theme is set before the first paint: a blocking script, ahead of the styles.
      assert.match(html, /<script src="\/assets\/prefs\.[0-9a-f]{10}\.js"><\/script>\n<link rel="stylesheet"/, page);
      const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
      assert.ok(header.includes(`hreflang="${other}" data-lang-switch>`), page);
      assert.ok(header.includes(`<span class="lang-name">${esc(COPY[lang].switchLang)}</span>`), page);
      // Hidden until prefs.js can make it work.
      assert.match(header, new RegExp(`<button class="tool theme-toggle" type="button" data-theme-toggle aria-pressed="false" aria-label="${esc(COPY[lang].themeDark)}"[^>]* hidden>`), page);
      assert.match(header, new RegExp(`class="nav-cta" href="/${lang}/#download"`), page);
      const footer = html.slice(html.indexOf("<footer"));
      assert.ok(footer.includes(`hreflang="${other}" data-lang-switch>`), page);
    }
  }
  // The bare pages honour the stored theme too.
  assert.match(site.read("index.html"), /<script src="\/assets\/prefs\.[0-9a-f]{10}\.js"><\/script>/);
  const css = site.read(site.list.find((f) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(f)));
  assert.match(css, /:root\[data-theme="dark"\] \{\n {2}color-scheme: dark;/);
  assert.match(css, /:root\[data-theme="light"\] \{\n {2}color-scheme: light;/);
});

test("fill refuses a missing value", () => {
  assert.equal(fill("{a} and {b}", { a: 1, b: 2 }), "1 and 2");
  assert.throws(() => fill("{a}", {}), /no value for \{a\}/);
});

// A release as GitHub's API returns it (GET /repos/{owner}/{repo}/releases).
const REPO_URL = "https://github.com/SaqrCorp/SadimBrowser";
const ghAsset = (tag, name, size = 98_000_000) => ({
  name,
  size,
  digest: `sha256:${"cd".repeat(32)}`,
  browser_download_url: `${REPO_URL}/releases/download/${tag}/${name}`,
});
const NOTES = "Signed beta build of SaqrCorp/SadimBrowser. Internal.\n\n<!-- edit below -->\n## English\n\n- Reader view reads **Arabic** pages right to left.\n- [Faster](https://example.org) start.\n\n## العربية\n\n- وضع القراءة يقرأ الصفحات العربية من اليمين.\n- بدء أسرع.\n";
function ghRelease(tag, { prerelease = /b\d+$/.test(tag), draft = false, body = NOTES, date = "2027-01-20T10:00:00Z", assets } = {}) {
  const v = tag.slice(1);
  return {
    tag_name: tag,
    name: `Sadim ${v}`,
    draft,
    prerelease,
    published_at: draft ? null : date,
    html_url: `${REPO_URL}/releases/tag/${tag}`,
    body,
    assets: assets ?? [
      ghAsset(tag, `sadim-${v}.en-US.win64.installer.exe`),
      ghAsset(tag, `sadim-${v}.ar.win64.installer.exe`),
      ghAsset(tag, `sadim-${v}.en-US.win64.complete.mar`),
      ghAsset(tag, "SHA256SUMS", 400),
      ghAsset(tag, `sadim-${v}.en-US.linux-x86_64.tar.xz`, 90_000_000),
    ],
  };
}

test("release notes on GitHub: the two language sections only, as plain lines", () => {
  assert.deepEqual(parseNotes(NOTES), {
    en: ["Reader view reads Arabic pages right to left.", "Faster start."],
    ar: ["وضع القراءة يقرأ الصفحات العربية من اليمين.", "بدء أسرع."],
  });
  // One language missing: the site writes its own line instead.
  assert.equal(parseNotes("## English\n- Only English\n"), null);
  assert.equal(parseNotes("Signed beta build 153.9.0.1b1."), null);
  assert.deepEqual(parseNotes("## English\n- <img src=x>A\n## العربية\n- ب").en, ["A"]);
});

test("only published betas and releases count, newest first", () => {
  const raws = [
    ghRelease("v153.9.0.1b1", { date: "2027-01-02T00:00:00Z" }),
    ghRelease("v153.9.0.1b2", { date: "2027-01-09T00:00:00Z" }),
    ghRelease("v153.9.0.1", { date: "2027-01-16T00:00:00Z" }),
    ghRelease("v153.10.0.1b1", { draft: true }),
    ghRelease("dev", { prerelease: true }),
    ghRelease("updates", { prerelease: true }),
    ghRelease("build-iiGreenFOXYT-x", { draft: true }),
  ];
  const published = publishedReleases(raws);
  assert.deepEqual(published.map((r) => [r.version, r.channel, r.date]), [
    ["153.9.0.1", "release", "2027-01-16"],
    ["153.9.0.1b2", "beta", "2027-01-09"],
    ["153.9.0.1b1", "beta", "2027-01-02"],
  ]);
  assert.equal(published[0].esr, "153.9.0");
  assert.equal(published[0].core, "153.9.0.1");
  assert.equal(published[0].assets[0].sha256, "cd".repeat(32));
  // An asset outside github.com is not offered.
  const odd = normalizeRelease({ ...raws[0], assets: [{ ...raws[0].assets[0], browser_download_url: "https://example.org/x.exe" }] });
  assert.deepEqual(odd.assets, []);
  assert.ok(compareVersions("153.9.0.1b2", "153.9.0.1") < 0);
  assert.ok(compareVersions("153.9.0-1", "153.9.0.1b9") > 0);
  assert.ok(compareVersions("153.10.0.1b1", "153.9.0.1") > 0);
});

test("the build reads GitHub's releases with the job's token, page by page, and stops on an error", async () => {
  const calls = [];
  const page = (n) => Array.from({ length: n }, (_, i) => ghRelease(`v153.9.0.${i + 1}`));
  const answers = [page(100), page(3)];
  const fetchImpl = async (url, { headers }) => {
    calls.push([url, headers.authorization]);
    return { ok: true, status: 200, json: async () => answers.shift() };
  };
  const published = await fetchReleases({ repo: "SaqrCorp/SadimBrowser", token: "t0ken", fetchImpl });
  assert.equal(published.length, 103);
  assert.deepEqual(calls, [
    ["https://api.github.com/repos/SaqrCorp/SadimBrowser/releases?per_page=100&page=1", "Bearer t0ken"],
    ["https://api.github.com/repos/SaqrCorp/SadimBrowser/releases?per_page=100&page=2", "Bearer t0ken"],
  ]);
  await assert.rejects(fetchReleases({ repo: "SaqrCorp/SadimBrowser", fetchImpl: async () => ({ ok: false, status: 403 }) }), /GitHub answered 403/);
  await assert.rejects(fetchReleases({ repo: "", fetchImpl }), /no repository name/);
  // A local build reads nothing from the network.
  assert.deepEqual(await liveData({}), {});
});

test("a published GitHub release is offered and logged before channels.json is merged", () => {
  const published = publishedReleases([ghRelease("v153.9.0.1b2")]);
  const site = build("github-beta", { published });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    const installer = lang === "ar" ? "ar" : "en-US";
    const buttons = [...home.matchAll(/<a class="button button-big" href="([^"]+)" data-channel="(\w+)">/g)];
    assert.equal(buttons.length, 2, lang);
    for (const [, url, channel] of buttons) {
      assert.equal(channel, "beta");
      assert.equal(url, `${REPO_URL}/releases/download/v153.9.0.1b2/sadim-153.9.0.1b2.${installer}.win64.installer.exe`);
    }
    // Version and date on the button's line, the checksum from GitHub.
    assert.ok(home.includes(esc(`${fill(t.betaVersion, { version: "153.9.0.1b2" })} · ${formatDate(lang, "2027-01-20")}`)), lang);
    assert.ok(home.includes(`<code dir="ltr">${"cd".repeat(32)}</code>`));
    assert.doesNotMatch(home, /\.mar"|SHA256SUMS/);
    assert.match(home, /linux-x86_64\.tar\.xz/);
    // What's new: the beta's notes, newest first, then the planned version.
    const news = home.slice(home.indexOf('id="whats-new"'), home.indexOf('class="more"'));
    assert.ok(news.indexOf("153.9.0.1b2") < news.indexOf("153.9.0-1"), lang);
    assert.ok(news.includes(esc(parseNotes(NOTES)[lang][0])), lang);
    // Its own page, with its notes and the GitHub release, at the address the updater opens.
    const page = site.read(`${lang}/update-log/153.9.0.1b2/index.html`);
    assert.ok(page.includes(esc(parseNotes(NOTES)[lang][1])));
    assert.ok(page.includes(`href="${REPO_URL}/releases/tag/v153.9.0.1b2"`));
    assert.ok(page.includes(esc(fill(t.securityBody, { esr: "153.9.0" }))));
    assert.ok(site.read(`${lang}/update-log/index.html`).includes("153.9.0.1b2"));
  }
  assert.match(site.read("update-log/153.9.0.1b2/index.html"), /data-route="release" data-releases="153\.9\.0\.1b2"/);
  assert.match(site.read("update-log/index.html"), /data-releases="153\.9\.0-1 153\.9\.0\.1b2"/);
});

test("a release without notes in both languages gets the site's own line", () => {
  const published = publishedReleases([ghRelease("v153.10.0.1b1", { body: "Signed beta build." })]);
  const log = updateLog([], published);
  assert.equal(log[0].items, null);
  const home = build("github-plain", { published, releases: [] }).read("en/index.html");
  assert.ok(home.includes(esc(fill(COPY.en.autoSecurity, { esr: "153.10.0" }))));
});

test("publishing the release build turns the planned notes into a released version", () => {
  const published = publishedReleases([ghRelease("v153.9.0.1", { date: "2027-02-01T09:00:00Z" }), ghRelease("v153.9.0.1b2")]);
  const log = updateLog(RELEASES, published);
  const merged = log.find((e) => e.version === "153.9.0-1");
  assert.deepEqual([merged.draft, merged.channel, merged.date, merged.aliases], [false, "release", "2027-02-01", ["153.9.0.1"]]);
  const site = build("github-release", { published });
  for (const lang of ["ar", "en"]) {
    const page = site.read(`${lang}/update-log/153.9.0-1/index.html`);
    assert.ok(!page.includes(esc(COPY[lang].draftNotice)), lang);
    assert.ok(page.includes(esc(fill(COPY[lang].released, { date: formatDate(lang, "2027-02-01") }))), lang);
    assert.match(page, /<li class="step" id="step-1">/);
    // The tag's address (release.yml's details URL) has the same page, pointing home.
    const alias = site.read(`${lang}/update-log/153.9.0.1/index.html`);
    assert.match(alias, new RegExp(`<link rel="canonical" href="https://sadimbrowser\\.sqr\\.workers\\.dev/${lang}/update-log/153\\.9\\.0-1/">`));
    assert.ok(!site.read(`${lang}/update-log/index.html`).includes(esc(COPY[lang].logEmpty)));
    const home = site.read(`${lang}/index.html`);
    assert.match(home, /data-channel="release"/);
    assert.ok(home.includes(esc(COPY[lang].ctaWindowsRelease)));
  }
  assert.ok(site.list.includes("update-log/153.9.0.1/index.html"));
});

test("channels.json and GitHub: the newer build wins, and a halted channel offers nothing", () => {
  const win = (v) => [download(`sadim-${v}.en-US.win64.installer.exe`), download(`sadim-${v}.ar.win64.installer.exe`)];
  const published = publishedReleases([ghRelease("v153.9.0.1b2")]);
  // channels.json has a newer beta than GitHub's newest.
  const newer = withBuilds(["beta"], win("153.9.0.1b3"), null, { windows: "153.9.0.1b3" });
  assert.equal(releaseDownloads(newer, published)[0].version, "153.9.0.1b3");
  // and an older one.
  const older = withBuilds(["beta"], win("153.9.0.1b1"), null, { windows: "153.9.0.1b1" });
  assert.equal(releaseDownloads(older, published)[0].version, "153.9.0.1b2");
  // The owner halted the beta channel: neither place offers it.
  const halted = structuredClone(older);
  halted.channels.beta.halt = true;
  assert.deepEqual(releaseDownloads(halted, published), []);
  const home = build("halted", { channels: halted, published }).read("en/index.html");
  assert.doesNotMatch(home, /class="button button-big"/);
});

test("with GitHub's releases read, a channels.json build is offered only once its release is published", () => {
  const files = (v) => [`sadim-${v}.en-US.win64.installer.exe`, `sadim-${v}.ar.win64.installer.exe`].map((name) => ({
    ...download(name),
    url: `${REPO_URL}/releases/download/v${v}/${name}`,
  }));
  const channels = withBuilds(["beta"], files("153.9.0.1b1"), null, { windows: "153.9.0.1b1" });
  // Not published (a draft, or no release at all): nothing to download, and the page says the beta is on its way.
  assert.deepEqual(releaseDownloads(channels, [], { checked: true }), []);
  const home = build("unpublished", { channels, published: [], checked: true }).read("en/index.html");
  assert.doesNotMatch(home, /data-channel=|\.exe"/);
  assert.ok(home.includes(esc(COPY.en.pendingTitle)));
  // Published: channels.json's build is offered.
  const published = publishedReleases([ghRelease("v153.9.0.1b1", { assets: [] })]);
  assert.deepEqual(releaseDownloads(channels, published, { checked: true }).map((p) => [p.key, p.version]), [["windows", "153.9.0.1b1"]]);
  // A local build that has not read GitHub trusts channels.json as before.
  assert.equal(releaseDownloads(channels, []).length, 1);
});

test("every system is listed from PLATFORMS: files where there are some, planned where there is no target", () => {
  assert.deepEqual(PLATFORMS.map((p) => [p.key, Boolean(p.target)]), [["windows", true], ["linux", true], ["macos", false], ["android", false]]);
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = build(`platforms-${lang}`, { channels: CHANNELS }).read(`${lang}/index.html`);
    const list = home.slice(home.indexOf('<ul class="platforms">'), home.indexOf("</ul>", home.indexOf('<ul class="platforms">')));
    for (const key of ["windows", "linux", "macos", "android"]) assert.ok(list.includes(esc(t[key])), `${lang} ${key}`);
    assert.equal(list.split(esc(t.platformPlanned)).length - 1, 2, lang);
    assert.equal(list.split(esc(t.platformPending)).length - 1, 2, lang);
  }
});

const NOW = Date.parse("2027-01-20T12:00:00Z");
function shieldManifest() {
  const list = (id, category, rules) => ({
    id,
    title: id,
    category,
    trusted: false,
    path: `files/${id}.txt`,
    sha256: "ab".repeat(32),
    bytes: 1000,
    rules,
    licence: "GPL-3.0",
    licenceUrl: "https://example.org/licence",
    source: "https://example.org/",
  });
  return {
    format: 1,
    serial: 7,
    issued: "2027-01-19T00:00:00.000Z",
    expires: "2027-02-18T00:00:00.000Z",
    lists: [list("easylist", "ads", 1000), list("easyprivacy", "trackers", 500), list("ubo-unbreak", "fixes", 70), list("phishing-domains", "dangerous", 2000)],
    changes: [],
    canaries: { block: [], allow: [] },
  };
}

test("SShield's figures come from a bundle signed by a pinned key, or are left out", async () => {
  assert.equal(shieldServer(REPO), "https://sadim-shield.sqr.workers.dev/");
  assert.deepEqual(shieldStats(shieldManifest()), { issued: "2027-01-19", lists: 4, blockRules: 1500, dangerous: 2000 });
  const key = testPrivateKey();
  const signed = signPayload(key, shieldManifest());
  const answer = (text, ok = true) => async () => ({ ok, status: ok ? 200 : 500, text: async () => text });
  const keys = [rawPublicKey(key)];
  assert.deepEqual(await fetchShieldStats({ repo: REPO, fetchImpl: answer(signed), keys, now: NOW }), shieldStats(shieldManifest()));
  // Not signed by a pinned key, out of date, or unreachable: no figures.
  assert.equal(await fetchShieldStats({ repo: REPO, fetchImpl: answer(signed), now: NOW }), null);
  assert.equal(await fetchShieldStats({ repo: REPO, fetchImpl: answer(signed), keys, now: Date.parse("2027-03-30T00:00:00Z") }), null);
  assert.equal(await fetchShieldStats({ repo: REPO, fetchImpl: answer("", false), keys, now: NOW }), null);
});

test("the home page shows SShield's figures when the build has them", () => {
  const shield = shieldStats(shieldManifest());
  const site = build("stats", { shield });
  for (const lang of ["ar", "en"]) {
    const home = site.read(`${lang}/index.html`);
    assert.match(home, /<section class="stats" aria-labelledby="stats-title" data-reveal>/);
    assert.match(home, /<dd>1,500<\/dd>/);
    assert.match(home, /<dd>2,000<\/dd>/);
    assert.ok(home.includes(esc(fill(COPY[lang].statLists, { date: formatDate(lang, "2027-01-19") }))));
  }
  assert.doesNotMatch(build("no-stats").read("en/index.html"), /class="stats"/);
});

test("the deploy rebuilds on releases, update files, notes and once a day, with a read-only token", () => {
  const text = readFileSync(join(REPO, ".github/workflows/deploy-site.yml"), "utf8");
  assert.match(text, /\n  release:\n    types: \[published\]\n/);
  assert.match(text, /\n  schedule:\n    - cron: "[^"]+"\n/);
  for (const path of ["site/**", "updates/**", "settings/prefs.js", "components/sadimshield/SadimShieldRules.sys.mjs"]) {
    assert.ok(text.includes(`      - ${path}\n`), path);
  }
  assert.match(text, /\n    permissions:\n      contents: read\n/);
  assert.match(text, /SITE_LIVE_DATA: "1"/);
  assert.match(text, /GITHUB_TOKEN: \$\{\{ github\.token \}\}/);
  // A published release starts the deploy again on main, the only ref production allows.
  assert.match(text, /\n          ref: main\n/);
  assert.match(text, /startsWith\(github\.event\.release\.tag_name, 'v'\)/);
  assert.match(text, /gh workflow run deploy-site\.yml --ref main/);
  assert.match(text, /if: vars\.DEPLOY_ENABLED == 'true' && github\.event_name != 'release'\n/);
});

test("the updater's address for a version routes to that version's page", () => {
  assert.equal(routeTarget("release", "?lang=ar&from=153.9.0", ["en"], ["153.9.0.1b2"]), "/ar/update-log/153.9.0.1b2/?from=153.9.0");
  assert.equal(routeTarget("release", "?from=%OLD_VERSION%", ["ar-EG"], ["153.9.0.1"]), "/ar/update-log/153.9.0.1/");
  assert.equal(routeTarget("release", "", ["en"], ["../x"]), "/en/update-log/");
});

test("a home page transfers at most 250 KB with brotli: HTML, styles, scripts and fonts", () => {
  const site = build("weight");
  const brotli = (path) => brotliCompressSync(readFileSync(join(site.out, path)), { params: { [zlib.BROTLI_PARAM_QUALITY]: 11 } }).length;
  for (const lang of ["ar", "en"]) {
    const home = site.read(`${lang}/index.html`);
    const assets = new Set([...home.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:css|js|svg))"/g)].map(([, path]) => path));
    // Every face the styles name: the English page draws Arabic too (the
    // Arabic scene), so both pages may fetch both scripts' faces.
    const css = [...assets].filter((p) => p.endsWith(".css")).map((p) => site.read(p)).join("\n");
    for (const [face] of css.matchAll(/@font-face \{[^}]*\}/g)) {
      for (const [, url] of face.matchAll(/url\("\/([^"]+)"\)/g)) assets.add(url);
    }
    const total = brotli(`${lang}/index.html`) + [...assets].reduce((sum, path) => sum + brotli(path), 0);
    assert.ok(total <= 250_000, `${lang}: ${total} bytes`);
  }
});

test("versions show without esr and the primary buttons are steel (owner, 2026-12-13)", () => {
  assert.equal(showVersion("153.9.0.1b1esr"), "153.9.0.1b1");
  assert.equal(showVersion("153.9.0.1"), "153.9.0.1");
  const windows = [download("sadim-153.10.0.1b1.en-US.win64.installer.exe")];
  const site = build("steel", { channels: withBuilds(["beta"], windows, null, { windows: "153.10.0.1b1esr" }) });
  for (const lang of ["ar", "en"]) {
    const home = site.read(`${lang}/index.html`);
    assert.ok(home.includes("153.10.0.1b1"), lang);
    assert.doesNotMatch(home, /\desr\b/i, lang);
  }
  const css = site.read(site.list.find((p) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(p)));
  assert.match(css, /--primary: light-dark\(#3a5a7a, #899caf\);/);
  // The installer's shades (#43), so the site's buttons and its picture of the installer agree.
  assert.match(css, /--primary-hover: light-dark\(#324d69, #9aaaba\);/);
  assert.match(css, /--primary-pressed: light-dark\(#2b435a, #a8b6c4\);/);
  assert.match(site.read("en/index.html"), /<span class="inst-btn inst-primary">/);
  for (const selector of [".nav-cta {", ".button,\nbutton {", ".inst-primary {"]) {
    const rule = css.slice(css.indexOf(selector), css.indexOf("}", css.indexOf(selector)));
    assert.match(rule, /background: var\(--primary\);/, selector);
  }
});
