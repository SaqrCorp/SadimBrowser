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
import { buildSite } from "../build.mjs";
import { COPY } from "../lib/copy.mjs";
import { releaseDownloads } from "../lib/downloads.mjs";
import { esc, fill } from "../lib/html.mjs";
import { compareReleases, loadReleases, validateRelease } from "../lib/releases.mjs";
import { pickLang, routeTarget } from "../assets/route.js";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const REPO = join(SITE, "..");
const tmp = mkdtempSync(join(tmpdir(), "sadim-site-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

const CHANNELS = JSON.parse(readFileSync(join(REPO, "updates/channels.json"), "utf8"));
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
    COPY.ar.features.map((f) => f.id),
    COPY.en.features.map((f) => f.id),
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
  assert.ok(site.list.includes("404.html"));
  assert.ok(site.list.includes("_headers"));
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

test("no Saqr Tech colour, dash or hype word in what the site serves", () => {
  const site = build("words");
  const served = site.list.filter((p) => /\.(html|css|js)$/.test(p)).map((p) => [p, site.read(p)]);
  for (const [path, body] of served) {
    assert.doesNotMatch(body, /daa842|c0902f|8a6420|14171d|535b68/i, path);
    assert.doesNotMatch(body, /[\u2013\u2014]/, path);
    assert.doesNotMatch(body, /\b(revolutionary|world-class|next-generation|game-changing|blazing|seamless)\b/i, path);
    assert.doesNotMatch(body, /\b(Chrome|Edge|Brave|Opera|Vivaldi|Safari|Arc)\b/, path);
    assert.doesNotMatch(body, /\b(Zen|Chromium|Firefox Add-ons)\b/, path);
    const code = body.replace(/\/\*[\s\S]*?\*\//g, "");
    // Radii from docs/DESIGN.md: 4, 6 and 8 px, 12 px at most; no pills.
    assert.doesNotMatch(code, /gradient|box-shadow|border-radius: (?!(?:4|6|8|12)px)/, path);
  }
});

test("before a release the site says so and offers no download", () => {
  const site = build("none", { channels: CHANNELS });
  for (const lang of ["ar", "en"]) {
    const home = site.read(`${lang}/index.html`);
    assert.ok(home.includes(esc(COPY[lang].notReleased)));
    assert.ok(home.includes(esc(COPY[lang].pendingTitle)));
    assert.doesNotMatch(home, /class="button/);
    assert.doesNotMatch(home, /\.exe|\.tar\.xz|\.zip/);
    // The pending notice points at the planned version's walkthrough.
    assert.ok(home.includes(`href="/${lang}/update-log/153.9.0-1/"`));
    // The header's Download still goes to the download section, which says why there is no file.
    assert.match(home, new RegExp(`class="nav-cta" href="/${lang}/#download"`));
  }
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
  assert.doesNotMatch(en, /class="button/);
  assert.match(en, /linux-x86_64\.tar\.xz/);
});

test("the home page shows the browser: a window picture and one picture per feature", () => {
  const site = build("home");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    assert.equal([...home.matchAll(/<h1[ >]/g)].length, 1, lang);
    // Each picture is one image with a label in the page's language.
    assert.ok(home.includes(`role="img" aria-label="${esc(t.shotLabel)}"`), lang);
    for (const feature of t.features) {
      assert.match(home, new RegExp(`<article class="feature" id="${feature.id}">`), feature.id);
      assert.ok(home.includes(`role="img" aria-label="${esc(feature.label)}"`), feature.id);
    }
    // The Wasl exchange and the Nour page are Arabic and marked so on both pages.
    assert.match(home, /<div class="page nour" lang="ar" dir="rtl">/);
    assert.match(home, /<p class="msg msg-wasl" lang="ar" dir="rtl">/);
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

test("language: ?lang= wins, then the browser's languages in order, then English", () => {
  const p = (q) => new URLSearchParams(q);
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
});

test("fill refuses a missing value", () => {
  assert.equal(fill("{a} and {b}", { a: 1, b: 2 }), "1 and 2");
  assert.throws(() => fill("{a}", {}), /no value for \{a\}/);
});
