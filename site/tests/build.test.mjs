// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test site/tests/*.test.mjs (Node 24, no packages).
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { runInNewContext } from "node:vm";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants as zlib } from "node:zlib";
import { buildSite, liveData } from "../build.mjs";
import { COPY } from "../lib/copy.mjs";
import { PLATFORMS, releaseDownloads } from "../lib/downloads.mjs";
import { fetchReleases, normalizeRelease, parseNotes, publishedReleases } from "../lib/github.mjs";
import { esc, fill, formatDate, formatNumber, showVersion } from "../lib/html.mjs";
import { scene } from "../lib/icons.mjs";
import { PAGE_UPDATED, PRIVACY_UPDATED, SHOTS, sitemap } from "../lib/pages.mjs";
import { compareReleases, compareVersions, loadReleases, updateLog, validateRelease } from "../lib/releases.mjs";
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

// The scene each of the home page's features plays (pages.mjs SCENE).
const SCENES = { blocked: "sshield", tabs: "tabs", tor: "tor" };

// The keys and list lengths of a string tree, with every leaf as "".
function shape(value) {
  if (typeof value === "string") return "";
  if (Array.isArray(value)) return value.map(shape);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]).sort(([a], [b]) => a.localeCompare(b)));
}

test("both languages have the same strings", () => {
  assert.deepEqual(shape(COPY.ar), shape(COPY.en));
  const ids = (lang) => [...COPY[lang].features, ...COPY[lang].everything].map((x) => [x.id, x.shot ?? ""].join());
  assert.deepEqual(ids("ar"), ids("en"));
  for (const [key, value] of Object.entries(COPY.en)) {
    const placeholders = (s) => JSON.stringify(s).match(/\{\w+\}/g)?.sort() ?? [];
    assert.deepEqual(placeholders(COPY.ar[key]), placeholders(value), key);
  }
});

test("every page exists in Arabic and English with its language and direction", () => {
  const site = build("pages");
  for (const lang of ["ar", "en"]) {
    for (const page of [`${lang}/index.html`, `${lang}/features/index.html`, `${lang}/download/index.html`, `${lang}/privacy/index.html`, `${lang}/update-log/index.html`, `${lang}/update-log/153.9.0-1/index.html`]) {
      const html = site.read(page);
      assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`), page);
      assert.match(html, /<link rel="alternate" hreflang="ar" href="https:\/\/sadim\.saqrcorp\.tech\/ar\//, page);
      assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/sadim\.saqrcorp\.tech\/en\//, page);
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
    // The site's header, the site's drawing of a page that is not there,
    // then Home and Download.
    assert.match(html, /<header class="bar">/);
    assert.match(html, /<div class="ill-card">\n<svg class="ill art art-lost" aria-hidden="true" focusable="false"/);
    assert.match(html, new RegExp(`<a class="button" href="/${lang}/">`));
    assert.match(html, new RegExp(`<a class="button button-quiet" href="/${lang}/download/">`));
    assert.doesNotMatch(html, new RegExp(`lang="${other}"|href="/${other}/`));
  }
  assert.match(site.read("ar/404.html"), /الصفحة غير موجودة/);
  assert.doesNotMatch(site.read("ar/404.html"), /Page not found/);
  assert.match(site.read("en/404.html"), /Page not found/);
  assert.doesNotMatch(site.read("en/404.html"), /الصفحة غير موجودة/);
});

test("the website's drawings are plain line drawings, each where its page needs it", () => {
  // Every file in site/drawings: Saqr Icons' line (square caps), the six
  // classes only, no text, no style, script or link, at most 4 KB, and a
  // right to left file only for a drawing that points a direction
  // (docs/design/ILLUSTRATIONS.md section 10).
  const dir = join(SITE, "drawings");
  const names = readdirSync(dir).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort();
  const facing = ["changes", "trackers", "trackers-row"];
  assert.deepEqual(names, [...facing, ...facing.map((n) => `${n}-rtl`), "download", "lost", "mark", "not-yet", "stack", "windows-warn"].sort());
  for (const name of names) {
    const svg = readFileSync(join(dir, `${name}.svg`), "utf8");
    assert.ok(Buffer.byteLength(svg) <= 4096, name);
    assert.match(svg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[\d. ]+" fill="none" stroke-width="[\d.]+" stroke-linecap="square"/, name);
    assert.doesNotMatch(svg, /<(?:style|script|text|image|a)\b|href=|url\(|gradient/i, name);
    for (const [, cls] of svg.matchAll(/class="([^"]+)"/g)) assert.match(cls, /^[stuvfb](?: [stuvfb])?$/, name);
    if (name.endsWith("-rtl")) assert.match(svg, /<g transform="matrix\(-1 0 0 1 [\d.]+ 0\)">/, name);
    // Its beats (site.css, Motion): each moving part names how it arrives
    // (data-act: it rises, or it flies in along its line from the inline
    // end) and its place in the story (data-step 0 to 7, so the story ends
    // within five seconds). The windows behind the stage's window and the
    // mark are its backdrop and have none; nothing answers a hover.
    const acts = [...svg.matchAll(/<[a-z]+\b[^>]*\bdata-act="([a-z]+)"[^>]*>/g)];
    assert.equal(acts.length > 0, !["stack", "mark"].includes(name), name);
    for (const [tag, act] of acts) {
      assert.ok(["rise", "fly"].includes(act), `${name} ${act}`);
      assert.match(tag, /\bdata-step="[0-7]"/, `${name} ${tag}`);
    }
    assert.equal((svg.match(/data-step=/g) ?? []).length, acts.length, name);
    assert.doesNotMatch(svg, /data-hover/, name);
  }
  const site = build("drawings");
  for (const lang of ["en", "ar"]) {
    const rtl = lang === "ar" ? "-rtl" : "";
    const home = site.read(`${lang}/index.html`);
    const has = (html, name, cls, story = false) => html.includes(readFileSync(join(dir, `${name}.svg`), "utf8").match(/<svg[^>]*>/)[0].replace("<svg", `<svg class="ill art ${cls}" aria-hidden="true" focusable="false"${story ? " data-story" : ""}`));
    const stage = home.slice(home.indexOf('<figure class="stage">'), home.indexOf("</figure>", home.indexOf('<figure class="stage">')));
    // The stage: windows and the mark behind the window, and what the site
    // panel stopped beside it, with the count its screenshot shows.
    const count = formatNumber(lang, 3);
    assert.ok(COPY[lang].everything.find((f) => f.id === "site").alt.includes(count), lang);
    for (const [name, cls] of [["stack", "art-stack"], ["mark", "art-mark"], [`trackers-row${rtl}`, "art-row"]]) assert.ok(has(stage, name, cls), `${lang} ${name}`);
    const piece = stage.slice(stage.indexOf('<div class="piece" data-story data-beat>'));
    assert.ok(piece.includes(`<div class="stopped stopped-side" aria-hidden="true"><span class="stopped-count" data-beat>${count}</span>`), lang);
    assert.ok(has(piece, `trackers${rtl}`, "art-side") && piece.includes(`matrix(-1 0 0 1 180 0)`) === Boolean(rtl), lang);
    assert.ok(has(home, `changes${rtl}`, "art-changes", true) && has(home, "download", "art-download", true), lang);
    assert.ok(has(site.read(`${lang}/download/index.html`), "download", "art-box", true), lang);
  }
  for (const lang of ["en", "ar"]) assert.ok(site.read(`${lang}/404.html`).includes('<svg class="ill art art-lost" aria-hidden="true" focusable="false" data-story'), lang);
});

test("the site loads nothing from another origin and has no inline script or style", () => {
  const site = build("origin");
  for (const path of site.list.filter((p) => p.endsWith(".html"))) {
    const html = site.read(path);
    // The one inline script is schema.org data, which browsers never run.
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc="\/assets\/)(?! type="application\/ld\+json">)/, path);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)) JSON.parse(json);
    assert.doesNotMatch(html, /\sstyle=|<style/, path);
    for (const [tag] of html.matchAll(/<(?:script|img|link)\b[^>]*>/g)) {
      if (/rel="(?:alternate|canonical)"/.test(tag)) continue;
      assert.doesNotMatch(tag, /(?:src|href)="(?:https?:)?\/\//, `${path}: ${tag}`);
    }
  }
  assert.match(site.read("_headers"), /Content-Security-Policy: default-src 'none'; script-src 'self'/);
  // No video or audio anywhere: the home page's scenes are drawn in the page.
  assert.match(site.read("_headers"), /manifest-src 'self'; base-uri 'none';/);
  assert.doesNotMatch(site.read("_headers"), /media-src/);
});

// _headers as { pattern: [[lower-case name, value] or ["!", name]] }, in file order.
function headerRules(text) {
  const rules = {};
  let current;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) rules[line.trim()] = current = [];
    else if (line.trim().startsWith("!")) current.push(["!", line.trim().slice(1).trim().toLowerCase()]);
    else current.push([line.slice(0, line.indexOf(":")).trim().toLowerCase(), line.slice(line.indexOf(":") + 1).trim()]);
  }
  return rules;
}

test("every file carries SShield's security baseline with the Worker's values, and only the site's own assets are same-origin", async () => {
  const { BASELINE_HEADERS } = await import("../../worker/src/headers.js");
  const rules = headerRules(build("headers").read("_headers"));
  const all = Object.fromEntries(rules["/*"]);
  assert.equal(all["strict-transport-security"], "max-age=31536000; includeSubDomains");
  assert.equal(all["cross-origin-opener-policy"], "same-origin");
  // The same values as the answers the Worker makes itself; only the policy differs (pages load styles and scripts).
  for (const [name, value] of Object.entries(BASELINE_HEADERS)) {
    if (name !== "content-security-policy") assert.equal(all[name], value, name);
  }
  assert.match(all["content-security-policy"], /default-src 'none';.*base-uri 'none'; form-action 'self'; frame-ancestors 'none'/);
  assert.equal(all["cross-origin-resource-policy"], undefined);
  assert.deepEqual(Object.fromEntries(rules["/assets/*"])["cross-origin-resource-policy"], "same-origin");
  // Link previews on other sites may load the cards and icons: the broader rule is dropped, after it.
  const keys = Object.keys(rules);
  assert.ok(keys.indexOf("/assets/social/*") > keys.indexOf("/assets/*"));
  assert.deepEqual(rules["/assets/social/*"], [["!", "cross-origin-resource-policy"], ["cross-origin-resource-policy", "cross-origin"]]);
});

// A PNG's width, height and whether it has an alpha channel, from its header.
function png(bytes) {
  assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), alpha: [4, 6].includes(bytes[25]) };
}

const HOST = "https://sadim.saqrcorp.tech";
const tag = (html, attr, key) => html.match(new RegExp(`<meta ${attr}="${key.replace(/[+.]/g, "\\$&")}" content="([^"]*)">`))?.[1];
const ldJson = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)?.[1] ?? "null");
// Saqr Tech as every Saqr Tech site names it (SaqrCorp/saqrcorp.github.io src/lib/seo.ts siteNodes).
const COMPANY_NODE = {
  "@type": "Organization",
  "@id": "https://saqrcorp.tech/#organization",
  name: "Saqr Tech",
  alternateName: ["صقر تك", "SaqrCorp", "Saqr Corp"],
  url: "https://saqrcorp.tech/",
  logo: { "@type": "ImageObject", url: "https://saqrcorp.tech/brand/icon-512.png", width: 512, height: 512 },
  sameAs: ["https://github.com/SaqrCorp"],
};
// How every other node names it as publisher: the @id with its name and address (owner, 2026-12-18).
const PUBLISHER = { "@id": "https://saqrcorp.tech/#organization", name: "Saqr Tech", url: "https://saqrcorp.tech/" };
// Sadim's names in both languages (owner, 2026-12-18).
const SADIM_NAMES = ["Sadim", "Sadim Browser", "Sadim web browser", "سديم", "متصفح سديم"];

test("every page a reader can share has a preview card in its language, and indexed pages have structured data", () => {
  const windows = [download("sadim-153.10.0.1b1.en-US.win64.installer.exe")];
  const linux = [download("sadim-153.10.0.1b1.en-US.linux-x86_64.tar.xz")];
  const site = build("share", { channels: withBuilds(["beta"], windows, linux, { windows: "153.10.0.1b1", linux: "153.10.0.1b1" }) });
  const pages = site.list.filter((p) => /^(ar|en)\/.*index\.html$/.test(p));
  assert.ok(pages.length >= 2 * 10, pages.join());
  for (const path of pages) {
    const html = site.read(path);
    const lang = path.slice(0, 2);
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    const canonical = html.match(/<link rel="canonical" href="([^"]+)">/)[1];
    assert.equal(tag(html, "property", "og:title"), title, path);
    assert.equal(tag(html, "name", "twitter:title"), title, path);
    assert.equal(tag(html, "property", "og:description"), html.match(/<meta name="description" content="([^"]*)">/)[1], path);
    assert.equal(tag(html, "property", "og:url"), canonical, path);
    assert.equal(tag(html, "property", "og:type"), "website", path);
    assert.equal(tag(html, "property", "og:site_name"), COPY[lang].name, path);
    assert.equal(tag(html, "property", "og:locale"), lang === "ar" ? "ar_AR" : "en_GB", path);
    assert.equal(tag(html, "property", "og:locale:alternate"), lang === "ar" ? "en_GB" : "ar_AR", path);
    const image = tag(html, "property", "og:image");
    assert.match(image, new RegExp(`^${HOST}/assets/social/card-${lang}\\.[0-9a-f]{10}\\.png$`), path);
    assert.ok(site.list.includes(image.slice(HOST.length + 1)), image);
    assert.equal(tag(html, "name", "twitter:image"), image, path);
    assert.equal(tag(html, "name", "twitter:card"), "summary_large_image", path);
    assert.equal(tag(html, "property", "og:image:type"), "image/png", path);
    assert.equal(tag(html, "property", "og:image:width"), "1200", path);
    assert.equal(tag(html, "property", "og:image:height"), "630", path);
    assert.equal(tag(html, "property", "og:image:alt"), esc(COPY[lang].shareAlt), path);
    assert.equal(tag(html, "name", "twitter:image:alt"), esc(COPY[lang].shareAlt), path);
    assert.equal(tag(html, "name", "theme-color"), "#6c4f98", path);
    // Saqr Tech has no X account; x.com/SaqrCorp is someone else's (owner, 2026-12-15).
    assert.doesNotMatch(html, /twitter:(?:site|creator)/, path);
    // The handle, not the company's mail addresses (hello@saqrcorp.tech).
    assert.doesNotMatch(html, /(?:x|twitter)\.com\/SaqrCorp|@SaqrCorp(?![\w.])/i, path);
    // Before the styles and scripts, so a crawler that reads only the start sees them.
    assert.ok(html.indexOf('property="og:image"') < html.indexOf('rel="stylesheet"'), path);
    assert.match(html, /<link rel="icon" href="\/assets\/social\/icon-48\.[0-9a-f]{10}\.png" sizes="48x48" type="image\/png">/, path);
    assert.match(html, /<link rel="apple-touch-icon" href="\/assets\/social\/apple-touch-icon\.[0-9a-f]{10}\.png">/, path);
    assert.match(html, new RegExp(`<link rel="manifest" href="/${lang}/manifest\\.webmanifest">`), path);
    const data = ldJson(html);
    if (html.includes('<meta name="robots" content="noindex">')) {
      assert.equal(data, null, path);
      continue;
    }
    const nodes = Object.fromEntries(data["@graph"].map((n) => [n["@type"], n]));
    assert.equal(data["@context"], "https://schema.org");
    assert.equal(nodes.WebSite.name, "Sadim", path);
    assert.deepEqual(nodes.WebSite.alternateName, SADIM_NAMES.slice(1), path);
    assert.equal(nodes.WebSite.description, COPY[lang].description, path);
    assert.equal(nodes.WebSite.url, `${HOST}/${lang}/`, path);
    // The one company node every Saqr Tech site writes, with no social account in sameAs.
    assert.deepEqual(nodes.Organization, COMPANY_NODE, path);
    assert.deepEqual(nodes.WebSite.publisher, PUBLISHER, path);
    for (const node of data["@graph"]) {
      if (node.publisher) assert.deepEqual(node.publisher, PUBLISHER, `${path} ${node["@type"]}`);
      // A language, never a country (owner, 2026-12-18).
      for (const key of ["areaServed", "address", "addressCountry", "countryOfOrigin", "location"]) assert.equal(node[key], undefined, `${path} ${node["@type"]} ${key}`);
    }
    assert.doesNotMatch(html, /#publisher/, path);
    const rest = path.slice(2, -"index.html".length);
    if (rest === "/") assert.equal(nodes.BreadcrumbList, undefined, path);
    else {
      const items = nodes.BreadcrumbList.itemListElement;
      assert.deepEqual(items[0], { "@type": "ListItem", position: 1, name: COPY[lang].home, item: `${HOST}/${lang}/` }, path);
      assert.equal(items.at(-1).item, canonical, path);
      assert.deepEqual(items.map((i) => i.position), items.map((_, i) => i + 1), path);
    }
    if (rest === "/" || rest === "/download/") {
      const app = nodes.SoftwareApplication;
      assert.equal(app.name, COPY[lang].name, path);
      assert.deepEqual(app.alternateName, SADIM_NAMES.filter((n) => n !== COPY[lang].name), path);
      assert.equal(app.description, COPY[lang].description, path);
      // Sadim's page on the company site, in both languages; no social account.
      assert.deepEqual(app.sameAs, ["https://saqrcorp.tech/en/products/sadim/", "https://saqrcorp.tech/ar/products/sadim/"], path);
      assert.equal(app.applicationCategory, "BrowserApplication", path);
      assert.equal(app.operatingSystem, "Windows, Linux", path);
      assert.equal(app.softwareVersion, "153.10.0.1b1", path);
      // No Offer with a price of 0: the site does not sell Sadim by its price (owner, 2026-12-16).
      assert.equal(app.offers, undefined, path);
      assert.equal(app.downloadUrl, `${HOST}/${lang}/download/`, path);
      // No ratings or reviews Sadim does not have.
      assert.equal(app.aggregateRating, undefined, path);
    } else assert.equal(nodes.SoftwareApplication, undefined, path);
  }
  // A release page sits under the update log.
  const crumbs = ldJson(site.read("en/update-log/153.9.0-1/index.html"))["@graph"].find((n) => n["@type"] === "BreadcrumbList").itemListElement;
  assert.deepEqual(crumbs.map((c) => c.name), ["Home", "Update log", `What's new in Sadim ${showVersion("153.9.0-1")}`]);
  // Titles and descriptions differ from page to page in each language.
  for (const lang of ["ar", "en"]) {
    // Indexed pages at their own address (an alias names its version's page).
    const own = (p) => site.read(p).includes(`<link rel="canonical" href="${HOST}/${p.slice(0, -"index.html".length)}">`);
    const indexed = pages.filter((p) => p.startsWith(lang) && !site.read(p).includes('content="noindex"') && own(p));
    for (const what of [/<title>([^<]*)</, /<meta name="description" content="([^"]*)"/]) {
      const values = indexed.map((p) => site.read(p).match(what)[1]);
      assert.equal(new Set(values).size, values.length, `${lang} ${what}: ${values.join(" / ")}`);
    }
  }
});

test("before a release the browser is described with no offer, and its systems are the ones it builds for", () => {
  const site = build("share-none", { channels: CHANNELS });
  const app = ldJson(site.read("en/index.html"))["@graph"].find((n) => n["@type"] === "SoftwareApplication");
  assert.equal(app.operatingSystem, "Windows, Linux");
  assert.equal(app.offers, undefined);
  assert.equal(app.downloadUrl, undefined);
});

test("the addresses that pick a language share a card with both languages", () => {
  const site = build("share-route");
  for (const [path, url] of [["index.html", `${HOST}/`], ["waitlist/index.html", `${HOST}/waitlist/`], ["update-log/index.html", `${HOST}/update-log/`]]) {
    const html = site.read(path);
    assert.equal(tag(html, "property", "og:url"), url, path);
    assert.match(tag(html, "property", "og:image"), new RegExp(`^${HOST}/assets/social/card-both\\.[0-9a-f]{10}\\.png$`), path);
    assert.equal(tag(html, "property", "og:title"), html.match(/<title>([^<]*)<\/title>/)[1], path);
    const description = tag(html, "property", "og:description");
    assert.match(description, /[\u0600-\u06ff]/, path);
    assert.match(description, /[a-z]/, path);
    assert.match(html, /<meta name="robots" content="noindex">/, path);
  }
  assert.equal(tag(site.read("index.html"), "property", "og:description"), esc(`${COPY.ar.description} | ${COPY.en.description}`));
  assert.equal(tag(site.read("index.html"), "property", "og:image:alt"), esc(`${COPY.ar.shareAltBoth} ${COPY.en.shareAltBoth}`));
});

test("cards and icons: PNG at their sizes, small, the cards opaque, and the ones browsers ask for by name at the root", () => {
  const site = build("social");
  const file = (pattern) => {
    const path = site.list.find((p) => pattern.test(p));
    assert.ok(path, String(pattern));
    return readFileSync(join(site.out, path));
  };
  for (const name of ["card-ar", "card-en", "card-both"]) {
    const bytes = file(new RegExp(`^assets/social/${name}\\.[0-9a-f]{10}\\.png$`));
    assert.deepEqual(png(bytes), { width: 1200, height: 630, alpha: false }, name);
    assert.ok(bytes.length <= 300_000, `${name}: ${bytes.length} bytes`);
  }
  for (const size of [32, 48, 192, 512]) {
    const info = png(file(new RegExp(`^assets/social/icon-${size}\\.[0-9a-f]{10}\\.png$`)));
    assert.deepEqual([info.width, info.height], [size, size]);
  }
  assert.deepEqual(png(file(/^assets\/social\/icon-maskable-512\.[0-9a-f]{10}\.png$/)), { width: 512, height: 512, alpha: false });
  // iOS draws a clear corner black, so the home screen icon is opaque.
  assert.deepEqual(png(file(/^assets\/social\/apple-touch-icon\.[0-9a-f]{10}\.png$/)), { width: 180, height: 180, alpha: false });
  assert.deepEqual(png(readFileSync(join(site.out, "apple-touch-icon.png"))), { width: 180, height: 180, alpha: false });
  const ico = readFileSync(join(site.out, "favicon.ico"));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1]);
  assert.deepEqual(Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + 16 * i]), [16, 32, 48]);
  for (const lang of ["ar", "en"]) {
    const manifest = JSON.parse(site.read(`${lang}/manifest.webmanifest`));
    assert.equal(manifest.name, COPY[lang].name);
    assert.equal(manifest.lang, lang);
    assert.equal(manifest.dir, lang === "ar" ? "rtl" : "ltr");
    assert.equal(manifest.start_url, `/${lang}/`);
    assert.equal(manifest.theme_color, "#6c4f98");
    assert.deepEqual(manifest.icons.map((i) => `${i.sizes} ${i.purpose}`), ["192x192 any", "512x512 any", "512x512 maskable"]);
    for (const icon of manifest.icons) assert.ok(site.list.includes(icon.src.slice(1)), icon.src);
  }
});

test("sitemap.xml lists every indexed page in both languages with its alternates, and robots.txt names it", () => {
  const site = build("sitemap");
  const xml = site.read("sitemap.xml");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);
  for (const lang of ["ar", "en"]) {
    for (const rest of ["/", "/features/", "/download/", "/update-log/", "/waitlist/", "/privacy/", "/update-log/153.9.0-1/"]) assert.ok(locs.includes(`${HOST}/${lang}${rest}`), `${lang}${rest}`);
  }
  // Pages kept out of search results are not listed.
  assert.ok(!locs.some((loc) => /\/waitlist\/(?:joined|retry|confirmed|left|expired|leave|confirm)\/|404/.test(loc)), locs.join());
  assert.ok(!locs.includes(`${HOST}/`));
  // Every listed page is indexed and canonical, and names both languages.
  for (const loc of locs) {
    const html = site.read(`${loc.slice(HOST.length + 1)}index.html`);
    assert.doesNotMatch(html, /content="noindex"/, loc);
    assert.ok(html.includes(`<link rel="canonical" href="${loc}">`), loc);
    const rest = loc.slice(HOST.length + 3);
    const block = xml.slice(xml.indexOf(`<loc>${loc}</loc>`), xml.indexOf("</url>", xml.indexOf(`<loc>${loc}</loc>`)));
    for (const [hreflang, lang] of [["ar", "ar"], ["en", "en"], ["x-default", "en"]]) {
      assert.ok(block.includes(`<xhtml:link rel="alternate" hreflang="${hreflang}" href="${HOST}/${lang}${rest}"/>`), `${loc} ${hreflang}`);
    }
  }
  assert.equal(new Set(locs).size, locs.length);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/);
  assert.equal(site.read("robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${HOST}/sitemap.xml\n`);
});

test("inner page titles name Sadim once", () => {
  const site = build("titles");
  for (const lang of ["ar", "en"]) {
    for (const path of ["download/", "privacy/", "waitlist/", "update-log/", "update-log/153.9.0-1/"]) {
      const title = site.read(`${lang}/${path}index.html`).match(/<title>([^<]*)<\/title>/)[1];
      assert.equal(title.split(COPY[lang].name).length - 1, 1, `${lang}/${path}: ${title}`);
    }
    // A heading without the name ends with the words people search.
    for (const path of ["privacy/", "waitlist/", "update-log/"]) {
      const title = site.read(`${lang}/${path}index.html`).match(/<title>([^<]*)<\/title>/)[1];
      assert.ok(title.endsWith(`: ${esc(COPY[lang].searchName)}`), `${lang}/${path}: ${title}`);
    }
  }
  assert.equal(site.read("en/download/index.html").match(/<title>([^<]*)<\/title>/)[1], "Download Sadim");
  assert.equal(site.read("en/privacy/index.html").match(/<title>([^<]*)<\/title>/)[1], "Privacy policy: Sadim Browser");
});

test("the home page's title leads with the words people search, and its first line and description say what Sadim is and who makes it", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe")];
  const beta = build("search-beta", { channels: withBeta(windows, null) });
  const ready = build("search-release", { channels: withRelease(windows, null) });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    for (const [site, key] of [[beta, "title"], [ready, "titleRelease"]]) {
      assert.equal(site.read(`${lang}/index.html`).match(/<title>([^<]*)<\/title>/)[1], esc(t[key]), `${lang} ${key}`);
      assert.ok(t[key].startsWith(t.searchName), `${lang} ${key}: ${t[key]}`);
      // Under about 60 characters, so a result shows it whole.
      assert.ok([...t[key]].length <= 60, `${lang} ${key}: ${[...t[key]].length}`);
    }
    // Search snippets and AI answers quote this sentence (owner, 2026-12-18).
    const opener = lang === "ar" ? "سديم متصفح ويب من صقر تك" : "Sadim is a web browser from Saqr Tech";
    assert.ok(t.description.startsWith(opener), t.description);
    assert.ok(t.heroSub.startsWith(opener), t.heroSub);
    assert.match(t.description, /Firefox ESR/);
    const length = [...t.description].length;
    assert.ok(length >= 140 && length <= 160, `${lang} description: ${length}`);
  }
});

test("pages target a language, never a country", () => {
  const site = build("region");
  for (const path of site.list.filter((p) => p.endsWith(".html"))) {
    const html = site.read(path);
    for (const [, value] of html.matchAll(/hreflang="([^"]+)"/g)) assert.match(value, /^(?:ar|en|x-default)$/, `${path}: ${value}`);
    assert.match(html, /<html lang="(?:ar|en)"/, path);
    assert.doesNotMatch(html, /name="(?:geo\.[a-z]+|ICBM)"/i, path);
    assert.doesNotMatch(html, /"(?:areaServed|addressCountry)"/, path);
  }
  // hreflang in the sitemap is language-only too.
  for (const [, value] of site.read("sitemap.xml").matchAll(/hreflang="([^"]+)"/g)) assert.match(value, /^(?:ar|en|x-default)$/, value);
  // Numbers and dates in Arabic are formatted for the language, with Arabic-Indic digits.
  assert.equal(formatDate("ar", "2026-12-17"), "١٧ ديسمبر ٢٠٢٦");
  assert.match(readFileSync(join(SITE, "lib/html.mjs"), "utf8") + readFileSync(join(SITE, "assets/walkthrough.js"), "utf8"), /"ar-u-nu-arab"/);
  assert.doesNotMatch(readFileSync(join(SITE, "lib/html.mjs"), "utf8") + readFileSync(join(SITE, "assets/walkthrough.js"), "utf8"), /ar-[A-Z]{2}/);
});

test("/llms.txt says what Sadim is, its names, who makes it and its pages in both languages, and crawlers may read it", () => {
  const site = build("llms");
  const text = site.read("llms.txt");
  assert.ok(text.startsWith(`# Sadim\n\n> ${COPY.en.description}\n\n${COPY.ar.description}\n`), text.slice(0, 400));
  assert.ok(text.includes(`- Names: ${SADIM_NAMES.join(", ")}\n`), text);
  assert.ok(text.includes("[Saqr Tech (صقر تك)](https://saqrcorp.tech/)"), text);
  assert.ok(text.includes("https://saqrcorp.tech/en/products/sadim/ and https://saqrcorp.tech/ar/products/sadim/"), text);
  assert.ok(text.includes(COPY.en.footer) && text.includes(COPY.ar.footer), "the trademark line");
  for (const lang of ["ar", "en"]) {
    for (const rest of ["/", "/features/", "/download/", "/privacy/", "/update-log/"]) {
      const html = site.read(`${lang}${rest}index.html`);
      const title = html.match(/<title>([^<]*)<\/title>/)[1].replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
      assert.ok(text.includes(`- [${title}](${HOST}/${lang}${rest}): `), `${lang}${rest}`);
    }
  }
  assert.doesNotMatch(text, /\bfree\b|مجان|bilingual/i);
  // Served as a file, so it costs no Worker request; robots.txt keeps every crawler welcome.
  assert.match(readFileSync(join(REPO, "worker/wrangler.toml"), "utf8"), /"!\/llms\.txt",/);
  assert.doesNotMatch(site.read("robots.txt"), /Disallow/);
});

test("security.txt says where to report a security problem and expires 180 days after the build", () => {
  // The security address, not the general one (launch/hosts.json securityContact, 2026-12-15).
  const contact = JSON.parse(readFileSync(join(REPO, "launch/hosts.json"), "utf8")).securityContact;
  const site = build("security-txt", { now: new Date("2026-12-15T16:00:00Z") });
  assert.equal(
    site.read(".well-known/security.txt"),
    [
      `Contact: ${REPO_URL}/security/advisories/new`,
      `Contact: mailto:${contact}`,
      "Expires: 2027-06-13T00:00:00.000Z",
      "Preferred-Languages: en, ar",
      `Canonical: ${HOST}/.well-known/security.txt`,
      `Policy: ${REPO_URL}/blob/main/.github/SECURITY.md`,
      "",
    ].join("\n"),
  );
  // .github/SECURITY.md names the same address.
  assert.ok(readFileSync(join(REPO, ".github/SECURITY.md"), "utf8").includes(`**${contact}**`));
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
  const served = site.list.filter((p) => /\.(html|css|js|webmanifest|xml|txt)$/.test(p) && !p.startsWith("assets/fonts/")).map((p) => [p, site.read(p)]);
  for (const [path, body] of served) {
    assert.doesNotMatch(body, /daa842|c0902f|8a6420|14171d|535b68/i, path);
    assert.doesNotMatch(body, /[\u2013\u2014]/, path);
    assert.doesNotMatch(body, /\b(revolutionary|world-class|next-generation|game-changing|blazing|seamless|ultimate)\b/i, path);
    assert.doesNotMatch(body, /\b(Chrome|Edge|Brave|Opera|Vivaldi|Safari|Arc)\b/, path);
    assert.doesNotMatch(body, /\b(Zen|Chromium|Firefox Add-ons)\b/, path);
    const code = body.replace(/\/\*[\s\S]*?\*\//g, "");
    // Radii from docs/DESIGN.md, Shapes: no pills; 4 px for a tag, 8 px for
    // controls, 12 and 24 px for surfaces; the pictures scale theirs in em.
    // No shadow or gradient.
    assert.doesNotMatch(code, /gradient|box-shadow/, path);
    for (const [, value] of code.matchAll(/border-radius: ([^;}]+)/g)) {
      for (const part of value.trim().split(/\s+/)) assert.match(part, /^(?:0|(?:4|8|12|24)px|\d*\.?\d+em)$/, `${path}: ${value}`);
    }
  }
});

test("the pitch says what you get, briefly, with no internal terms or other names", () => {
  // One or two sentences.
  const sentences = (text) => text.split(/[.؟?!](?:\s|$)/).filter((x) => x.trim()).length;
  const words = (text) => text.replace(/[\u2066-\u2069]/g, "").split(/\s+/).filter(Boolean).length;
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const pitch = [
      t.heroTitle,
      t.heroLine,
      t.heroSub,
      t.featuresTitle,
      ...t.features.flatMap((f) => [f.title, f.body]),
      t.phoneTitle,
      t.phoneBody,
      ...t.techRows,
    ];
    for (const text of pitch) {
      assert.doesNotMatch(text, /\b(ESR|MAR|telemetry|signing key|Firefox|Mozilla)\b/i, text);
      assert.doesNotMatch(text, /\b(first|only|free|independent|revolutionary|world-class|next-generation|game-changing|blazing|ultimate)\b/i, text);
      assert.doesNotMatch(text, /!/, text);
    }
    for (const f of t.features) {
      assert.ok(words(f.title) >= 2 && words(f.title) <= 7, `${lang} ${f.id}: ${f.title}`);
      assert.ok(sentences(f.body) <= 2, `${lang} ${f.id}: ${f.body}`);
    }
    // The beta is for Windows and Linux; no other system is promised.
    assert.doesNotMatch([t.channel, t.heroLine, t.heroSub, t.allFiles, t.pendingBody].join(" "), /macOS|Mac\b|iOS|Android|ماك|أندرويد/);
    // One fixed headline (owner, 2026-12-16): one outcome for the person,
    // short, with its one accent word inside it, and two sentences under it
    // at most. The home page's words name no other Saqr Tech product.
    assert.ok(words(t.heroTitle) <= 8, t.heroTitle);
    assert.ok(words(t.heroLine) <= 10, t.heroLine);
    assert.ok(t.heroTitle.includes(t.heroAccent), t.heroAccent);
    assert.ok(sentences(t.heroSub) <= 2, t.heroSub);
    for (const text of [t.heroTitle, t.heroSub, t.featuresTitle, ...t.features.flatMap((f) => [f.title, f.body])]) {
      assert.doesNotMatch(text, /Nour|Wasl|SShield|Saqr Icons|نور|وصل/, text);
    }
    // Headings are what the reader does or gets, not feature labels; the
    // features page's rows follow the same rules, and may name Saqr Tech's
    // products, which ship in Sadim.
    for (const f of [...t.features, ...t.everything]) assert.doesNotMatch(f.title, /^(An? |The )/, f.title);
    for (const f of t.everything) {
      assert.ok(words(f.title) >= 2 && words(f.title) <= 7, `${lang} ${f.id}: ${f.title}`);
      assert.ok(sentences(f.body) <= 2, `${lang} ${f.id}: ${f.body}`);
      assert.ok(f.alt.length > 20, `${lang} ${f.id}: alt`);
      assert.ok(Object.hasOwn(SHOTS, f.shot), `${lang} ${f.id}: ${f.shot}`);
      for (const text of [f.title, f.body]) {
        assert.doesNotMatch(text, /\b(ESR|MAR|telemetry|signing key|Firefox|Mozilla|free|first|revolutionary|ultimate)\b|!/i, text);
        // No other browser is named; a capture's words may (alt).
        assert.doesNotMatch(text, /\b(Arc|Chrome|Edge|Brave|Safari|Opera|Vivaldi)\b/, text);
      }
    }
    assert.equal(t.heroLead, undefined);
    // No benchmark figures, test machines or hosting on the pages.
    for (const text of Object.values(t).flatMap((v) => (typeof v === "string" ? [v] : []))) {
      assert.doesNotMatch(text, /\b(Xvfb|Speedometer|benchmark|Workers|free tier|R2)\b/, text);
    }
  }
  // The attribution the licence needs is in the footer.
  assert.match(COPY.en.footer, /not officially associated with Mozilla/);
});

// docs/DESIGN.md, "Phrases we never write" (owner, 2026-12-14).
const BANNED_EN = [
  /\bseamless(ly)?\b/, /\bempower/, /\bunlock/, /\belevate/, /\b(designed to|built for|crafted for)\b/,
  /\bwhether you(?:'|\u2019)?re\b/, /\bat its core\b/, /\b(not just|more than just)\b/, /\byour way\b/,
  /\b(save time|work smarter|boost productivity|peace of mind|effortless|everything you need|in one place|like never before)\b/,
  /^(meet|introducing|welcome to)\b/, /\bin today's world\b/,
  /\b(powerful|cutting-edge|robust|intuitive|supercharge|harness|leverage|streamline|transform|journey|dive in|next level|game-changing)/,
  /\bbilingual\b/, /\b(Arabic and English|English and Arabic)\b/, /\?/,
  // No line sells Sadim by its languages or its price (owner, 2026-12-16; site/lib/copy.mjs).
  /\b(both|two) languages\b/, /\bfree\b/, /\b(no cost|at no charge)\b/,
  // The AI-writing words, phrases and shapes, hedging, and adjectives doing a
  // fact's work (owner, 2026-12-18, "Write like Karim", SAQR_AGENT_INSTRUCTIONS.md
  // section 1.5; docs/DESIGN.md, "Phrases we never write").
  /\bdelv(e|es|ed|ing)\b/, /\btapestr/, /\btestament\b/, /\beffortless/, /\bgame[- ]chang/, /\brevolution/,
  /\b(next[- ]generation|state[- ]of[- ]the[- ]art|world[- ]class|one[- ]stop|diverse array)\b/, /\binnovati/, /\bsolutions?\b/,
  /\b(pivotal|crucial|vibrant|interplay|enduring|valuable|groundbreaking|renowned|nestled|landscape|highlighting|emphasi[sz]ing)\b/,
  /\bmeticulous/, /\bintricat/, /\bboast/, /\bbolster/, /\bgarner/, /\bfoster/, /\bshowcas/, /\bunderscor/, /\benhanc/,
  /\balign(s|ed)? with\b/, /(^|\. )Additionally\b/, /\bfast-paced\b/, /\bsay goodbye to\b/, /\b(stands|serves) as\b/,
  /\bplays an? \w+ role\b/, /\b(indelible|deeply rooted|setting the stage|in the heart of|commitment to|trusted partner|experts say|industry reports)\b/,
  /\bwe( are|'re|\u2019re) (proud|pleased|excited|thrilled) to\b/, /\b(despite these challenges|in summary|in conclusion|overall)\b/,
  /\b(i hope this helps|certainly|great question|let me know|feel free to)\b/, /\bnot only\b/,
  /\bit('|\u2019)s not \w+( \w+)?, it('|\u2019)s\b/, /\bno \w+, no \w+, just\b/, /, (ensuring|highlighting|fostering|underscoring|showcasing)\b/,
  // Matched without case, so "may" beside a number is the month and passes.
  /(?<!\d )\bmay\b(?! \d)/, /\b(might|perhaps|maybe|seems?|looks like|aims? to|strives? to|helps? you|can help|a bit)\b/,
  /\b(smart|simple|simply|easy|easily)\b/,
];
const BANNED_AR = [
  "بسلاسة", "أطلق العنان", "ارتق ب", "مصمم ل", "صمم خصيصا", "سواء كنت", "في جوهره", "ليس مجرد", "أكثر من مجرد", "بطريقتك", "تجربة فريدة", "بكل سهولة", "كل ما تحتاجه", "عالم من", "اكتشف", "ثنائي اللغة", "؟", "?",
  // Languages and price (owner, 2026-12-16). Matched without harakat, so «مجان» also catches «مجانًا».
  "بلغتين", "باللغتين", "العربية والإنجليزية", "الإنجليزية والعربية", "مجان", "بلا مقابل", "دون مقابل", "دون تكلفة",
  // The AI-writing words and calques, hedging and "smart" (owner, 2026-12-18,
  // SAQR_AGENT_INSTRUCTIONS.md section 1.5).
  "تجربة سلسة", "ثورة", "ثوري", "لا مثيل له", "الجيل القادم", "حلول متكاملة", "الأول من نوعه", "الأفضل", "نفخر", "يسعدنا", "شريككم الموثوق",
  "نقلة نوعية", "بخطى ثابتة", "لا تتردد في", "سريع الخطى", "لنغص", "دورا محوريا", "دور محوري", "شهادة على", "نسيج من", "رحلتك",
  "في نهاية المطاف", "هل سئمت", "يبدو أن", "ربما", "يساعدك", "بسهولة", "الذكي",
];
// «تم» or «يتم» with a verbal noun, «قم بـ», and «قد» before a present verb
// ("may"; «وقد اختير», "has been chosen", passes), with or without «و» or «ف»:
// a plain verb instead (owner, 2026-12-18). Matched as words, without harakat.
const CALQUES_AR = [/(^|\s)[وف]?(تم|يتم)\s/, /(^|\s)[وف]?قم\sب/, /(^|\s)[وف]?قد\s[يت]/];

test("no banned phrase in the site's words", () => {
  const strings = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);
  // Harakat and shadda are dropped before matching, so «مصمَّم» counts as «مصمم».
  const bare = (text) => text.replace(/[\u064B-\u065F\u0670]/g, "");
  const notes = (lang) => RELEASES.flatMap((r) => [r.summary?.[lang], ...(r.steps ?? []).flatMap((s) => [s.title[lang], s.body[lang], s.where[lang]])]).filter(Boolean);
  for (const text of [...strings(COPY.en), ...notes("en")]) {
    for (const phrase of BANNED_EN) assert.doesNotMatch(text, new RegExp(phrase.source, "i"), text);
  }
  for (const text of [...strings(COPY.ar), ...notes("ar")]) {
    // «يمكّنك» ("empowers you") keeps its shadda; without it, it is «يمكنك», "you can".
    assert.ok(!text.includes("يمكّن"), text);
    for (const phrase of BANNED_AR) assert.ok(!bare(text).includes(phrase), `${phrase}: ${text}`);
    for (const calque of CALQUES_AR) assert.doesNotMatch(bare(text), calque, text);
  }
  // The name leads the title without a colon-led tagline, and the line under it
  // says what Sadim is.
  for (const lang of ["ar", "en"]) {
    for (const key of ["title", "titleRelease", "heroLine"]) assert.doesNotMatch(COPY[lang][key], /:/, `${lang} ${key}`);
  }
  assert.match(COPY.en.heroLine, /^A web browser /);
  assert.match(COPY.ar.heroLine, /^متصفح ويب /);
});

test("English pages name no Arabic and no regional feature", () => {
  // Regional (owner, 2026-12-18; site/lib/copy.mjs): Arabic may name the Hijri
  // date, prayer and Ramadan times, regional shortcuts and news and
  // Franco-Arabic; English never names them or Arabic, and sells nothing as
  // regional. Checked on what a reader sees or hears on every page that is
  // not Arabic, with a release that has both installers: the text, and the
  // words in alt, title, aria-label, content and data- attributes. The
  // language menu's «العربية» stays, and lang and hreflang are attributes.
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe"), download("sadim-153.10.0.ar.win64.installer.exe"), download("sadim-153.10.0.en-US.win64.zip")];
  const site = build("regional", { channels: withRelease(windows, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  const REGIONAL = /\b(Arabic|Arabs?|Hijri|Islamic|prayers?|Ramadan|Eid|Franco|Arabizi|right[- ]to[- ]left|RTL|MENA|Middle East|Gulf|regional|AH)\b/i;
  const heard = (html) =>
    [
      html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " "),
      ...[...html.matchAll(/\s(?:alt|title|aria-label|content|data-[\w-]+)="([^"]*)"/g)].map(([, value]) => value),
    ].join("\n");
  const pages = site.list.filter((p) => p.endsWith(".html") && !p.startsWith("ar/"));
  assert.ok(pages.includes("en/download/index.html") && pages.includes("en/features/index.html"), pages.join());
  for (const page of pages) assert.doesNotMatch(heard(site.read(page)), REGIONAL, page);
  assert.match(site.read("en/download/index.html"), /<a class="menu-item" href="\/ar\/download\/" lang="ar" hreflang="ar" data-lang-switch><span class="i"><\/span><span>العربية<\/span><\/a>/);
});

test("motion: one system (arrive, show the product working, respond), nothing scrubbed or looping, and whole and still with reduced motion or without script", () => {
  const site = build("motion");
  const css = site.read(site.list.find((p) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(p))).replace(/\/\*[\s\S]*?\*\//g, "");
  // One system for every Saqr Tech site (owner, 2026-12-17; site.css,
  // Motion; SaqrCorp/saqrcorp.github.io's motion references note,
  // https://github.com/SaqrCorp/saqrcorp.github.io/blob/main/docs/research/2026-12-17-motion-references.md). The tokens: Dust's
  // arrival curve, 500 ms, 80 ms between siblings, a 1rem rise, 150 ms to
  // answer a pointer.
  const token = (name) => css.match(new RegExp(`--${name}: ([^;]+);`))[1];
  assert.deepEqual(["ease-out", "ease-standard", "dur-fast", "dur-slow", "stagger", "rise"].map(token), ["cubic-bezier(0.215, 0.61, 0.355, 1)", "cubic-bezier(0.4, 0, 0.2, 1)", "150ms", "500ms", "80ms", "1rem"]);
  // One keyframe, an arrival: it fades in from an offset made of opacity
  // and transform only and ends on the part's own style.
  assert.deepEqual([...css.matchAll(/@keyframes ([\w-]+)/g)].map(([, name]) => name), ["arrive"]);
  assert.match(css, /@keyframes arrive \{\s*from \{\s*opacity: 0;\s*transform: var\(--from, translateY\(var\(--rise\)\)\);\s*\}\s*\}/);
  // Nothing scrubs with the scroll, loops, or runs on another clock.
  assert.doesNotMatch(css, /animation-timeline|animation-range|view-timeline|scroll-timeline|infinite|alternate/);
  const animations = [...css.matchAll(/animation:\s*([^;]+);/g)].map(([, v]) => v);
  assert.deepEqual(animations, ["arrive var(--dur-slow) var(--ease-out) var(--at, 0ms) both"]);
  // Everything that moves is under prefers-reduced-motion: no-preference and
  // hides a part first only under .js; outside it only colours change, in
  // 150 ms, and reduced motion cuts even those to nothing.
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, "").replace(/@keyframes [\w-]+ \{[\s\S]*?\n\}/g, "");
  assert.doesNotMatch(outside, /animation|scroll-behavior|data-reveal|data-story|is-in|is-playing/);
  for (const [, v] of outside.matchAll(/transition: ([^;]+);/g)) assert.match(v, /^(?:(?:background-color|color|border-color) 150ms ease-out(?:, )?)+$/, v);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*::before,\s*::after \{\s*transition-duration: 0s !important;/);
  const quiet = [...css.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/g)].map(([, body]) => body).join("\n");
  for (const [rule] of quiet.matchAll(/^ {2}([^\s{}@][^{}]*)\{[^{}]*\b(?:opacity: 0|translate: 0 var\(--rise\))[^{}]*\}/gm)) assert.match(rule, /^ {2}\.js /, rule);
  // Arrive: once, in 500 ms on the arrival curve, rising 1rem, siblings
  // 80 ms apart; a part that holds the keyboard's focus shows at once, in
  // the same frame: its rule follows the delays, outranks them and resets
  // them, so it neither fades nor waits.
  assert.match(quiet, /\.js \[data-reveal\] \{\s*transition: opacity var\(--dur-slow\) var\(--ease-out\), translate var\(--dur-slow\) var\(--ease-out\);\s*\}\s*\.js \[data-reveal\]:not\(\.is-in, :focus-within\) \{\s*opacity: 0;\s*translate: 0 var\(--rise\);\s*\}(?:\s*\.js \[data-reveal="[2-5]"\] \{\s*transition-delay: [^;]+;\s*\})+\s*\.js \[data-reveal\]:focus-within \{\s*transition: none;\s*\}/);
  for (const n of [2, 3, 4, 5]) assert.match(quiet, new RegExp(`\\.js \\[data-reveal="${n}"\\] \\{\\s*transition-delay: ${n === 2 ? "var\\(--stagger\\)" : `calc\\(${n - 1} \\* var\\(--stagger\\)\\)`};`));
  // Show the product working: each beat an arrival at its moment, a
  // drawing's steps four staggers apart; the site panel's story is still
  // by 3.9 s and every drawing's within five seconds.
  assert.match(quiet, /\.js \[data-story\]:not\(\.is-playing\):is\(\[data-beat\]\),\s*\.js \[data-story\]:not\(\.is-playing\) :is\(\[data-act\], \[data-beat\]\) \{\s*opacity: 0;\s*\}\s*\.js \[data-story\]\.is-playing:is\(\[data-beat\]\),\s*\.js \[data-story\]\.is-playing :is\(\[data-act\], \[data-beat\]\) \{\s*animation: arrive/);
  assert.match(quiet, /\[data-act\] \{\s*--at: calc\(var\(--t0, 200ms\) \+ var\(--s, 0\) \* 4 \* var\(--stagger\)\);/);
  const ends = [...quiet.matchAll(/--at: calc\((\d+)ms \+ 7 \* 4 \* var\(--stagger\)\);/g)].map(([, t0]) => Number(t0) + 7 * 4 * 80 + 500);
  assert.equal(ends.length, 2);
  for (const end of ends) assert.ok(end <= 5000, String(end));
  for (const [, t0] of quiet.matchAll(/--t0: (\d+)ms;/g)) assert.ok(Number(t0) + 7 * 4 * 80 + 500 <= 5000, t0);
  // Respond: a menu opens from its button in 150 ms and closes at once.
  assert.match(quiet, /\.menu\[open\] \.menu-list,\s*\.menu\[open\] \.nav-menu-list \{\s*transition: opacity var\(--dur-fast\) var\(--ease-standard\), transform var\(--dur-fast\) var\(--ease-standard\);\s*@starting-style \{\s*opacity: 0;\s*transform: scale\(0\.96\);/);
  assert.doesNotMatch(css, /:hover[^{]*\{[^}]*(?:translate|transform|rotate|scale):/);
  // The pages: the headline arrives once, then the stage plays SShield's
  // task; no pause control, as nothing moves for more than five seconds.
  for (const lang of ["en", "ar"]) {
    const home = site.read(`${lang}/index.html`);
    assert.match(home, /<h1 id="hero-title" data-reveal="1">/);
    assert.match(home, /<figure class="stage">\n<div class="wrap-wide stage-inner">\n<div class="stage-window" data-reveal="4">/);
    assert.match(home, /<div class="stopped stopped-row" aria-hidden="true" data-story><span class="stopped-count" data-beat>/);
    assert.match(home, /<div class="piece" data-story data-beat>/);
    assert.doesNotMatch(home, /data-motion-toggle|data-scene-pause|class="[^"]*\bis-(?:in|playing)\b/, lang);
    assert.equal([...home.matchAll(/data-reveal="([1-5])"/g)].length > 8, true, lang);
  }
  // prefs.js, in <head>, marks .js only where IntersectionObserver exists, so
  // a part is hidden only when it will be shown; it marks a part is-in once
  // and stops watching it. A story is-playing once 60% of it shows, or 60%
  // of the screen where it is taller, and stops once none of it shows.
  const prefs = site.read(site.list.find((p) => /^assets\/prefs\.[0-9a-f]{10}\.js$/.test(p)));
  assert.match(prefs, /const watch = "IntersectionObserver" in window;\n\s*if \(watch\) root\.classList\.add\("js"\);/);
  // The hero's one <picture> follows the theme the reader picked, not only the system's setting: its dark sources are
  // switched off for a light page, or past the system's setting for a dark one.
  assert.match(
    prefs,
    /for \(const source of document\.querySelectorAll\("picture\[data-hero\] > source\[data-dark\]"\)\) \{\n\s*source\.media = isDark\(\) \? source\.dataset\.media : "not all";/,
  );
  assert.match(prefs, /entry\.target\.classList\.add\("is-in"\);\n\s*arrive\.unobserve\(entry\.target\);/);
  assert.match(prefs, /const room = Math\.min\(entry\.boundingClientRect\.height, entry\.rootBounds\?\.height \?\? innerHeight\);/);
  assert.match(prefs, /if \(entry\.isIntersecting && entry\.intersectionRect\.height >= 0\.6 \* room\) entry\.target\.classList\.add\("is-playing"\);/);
  assert.match(prefs, /if \(!entry\.isIntersecting\) entry\.target\.classList\.remove\("is-playing"\);/);
  // One script animates: motion.js plays a home scene (site/scenes) once
  // each time its story starts, only where prefs.js marked .js, never with
  // reduced motion, and jumps to the last frame when the tab is hidden.
  // Nothing loops, and only prefs.js watches the screen.
  for (const p of site.list.filter((f) => f.endsWith(".js"))) {
    assert.doesNotMatch(site.read(p), /animate\(|setInterval|\.loop\b/, p);
    if (!/^assets\/motion\.[0-9a-f]{10}\.js$/.test(p)) assert.doesNotMatch(site.read(p), /requestAnimationFrame/, p);
    if (!/^assets\/prefs\.[0-9a-f]{10}\.js$/.test(p)) assert.doesNotMatch(site.read(p), /IntersectionObserver/, p);
  }
  const motion = site.read(site.list.find((p) => /^assets\/motion\.[0-9a-f]{10}\.js$/.test(p)));
  assert.match(motion, /if \(!document\.documentElement\.classList\.contains\("js"\)\) return;/);
  assert.match(motion, /const reduce = matchMedia\("\(prefers-reduced-motion: reduce\)"\);/);
  assert.match(motion, /if \(!reduce\.matches\) show\(0\);/);
  assert.match(motion, /if \(on === figure\.classList\.contains\("is-playing"\)\) return;/);
  assert.match(motion, /if \(document\.hidden && raf\) show\(end\);/);
});

// A transform attribute as the matrix [a b c d e f].
function matrix(transform = "") {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, fn, args] of transform.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const n = args.trim().split(/[\s,]+/).map(Number);
    const [cos, sin] = [Math.cos((n[0] * Math.PI) / 180), Math.sin((n[0] * Math.PI) / 180)];
    const t = { translate: [1, 0, 0, 1, n[0], n[1] ?? 0], scale: [n[0], 0, 0, n[1] ?? n[0], 0, 0], rotate: [cos, sin, -sin, cos, 0, 0], matrix: n }[fn];
    m = [m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1], m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3], m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
  }
  return m;
}

// The home page's scenes (site/scenes; docs/design/MOTION-GRAPHICS.md
// sections 2, 4 and 5). Each timeline runs here as motion.js runs it, and
// every part must end where the scene's markup draws it, so a reader without
// script, with reduced motion or in a hidden tab sees the last frame a
// watching reader sees.
test("each home scene is in both languages, within its bytes, done within five seconds, and ends on its markup", () => {
  const site = build("scenes");
  const css = site.read(site.list.find((p) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(p))).replace(/\/\*[\s\S]*?\*\//g, "");
  const motion = site.read(site.list.find((p) => /^assets\/motion\.[0-9a-f]{10}\.js$/.test(p)));
  const engine = readFileSync(join(SITE, "assets/motion.js"), "utf8");
  const brotli = (text) => brotliCompressSync(text, { params: { [zlib.BROTLI_PARAM_QUALITY]: 11 } }).length;
  assert.ok(brotli(engine) <= 2_500, `motion.js: ${brotli(engine)} bytes`);
  assert.deepEqual(readdirSync(join(SITE, "scenes")).sort(), Object.values(SCENES).flatMap((name) => [`${name}.js`, `${name}.svg`]).sort());
  // The engine's own curves, resting values and path shares.
  const curves = [...engine.match(/const CURVES = \{([\s\S]*?)\n {2}\};/)[1].matchAll(/^\s+(\w+):/gm)].map(([, name]) => name);
  const REST = runInNewContext(`(${engine.match(/const REST = (\{[^}]*\});/)[1]})`);
  const ends = runInNewContext(`(${engine.match(/\n {2}(function ends\(svg, id\) \{[\s\S]*?\n {2}\})\n/)[1]})`);
  const round = (n) => Math.round(n * 1000) / 1000;
  const homes = { en: site.read("en/index.html"), ar: site.read("ar/index.html") };
  for (const [lang, home] of Object.entries(homes)) {
    const ids = [...home.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length, `${lang}: an id twice`);
  }
  for (const [id, name] of Object.entries(SCENES)) {
    const svg = readFileSync(join(SITE, "scenes", `${name}.svg`), "utf8").replace(/<!--[\s\S]*?-->\s*/g, "").trim();
    const js = readFileSync(join(SITE, "scenes", `${name}.js`), "utf8");
    assert.ok(brotli(svg) + brotli(js) <= 3_000, `${name}: ${brotli(svg) + brotli(js)} bytes`);
    assert.ok(motion.includes(js), name);
    // No words and nothing from outside: every class has its colour in
    // site.css and every link points at the scene's own parts.
    assert.doesNotMatch(svg, /<(?:text|style|script|image|foreignObject|a)\b|\sstyle=/, name);
    for (const [, classes] of svg.matchAll(/class="([^"]+)"/g)) {
      for (const cls of classes.split(" ")) assert.match(css, new RegExp(`\\.scene-art \\.${cls}\\b[^{]*\\{`), `${name}: .${cls}`);
    }
    for (const [, ref] of svg.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) assert.ok(svg.includes(` id="${ref}"`), `${name}: #${ref}`);
    assert.doesNotMatch(svg, /<clipPath\b(?:(?!<\/clipPath>)[\s\S])*data-p=/, `${name}: a clip path moves`);
    // Both languages: the English page has the file's markup; right to left
    // mirrors the world, and a check or the pointer (data-keep="x") is
    // mirrored back around x, so it keeps its side.
    const width = Number(svg.match(/viewBox="0 0 ([\d.]+) [\d.]+"/)[1]);
    assert.equal(scene(name, "ltr"), svg.replace("<svg", '<svg class="scene-art" aria-hidden="true" focusable="false"'));
    const rtl = scene(name, "rtl");
    assert.ok(rtl.includes(`<g data-world transform="matrix(-1 0 0 1 ${width} 0)">`), name);
    for (const [, x, rest] of svg.matchAll(/<g data-keep="([\d.]+)"([^>]*)>/g)) assert.ok(rtl.includes(`<g data-keep="${x}" transform="matrix(-1 0 0 1 ${2 * Number(x)} 0)"${rest}>`), `${name} ${x}`);
    for (const [lang, home] of Object.entries(homes)) {
      const row = home.slice(home.indexOf(`<section class="show" id="${id}"`), home.indexOf("</section>", home.indexOf(`<section class="show" id="${id}"`)));
      assert.ok(row.includes(`\n${lang === "ar" ? rtl : scene(name, "ltr")}\n</figure>`), `${lang} ${name}`);
    }
    // Its timeline, as motion.js reads it.
    let timeline;
    const add = (n, fn) => {
      assert.equal(n, name);
      timeline = fn;
    };
    runInNewContext(js, { Motion: { add } });
    const doc = { querySelector: (sel) => ({ getAttribute: () => svg.match(new RegExp(`<\\w+ id="${sel.slice(1)}"[^>]*\\sd="([^"]+)"`))[1] }) };
    const { init = {}, tl } = timeline({ ends: (path) => ends(doc, path) });
    const parts = new Map([...svg.matchAll(/<\w+\b[^>]*\sdata-p="([^"]+)"[^>]*>/g)].map(([tag, part]) => [part, tag]));
    assert.ok(parts.size <= 30, `${name}: ${parts.size} parts`);
    for (const part of Object.keys(init)) assert.ok(parts.has(part), `${name}: ${part}`);
    for (const [part, , , curve, to] of tl) {
      assert.ok(parts.has(part), `${name}: ${part}`);
      assert.ok(curves.includes(curve), `${name} ${part}: ${curve}`);
      for (const key of Object.keys(to)) assert.ok(Object.hasOwn(REST, key), `${name} ${part}: ${key}`);
    }
    // Done within five seconds, or its row has a pause control (WCAG 2.2.2).
    const end = Math.max(...tl.map(([, at, dur]) => at + dur));
    if (end > 5_000) for (const home of Object.values(homes)) assert.match(home.slice(home.indexOf(`<section class="show" id="${id}"`)).split("</section>")[0], /data-scene-pause/, `${name}: ${end} ms`);
    // Where each part ends, drawn as motion.js draws it, is where its markup
    // puts it: place, scale, turn and opacity, a line drawn whole, a part on
    // a path at the path's end. A part that scales or turns names its centre.
    for (const [part, tag] of parts) {
      const attr = (key) => tag.match(new RegExp(`\\s${key}="([^"]*)"`))?.[1];
      const tweens = tl.filter(([p, at]) => p === part && at < end).sort((a, b) => a[1] - b[1]);
      const st = { ...REST, ...init[part] };
      for (const [, , , , to] of tweens) Object.assign(st, to);
      const moves = [init[part] ?? {}, ...tweens.map(([, , , , to]) => to)];
      if (moves.some((to) => ["s", "sx", "sy", "r"].some((key) => key in to))) assert.ok(attr("data-o"), `${name} ${part}: data-o`);
      if (moves.some((to) => "d" in to)) assert.equal(st.d, 1, `${name} ${part}: d`);
      const [ox, oy] = (attr("data-o") ?? "0 0").split(" ").map(Number);
      let [x, y] = [ox, oy];
      if (attr("data-path")) {
        assert.equal(st.a, 1, `${name} ${part}: a`);
        [x, y] = doc.querySelector(`#${attr("data-path")}`).getAttribute("d").match(/-?[\d.]+/g).slice(-2).map(Number);
      }
      const drawn = matrix(`translate(${round(x + st.x)} ${round(y + st.y)})${st.r ? ` rotate(${round(st.r)})` : ""} scale(${round(st.s * st.sx)} ${round(st.s * st.sy)}) translate(${-ox} ${-oy})`);
      const markup = matrix(attr("transform"));
      assert.ok(drawn.every((v, i) => Math.abs(v - markup[i]) < 0.002), `${name} ${part}: ${drawn} is not ${markup}`);
      assert.ok(Math.abs(round(Math.max(0, Math.min(1, st.o))) - Number(attr("opacity") ?? 1)) < 0.002, `${name} ${part}: opacity`);
    }
  }
});

test("on touch every header control is at least 44 px", () => {
  const site = build("touch");
  const css = site.read(site.list.find((p) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(p))).replace(/\/\*[\s\S]*?\*\//g, "");
  const touch = css.slice(css.indexOf("@media (any-pointer: coarse) {"));
  assert.ok(touch.length < css.length, "an any-pointer: coarse block");
  const tall = touch.match(/^ {2}([^{}]+?) \{\s*min-height: 44px;/m)[1].split(/,\s*/);
  const wide = touch.match(/^ {2}([^{}]+?) \{\s*min-width: 44px;/m)[1].split(/,\s*/);
  for (const control of [".brand", ".bar-nav a", ".tool", ".nav-cta"]) assert.ok(tall.includes(control), control);
  for (const control of [".tool", ".nav-cta"]) assert.ok(wide.includes(control), control);
});

test("before a release the site says so and offers no download", () => {
  const site = build("none", { channels: CHANNELS });
  for (const lang of ["ar", "en"]) {
    for (const page of [`${lang}/index.html`, `${lang}/download/index.html`]) {
      const html = site.read(page);
      // The download page names each system as not released; the home page
      // says so once.
      if (page.includes("download")) assert.ok(html.includes(esc(COPY[lang].notReleased)), page);
      // With no file there is no command to check one with, and no words asking for it.
      assert.ok(!html.includes(esc(COPY[lang].checkRun)), page);
      assert.ok(html.includes(esc(COPY[lang].pendingTitle)), page);
      assert.doesNotMatch(html, /data-channel=|data-os=/, page);
      assert.doesNotMatch(html, /\.exe|\.tar\.xz"|\.zip|releases\/download/, page);
      // The pending notice points at the planned version's walkthrough.
      assert.ok(html.includes(`href="/${lang}/update-log/153.9.0-1/"`), page);
    }
    const home = site.read(`${lang}/index.html`);
    // The header's Download goes to the download page; the browser's own
    // link (settings/prefs.js, /?lang=…#download) still finds the hero's action.
    assert.match(home, new RegExp(`class="nav-cta" href="/${lang}/download/"`));
    assert.match(home, /<div class="cta" id="download" data-reveal="3">/);
  }
});

test("the hero has one action, the download, with or without a release, and the source code is in the footer", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe"), download("sadim-153.10.0.ar.win64.installer.exe")];
  const sites = [build("source-none", { channels: CHANNELS }), build("source-beta", { channels: withBeta(windows, []) })];
  for (const site of sites) {
    for (const lang of ["ar", "en"]) {
      const home = site.read(`${lang}/index.html`);
      const hero = home.slice(home.indexOf('<section class="hero"'), home.indexOf("</section>"));
      assert.doesNotMatch(hero, /button-quiet|href="https:\/\/github\.com\/SaqrCorp\/SadimBrowser"/, lang);
      assert.ok(hero.search(/data-channel=|href="\/(?:ar|en)\/update-log\//) !== -1, lang);
      // The hero is the name, the line and the action: no paragraph between them.
      assert.doesNotMatch(hero.slice(0, hero.indexOf("</div>")), /<p class="lead">/, lang);
      const footer = home.slice(home.indexOf("<footer"));
      assert.ok(footer.includes(`<a href="https://github.com/SaqrCorp/SadimBrowser">${esc(COPY[lang].footSource)}</a>`), lang);
    }
  }
  // "٦٤ بت" never splits across lines.
  assert.ok(COPY.ar.windows.endsWith("٦٤\u00a0بت"));
});

test("a release lists each file with its size and checksum, the page's language first", () => {
  const windows = [
    download("sadim-153.10.0.en-US.win64.installer.exe"),
    download("sadim-153.10.0.en-US.win64.zip", 120_000_000),
    download("sadim-153.10.0.ar.win64.installer.exe"),
  ];
  const site = build("release", { channels: withRelease(windows, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  const ar = site.read("ar/download/index.html");
  const en = site.read("en/download/index.html");
  const files = (html) => html.slice(html.indexOf('<ul class="files">'));
  assert.ok(files(ar).indexOf(".ar.win64.installer.exe") < files(ar).indexOf(".en-US.win64.installer.exe"));
  assert.ok(files(en).indexOf(".win64.installer.exe") < files(en).indexOf(".win64.zip"));
  // An English page names no Arabic (owner, 2026-12-18), so it offers the
  // English installer only; both put the same browser on the computer.
  assert.ok(!en.includes(".ar.win64.installer.exe") && !en.includes(esc(COPY.en.installerAr)));
  assert.match(en, /98\.0 MB/);
  assert.match(ar, /١٢٠٫٠ ميغابايت/);
  assert.equal([...ar.matchAll(/<code dir="ltr">(ab){32}<\/code>/g)].length, 4);
  assert.equal([...en.matchAll(/<code dir="ltr">(ab){32}<\/code>/g)].length, 3);
  assert.ok(en.includes(esc(COPY.en.unsigned)));
  // The Linux steps name the real package.
  assert.match(en, /tar <span class="opt">-xJf<\/span> sadim-153\.10\.0\.en-US\.linux-x86_64\.tar\.xz <span class="opt">-C<\/span> ~\/\.local\/opt/);
  // The home page's button is the Windows installer in the page's language;
  // a release build is not called a beta.
  const homeEn = site.read("en/index.html");
  const homeAr = site.read("ar/index.html");
  assert.match(homeEn, /<a class="button button-big" href="[^"]+\.en-US\.win64\.installer\.exe" data-channel="release">/);
  assert.match(homeAr, /<a class="button button-big" href="[^"]+\.ar\.win64\.installer\.exe" data-channel="release">/);
  assert.ok(homeEn.includes(esc(COPY.en.ctaWindowsRelease)));
  assert.ok(homeEn.includes(esc(COPY.en.ctaLinuxRelease)));
  assert.doesNotMatch(homeEn, new RegExp(esc(COPY.en.ctaWindows) + "<"));
  assert.doesNotMatch(homeEn, /<p class="channel">/);
  assert.match(homeEn, new RegExp(`<title>${esc(COPY.en.titleRelease)}</title>`));
  assert.doesNotMatch(homeEn, new RegExp(esc(COPY.en.pendingTitle)));
  // Versions are on the download page, beside the files, not above the fold.
  assert.match(en, /Version 153\.10\.0-1[\s\S]*Version 153\.10\.0-2/);
  assert.doesNotMatch(homeEn.replace(/<[^>]+>/g, ""), /Version 153\.10/);
});

test("before a release the beta build is offered and labelled beta, Windows first without script", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe"), download("sadim-153.10.0.ar.win64.installer.exe")];
  const site = build("beta", { channels: withBeta(windows, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    const installer = lang === "ar" ? "ar" : "en-US";
    // The hero holds the page's one download (owner, 2026-12-17), one button
    // per system: Windows shown, Linux hidden until download.js finds a Linux
    // reader.
    const picks = [...home.matchAll(/<div class="cta-os" data-os-pick>([\s\S]*?)\n<\/div>\n<\/div>/g)].map(([, inner]) => inner.trim());
    assert.equal(picks.length, 1, lang);
    for (const pick of picks) {
      assert.match(pick, /^<div class="cta-one" data-os="windows">/);
      assert.match(pick, /<div class="cta-one" data-os="linux" hidden>/);
      const buttons = [...pick.matchAll(/<a class="button button-big" href="([^"]+)" data-channel="(\w+)">/g)];
      assert.deepEqual(buttons.map(([, , channel]) => channel), ["beta", "beta"]);
      assert.ok(buttons[0][1].endsWith(`.${installer}.win64.installer.exe`), buttons[0][1]);
      assert.ok(buttons[1][1].endsWith(".linux-x86_64.tar.xz"), buttons[1][1]);
      // Under each button, what to do once the file is in, shown at a press.
      assert.equal([...pick.matchAll(/<div class="next-step" role="status"><p hidden>/g)].length, 2);
    }
    assert.ok(home.includes(esc(t.ctaWindows)), lang);
    assert.ok(home.includes(esc(t.ctaLinux)), lang);
    const files = site.read(`${lang}/download/index.html`);
    assert.ok(files.includes(esc(fill(t.betaVersion, { version: "153.10.0-1" }))), lang);
    assert.ok(files.includes(esc(fill(t.betaVersion, { version: "153.10.0-2" }))), lang);
    // No spec line under the button: what each system needs is on the
    // download page (owner, 2026-12-17).
    assert.ok(!home.includes(esc(t.windows)) && !home.includes(esc(t.linux)), lang);
    // A phone gets what Sadim runs on and a way to send the link, hidden
    // until download.js finds a phone; the email is the way without a share
    // sheet, and copying needs script.
    const phone = home.slice(home.indexOf('<div class="phone-send" data-phone hidden>'), home.indexOf("</div>\n</div>", home.indexOf("data-phone")));
    assert.ok(phone.includes(`<p class="phone-title">${esc(t.phoneTitle)}</p>`), lang);
    const share = `https://sadim.saqrcorp.tech/${lang}/download/`;
    const literal = (s) => s.replace(/[.]/g, "\\.");
    assert.match(phone, new RegExp(`href="mailto:\\?subject=[^"]+&amp;body=${literal(encodeURIComponent(share))}" data-share="${literal(share)}"`), lang);
    assert.match(phone, /<button class="quiet button-big" type="button" data-copy="[^"]+" data-copied="[^"]+" data-copy-failed="[^"]+" hidden>/, lang);
    assert.doesNotMatch(home, /<p class="channel">/);
    assert.match(home, new RegExp(`<title>${esc(t.title)}</title>`));
    assert.ok(!home.includes(esc(t.pendingTitle)), lang);
    assert.ok(!home.includes(esc(t.ctaWindowsRelease)), lang);
  }
  assert.match(COPY.en.ctaWindows, /beta/);
  assert.match(COPY.en.ctaLinux, /beta/);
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
  assert.ok(build("prefer-files", { channels: config }).read("en/download/index.html").includes(esc(fill(COPY.en.betaVersion, { version: "153.11.0-1" }))));
  // Only beta: the beta channel; neither: nothing.
  assert.deepEqual(releaseDownloads(withBeta(win("153.10.0"), null)).map((p) => p.channel), ["beta"]);
  assert.deepEqual(releaseDownloads(withBuilds([], null, null)), []);
});

test("a release with only a Linux package offers it and no Windows file", () => {
  const site = build("linux-only", { channels: withRelease(null, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  const en = site.read("en/index.html");
  assert.match(en, /<div class="cta-one" data-os="linux">\n<a class="button button-big" href="[^"]+linux-x86_64\.tar\.xz" data-channel="release">/);
  assert.doesNotMatch(en, /data-os="windows"|\.exe/);
  const page = site.read("en/download/index.html");
  const windows = page.slice(page.indexOf('id="windows"'), page.indexOf('id="linux"'));
  assert.ok(windows.includes(esc(COPY.en.pendingTitle)));
});

test("the home page shows the browser: one headline, the stage, then one row per feature with its scene, every feature, what's new and the systems", () => {
  const site = build("home");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    // One fixed headline with its accent word, then the two sentences.
    assert.equal([...home.matchAll(/<h1[ >]/g)].length, 1, lang);
    const [before, after] = t.heroTitle.split(t.heroAccent);
    assert.ok(home.includes(`<h1 id="hero-title" data-reveal="1">${esc(before)}<em class="accent">${esc(t.heroAccent)}</em>${esc(after)}</h1>\n<p class="hero-sub" data-reveal="2">${esc(t.heroSub)}</p>`), lang);
    // Every picture is a screenshot in both schemes, with its size and the
    // page's words for what it shows: the hero, one <picture> whose dark
    // screenshots are sources so only the one the page shows is fetched, and
    // the site panel beside it. The features are scenes drawn in the page.
    const images = [...home.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag);
    assert.equal(images.length, 3, lang);
    const [hero, ...panel] = images;
    assert.match(
      hero,
      /^<img class="shot" src="\/assets\/shots\/[\w-]+\.[0-9a-f]{10}\.webp" srcset="[^"]+ \d+w, [^"]+ \d+w" sizes="[^"]+" width="\d+" height="\d+" alt="[^"]{20,}"/,
      hero,
    );
    assert.ok(hero.includes(`alt="${esc(t.heroAlt)}"`), lang);
    assert.match(hero, new RegExp(`shots/home-${lang}-light`), lang);
    assert.doesNotMatch(hero, /loading="lazy"/, lang);
    // The stage is Sadim's own new tab (owner, 2026-12-17), after the hero,
    // with a phone crop that keeps its words readable.
    const sources = [...home.matchAll(/<source\b[^>]*>/g)].map(([tag]) => tag);
    assert.equal(sources.length, 3, lang);
    const [phoneDark, phoneLight, dark] = sources;
    assert.match(
      phoneDark,
      new RegExp(`^<source data-dark data-media="\\(max-width: \\d+px\\)" media="\\(max-width: \\d+px\\) and \\(prefers-color-scheme: dark\\)" srcset="[^"]*shots/homephone-${lang}-dark`),
      phoneDark,
    );
    assert.match(phoneLight, new RegExp(`^<source media="\\(max-width: \\d+px\\)" srcset="[^"]*shots/homephone-${lang}-light`), phoneLight);
    assert.match(dark, new RegExp(`^<source data-dark data-media="all" media="\\(prefers-color-scheme: dark\\)" srcset="[^"]*shots/home-${lang}-dark`), dark);
    for (const tag of panel) {
      assert.match(
        tag,
        /^<img class="shot shot-(light|dark)" src="\/assets\/shots\/[\w-]+\.[0-9a-f]{10}\.webp" srcset="[^"]+ \d+w, [^"]+ \d+w" sizes="[^"]+" width="\d+" height="\d+" alt="[^"]{20,}"/,
        tag,
      );
      assert.match(tag, /loading="lazy"/, tag);
    }
    const stage = home.slice(home.indexOf('<figure class="stage">'), home.indexOf("</figure>", home.indexOf('<figure class="stage">')));
    assert.ok(stage.includes(`alt="${esc(t.heroAlt)}"`) && stage.includes("<source"), lang);
    // The site panel floats beside the window with its own words.
    const piece = stage.slice(stage.indexOf('<div class="piece" data-story data-beat>'));
    assert.match(piece, new RegExp(`shots/shield-${lang}-`));
    assert.ok(piece.includes(`alt="${esc(t.everything.find((f) => f.id === "site").alt)}"`), lang);
    assert.ok(home.indexOf("</section>") < home.indexOf('<figure class="stage">'), lang);
    // One row per feature, no panel behind it: its heading and words beside
    // its scene, drawn in the page and hidden from screen readers, as the
    // words carry its meaning; no screenshot or video in a row (Karim,
    // 2026-12-19). motion.js plays the scenes.
    assert.doesNotMatch(home, /feature-flip|class="cards?"/, lang);
    assert.equal([...home.matchAll(/<section class="show" id="/g)].length, t.features.length, lang);
    for (const f of t.features) {
      const row = home.slice(home.indexOf(`id="${f.id}"`), home.indexOf("</section>", home.indexOf(`id="${f.id}"`)));
      assert.ok(row.includes(`<h3 id="${f.id}-title">${esc(f.title)}</h3>`), f.id);
      assert.ok(row.includes(esc(f.body)), f.id);
      const name = SCENES[f.id];
      assert.ok(row.includes(`<figure class="scene scene-${name}" data-reveal="2" data-story>\n<svg class="scene-art" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" data-scene="${name}"`), `${lang} ${f.id}`);
      assert.doesNotMatch(row, /<img|<video/, f.id);
    }
    assert.match(home, /<script src="\/assets\/motion\.[0-9a-f]{10}\.js" defer><\/script>/);
    // The blocker is shown at work, first; no other product is linked from
    // the page's body (owner, 2026-12-16: other products in the footer only).
    assert.equal(t.features[0].id, "blocked");
    assert.equal(home.match(/data-scene="([a-z]+)"/)[1], "sshield");
    // Then the way to every feature, and the newest version's notes with the
    // way to every version.
    assert.ok(home.includes(`<a class="arrow-link" href="/${lang}/features/"><span>${esc(t.everythingLink)}</span>`), lang);
    const news = home.slice(home.indexOf('<section class="whats-new"'), home.indexOf("</section>", home.indexOf('<section class="whats-new"')));
    assert.ok(news.includes(`<h2 id="whats-new-title" data-reveal="1">${esc(t.whatsNewTitle)}</h2>`), lang);
    assert.ok(news.includes(`<a class="log-row" href="/${lang}/update-log/153.9.0-1/">\n<span class="log-version">${esc(fill(t.whatsNew, { version: showVersion("153.9.0-1") }))}</span>`), lang);
    assert.ok(news.includes(`href="/${lang}/update-log/"`), lang);
    // The page closes with each system as a row to its files on the download
    // page: links, not a second download button.
    const closing = home.slice(home.indexOf('<section class="closing"'), home.indexOf("</section>", home.indexOf('<section class="closing"')));
    assert.ok(closing.includes(`<h2 id="closing-title" data-reveal="1">${esc(t.closingTitle)}</h2>`), lang);
    for (const key of ["windows", "linux"]) assert.ok(closing.includes(`<a class="os-row" href="/${lang}/download/#${key}"><span class="os-name">${esc(t[`${key}Name`])}</span>`), key);
    assert.doesNotMatch(closing, /data-channel=|class="button/, lang);
    assert.doesNotMatch(news.replace(/<[^>]+>/g, ""), /Nour|Wasl|SShield|نور|وصل/, lang);
    const body = home.slice(home.indexOf("<main"), home.indexOf("</main>"));
    assert.doesNotMatch(body, /href="https:\/\/(?!github\.com)/, lang);
    // No version string above the fold: the hero's line under the button names
    // the systems only.
    const heroBlock = home.slice(home.indexOf('<section class="hero"'), home.indexOf("</section>"));
    assert.doesNotMatch(heroBlock.replace(/<[^>]+>/g, ""), /\d+\.\d+\.\d+/, lang);
    // Gone (owner, 2026-12-16): the strip of facts, the
    // grid of more, the news cards, the channel tag, SShield's band and its
    // figures, the "What Sadim sends" claims and any waitlist panel.
    assert.doesNotMatch(home, /class="(facts|more band|news band|channel|product|stat-line|sends)|data-waitlist-panel|data-panels/, lang);
    // Icons are the browser's own, inlined, hidden from screen readers.
    for (const [tag] of home.matchAll(/<svg\b[^>]*>/g)) assert.match(tag, /aria-hidden="true"/);
    assert.doesNotMatch(home, /context-fill/);
    // One download, in the hero: no second download band (owner, 2026-12-17).
    assert.equal([...home.matchAll(/data-os-pick/g)].length, 1, lang);
    assert.doesNotMatch(home, /<section id="download"/, lang);
    // The short footer: Sadim's pages, help, the company, the legal line.
    const footer = home.slice(home.indexOf("<footer"));
    for (const href of [`/${lang}/download/`, `/${lang}/update-log/`, `/${lang}/privacy/`, `/${lang}/waitlist/`, "https://github.com/SaqrCorp/SadimBrowser"]) {
      assert.ok(footer.includes(`href="${href}"`), href);
    }
  }
  assert.doesNotMatch(site.read("en/index.html"), /\bfirst\b/i);
});

test("the features page shows every feature with its screenshot, and a figure measured on Sadim links how it was measured", () => {
  const site = build("features");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = site.read(`${lang}/features/index.html`);
    assert.ok(page.includes(`<h1 data-reveal="1">${esc(t.everythingTitle)}</h1>\n<p class="lead" data-reveal="2">${esc(t.everythingLead)}</p>`), lang);
    assert.ok(page.includes(`<title>${esc(t.everythingTitle.includes(t.name) ? t.everythingTitle : `${t.everythingTitle}: ${t.name}`)}</title>`), lang);
    assert.ok(page.includes(`<meta name="description" content="${esc(t.everythingDescription)}">`), lang);
    assert.ok(page.includes(`<link rel="canonical" href="${HOST}/${lang}/features/">`), lang);
    assert.equal([...page.matchAll(/<section class="feature" id="/g)].length, t.everything.length, lang);
    // Above the rows, a link to each one in the page's order.
    const jump = page.slice(page.indexOf('<nav class="jump"'), page.indexOf("</nav>", page.indexOf('<nav class="jump"')));
    assert.ok(jump.startsWith(`<nav class="jump" aria-label="${esc(t.jumpLabel)}"`), lang);
    assert.deepEqual([...jump.matchAll(/<li><a href="#([^"]+)">/g)].map(([, id]) => id), t.everything.map((f) => f.id), lang);
    for (const f of t.everything) {
      const row = page.slice(page.indexOf(`<section class="feature" id="${f.id}"`), page.indexOf("</section>", page.indexOf(`<section class="feature" id="${f.id}"`)));
      assert.ok(row.includes(`<h2 id="${f.id}-title">${esc(f.title)}</h2>`), f.id);
      assert.ok(row.includes(esc(f.body)) && row.includes(`alt="${esc(f.alt)}"`), f.id);
      assert.match(row, new RegExp(`shots/${f.shot}-${lang}-`));
      if (f.proof) assert.ok(row.includes(`<p class="proof">${esc(f.proof)} <a class="arrow-link" href="https://github.com/SaqrCorp/SadimBrowser/blob/main/docs/PERFORMANCE.md#5-data-saver-2026-12-15">`), f.id);
    }
    // Scenes play on the home page only.
    assert.doesNotMatch(page, /<video|data-scene|motion\./, lang);
    assert.equal([...page.matchAll(/<img\b/g)].length, 2 * t.everything.length, lang);
  }
  // The proof is the data saver's measured result (docs/PERFORMANCE.md section 5), once per language.
  assert.deepEqual(COPY.en.everything.filter((f) => f.proof).map((f) => f.id), ["savers"]);
  assert.match(COPY.en.everything.find((f) => f.proof).proof, /8\.9 MB to 0\.11 MB/);
  assert.match(readFileSync(join(REPO, "docs/PERFORMANCE.md"), "utf8"), /## 5\. Data saver \(2026-12-15\)[\s\S]*8,920,391[\s\S]*113,841/);
  // The bare address picks a language like / does.
  assert.match(site.read("features/index.html"), /<html lang="ar" dir="rtl" data-route="features">/);
  assert.equal(routeTarget("features", "?lang=ar", ["en"], []), "/ar/features/");
  assert.equal(routeTarget("features", "", ["en-GB"], []), "/en/features/");
});

test("every page's footer links Sadim's help, forum and ideas on Saqr Tech Community", () => {
  const site = build("help");
  const hosts = JSON.parse(readFileSync(join(REPO, "launch/hosts.json"), "utf8"));
  const host = hosts.family.community;
  const contact = hosts.contact;
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    for (const page of [`${lang}/index.html`, `${lang}/download/index.html`, `${lang}/privacy/index.html`, `${lang}/update-log/index.html`]) {
      const footer = site.read(page).slice(site.read(page).indexOf("<footer"));
      assert.ok(footer.includes(`<h2 class="foot-head" id="foot-help">${esc(t.footHelp)}</h2>`), page);
      for (const [path, key] of [["help/sadim", "helpCentre"], ["forum/sadim", "helpCommunity"], ["forum/sadim?kind=idea", "helpFeedback"]]) {
        assert.ok(footer.includes(`<a href="https://${host}/${lang}/${path}">${esc(t[key])}</a>`), `${page} ${key}`);
      }
      // How to report a security problem, and the contact address.
      assert.ok(footer.includes(`<a href="${REPO_URL}/blob/main/.github/SECURITY.md">${esc(t.helpSecurity)}</a>`), page);
      assert.ok(footer.includes(`<a href="mailto:${contact}">${esc(t.helpEmail)}</a>`), page);
    }
  }
});

test("the download page has a card per system with files, the planned ones, and how to check a file", () => {
  const site = build("download");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = site.read(`${lang}/download/index.html`);
    assert.equal([...page.matchAll(/<h1[ >]/g)].length, 1);
    for (const key of ["windows", "linux"]) {
      assert.match(page, new RegExp(`<section class="dl-card" id="${key}" data-platform="${key}" data-name="${esc(t[`${key}Name`])}"`));
    }
    // download.js names the reader's system; without script it says nothing.
    assert.match(page, new RegExp(`<p class="detected" data-detected data-template="${esc(t.detected)}" data-other="${esc(t.detectedOther)}" hidden></p>`));
    assert.match(page, /<script src="\/assets\/download\.[0-9a-f]{10}\.js" defer><\/script>/);
    // Only the systems Sadim has a build target for (owner, 2026-12-14: no plans on the site).
    for (const key of ["macos", "android"]) assert.ok(!page.includes(`data-platform="${key}"`), key);
    // The reason comes before the commands (copy.mjs checkWhy), and each
    // file's command carries one button that opens the file it checked.
    assert.ok(page.includes(`<p>${esc(t.checkBody)}</p>\n<p class="check-why">${esc(t.checkWhy)}</p>\n<p>${esc(t.checkRun)}</p>\n`));
    // The Linux commands check the package first, and each runs only if the
    // one before it worked. An option never splits after its hyphen where a
    // command wraps.
    assert.match(page, /<pre dir="ltr"><code><span class="cmd">echo &quot;[0-9a-f]{64}  sadim-[^<]+\.linux-x86_64\.tar\.xz&quot; \| sha256sum <span class="opt">-c<\/span> &amp;&amp;\n<\/span><span class="cmd">mkdir <span class="opt">-p<\/span> ~\/\.local\/opt/);
    // The commands copy at a press, as the page shows them.
    const copied = page.match(/<\/pre>\n<button class="quiet copy" type="button" data-copy="([^"]+)" data-copied="[^"]+" data-copy-failed="[^"]+" hidden>/)?.[1];
    assert.ok(copied, lang);
    const lines = copied.replaceAll("&quot;", '"').replaceAll("&amp;", "&").split("\n");
    assert.equal(lines.length, 6, lang);
    assert.match(lines[0], /^echo "[0-9a-f]{64} {2}sadim-\S+\.linux-x86_64\.tar\.xz" \| sha256sum -c &&$/);
    for (const line of lines.slice(0, -1)) assert.ok(line.endsWith(" &&"), line);
    assert.ok(!lines.at(-1).endsWith("&&"), lang);
    // Under each download, what to do once the file is in, naming the file.
    const steps = [...page.matchAll(/<div class="next-step" role="status"><p hidden>([\s\S]*?)<\/p><\/div>/g)].map(([, step]) => step);
    assert.ok(steps.length >= 2, lang);
    for (const step of steps) assert.match(step, /<bdi dir="ltr">sadim-[^<]+<\/bdi>/, lang);
    // What each system needs, and the commands that check a file against its
    // checksum and say whether it matches.
    for (const key of ["windowsNeeds", "linuxNeeds", "checkLinux", "checkWindows"]) assert.ok(page.includes(esc(t[key])), `${lang} ${key}`);
    assert.match(page, /<code dir="ltr">echo &quot;[0-9a-f]{64}  sadim-[^<]+\.linux-x86_64\.tar\.xz&quot; \| sha256sum <span class="opt">-c<\/span><\/code>/);
    assert.match(page, /<code dir="ltr">\(Get-FileHash \.\\sadim-[^<]+\.win64\.installer\.exe\)\.Hash <span class="opt">-eq<\/span> &quot;[0-9a-f]{64}&quot;<\/code>/);
    // Every file has its own command, naming it with its own checksum, so no
    // file's check stands in for another's.
    const listed = [...page.matchAll(/<li>\n<a href="[^"]*\/(sadim-[^"/]+)">(?:(?!<\/li>)[\s\S])*?<code dir="ltr">([0-9a-f]{64})<\/code>/g)];
    assert.ok(listed.length >= 2, lang);
    for (const [, name, sum] of listed) {
      const cmd = name.endsWith(".tar.xz")
        ? `echo &quot;${sum}  ${name}&quot; | sha256sum <span class="opt">-c</span>`
        : `(Get-FileHash .\\${name}).Hash <span class="opt">-eq</span> &quot;${sum}&quot;`;
      assert.ok(page.includes(`<code dir="ltr">${cmd}</code>`), `${lang} ${name}`);
    }
    assert.match(page, new RegExp(`<link rel="canonical" href="https://sadim\\.saqrcorp\\.tech/${lang}/download/">`));
  }
});

test("a file with no published checksum says it cannot be checked, and no other file's command stands in", () => {
  const bare = (name) => ({ ...download(name), sha256: null });
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe"), download("sadim-153.10.0.ar.win64.installer.exe"), bare("sadim-153.10.0.en-US.win64.zip")];
  const linux = [bare("sadim-153.10.0.en-US.linux-x86_64.tar.xz")];
  const some = build("bare-some", { channels: withRelease(windows, linux) });
  const none = build("bare-all", { channels: withRelease(windows.map((f) => ({ ...f, sha256: null })), linux) });
  // The list of checks, below the cards and their steps.
  const checks = (html) => html.slice(html.indexOf('<dl class="check-cmds">'), html.indexOf("</dl>", html.indexOf('<dl class="check-cmds">')));
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = some.read(`${lang}/download/index.html`);
    for (const label of ["portable", "linuxPackage"]) {
      assert.ok(page.includes(`<dd id="check-${label}"><span class="check-file">${esc(t[label])}</span>${esc(t.noChecksum)}</dd>`), `${lang} ${label}`);
    }
    // Each installer the page offers: both in Arabic, the English one in English.
    assert.equal(checks(page).split('<code dir="ltr">(Get-FileHash ').length - 1, lang === "ar" ? 2 : 1, lang);
    assert.doesNotMatch(page, /<code dir="ltr">[^<]*(?:\.win64\.zip|\.tar\.xz)/, lang);
    assert.ok(page.includes(`<p class="check-why">${esc(t.checkWhy)}</p>`), lang);
    // Without the package's checksum the Linux commands start at mkdir, and
    // still stop at the first that fails.
    assert.match(page, /<pre dir="ltr"><code><span class="cmd">mkdir <span class="opt">-p<\/span> [^<]+ &amp;&amp;\n<\/span>/, lang);
    // The step shown at a download checks the file first. An installer's
    // step has the file's own command under it, outside the status region,
    // and keeps what to choose if Windows stops it. A file with no checksum
    // says so first, and the zip's step then leaves Windows' warning out.
    const warning = esc(t.nextInstaller.slice(t.nextInstaller.indexOf(". ") + 2));
    const steps = [...page.matchAll(/<div class="next-step" role="status"><p hidden>([\s\S]*?)<\/p><\/div>(?:\n<div class="next-check" hidden><code dir="ltr">((?:(?!<\/code>)[\s\S])*)<\/code>)?/g)];
    // The card's and the list's: Arabic lists both installers.
    assert.equal(steps.length, lang === "ar" ? 6 : 5, lang);
    for (const [, words, cmd] of steps) {
      const name = words.match(/<bdi dir="ltr">(sadim-[^<]+)<\/bdi>/)[1];
      if (name.endsWith(".installer.exe")) {
        assert.ok(words.includes(esc(t.nextCheckBelow)) && words.endsWith(warning), `${lang} ${name}`);
        assert.equal(cmd, `(Get-FileHash .\\${name}).Hash <span class="opt">-eq</span> &quot;${"ab".repeat(32)}&quot;`, `${lang} ${name}`);
      } else {
        assert.ok(words.startsWith(`${esc(t.noChecksum)} `) && !words.includes(warning) && cmd === undefined, `${lang} ${name}`);
      }
    }
    // The home page shows no checksum (owner, 2026-12-17), so the hero's step
    // links to the file's own command on the download page.
    const home = some.read(`${lang}/index.html`);
    const installer = lang === "ar" ? "installerAr" : "installerEn";
    assert.ok(home.includes(`<a href="/${lang}/download/#check-${installer}">${esc(t.nextCheckLink)}</a>`), lang);
    assert.ok(page.includes(`<dd id="check-${installer}">`), lang);
    assert.doesNotMatch(home, /next-check|Get-FileHash/, lang);
    // With no checksum at all, nothing asks for a command.
    const unchecked = none.read(`${lang}/download/index.html`);
    assert.ok(!unchecked.includes(esc(t.checkRun)), lang);
    assert.equal(checks(unchecked).split(esc(t.noChecksum)).length - 1, lang === "ar" ? 4 : 3, lang);
    assert.doesNotMatch(unchecked, /next-check/, lang);
  }
});

test("a build that offers a page no file is not released there, on the home page as on the download page", () => {
  const site = build("sparse", { channels: withRelease([download("sadim-153.10.0.ar.win64.installer.exe")], [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  const part = (html, start) => html.slice(html.indexOf(start), html.indexOf("</section>", html.indexOf(start)));
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    const closing = part(home, '<section class="closing"');
    const card = part(site.read(`${lang}/download/index.html`), '<section class="dl-card" id="windows"');
    const row = `<a class="os-row" href="/${lang}/download/#windows"><span class="os-name">${esc(t.windowsName)}</span>`;
    if (lang === "en") {
      // An English page never offers the Arabic installer, so Windows has
      // nothing for it: no button, and the closing row and the card agree.
      assert.doesNotMatch(home, /data-os="windows"/);
      assert.match(home, /<div class="cta-one" data-os="linux">/);
      assert.ok(closing.includes(`${row}<span class="meta">${esc(t.notReleased)}</span>`));
      assert.ok(card.includes(`<p class="meta">${esc(t.notReleased)}</p>`));
      assert.doesNotMatch(card, /data-channel=|\.exe/);
    } else {
      assert.match(home, /<div class="cta-one" data-os="windows">\n<a class="button button-big" href="[^"]+\.ar\.win64\.installer\.exe"/);
      assert.ok(closing.includes(row) && !closing.includes(esc(t.notReleased)));
      assert.ok(!card.includes(esc(t.notReleased)));
    }
  }
});

test("download.js shows the reader's system where it has files and leaves the rest alone", () => {
  const source = readFileSync(join(SITE, "assets/download.js"), "utf8");
  const run = (navigator, choices) => {
    let ready;
    const note = { dataset: { template: "You use {os}.", other: "No files." }, hidden: true, textContent: "" };
    const cards = { windows: { dataset: { name: "Windows" } }, linux: { dataset: { name: "Linux" } } };
    const els = choices.map((os, i) => ({ dataset: { os }, hidden: i > 0 }));
    const pick = { querySelectorAll: () => els };
    // The hero's download (data-computer) and the phone's way to send the link.
    const marks = { "[data-computer]": [{ hidden: false }], "[data-phone]": [{ hidden: true }] };
    const document = {
      addEventListener: (_, fn) => (ready = fn),
      querySelectorAll: (sel) => (sel === "[data-os-pick]" ? [pick] : (marks[sel] ?? [])),
      querySelector: (sel) => (sel === "[data-detected]" ? note : cards[sel.match(/data-platform="(\w+)"/)?.[1]] ?? null),
    };
    runInNewContext(source, { navigator, document });
    ready();
    return { shown: els.filter((e) => !e.hidden).map((e) => e.dataset.os), note: note.hidden ? null : note.textContent, cards, phone: !marks["[data-phone]"][0].hidden && marks["[data-computer]"][0].hidden };
  };
  const ua = (userAgent, platform = "") => ({ userAgent, platform });
  const both = ["windows", "linux"];
  assert.deepEqual(run(ua("Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0", "Linux x86_64"), both).shown, ["linux"]);
  assert.deepEqual(run(ua("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Win32"), both).shown, ["windows"]);
  assert.equal(run(ua("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Win32"), both).note, "You use Windows.");
  // A Mac ("Darwin" holds "win"), Android ("Linux" in its agent) and a phone
  // keep the default, and the download page says there are no files yet.
  const mac = run(ua("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Darwin", "MacIntel"), both);
  assert.deepEqual([mac.shown, mac.note], [["windows"], "No files."]);
  assert.deepEqual(run(ua("Mozilla/5.0 (Linux; Android 15; Pixel 9)", "Linux armv8l"), both).note, "No files.");
  assert.deepEqual(run(ua("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "iPhone"), both), { shown: ["windows"], note: "No files.", cards: run(ua("x"), both).cards, phone: true });
  // A phone swaps the download for the way to send the link; a computer,
  // the Mac included, keeps the download.
  assert.equal(run(ua("Mozilla/5.0 (Linux; Android 15; Pixel 9)", "Linux armv8l"), both).phone, true);
  assert.equal(mac.phone, false);
  assert.equal(run(ua("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Win32"), both).phone, false);
  // A system with no button of its own leaves the buttons as they are.
  assert.deepEqual(run({ userAgentData: { platform: "Linux" }, userAgent: "" }, ["windows"]).shown, ["windows"]);
});

test("download.js shows a download's next step at the press, with a Windows file's check command", () => {
  const source = readFileSync(join(SITE, "assets/download.js"), "utf8");
  let ready;
  const step = (after) => {
    const link = { presses: [], addEventListener: (_, fn) => link.presses.push(fn) };
    return { link, firstElementChild: { hidden: true }, nextElementSibling: after, parentElement: { querySelector: () => link } };
  };
  const check = { hidden: true, matches: (sel) => sel === ".next-check" };
  const other = { hidden: true, matches: () => false };
  const steps = [step(check), step(other), step(null)];
  const document = {
    addEventListener: (_, fn) => (ready = fn),
    querySelectorAll: (sel) => (sel === ".next-step" ? steps : []),
    querySelector: () => null,
  };
  runInNewContext(source, { navigator: { userAgent: "" }, document });
  ready();
  assert.deepEqual([...steps.map((s) => s.firstElementChild.hidden), check.hidden], [true, true, true, true]);
  for (const { link } of steps) for (const press of link.presses) press();
  // Each step shows; the check command shows with its own step only.
  assert.deepEqual([...steps.map((s) => s.firstElementChild.hidden), check.hidden, other.hidden], [false, false, false, false, true]);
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
  assert.match(page, /data-updated-from data-template="حدّث سديم نفسه من الإصدار \u2066\{from\}\u2069\."/);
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

test("a notes file saved by the CMS, with an empty date and advisory, reads as null", () => {
  const dir = mkdtempSync(join(tmp, "cms-notes-"));
  const planned = release({ draft: true, date: "", advisory: "" });
  writeFileSync(join(dir, `${planned.version}.json`), JSON.stringify(planned, null, 2));
  const [loaded] = loadReleases(dir);
  assert.equal(loaded.date, null);
  assert.equal(loaded.advisory, null);
  // A released version still needs both.
  writeFileSync(join(dir, `${planned.version}.json`), JSON.stringify({ ...planned, draft: false }, null, 2));
  assert.throws(() => loadReleases(dir), /date/);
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
    // A beta's version goes along; a notes file's form or anything after the beta number does not.
    ["?lang=en-US&from=153.9.0.1b2&to=153.10.0-1", "/en/update-log/153.10.0-1/?from=153.9.0.1b2"],
    ["?lang=en&from=153.9.0-1&to=153.10.0-1", "/en/update-log/153.10.0-1/"],
    ["?lang=en&from=153.9.0.1b2x&to=153.10.0-1", "/en/update-log/153.10.0-1/"],
  ];
  for (const [search, target] of cases) assert.equal(routeTarget("update-log", search, ["en"], releases), target, search);
  // The address Sadim opens once after an update (startup.homepage_override_url, patches/0032): %LOCALE% is en-US or
  // ar, %VERSION% the beta or release now running, %OLD_VERSION% the one before. A version the last deploy did not
  // see goes to the list, never to a 404.
  const betas = ["153.9.0.1b3", "153.9.0.1b2", "153.9.0.1b1"];
  assert.equal(routeTarget("update-log", "?lang=en-US&to=153.9.0.1b3&from=153.9.0.1b2", ["ar"], betas), "/en/update-log/153.9.0.1b3/?from=153.9.0.1b2");
  assert.equal(routeTarget("update-log", "?lang=ar&to=153.9.0.1b4&from=153.9.0.1b3", ["en"], betas), "/ar/update-log/?from=153.9.0.1b3");
  assert.equal(routeTarget("update-log", "?lang=ar&to=153.9.0.1&from=153.9.0.1b3", ["en"], betas), "/ar/update-log/?from=153.9.0.1b3");
  assert.equal(routeTarget("home", "?lang=ar-EG", ["en"], releases), "/ar/");
  assert.equal(routeTarget("home", "", ["ar"], releases), "/ar/");
  assert.equal(routeTarget("home", "", ["en"], releases, "ar"), "/ar/");
});

test("the header: site links, the language, a theme button that needs script, and Download", () => {
  const site = build("header");
  for (const lang of ["ar", "en"]) {
    const other = lang === "ar" ? "en" : "ar";
    for (const page of [`${lang}/index.html`, `${lang}/download/index.html`, `${lang}/update-log/index.html`]) {
      const html = site.read(page);
      // The stored theme is set before the first paint: a blocking script, ahead of the styles.
      assert.match(html, /<script src="\/assets\/prefs\.[0-9a-f]{10}\.js"><\/script>\n<link rel="stylesheet"/, page);
      const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
      // The language menu (owner, 2026-12-16): a globe and this page's
      // language by its own name, opening both languages; the other one links
      // this page in it.
      assert.ok(header.includes(`<details class="menu lang-menu bar-lang" data-menu>`), page);
      assert.ok(header.includes(`<span class="lang-name">${esc(COPY[lang].langName)}</span></summary>`), page);
      assert.ok(header.includes(`hreflang="${other}" data-lang-switch>`), page);
      assert.ok(header.includes(`<span>${esc(COPY[other].langName)}</span></a>`), page);
      assert.doesNotMatch(header, /文A|languages\.svg/, page);
      // On a phone the site's links are in the menu button's list.
      assert.ok(header.includes(`<summary class="tool" aria-label="${esc(COPY[lang].menu)}">`), page);
      assert.ok(header.includes(`<nav class="nav-menu-list">\n<a href="/${lang}/features/">`), page);
      // Hidden until prefs.js can make it work.
      assert.match(header, new RegExp(`<button class="tool theme-toggle" type="button" data-theme-toggle aria-pressed="false" aria-label="${esc(COPY[lang].themeDark)}"[^>]* hidden>`), page);
      assert.match(header, new RegExp(`class="nav-cta" href="/${lang}/download/"`), page);
      const footer = html.slice(html.indexOf("<footer"));
      assert.ok(footer.includes(`<details class="menu lang-menu foot-lang" data-menu>`), page);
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
  const site = build("github-beta", { channels: CHANNELS, published });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    const installer = lang === "ar" ? "ar" : "en-US";
    // One download on the page, in the hero (owner, 2026-12-17).
    const buttons = [...home.matchAll(/<a class="button button-big" href="([^"]+)" data-channel="(\w+)">/g)].filter(([, url]) => url.endsWith(".exe"));
    assert.equal(buttons.length, 1, lang);
    for (const [, url, channel] of buttons) {
      assert.equal(channel, "beta");
      assert.equal(url, `${REPO_URL}/releases/download/v153.9.0.1b2/sadim-153.9.0.1b2.${installer}.win64.installer.exe`);
    }
    // Version and date on the download page, the checksum from GitHub.
    const files = site.read(`${lang}/download/index.html`);
    assert.ok(files.includes(esc(`${fill(t.betaVersion, { version: "153.9.0.1b2" })} · ${formatDate(lang, "2027-01-20")}`)), lang);
    assert.ok(files.includes(`<code dir="ltr">${"cd".repeat(32)}</code>`));
    assert.doesNotMatch(files + home, /\.mar"|SHA256SUMS/);
    assert.match(home, /linux-x86_64\.tar\.xz/);
    // Its own page, with its notes and the GitHub release, at the address the updater opens.
    const page = site.read(`${lang}/update-log/153.9.0.1b2/index.html`);
    assert.ok(page.includes(esc(parseNotes(NOTES)[lang][1])));
    assert.ok(page.includes(`href="${REPO_URL}/releases/tag/v153.9.0.1b2"`));
    assert.ok(page.includes(esc(fill(t.securityBody, { esr: "153.9.0" }))));
    // The update log lists the published beta, and the planned version only while nothing is published.
    const logHtml = site.read(`${lang}/update-log/index.html`);
    assert.ok(logHtml.includes("153.9.0.1b2"));
    assert.ok(logHtml.includes(esc(parseNotes(NOTES)[lang][0])), lang);
    assert.ok(!logHtml.includes("tag-planned") && !logHtml.includes(`href="/${lang}/update-log/153.9.0-1/"`), lang);
  }
  assert.match(site.read("update-log/153.9.0.1b2/index.html"), /data-route="release" data-releases="153\.9\.0\.1b2"/);
  assert.match(site.read("update-log/index.html"), /data-releases="153\.9\.0-1 153\.9\.0\.1b2"/);
});

test("a release without notes in both languages gets the site's own line", () => {
  const published = publishedReleases([ghRelease("v153.10.0.1b1", { body: "Signed beta build." })]);
  const log = updateLog([], published);
  assert.equal(log[0].items, null);
  const logHtml = build("github-plain", { published, releases: [] }).read("en/update-log/index.html");
  assert.ok(logHtml.includes(esc(fill(COPY.en.autoSecurity, { esr: "153.10.0" }))));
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
    assert.match(alias, new RegExp(`<link rel="canonical" href="https://sadim\\.saqrcorp\\.tech/${lang}/update-log/153\\.9\\.0-1/">`));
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
  assert.doesNotMatch(home, /data-channel=/);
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

test("every system with a build target is listed from PLATFORMS, and none without one", () => {
  assert.deepEqual(PLATFORMS.map((p) => [p.key, Boolean(p.target)]), [["windows", true], ["linux", true], ["macos", false], ["android", false]]);
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = build(`platforms-${lang}`, { channels: CHANNELS }).read(`${lang}/download/index.html`);
    const cards = page.slice(page.indexOf('<section class="dl-card"'));
    for (const key of ["windows", "linux"]) assert.ok(cards.includes(`data-platform="${key}"`), `${lang} ${key}`);
    for (const key of ["macos", "android"]) assert.ok(!cards.includes(`data-platform="${key}"`), `${lang} ${key}`);
    assert.equal(cards.split(esc(t.notReleased)).length - 1, 2, lang);
  }
});

test("the deploy rebuilds on releases, update files, notes and once a day, with a read-only token", () => {
  const text = readFileSync(join(REPO, ".github/workflows/deploy-site.yml"), "utf8");
  assert.match(text, /\n  release:\n    types: \[published\]\n/);
  assert.match(text, /\n  schedule:\n    - cron: "[^"]+"\n/);
  for (const path of ["site/**", "updates/**", "launch/hosts.json"]) {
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
  // A beta's version goes along here too, and ?lang= may be a full tag such as en-US.
  assert.equal(routeTarget("release", "?lang=en-US&from=153.9.0.1b2", ["ar"], ["153.9.0.1b3"]), "/en/update-log/153.9.0.1b3/?from=153.9.0.1b2");
  assert.equal(routeTarget("release", "?lang=ar&from=153.9.0.1", ["en"], ["153.9.0.2"]), "/ar/update-log/153.9.0.2/?from=153.9.0.1");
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

// Screenshots are WebP, each under 120 KB. A reader fetches one scheme of
// every picture at the widest size, plus the hero's other scheme (both are
// eager); that is at most 600 KB a page.
test("screenshots stay small: each file and each page's total", () => {
  const site = build("images");
  const shots = site.list.filter((p) => p.startsWith("assets/shots/"));
  assert.ok(shots.length > 0);
  for (const path of shots) {
    assert.match(path, /\.webp$/, path);
    assert.ok(statSync(join(site.out, path)).size <= 120_000, path);
  }
  // Every screenshot SHOTS names exists in both languages and schemes.
  for (const [name, { widths }] of Object.entries(SHOTS)) {
    for (const lang of ["ar", "en"]) for (const scheme of ["light", "dark"]) for (const w of widths) {
      assert.ok(shots.some((p) => p.startsWith(`assets/shots/${name}-${lang}-${scheme}-${w}.`)), `${name}-${lang}-${scheme}-${w}`);
    }
  }
  for (const lang of ["ar", "en"]) {
    const home = site.read(`${lang}/index.html`);
    for (const scheme of ["light", "dark"]) {
      const used = [...home.matchAll(/<img class="shot shot-(\w+)" src="\/([^"]+)"[^>]*>/g)];
      const fetched = new Set(used.filter(([tag, s]) => s === scheme || !tag.includes('loading="lazy"')).map(([, , src]) => src));
      const total = [...fetched].reduce((sum, path) => sum + statSync(join(site.out, path)).size, 0);
      assert.ok(total <= 600_000, `${lang} ${scheme}: ${total} bytes`);
    }
  }
});

test("versions show without esr and the primary buttons are steel (owner, 2026-12-13)", () => {
  assert.equal(showVersion("153.9.0.1b1esr"), "153.9.0.1b1");
  // A release shows the name in release-names.json; a version with no name shows its number.
  assert.equal(showVersion("153.9.0.1"), "1.0");
  assert.equal(showVersion("153.9.0-1"), "1.0");
  assert.equal(showVersion("153.10.0.1"), "153.10.0.1");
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
  for (const selector of [".nav-cta {", ".button,\nbutton {"]) {
    const rule = css.slice(css.indexOf(selector), css.indexOf("}", css.indexOf(selector)));
    assert.match(rule, /background: var\(--primary\);/, selector);
  }
});

test("the waitlist page names each planned paid feature, says none is on sale, and has a form that works without script", async () => {
  const { FEATURES, MAX_EMAIL, TOKEN_SLOT } = await import("../../worker/src/waitlist.js");
  const site = build("waitlist");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const html = site.read(`${lang}/waitlist/index.html`);
    assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`));
    assert.ok(html.includes(esc(t.waitlistLead)), lang);
    assert.deepEqual(t.waitlistFeatures.map(([id]) => id), FEATURES);
    for (const [id, , title, body, note] of t.waitlistFeatures) {
      assert.ok(html.includes(`<h2>${esc(title)}</h2>`), `${lang} ${id}`);
      assert.ok(html.includes(esc(body)), `${lang} ${id}`);
      if (note) assert.ok(html.includes(esc(note)), `${lang} ${id}`);
      // One box per feature, none ticked.
      assert.ok(html.includes(`<input type="checkbox" name="feature" value="${id}">`), `${lang} ${id}`);
    }
    assert.doesNotMatch(html, /checked/);
    const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
    assert.match(form, /<form class="wl-form" method="post" action="\/waitlist\/join">/);
    assert.ok(form.includes(`<input type="hidden" name="lang" value="${lang}">`));
    assert.match(form, new RegExp(`<input id="wl-email" type="email" name="email" required maxlength="${MAX_EMAIL}"`));
    // Only the address, the features, the language and the honeypot go up.
    assert.deepEqual([...form.matchAll(/name="([^"]+)"/g)].map(([, n]) => n).filter((n, i, a) => a.indexOf(n) === i).sort(), ["email", "feature", "lang", "website"]);
    assert.match(form, /<div class="wl-hp" aria-hidden="true"><label>[^<]+ <input type="text" name="website" tabindex="-1" autocomplete="off"><\/label><\/div>/);
    assert.match(form, /<button class="button-big" type="submit">/);
    // What happens to the address, and how to leave.
    for (const key of ["waitlistPromise", "waitlistKept"]) assert.ok(html.includes(esc(t[key])), `${lang} ${key}`);
    assert.ok(html.includes(esc(t.waitlistLeave)), lang);
    // Leaving is a link in every email; no address to write to.
    assert.doesNotMatch(html.slice(html.indexOf("<main"), html.indexOf("</main>")), /mailto:/);
    // No price: nothing is decided.
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    assert.doesNotMatch(main, /[$€£]|\b(?:USD|EUR|EGP|per month|a month)\b|جنيه|دولار|يورو|شهريا/);
    // The pages the form and the emails' links lead to, kept out of search results.
    for (const [page, title] of [
      ["joined", t.waitlistJoinedTitle],
      ["retry", t.waitlistRetryTitle],
      ["confirmed", t.waitlistConfirmedTitle],
      ["left", t.waitlistLeftTitle],
      ["expired", t.waitlistExpiredTitle],
    ]) {
      const done = site.read(`${lang}/waitlist/${page}/index.html`);
      assert.ok(done.includes(`<h1>${esc(title)}</h1>`), `${lang} ${page}`);
      assert.match(done, /<meta name="robots" content="noindex">/);
    }
    // The leave link's page: one button that posts the token; the Worker fills it in.
    const leave = site.read(`${lang}/waitlist/leave/index.html`);
    assert.ok(leave.includes(`<h1>${esc(t.waitlistLeaveTitle)}</h1>`), lang);
    assert.match(leave, /<meta name="robots" content="noindex">/);
    const leaveForms = [...leave.matchAll(/<form[^>]*>/g)].map(([f]) => f);
    assert.deepEqual(leaveForms, [`<form class="wl-form" method="post" action="/waitlist/leave?t=${TOKEN_SLOT}">`]);
    assert.ok(leave.includes(`<button class="button-big" type="submit">${esc(t.waitlistLeaveButton)}</button>`), lang);
    // The confirm link's page: the same shape, so a scanner's GET confirms no one (SAD-9).
    const confirm = site.read(`${lang}/waitlist/confirm/index.html`);
    assert.ok(confirm.includes(`<h1>${esc(t.waitlistConfirmTitle)}</h1>`), lang);
    assert.match(confirm, /<meta name="robots" content="noindex">/);
    const confirmForms = [...confirm.matchAll(/<form[^>]*>/g)].map(([f]) => f);
    assert.deepEqual(confirmForms, [`<form class="wl-form" method="post" action="/waitlist/confirm?t=${TOKEN_SLOT}">`]);
    assert.ok(confirm.includes(`<button class="button-big" type="submit">${esc(t.waitlistConfirmButton)}</button>`), lang);
    for (const page of ["retry", "expired"]) assert.match(site.read(`${lang}/waitlist/${page}/index.html`), new RegExp(`href="/${lang}/waitlist/#join-title"`));
    // Linked from every page's footer; the home page's download band offers
    // only what can be downloaded today.
    for (const page of [`${lang}/index.html`, `${lang}/download/index.html`, `${lang}/waitlist/index.html`]) {
      const footer = site.read(page).slice(site.read(page).indexOf("<footer"));
      assert.ok(footer.includes(`<a href="/${lang}/waitlist/">${esc(t.footWaitlist)}</a>`), page);
    }
    const home = site.read(`${lang}/index.html`);
    const band = home.slice(home.indexOf('id="download"'), home.indexOf("<footer"));
    assert.ok(!band.includes(`href="/${lang}/waitlist/"`), lang);
  }
  // The form may post only to this origin.
  assert.match(site.read("_headers"), /form-action 'self';/);
  assert.doesNotMatch(site.read("_headers"), /form-action 'none'/);
  // The bare address picks a language like / does.
  assert.match(site.read("waitlist/index.html"), /<html lang="ar" dir="rtl" data-route="waitlist">/);
  assert.match(site.read("waitlist/index.html"), /href="\/ar\/waitlist\/"[\s\S]*href="\/en\/waitlist\/"/);
  assert.equal(routeTarget("waitlist", "?lang=ar", ["en"], []), "/ar/waitlist/");
  assert.equal(routeTarget("waitlist", "", ["en-GB"], []), "/en/waitlist/");
});

test("the waitlist's words are flat statements: no price, no hype, no other names", () => {
  const sentences = (text) => text.split(/[.؟?!](?:\s|$)/).filter((x) => x.trim()).length;
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const words = [
      t.waitlistTitle,
      t.waitlistLead,
      ...t.waitlistFeatures.flatMap(([, , title, body, note]) => [title, body, note]),
      t.waitlistPromise,
      t.waitlistKept,
      t.waitlistLeave,
      t.waitlistJoinedBody,
      t.waitlistRetryBody,
      t.waitlistConfirmedBody,
      t.waitlistLeftBody,
      t.waitlistExpiredBody,
      t.waitlistLeaveBody,
    ];
    for (const text of words) {
      assert.doesNotMatch(text, /\b(ESR|Firefox|Mozilla|first|only|free|independent|exclusive|early access|limited|soon)\b/i, text);
      assert.doesNotMatch(text, /!|[\u2013\u2014]|مجان|حصري|قريبا/, text);
      assert.doesNotMatch(text, /\b(Chrome|Edge|Brave|Opera|Vivaldi|Safari|Arc|Proton|Nord)\b/, text);
      assert.ok(sentences(text) <= 2, text);
    }
  }
  // The VPN line says what people can already do in Settings.
  assert.match(COPY.en.waitlistFeatures.find(([id]) => id === "vpn")[4], /your own WireGuard file or proxy/);
  assert.match(COPY.en.waitlistLead, /not on sale yet, and no price is set/);
  // No planning status on a public page (docs/DESIGN.md, "Website words")
  for (const lang of ["ar", "en"]) {
    for (const key of ["waitlistLead", "waitlistDescription"]) assert.doesNotMatch(COPY[lang][key], /\bplan|تخطط|مخطط/i, `${lang} ${key}`);
  }
  assert.equal(COPY.en.waitlistPromise, "We send you one email to confirm, then one when it opens. Every email has a link to leave.");
});

test("waitlist/features.json names each feature on the page in both languages, closed until it ships", async () => {
  const { default: list } = await import("../../waitlist/features.json", { with: { type: "json" } });
  assert.deepEqual(list.features.map((f) => f.id), COPY.en.waitlistFeatures.map(([id]) => id));
  for (const f of list.features) {
    assert.ok(f.name.en && f.name.ar, f.id);
    assert.match(f.name.ar, /[\u0600-\u06ff]/, f.id);
    assert.match(f.link, /^https:\/\//, f.id);
    assert.equal(typeof f.open, "boolean", f.id);
  }
});

test("the privacy page lists every connection with when, what it receives and how to turn it off, in both languages", () => {
  const site = build("privacy");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const html = site.read(`${lang}/privacy/index.html`);
    assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`));
    assert.match(html, new RegExp(`<link rel="canonical" href="https://sadim\\.saqrcorp\\.tech/${lang}/privacy/">`));
    assert.doesNotMatch(html, /<meta name="robots" content="noindex">/);
    assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1, lang);
    assert.ok(html.includes(`<h1>${esc(t.privacyPageTitle)}</h1>`), lang);
    assert.ok(html.includes(esc(fill(t.privacyUpdated, { date: formatDate(lang, PRIVACY_UPDATED) }))), lang);
    // Readable without script: the page loads none of its own.
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    assert.doesNotMatch(main, /<script|<form|<button/);
    // Every connection is a row with all three answers.
    const rows = [...main.matchAll(/<li>\n<h3>[\s\S]*?<\/dl>\n<\/li>/g)].map(([row]) => row);
    assert.equal(rows.length, t.privacyConnections.length, lang);
    t.privacyConnections.forEach(([who, when, what, off], i) => {
      assert.ok(rows[i].includes(`<h3>${esc(who)}</h3>`), `${lang} ${who}`);
      for (const [label, text] of [[t.privacyWhen, when], [t.privacyWhat, what], [t.privacyOff, off]]) {
        assert.ok(rows[i].includes(`<dt>${esc(label)}</dt><dd>${esc(text)}</dd>`), `${lang} ${who}: ${text}`);
      }
    });
    for (const key of ["privacyLocal", "privacyNot", "privacyNever", "privacyCrash", "privacyCrashKept", "privacyOthers", "privacySite", "privacyWaitlist"]) {
      assert.ok(main.includes(esc(t[key])), `${lang} ${key}`);
    }
    assert.ok(main.includes('href="https://github.com/SaqrCorp/SadimBrowser/blob/main/docs/NETWORK.md"'), lang);
    assert.ok(main.includes('href="https://github.com/SaqrCorp/SadimBrowser/blob/main/.github/SECURITY.md"'), lang);
    // Linked from every page's footer and the header.
    for (const page of [`${lang}/index.html`, `${lang}/download/index.html`, `${lang}/update-log/index.html`, `${lang}/privacy/index.html`]) {
      const footer = site.read(page).slice(site.read(page).indexOf("<footer"));
      assert.ok(footer.includes(`<a href="/${lang}/privacy/">${esc(t.privacyPageTitle)}</a>`), page);
    }
    const home = site.read(`${lang}/index.html`);
    assert.ok(home.slice(home.indexOf("<header"), home.indexOf("</header>")).includes(`href="/${lang}/privacy/"`), lang);
  }
  // Crash summaries are opt-in, and the page says so.
  assert.match(COPY.en.privacyCrash, /starts unticked/);
  // The bare address picks a language like / does.
  assert.match(site.read("privacy/index.html"), /<html lang="ar" dir="rtl" data-route="privacy">/);
  assert.match(site.read("privacy/index.html"), /href="\/ar\/privacy\/"[\s\S]*href="\/en\/privacy\/"/);
  assert.equal(routeTarget("privacy", "?lang=ar", ["en"], []), "/ar/privacy/");
  assert.equal(routeTarget("privacy", "", ["ar-EG"], []), "/ar/privacy/");
});

test("the privacy page's words: no hype, no dashes, short answers", () => {
  const sentences = (text) => text.split(/[.؟?!](?:\s|$)/).filter((x) => x.trim()).length;
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const words = [t.privacyPageLead, t.privacyLocal, t.privacySendsLead, ...t.privacyConnections.flat(), t.privacyNever, t.privacyCrash, t.privacyCrashKept, t.privacyOthers, t.privacySite, t.privacyWaitlist];
    for (const text of words) {
      assert.doesNotMatch(text, /!|[\u2013\u2014]/, text);
      assert.doesNotMatch(text, /\b(first|independent|revolutionary|world-class|next-generation|game-changing|blazing|ultimate)\b/i, text);
      assert.doesNotMatch(text, /\b(Chrome|Edge|Brave|Opera|Vivaldi|Safari|Arc)\b/, text);
      assert.ok(sentences(text) <= 3, text);
    }
  }
});

// { path after the host: <lastmod> } from a sitemap.xml.
const lastmods = (xml) => Object.fromEntries([...xml.matchAll(/<loc>([^<]+)<\/loc>\n    <lastmod>([^<]+)<\/lastmod>\n/g)].map(([, loc, day]) => [loc.slice(HOST.length), day]));

test("sitemap.xml gives each page the day it last changed, from the build's data and never the day of the build", () => {
  // A build on any day gives the days of the words and the data.
  const xml = build("lastmod", { now: new Date("2030-01-01T00:00:00Z") }).read("sitemap.xml");
  const days = lastmods(xml);
  assert.equal(Object.keys(days).length, [...xml.matchAll(/<loc>/g)].length);
  for (const lang of ["ar", "en"]) {
    assert.equal(days[`/${lang}/`], PAGE_UPDATED.home, lang);
    assert.equal(days[`/${lang}/features/`], PAGE_UPDATED.features, lang);
    assert.equal(days[`/${lang}/download/`], PAGE_UPDATED.download, lang);
    assert.equal(days[`/${lang}/privacy/`], PRIVACY_UPDATED, lang);
    assert.equal(days[`/${lang}/waitlist/`], PAGE_UPDATED.waitlist, lang);
    assert.equal(days[`/${lang}/update-log/`], PAGE_UPDATED["update-log"], lang);
    // A planned version has no date of its own yet.
    assert.equal(days[`/${lang}/update-log/153.9.0-1/`], PAGE_UPDATED["update-log"], lang);
  }
  // A published beta moves the pages that show it to its day, and only those.
  const published = publishedReleases([ghRelease("v153.9.0.1b2", { date: "2027-01-20T10:00:00Z" })]);
  const live = lastmods(build("lastmod-live", { published }).read("sitemap.xml"));
  for (const lang of ["ar", "en"]) {
    for (const rest of ["/", "/download/", "/update-log/", "/update-log/153.9.0.1b2/"]) assert.equal(live[`/${lang}${rest}`], "2027-01-20", `${lang}${rest}`);
    assert.equal(live[`/${lang}/privacy/`], PRIVACY_UPDATED, lang);
    assert.equal(live[`/${lang}/waitlist/`], PAGE_UPDATED.waitlist, lang);
  }
  // The same data gives the same days.
  assert.deepEqual(lastmods(build("lastmod-again", { published }).read("sitemap.xml")), live);
  for (const day of Object.values(PAGE_UPDATED)) assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  // An indexed page with no day stops the build.
  assert.throws(() => sitemap([["en/new/", `<link rel="canonical" href="${HOST}/en/new/">`]]), /needs the day it last changed/);
});

test("a published version's page is an Article by Saqr Tech on its release day, and versions with the same lines have their own descriptions", () => {
  const plain = "Signed beta build.";
  const published = publishedReleases([
    ghRelease("v153.9.0.1b1", { body: plain, date: "2027-01-02T08:00:00Z" }),
    ghRelease("v153.9.0.1b2", { body: plain, date: "2027-01-09T08:00:00Z" }),
  ]);
  const site = build("article", { published });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const descriptions = [];
    for (const [version, day] of [["153.9.0.1b1", "2027-01-02"], ["153.9.0.1b2", "2027-01-09"]]) {
      const html = site.read(`${lang}/update-log/${version}/index.html`);
      const url = `${HOST}/${lang}/update-log/${version}/`;
      const graph = ldJson(html)["@graph"];
      const article = graph.find((n) => n["@type"] === "Article");
      const heading = fill(t.whatsNew, { version });
      assert.equal(article.headline, heading.replace(/[\u2066-\u2069]/g, ""), url);
      assert.ok(article.headline.length <= 110, article.headline);
      assert.deepEqual([article.datePublished, article.dateModified, article.inLanguage], [day, day, lang], url);
      assert.deepEqual([article.url, article.mainEntityOfPage], [url, url]);
      assert.deepEqual(article.author, PUBLISHER, url);
      assert.deepEqual(article.publisher, PUBLISHER, url);
      assert.deepEqual(graph.find((n) => n["@type"] === "Organization"), COMPANY_NODE, url);
      assert.equal(article.image, tag(html, "property", "og:image"), url);
      // The title names Sadim once; the description says which version and when.
      assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], esc(heading), url);
      const description = html.match(/<meta name="description" content="([^"]*)">/)[1];
      assert.equal(description, esc(article.description), url);
      assert.ok(description.startsWith(esc(fill(t.betaDescription, { version, date: formatDate(lang, day) }))), description);
      descriptions.push(description);
    }
    assert.notEqual(descriptions[0], descriptions[1], lang);
    // A planned version has no release day, so it is no Article.
    const draft = ldJson(site.read(`${lang}/update-log/153.9.0-1/index.html`))["@graph"];
    assert.equal(draft.find((n) => n["@type"] === "Article"), undefined, lang);
    assert.ok(draft.find((n) => n["@type"] === "BreadcrumbList"), lang);
  }
  // A release, not a beta, says so.
  const releasePage = build("article-release", { published: publishedReleases([ghRelease("v153.10.0.1", { body: plain, date: "2027-03-01T08:00:00Z" })]) }).read("en/update-log/153.10.0.1/index.html");
  assert.ok(releasePage.includes(`<meta name="description" content="${esc(fill(COPY.en.releaseDescription, { version: "153.10.0.1", date: formatDate("en", "2027-03-01") }))} `));
});

test("no small label above a heading: each h1 and h2 opens its block, with any tag, date or notice under it (owner, 2026-12-16)", () => {
  const site = build("no-labels");
  const pages = site.list.filter((f) => f.endsWith(".html"));
  assert.ok(pages.some((f) => f.includes("update-log/") && site.read(f).includes('class="news-meta"')));
  for (const path of pages) {
    const html = site.read(path);
    // No eyebrow, kicker or overline anywhere, by class name.
    assert.doesNotMatch(html, /class="[^"]*\b(eyebrow|kicker|overline)\b/, path);
    // The version's channel and date, and the draft notice, come after its heading.
    assert.doesNotMatch(html, /<p class="(?:news-meta|notice)">(?:(?!<\/p>)[\s\S])*<\/p>\s*<h[12][ >]/, path);
  }
  assert.doesNotMatch(readFileSync(join(SITE, "assets/site.css"), "utf8"), /\.(eyebrow|kicker|overline)\b/);
});

test("the Windows warning is explained once, on its own page, and every place that names it links there (Karim, 2026-12-19)", () => {
  const site = build("why-windows");
  const sitemapXml = site.read("sitemap.xml");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = site.read(`${lang}/why-windows-warns/index.html`);
    assert.ok(page.includes(`<h1 data-reveal="1">${esc(t.windowsWarnTitle)}</h1>`), lang);
    // The brief's line, word for word, before any step.
    assert.ok(page.includes(`<p class="lead" data-reveal="2">${esc(t.windowsWarnLead)}</p>`), lang);
    assert.equal(t.windowsWarnSteps.length, 3, lang);
    for (const step of t.windowsWarnSteps) assert.ok(page.includes(`<h2>${esc(step.title)}</h2>\n<p>${esc(step.body)}</p>`), `${lang} ${step.title}`);
    // Its drawing, its way back to the file to check, and its indexed address.
    assert.ok(page.includes('<svg class="ill art art-warn" aria-hidden="true" focusable="false"'), lang);
    assert.ok(page.includes(`<a class="button button-quiet" href="/${lang}/download/#check">${esc(t.windowsWarnCheck)}</a>`), lang);
    assert.ok(sitemapXml.includes(`<loc>https://sadim.saqrcorp.tech/${lang}/why-windows-warns/</loc>`), lang);
    assert.ok(!page.includes('content="noindex"'), lang);
    // The download page's card that names the warning links it, and the
    // root address sends a reader on in their language.
    assert.ok(site.read(`${lang}/download/index.html`).includes(`<a class="arrow-link" href="/${lang}/why-windows-warns/"><span>${esc(t.windowsWarnLink)}</span>`), lang);
    assert.ok(site.read("why-windows-warns/index.html").includes('data-route="why-windows-warns"'), lang);
  }
});

test("a file's command carries one button that opens the file it checked (Karim, 2026-12-19)", () => {
  const site = build("check-open");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = site.read(`${lang}/download/index.html`);
    const open = [...page.matchAll(/<a class="button button-quiet check-open" href="([^"]+)">/g)].map((m) => m[1]);
    // One per checked file the page offers, each the file itself.
    assert.ok(open.length >= 1, lang);
    for (const href of open) assert.match(href, /releases\/download\/|github\.com/, lang);
    assert.ok(page.includes(`<span>${esc(t.checkOpen)}</span>`), lang);
  }
});

test("a version's notes are what changed for the reader, and the version sits under them (Karim, 2026-12-19)", () => {
  const plain = "Signed beta build.";
  const site = build("notes-three", { published: publishedReleases([ghRelease("v153.9.0.1b1", { body: plain, date: "2027-01-02T08:00:00Z" })]) });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = site.read(`${lang}/update-log/153.9.0.1b1/index.html`);
    const notes = page.indexOf(`<h2 id="note-for-you">${esc(t.noteForYou)}</h2>`);
    const foot = page.indexOf('<p class="news-meta">');
    assert.ok(notes > 0, lang);
    assert.ok(foot > notes, lang);
    // The day and the channel are under the notes, and the heading is above them.
    assert.ok(page.indexOf("<h1") < notes, lang);
    assert.ok(page.slice(foot).includes(esc(fill(t.released, { date: formatDate(lang, "2027-01-02") }))), lang);
  }
});
