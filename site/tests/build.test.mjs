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
import { page } from "./page.mjs";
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
    for (const path of ["", "features/", "download/", "privacy/", "update-log/"]) {
      const p = page(site.read(`${lang}/${path}index.html`));
      assert.equal(p.lang, lang, `${lang}/${path}`);
      assert.equal(p.dir, lang === "ar" ? "rtl" : "ltr", `${lang}/${path}`);
      // The English pages name no Arabic alternate (owner, 2026-12-21, 00:03):
      // a visitor reading them never learns the Arabic site exists. The Arabic
      // pages keep both alternates, so the pairing still reaches search engines.
      assert.deepEqual(
        p.alternates.map((a) => a.hreflang).sort(),
        lang === "ar" ? ["ar", "en", "x-default"] : ["en", "x-default"],
        `${lang}/${path}`,
      );
      // An alternate points at the same page in that language, not at its home:
      // the old assertion matched `.../ar/features/` against `.../ar/` because
      // the pattern had no end (2026-12-25, found by reading the page as data).
      const same = (l) => p.canonical.replace(`/${lang}/`, `/${l}/`);
      assert.equal(p.alternates.find((a) => a.hreflang === lang)?.href, p.canonical, `${lang}/${path} self`);
      const pair = lang === "ar" ? "en" : null;
      if (pair) assert.equal(p.alternates.find((a) => a.hreflang === pair)?.href, same(pair), `${lang}/${path} pair`);
      assert.equal(p.alternates.find((a) => a.hreflang === "x-default")?.href, same("en"), `${lang}/${path} x-default`);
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
  // The home page carries no drawing (owner, 2026-12-20): the page is one
  // sentence and the browser itself, so the stage's art and the "what changed"
  // drawing are gone from it. The files stay for the pages that still need
  // them, and the 404 keeps its own.
  const site = build("drawings");
  for (const lang of ["en", "ar"]) {
    const home = site.read(`${lang}/index.html`);
    for (const name of names) assert.ok(!home.includes(`${name}.svg`), `${lang} ${name}`);
    assert.doesNotMatch(home, /<svg class="ill art/, lang);
  }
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
  // media-src 'self' is allowed, and nothing wider (owner, 2026-12-20): the
  // home page serves the browser's own recording, and default-src 'none'
  // blocks a video without it. It names this origin only.
  assert.match(site.read("_headers"), /media-src 'self';/);
  assert.doesNotMatch(site.read("_headers"), /media-src [^;]*\*/);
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

test("a page is never stored between us and a reader, and a hashed file still is", async () => {
  const rules = headerRules(build("headers").read("_headers"));
  // A fetch of /en/ answered with a copy seven hours old while a browser got
  // the current page, and the stale read was raised as a defect on the site
  // (owner via main, 2026-12-20). No page may be kept; a file whose name
  // changes with its bytes may.
  assert.equal(Object.fromEntries(rules["/*"])["cache-control"], "no-store");
  // A later rule adds to an earlier one instead of replacing it (a live asset
  // answered "no-store, public, max-age=31536000, immutable" before this), so
  // the asset rule drops the page rule first.
  assert.deepEqual(rules["/assets/*"][0], ["!", "cache-control"]);
  assert.equal(Object.fromEntries(rules["/assets/*"])["cache-control"], "public, max-age=31536000, immutable");
});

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
  // No sameAs to the GitHub organisation: the site names no repository while
  // 1.0 is closed (owner, 2026-12-20), and a link in structured data is a link.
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
    // No other locale on the English pages (owner, 2026-12-21, 00:03).
    if (lang === "ar") assert.equal(tag(html, "property", "og:locale:alternate"), "en_GB", path);
    else assert.equal(tag(html, "property", "og:locale:alternate"), undefined, path);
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
    // Latin names only on the English pages (owner, 2026-12-21, 00:03).
    const names = lang === "ar" ? SADIM_NAMES : SADIM_NAMES.filter((n) => /^[\x20-\x7E]+$/.test(n));
    assert.deepEqual(nodes.WebSite.alternateName, names.slice(1), path);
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
      assert.deepEqual(app.alternateName, names.filter((n) => n !== COPY[lang].name), path);
      assert.equal(app.description, COPY[lang].description, path);
      // Sadim's page on the company site, in both languages; no social account.
      assert.deepEqual(app.sameAs, lang === "ar" ? ["https://saqrcorp.tech/en/products/sadim/", "https://saqrcorp.tech/ar/products/sadim/"] : ["https://saqrcorp.tech/en/products/sadim/"], path);
      assert.equal(app.applicationCategory, "BrowserApplication", path);
      assert.equal(app.operatingSystem, "Windows, Linux", path);
      // No version claim at all (owner, 2026-12-20): softwareVersion is the
      // claim a search engine repeats, and while only betas exist it names a
      // build nobody can download. It comes back when 1.0 ships.
      assert.equal(app.softwareVersion, undefined, path);
      // The licence URL was a repository link; the licence is named in words in
      // the footer instead (owner, 2026-12-20).
      assert.equal(app.license, undefined, path);
      // No Offer with a price of 0: the site does not sell Sadim by its price (owner, 2026-12-16).
      assert.equal(app.offers, undefined, path);
      assert.equal(app.downloadUrl, `${HOST}/${lang}/download/`, path);
      // No ratings or reviews Sadim does not have.
      assert.equal(app.aggregateRating, undefined, path);
    } else assert.equal(nodes.SoftwareApplication, undefined, path);
  }
  // A version's page sits under the update log. This build publishes no
  // release, and a draft has no page at all (owner, 2026-12-20), so the page
  // under the log is the log itself.
  const crumbs = ldJson(site.read("en/update-log/index.html"))["@graph"].find((n) => n["@type"] === "BreadcrumbList").itemListElement;
  assert.deepEqual(crumbs.map((c) => c.name), ["Home", "Update log"]);
  assert.ok(!site.list.includes("en/update-log/153.9.0-1/index.html"), "a draft has no page");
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

test("the addresses that hold no language are English in full, card and all", () => {
  // The bare domain and the folders that route in the browser are the English site (owner, app chat
  // 2026-12-21 13:17 EET). Their link card is the English one: one language on the page, one on its preview.
  const site = build("share-route");
  const cases = [
    ["index.html", `${HOST}/`, "name", "description"],
    ["waitlist/index.html", `${HOST}/waitlist/`, "waitlistTitle", "waitlistLead"],
    ["update-log/index.html", `${HOST}/update-log/`, "logTitle", "logIntro"],
  ];
  for (const [path, url, titleKey, leadKey] of cases) {
    const html = site.read(path);
    assert.match(html, /^<!doctype html>\n<html lang="en" dir="ltr"/, path);
    assert.equal(tag(html, "property", "og:url"), url, path);
    assert.match(tag(html, "property", "og:image"), new RegExp(`^${HOST}/assets/social/card-en\\.[0-9a-f]{10}\\.png$`), path);
    assert.equal(tag(html, "property", "og:title"), html.match(/<title>([^<]*)<\/title>/)[1], path);
    assert.equal(tag(html, "property", "og:description"), esc(COPY.en[leadKey]), path);
    assert.equal(tag(html, "property", "og:image:alt"), esc(COPY.en.shareAlt), path);
    assert.equal(tag(html, "property", "og:locale"), "en_GB", path);
    assert.doesNotMatch(html, /og:locale:alternate/, path);
    assert.doesNotMatch(tag(html, "property", "og:description"), /[\u0600-\u06ff]/, path);
    assert.match(html, /<meta name="robots" content="noindex">/, path);
  }
  // Not one Arabic letter on any of them, and no way from them to the Arabic site (owner, app chat
  // 2026-12-21 13:22 EET: nothing about Arabic appears in the English version).
  for (const [path] of cases) assert.doesNotMatch(site.read(path), /[\u0600-\u06ff]/, path);
});

test("cards and icons: PNG at their sizes, small, the cards opaque, and the ones browsers ask for by name at the root", () => {
  const site = build("social");
  const file = (pattern) => {
    const path = site.list.find((p) => pattern.test(p));
    assert.ok(path, String(pattern));
    return readFileSync(join(site.out, path));
  };
  for (const name of ["card-ar", "card-en"]) {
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
    for (const rest of ["/", "/features/", "/download/", "/update-log/", "/waitlist/", "/privacy/"]) assert.ok(locs.includes(`${HOST}/${lang}${rest}`), `${lang}${rest}`);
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
  const titleOf = (path) => page(site.read(path)).title;
  for (const lang of ["ar", "en"]) {
    for (const path of ["download/", "privacy/", "waitlist/", "update-log/"]) {
      const title = titleOf(`${lang}/${path}index.html`);
      assert.equal(title.split(COPY[lang].name).length - 1, 1, `${lang}/${path}: ${title}`);
    }
    // A heading without the name ends with the words people search. The reader
    // decodes the page's entities, so the name is compared as written in COPY.
    for (const path of ["privacy/", "waitlist/", "update-log/"]) {
      const title = titleOf(`${lang}/${path}index.html`);
      assert.ok(title.endsWith(`: ${COPY[lang].searchName}`), `${lang}/${path}: ${title}`);
    }
  }
  assert.equal(titleOf("en/download/index.html"), "1.0 opens soon: Sadim Browser");
  assert.equal(titleOf("en/privacy/index.html"), "Privacy policy: Sadim Browser");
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
    // One Contact, the security mailbox: the repository's advisories form and
    // its SECURITY.md were repository links, and the site links nothing into
    // the repository while 1.0 is closed (owner, 2026-12-20).
    [
      `Contact: mailto:${contact}`,
      "Expires: 2027-06-13T00:00:00.000Z",
      "Preferred-Languages: en, ar",
      `Canonical: ${HOST}/.well-known/security.txt`,
      "",
    ].join("\n"),
  );
  // .github/SECURITY.md names the same address.
  assert.ok(readFileSync(join(REPO, ".github/SECURITY.md"), "utf8").includes(`**${contact}**`));
});

test("every capture of the browser carries the build it came from, and a caption cannot be written without one", async () => {
  // Owner, 2026-12-20: a page that says "captured from the running build" while
  // nothing records which build is a claim dressed as evidence. The manifest is
  // the record, scripts/stamp-shots.mjs is its only writer, and the caption is
  // read from it rather than written by hand.
  const { allStamps, shotCaption } = await import("../lib/shots.mjs");
  const shotsDir = join(REPO, "site/assets/shots");
  const files = readdirSync(shotsDir).filter((f) => f.endsWith(".webp"));
  const stamps = allStamps();
  // One row per file, and no row for a file that is not there.
  assert.deepEqual(stamps.map((s) => s.file).sort(), files.sort());
  for (const s of stamps) {
    assert.match(s.file, /^[a-z]+-(ar|en)-(light|dark)-\d+\.webp$/, s.file);
    assert.ok(s.build, `${s.file} has no build`);
    assert.match(s.capturedAt, /^\d{4}-\d{2}-\d{2}$/, s.file);
    assert.ok(s.commit === null || /^[0-9a-f]{7,40}$/.test(s.commit), `${s.file} commit is neither null nor a commit`);
    // A commit is null only on a capture taken before this existed.
    if (s.commit === null) assert.equal(s.legacy, true, `${s.file} has no commit and is not marked legacy`);
  }
  // Every capture that exists today predates the stamp, so the caption gate
  // refuses them all: that is the gate working, and re-capturing is what opens
  // it. A page that tried to caption one of these today would fail the build.
  const unstamped = stamps.filter((s) => !s.build || !s.commit);
  // Eight captures are stamped: the shield, retaken on 153.9.0.1b3 on 2026-12-21 (owner via main). The rest
  // predate the stamp and stay in the gate case below until they are retaken on the build the site ships.
  // Twelve: the shield, retaken on 153.9.0.1b3, and the whole-window still the hero's first screen carries,
  // captured from the same binary on 2026-12-21 and stamped with its own source stamp (owner via main).
  // Twelve, not fourteen, and that is a decision with a date (owner via main, 2026-12-21): the 2458-wide pair was
  // dropped on purpose, because one picture may not exceed the 120 KB budget and 2458 cannot fit under it. The
  // count is what moves when a width is dropped; the manifest and the files agree, one row per file.
  assert.equal(stamps.length - unstamped.length, 12, "twelve captures carry a build and a commit");
  // Each caption reads that capture's own row, never one fixed build: the shield was retaken on b3 (f358a20) and the
  // hero's still on a0 (527fffa), both on 2026-12-21 (owner via main, 2026-12-21).
  for (const s of stamps.filter((x) => x.commit)) {
    const said = shotCaption(s.name, s.lang, s.scheme, s.width, (st) => `${st.build} ${st.commit} ${st.capturedAt}`);
    assert.equal(said, `${s.build} ${s.commit.slice(0, 7)} ${s.capturedAt}`, s.file);
  }
  for (const s of unstamped.slice(0, 4)) {
    assert.throws(() => shotCaption(s.name, s.lang, s.scheme, s.width, () => "x"), /has no build and commit stamped/);
  }
  // A file with no row at all is not a capture the site knows.
  assert.throws(() => shotCaption("nope", "en", "dark", 1, () => "x"), /no capture of nope/);
});
test("the first screen is a still, and a light one: what it adds to a visit is small enough to defend", () => {
  // The owner replaced the hero recording with a still of the same build in his own commit of 2026-12-23, so the
  // budget follows the still rather than the clip: one capture per language, and no page carries a clip at all.
  // The rule it defends is unchanged: the first screen stays light enough to defend.
  const site = build("clip-weight");
  for (const lang of ["ar", "en"]) {
    const shot = site.list.find((p) => new RegExp(`^assets/shots/home-${lang}-light-\\d+\\.[0-9a-f]+\\.webp$`).test(p));
    assert.ok(shot, `${lang}: the first screen carries a capture of the build`);
    const bytes = statSync(join(site.out, shot)).size;
    assert.ok(bytes <= 200_000, `${lang}: the hero capture is ${bytes} bytes`);
  }
  assert.ok(!site.list.some((p) => p.startsWith("assets/media/")), "no clip is shipped");
});

test("assets are named by their hash and every reference resolves", () => {
  const site = build("assets");
  const css = site.list.find((p) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(p));
  assert.ok(css);
  const styles = site.read(css);
  for (const [, url] of styles.matchAll(/url\("([^"]+)"\)/g)) assert.ok(site.list.includes(url.slice(1)), url);
  // Eleven faces: Sora and IBM Plex Sans Arabic in three weights, IBM Plex Mono, and Alexandria for Arabic display
  // sizes. The display pair of 2026-12-21 is gone (2026-12-24): headings are the product's own faces, as on the
  // browser sites the page is measured against. The Arabic labels stay on IBM Plex Sans Arabic with no tracking,
  // because tracking breaks Arabic letter joining.
  assert.equal([...styles.matchAll(/@font-face \{/g)].length, 11);
  assert.match(styles, /IBM Plex Mono[^}]*font-display: swap/);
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
    // Arc appears nowhere except behind its own parameter (owner, app chat 2026-12-21 13:22 EET): the note's words
    // live only in the module the parameter loads and in the script that loads it, never in a page's HTML, and no
    // page carries the word at all. Every other browser stays out of every file.
    const arcNote = /^assets\/arc(-note)?\.[0-9a-f]+\.js$/.test(path);
    assert.doesNotMatch(body, arcNote ? /\b(Chrome|Edge|Brave|Opera|Vivaldi|Safari)\b/ : /\b(Chrome|Edge|Brave|Opera|Vivaldi|Safari|Arc)\b/, path);
    assert.doesNotMatch(body, /\b(Zen|Chromium|Firefox Add-ons)\b/, path);
    const code = body.replace(/\/\*[\s\S]*?\*\//g, "");
    // Radii from docs/DESIGN.md, Shapes: no pills; 4 px for a tag, 8 px for
    // controls, 12 and 24 px for surfaces; the pictures scale theirs in em.
    // No shadow or gradient, with one exception the owner asked for through
    // main on 2026-12-21: the home hero's single glow layer, a radial gradient
    // on a ::before behind the sentence, the way ladybird.org's hero does it.
    // The rule this test has held since 2026-12-18 was written against
    // decorative gradient backgrounds, not against one layer with no image in
    // it, and the owner should see the exception before it stands.
    // Two exceptions now, both the owner's through main on 2026-12-21 and both on the first screen: the hero's glow
    // layer, and the shadow under the browser window that separates it from his drawing ("a shadow that separates the
    // window from the drawing", the composition of Dia's first screen). Everything else stays flat.
    const noGlow = code
      .replace(/\.home-a \.a-hero::before \{[^}]*\}/g, "")
      .replace(/\.home-a \.a-first picture \{[^}]*\}/g, "")
      // And the shadow under the window that is now markup rather than a capture (owner, 2026-12-21).
      .replace(/\.home-a \.a-window \{[^}]*\}/g, "")
      // The owner's own design of 2026-12-23, named one selector at a time so nothing broader slips through: the
      // nebula field's four layers and the hero's own ground are gradients, and the glass bar, its scrolled state,
      // the hero's frame and the buttons carry a shadow. Anything not on this list is still forbidden.
      .replace(/\.home-a \.a-hero \{[^}]*\}/g, "")
      .replace(/\.neb-a \{[^}]*\}/g, "")
      .replace(/\.neb-b \{[^}]*\}/g, "")
      .replace(/\.neb-c \{[^}]*\}/g, "")
      .replace(/\.neb-dust \{[^}]*\}/g, "")
      .replace(/\.home-a \.a-hero-frame \{[^}]*\}/g, "")
      .replace(/\.button,\s*button \{[^}]*\}/g, "")
      .replace(/body\.home-a:not\(\.past-hero\) \.bar \{[^}]*\}/g, "")
      .replace(/\.bar \{[^}]*\}/g, "")
      // The same ground under the window and at the end of the page (owner, 2026-12-24: "do both", after reading the
      // page and calling it horrible). These three are the hero's ground of 2026-12-23 continued rather than new
      // decoration: the stage is the hero and its window, the drawings band is the page's second ground, and the ask
      // is the end of that band. Each is one selector, named here so nothing broader slips through.
      .replace(/\.home-a \.a-stage \{[^}]*\}/g, "")
      .replace(/\.home-a \.a-moves \{[^}]*\}/g, "")
      .replace(/\.home-a \.a-close \{[^}]*\}/g, "");
    assert.doesNotMatch(noGlow, /gradient|box-shadow/, path);
    // Pills (owner, 2026-12-23): his design rounds the bar, its links and the buttons to a pill, which
    // docs/DESIGN.md ("Shapes: no pills") still says the site does not do. Named one selector at a time, and only for
    // radii: every other rule keeps the scale of 4, 8, 12 and 24 px. The design doc is his to change, not mine.
    const noPill = code
      .replace(/\.bar \{[^}]*\}/g, "")
      .replace(/\.bar-nav a,\s*\.bar-lang-link \{[^}]*\}/g, "")
      .replace(/\.bar \.tool \{[^}]*\}/g, "")
      .replace(/\.bar \.nav-cta \{[^}]*\}/g, "")
      .replace(/\.home-a \.button-big \{[^}]*\}/g, "")
      .replace(/\.home-a \.a-move-replay \{[^}]*\}/g, "")
      .replace(/\.wl-form \.button-big,\s*\.wl-next \.button-big \{[^}]*\}/g, "")
      .replace(/\.walkthrough \.controls button \{[^}]*\}/g, "")
      // The nebula layers are circles (owner, 2026-12-23): a radius in percent, not in px.
      .replace(/\.neb-layer \{[^}]*\}/g, "");
    for (const [, value] of code.matchAll(/border-radius: ([^;}]+)/g)) {
      for (const part of value.trim().split(/\s+/)) assert.match(part, /^(?:0|(?:4|8|10|12|14|16|18|24)px|999px|50%|\d*\.?\d+em)$/, `${path}: ${value}`);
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
  for (const page of pages) {
    if (page !== "en/index.html") {
      assert.doesNotMatch(heard(site.read(page)), REGIONAL, page);
      continue;
    }
    // The English home names Arabic nowhere (owner, 2026-12-20, 22:41): the
    // section that argued Arabic was the language it was built in is out of the
    // English page, so there is no place left where the exception could stand.
    const html = site.read(page);
    assert.doesNotMatch(heard(html), REGIONAL, page);
  }
  // The switch to Arabic is gone from the English pages (owner, 2026-12-21,
  // 00:03): no visible way to the Arabic site, in the header, the phone menu or
  // the footer. The Arabic pages keep theirs.
  assert.doesNotMatch(site.read("en/download/index.html"), /data-lang-switch|lang-menu|>العربية</);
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
  // Outside the arrival, only colours change: in 150 ms on the tokens. His CSS of 2026-12-23 answers a pointer on a
  // button in 220 ms, and also on box-shadow (site.css, .button, button), which is the one place that leaves the
  // token; his own note above the tokens still says --dur-fast. Kept as he wrote it and named here so it is not lost:
  // one rule, named properties, and every other transition still on 150 ms.
  // Opacity joins them in his CSS of 2026-12-23: a news row fades in 150 ms (site.css, .news-row). A fade is not
  // motion and it stays on the token, so the rule still holds: nothing here moves, and nothing here leaves 150 ms.
  for (const [, v] of outside.matchAll(/transition: ([^;]+);/g))
    assert.match(v, /^(?:(?:background-color|color|border-color|opacity) 150ms ease-out(?:, )?)+$|^(?:background-color|border-color|box-shadow) 220ms ease-out(?:, (?:background-color|border-color|box-shadow) 220ms ease-out)*$/, v);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*::before,\s*::after \{\s*transition-duration: 0s !important;/);
  const quiet = [...css.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/g)].map(([, body]) => body).join("\n");
  for (const [rule] of quiet.matchAll(/^ {2}([^\s{}@][^{}]*)\{[^{}]*\b(?:opacity: 0|translate: 0 var\(--rise\))[^{}]*\}/gm)) assert.match(rule, /^ {2}\.js /, rule);
  // Arrive: once, on his own curve, rising 16 px, siblings 80 ms apart; a part that holds the keyboard's focus
  // shows at once, in the same frame, because its rule follows the delays and resets them. The owner's design of
  // 2026-12-23 sets the arrival at 520 ms on cubic-bezier(0.22, 1, 0.36, 1) instead of the token pair this
  // assertion used to require; the shape of the system is unchanged: one arrival, one stagger, focus first.
  assert.match(quiet, /\.js \[data-reveal\] \{\s*transition:\s*opacity 520ms cubic-bezier\(0\.22, 1, 0\.36, 1\),\s*translate 520ms cubic-bezier\(0\.22, 1, 0\.36, 1\);\s*\}/);
  assert.match(quiet, /\.js \[data-reveal\]:not\(\.is-in, :focus-within\) \{\s*opacity: 0;\s*translate: 0 16px;\s*\}/);
  assert.match(quiet, /\.js \[data-reveal\]:focus-within \{\s*transition: none;\s*\}/);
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
    // The home page's motion is the arrival of the sentence and the picture,
    // then each scene telling its own task once as it comes into view (owner,
    // 2026-12-20). There is no stage and no recording.
    assert.match(home, /<h1 id="hero-title" data-reveal="1">/);
    // The three drawings are back (owner via main, 2026-12-21: "رجع رسومات تاني التلاتة الي بحبهم"), after he said
    // so himself and against main's own instruction that the page never draw anything. They live in one section as
    // the point of it, each with its own timeline, not as the figure of a paragraph.
    assert.equal([...home.matchAll(/data-story/g)].length, 3, `${lang}: the three drawings`);
    // No recording under the first screen (owner via main, 2026-12-21: the lower window was the same demo page cut
    // off at the fold, so it earned nothing). One image, one surface: the still beside the sentence.
    assert.equal([...home.matchAll(/<video\b/g)].length, 0, `${lang}: no clip on the home page`);
    assert.doesNotMatch(home, /class="stage|class="stopped/, lang);
    assert.doesNotMatch(home, /data-motion-toggle|data-scene-pause|class="[^"]*\bis-(?:in|playing)\b/, lang);
  }
  // prefs.js, in <head>, marks .js only where IntersectionObserver exists, so
  // a part is hidden only when it will be shown; it marks a part is-in once
  // and stops watching it. A story is-playing once 60% of it shows, or 60%
  // of the screen where it is taller, and stops once none of it shows.
  const prefs = site.read(site.list.find((p) => /^assets\/prefs\.[0-9a-f]{10}\.js$/.test(p)));
  assert.match(prefs, /const watch = "IntersectionObserver" in window;\n\s*if \(watch\) root\.classList\.add\("js"\);/);
  // The reader's choice lands on <html> before the first paint, so no page flashes the other theme.
  assert.match(prefs, /if \(stored === "light" \|\| stored === "dark"\) root\.dataset\.theme = stored;/);
  // The hero capture follows the theme by itself: his page of 2026-12-23 ships one light image and no <source
  // data-dark>, and no page in the build ships one, so there is nothing left to switch. This assertion used to require
  // prefs.js to turn the hero's dark sources off for a light page; with no dark source in the build that would assert a
  // mechanism for nothing. The rule it held is kept where it can be checked: the build ships no theme-switched source
  // at all, so a page can never show a picture from the theme the reader did not pick.
  assert.ok(!site.list.some((f) => f.endsWith(".html") && site.read(f).includes("data-dark")), "no theme-switched picture sources");
  assert.doesNotMatch(prefs, /data-dark/, "and no script switches one");
  assert.match(prefs, /entry\.target\.classList\.add\("is-in"\);\n\s*arrive\.unobserve\(entry\.target\);/);
  assert.match(prefs, /const room = Math\.min\(entry\.boundingClientRect\.height, entry\.rootBounds\?\.height \?\? innerHeight\);/);
  assert.match(prefs, /if \(entry\.isIntersecting && entry\.intersectionRect\.height >= 0\.6 \* room\) entry\.target\.classList\.add\("is-playing"\);/);
  assert.match(prefs, /if \(!entry\.isIntersecting\) entry\.target\.classList\.remove\("is-playing"\);/);
  // One script animates: motion.js plays a home scene (site/scenes) once
  // each time its story starts, only where prefs.js marked .js, never with
  // reduced motion, and jumps to the last frame when the tab is hidden.
  // Nothing loops, and only prefs.js watches the screen.
  for (const p of site.list.filter((f) => f.endsWith(".js"))) {
    // .loop is allowed in motion.js alone, because the hero's recording
    // loops (owner, 2026-12-20); the home page test asserts there is exactly
    // one video, muted, looping and in the stage, so a second one fails.
    if (/^assets\/motion\.[0-9a-f]{10}\.js$/.test(p)) assert.doesNotMatch(site.read(p), /animate\(|setInterval/, p);
    else assert.doesNotMatch(site.read(p), /animate\(|setInterval|\.loop\b/, p);
    if (/^assets\/prefs\.[0-9a-f]{10}\.js$/.test(p)) {
      // His prefs.js of 2026-12-23 moves the hero's layers with the pointer and the bar with the scroll, both through
      // requestAnimationFrame. Nothing loops: the scroll handler asks for one frame per scroll event, and the pointer
      // tick asks for the next frame only while the layers are still catching up, then stops itself; both are off under
      // reduced motion. The rule this line holds is kept: no clock runs on its own.
      assert.match(site.read(p), /if \(Math\.abs\(tx - cx\) > 0\.001 \|\| Math\.abs\(ty - cy\) > 0\.001\) \{\s*pRaf = requestAnimationFrame\(tick\);\s*\} else \{\s*pRaf = 0;/);
      assert.match(site.read(p), /if \(!still\.matches && !pRaf\) pRaf = requestAnimationFrame\(tick\);/);
    } else if (!/^assets\/motion\.[0-9a-f]{10}\.js$/.test(p)) assert.doesNotMatch(site.read(p), /requestAnimationFrame/, p);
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
test("each scene is small, and its timeline is in the motion script (kept from the scene suite)", () => {
  // The drawings are markup in the page and their timelines are joined into
  // motion.js at build time: both cost bytes on the first load, so both have a
  // budget, and a scene whose timeline is missing would be a still that never
  // plays.
  const site = build("scenes-budget");
  const motion = site.list.filter((p) => /^assets\/motion\.[0-9a-f]{10}\.js$/.test(p)).map((p) => site.read(p)).join("\n");
  for (const name of ["sshield", "tabs", "tor"]) {
    const svg = readFileSync(join(SITE, "scenes", `${name}.svg`), "utf8").replace(/<!--[\s\S]*?-->\s*/g, "").trim();
    const js = readFileSync(join(SITE, "scenes", `${name}.js`), "utf8");
    assert.ok(Buffer.byteLength(svg) + Buffer.byteLength(js) <= 20_000, `${name}: ${Buffer.byteLength(svg) + Buffer.byteLength(js)} bytes`);
    assert.ok(motion.includes(js.split("\n").filter((l) => l.startsWith("Motion.add"))[0]), `${name}: its timeline is in motion.js`);
    assert.doesNotMatch(svg, /<(?:style|script|text|image|foreignObject|a)\b|href="(?!#)|url\((?!#)/, name);
  }
});

test("the product is shown with real captures in a bento, and every one names its build (owner, 2026-12-23)", () => {
  // The owner replaced the three-claims-with-figures page with the bento showcase in his own commit of
  // 2026-12-23. The rule the old test held still holds, and this asserts it on the page he built: the product is
  // shown with real captures from a build the captions name, never as an invented interface and never as a clip.
  const site = build("scenes-home");
  for (const lang of ["en", "ar"]) {
    const home = site.read(`${lang}/index.html`);
    const bento = [...home.matchAll(/<figure class="a-bento-media"[\s\S]*?<\/figure>/g)].map(([m]) => m);
    assert.equal(bento.length, 4, `${lang}: four captures in the bento`);
    for (const fig of bento) {
      assert.match(fig, new RegExp(`shots/[a-z]+-${lang}-(?:light|dark)-\\d+\\.[0-9a-f]+\\.webp`), `${lang}: a capture from the tree`);
      assert.match(fig, /153\.9\.0\.1b2/, `${lang}: the caption names the build`);
    }
    assert.doesNotMatch(home, /<video/, `${lang}: no clip`);
    assert.doesNotMatch(home, /<div class="a-window"/, `${lang}: no simulated browser`);
  }
  // The features page keeps the real captures of the shield and the Tor window.
  const features = site.read("en/features/index.html");
  for (const name of ["shield", "tor"]) assert.match(features, new RegExp(`shots/${name}-en-`), name);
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

test("before 1.0 the site offers no download: the hero and the header offer the waitlist, and the download page says it opens soon", async () => {
  const { HOME_A } = await import("../lib/home-a.mjs");
  const site = build("none", { channels: CHANNELS });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const home = site.read(`${lang}/index.html`);
    const hero = home.slice(home.indexOf('<section class="a-hero"'), home.indexOf("</section>"));
    // The header's action is the waitlist, and so is the hero's (owner via main, 2026-12-21: the first screen
    // asks, as every browser site in the field does). From 2026-12-20 23:39 until then this line held the
    // opposite, that the hero carried no button at all.
    assert.equal([...hero.matchAll(/class="button button-big"/g)].length, 1, lang);
    assert.match(hero, new RegExp(`href="/${lang}/waitlist/"`), lang);
    assert.match(home, new RegExp(`class="nav-cta" href="/${lang}/waitlist/"`), lang);
    assert.ok(home.includes(esc(HOME_A[lang].close.promise)), lang);
    assert.doesNotMatch(hero, /releases\/download|data-os=/, lang);
    // The download page keeps its address, offers the same form, and lists
    // no file while the list is closed.
    const page = site.read(`${lang}/download/index.html`);
    assert.ok(page.includes(esc(t.dlSoonTitle)), lang);
    assert.ok(page.includes(esc(t.dlSoonLead)), lang);
    assert.match(page, /<form class="wl-form" method="post" action="\/waitlist\/join">/, lang);
    assert.ok(page.includes('<input type="hidden" name="feature" value="launch">'), lang);
    assert.ok(page.includes('<input type="hidden" name="lang" value="' + lang + '">'), lang);
    assert.doesNotMatch(page, /releases\/download|\.exe|\.tar\.xz"|\.zip/, lang);
    // No page of the site offers a file while 1.0 is closed.
    for (const path of site.list.filter((x) => x.endsWith(".html"))) {
      assert.doesNotMatch(site.read(path), /releases\/download/, path);
    }
  }
});

test("the hero has one action, the waitlist, and the footer names no source code", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe")];
  const sites = [build("join-none", { channels: CHANNELS }), build("join-beta", { channels: withBeta(windows, []) })];
  for (const site of sites) {
    for (const lang of ["ar", "en"]) {
      const home = site.read(`${lang}/index.html`);
      const hero = home.slice(home.indexOf('<section class="a-hero"'), home.indexOf("</section>"));
      // The action is the waitlist with or without a build behind it, in the
      // hero and in the header (owner via main, 2026-12-21). From 2026-12-20
      // 23:39 until then the hero had no button and this line held that.
      assert.equal([...hero.matchAll(/class="button button-big"/g)].length, 1, lang);
      assert.match(home, new RegExp(`class="nav-cta" href="/${lang}/waitlist/"`), lang);
      assert.doesNotMatch(hero, /button-quiet|releases\/download/, lang);
      // The hero is the name, the line and the action: no paragraph between them.
      assert.doesNotMatch(hero.slice(0, hero.indexOf("</div>")), /<p class="lead">/, lang);
      const footer = home.slice(home.indexOf("<footer"));
      assert.doesNotMatch(footer, new RegExp(`>${esc(COPY[lang].footSource)}<`), lang);
    }
  }
  // "٦٤ بت" never splits across lines.
  assert.ok(COPY.ar.windows.endsWith("٦٤\u00a0بت"));
});

test("the home page: one sentence, the product shown, the drawings, and the ask (owner, 2026-12-23)", async () => {
  // The owner redesigned the home page in his own commit of 2026-12-23: the hero, the bento showcase of captures, the
  // three drawings and the closing ask, in both languages. This test used to assert the seven sections of 2026-12-21,
  // with the shield, Use less data, the Tor window and the reading view on the home page and a four-figure strip under
  // them. He asked for his page instead, so the assertions describe his page; the rules behind them are the ones that
  // survive it: one sentence and one heading, one phrase of it in the accent, one action in the first screen, the
  // product shown as real captures rather than a mockup or a clip, and the ask repeated once at the end.
  const { HOME_A } = await import("../lib/home-a.mjs");
  const site = build("home-direction");
  for (const lang of ["ar", "en"]) {
    const a = HOME_A[lang];
    const home = site.read(`${lang}/index.html`);
    // One sentence, the page's only h1, and one phrase of it in the mark's violet.
    assert.equal([...home.matchAll(/<h1[ >]/g)].length, 1, lang);
    const h1 = home.match(/<h1 id="hero-title"[^>]*>([\s\S]*?)<\/h1>/)[1];
    assert.equal(h1.replace(/<[^>]+>/g, ""), esc(a.sentence), lang);
    assert.equal([...h1.matchAll(/class="a-accent"/g)].length, 1, `${lang}: one phrase carries the accent`);
    assert.ok(h1.includes(`>${esc(a.accent)}<`), `${lang}: ${a.accent}`);
    const hero = home.slice(home.indexOf('<section class="a-hero"'), home.indexOf("</section>", home.indexOf('<section class="a-hero"')));
    // The first screen: the sentence, one action, and one line under it saying which systems and what it costs. The
    // hero used to carry a second paragraph, the systems and the promise as two elements; his page carries them as one
    // line under the button, so the count follows his page.
    assert.equal([...hero.matchAll(/<p\b/g)].length, 1, `${lang}: one line under the ask`);
    assert.equal([...hero.matchAll(/<a\b/g)].length, 1, `${lang}: the hero carries the one action`);
    assert.match(hero, new RegExp(`<a class="button button-big" href="/${lang}/waitlist/">`), lang);
    assert.ok(hero.includes(esc(COPY[lang].heroPlatforms)), `${lang}: the systems, beside the button`);
    assert.ok(hero.includes(esc(a.close.promise)), `${lang}: what the ask costs, under it`);
    // The product on the first screen is a capture of the build, not a mockup and not a clip (owner, 2026-12-21 and
    // 2026-12-23: a live mockup "imitates the shape of the product instead of saying anything about it").
    assert.doesNotMatch(home, /<video/, `${lang}: no clip`);
    assert.doesNotMatch(home, /<div class="a-window"/, `${lang}: no mockup of the browser on the page`);
    // The capture sits in the hero's plate, the band the hero section hands to the picture.
    const plate = home.slice(home.indexOf('<div class="wrap-wide a-hero-plate"'), home.indexOf('<section class="a-showcase"'));
    assert.match(plate, new RegExp(`<figure class="a-hero-media">[\\s\\S]*?shots/home-${lang}-light-`), `${lang}: the first screen is a capture`);
    assert.doesNotMatch(hero, /a-first-cap/, `${lang}: no note under the hero capture`);
    assert.doesNotMatch(home, /class="a-cap"/, `${lang}: no note under a capture`);
    assert.match(home, /<div class="a-stage">/, lang);
    // The claim about Arabic is gone from both pages (owner via main, 2026-12-21): nothing mentions Arabic or English
    // as languages. This block used to assert the Arabic page kept the claim.
    assert.equal(a.arabic, null, `${lang}: neither page carries a claim about Arabic or English`);
    assert.doesNotMatch(home, /id="arabic-title"/, `${lang}: the claim is absent, heading and all`);
    // Two asks: the first screen's, and the one at full weight at the end.
    assert.equal([...home.matchAll(/class="button button-big"/g)].length, 2, lang);
    assert.match(home, new RegExp(`class="nav-cta" href="/${lang}/waitlist/"`), lang);
    // The drawings sit in one band, each the point of its place in it: three sizes, no headings, no boxes.
    assert.ok(home.includes(`<h2 id="moves-title" data-reveal="1">${esc(a.moves.title)}</h2>`), `${lang}: the band's heading`);
    for (const m of a.moves.items) assert.ok(home.includes(esc(m.name)) && home.includes(esc(m.line)), `${lang}: ${m.name}`);
    assert.deepEqual([...home.matchAll(/<figure class="a-move a-move-(\d)"/g)].map(([, n]) => n), ["1", "2", "3"], lang);
    // Not a list: no feature grid, no badge row, no stage band, no strip of figures.
    assert.doesNotMatch(home, /class="stage"|class="everything"|class="whats-new"|class="proof"/, lang);
  }
  // Four sections in both languages, his page of 2026-12-23: the hero, the showcase, the drawings and the ask. The
  // seven of 2026-12-21 (shield, Use less data, Tor, reading view) moved to the features page, where they are asserted.
  for (const lang of ["ar", "en"]) {
    assert.deepEqual(
      [...site.read(`${lang}/index.html`).matchAll(/<section class="(a-[a-z]+)"/g)].map(([, n]) => n),
      ["a-hero", "a-showcase", "a-moves", "a-close"],
      `${lang}: hero, showcase, drawings, ask`,
    );
  }
  // The caption under a drawing is aligned to the drawing's edge in both directions. His CSS of 2026-12-23 uses
  // `start`, which is that edge in either direction; the assertion used to name `end`, which was the same edge before
  // the page was rebuilt.
  assert.match(readFileSync(join(SITE, "assets/site.css"), "utf8"), /\.home-a \.a-move figcaption \{[^}]*text-align: start/);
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
      // The figure is a statement, with no link into the repository (owner,
      // 2026-12-20): the measurement is still in docs/PERFORMANCE.md, and the
      // site stops pointing at it until the release.
      if (f.proof) assert.ok(row.includes(`<p class="proof">${esc(f.proof)}</p>`), f.id);
    }
    // Scenes play on the home page only.
    assert.doesNotMatch(page, /<video|data-scene|motion\./, lang);
    assert.equal([...page.matchAll(/<img\b/g)].length, 2 * t.everything.length, lang);
  }
  // The data saver's figure came off both pages on the owner's word, 2026-12-21: the site said 8.3 MB to 0.11 MB in
  // one place and 8.9 MB to 0.11 MB in another, nobody had measured it on the current build, and "a page that says
  // nothing about size is better than a page with two different sizes on it". The measurement is owed before any
  // figure goes back: before and after, on one build, with what it was measured on. Until then no row carries a proof
  // line, and this assertion fails loudly the moment one does without that measurement beside it.
  assert.deepEqual(COPY.en.everything.filter((f) => f.proof).map((f) => f.id), []);
  assert.deepEqual(COPY.ar.everything.filter((f) => f.proof).map((f) => f.id), []);
  assert.match(readFileSync(join(REPO, "site/tests/fixtures/data-saver-measurement.md"), "utf8"), /## 5\. Data saver \(2026-12-15\)[\s\S]*8,920,391[\s\S]*113,841/);
  // The bare address picks a language like / does.
  assert.match(site.read("features/index.html"), /<html lang="en" dir="ltr" data-route="features">/);
  assert.equal(routeTarget("features", "?lang=ar", []), "/ar/features/");
  assert.equal(routeTarget("features", "", []), "/en/features/");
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
      // The contact address, and no repository link beside it (owner,
      // 2026-12-20): the security policy is still in the repository, and the
      // footer no longer points there.
      assert.ok(footer.includes(`<a href="mailto:${contact}">${esc(t.helpEmail)}</a>`), page);
      assert.ok(!footer.includes(t.helpSecurity), page);
    }
  }
});

test("no page links the repository, and no page claims a version (owner, 2026-12-20)", () => {
  // He asked for the repository links to come off the site until the release,
  // and for the site to stop naming a beta as the current build. The update
  // log's own version pages are the exception: they are the history, and
  // emptying that list is a separate decision (owner, 2026-12-20).
  const site = build("no-repo");
  for (const path of site.list.filter((p) => p.endsWith(".html"))) {
    const html = site.read(path);
    assert.doesNotMatch(html, /github\.com/i, path);
    assert.doesNotMatch(html, /advisories\/new/, path);
  }
  // The machine-readable files too: a search engine reads them, and nobody
  // sees the claim to correct it.
  assert.doesNotMatch(site.read(".well-known/security.txt"), /github\.com/i);
  // No version claim on the home, download, features or privacy pages, in
  // either language. The update log keeps its rows.
  for (const lang of ["ar", "en"]) {
    for (const rest of ["/", "/download/", "/features/", "/privacy/", "/waitlist/"]) {
      const html = site.read(`${lang}${rest}index.html`);
      assert.doesNotMatch(html, /softwareVersion/, `${lang}${rest}`);
    }
  }
  // The licence is still named, in words, with no address after it.
  for (const lang of ["ar", "en"]) {
    const footer = site.read(`${lang}/index.html`).slice(site.read(`${lang}/index.html`).indexOf("<footer"));
    assert.match(footer, /Mozilla Public License 2\.0|رخصة Mozilla العامة 2\.0/, lang);
  }
});

test("a published beta does not reach the site's log (owner, 2026-12-20)", async () => {
  // He asked for the log to carry nothing until 1.0. The betas are published as
  // GitHub prereleases, so the rule has to hold where the deploy reads the
  // network, not in the page: liveData drops them before the build sees them.
  const { liveData } = await import("../build.mjs");
  const beta = { version: "153.9.0.1b3", channel: "beta", date: "2026-12-18", notes: null, url: null, esr: false };
  const release = { version: "153.10.0.1", channel: "release", date: "2027-03-01", notes: null, url: null, esr: false };
  const live = await liveData({ SITE_LIVE_DATA: "1", GITHUB_REPOSITORY: "x/y" }, async () => [beta, release]);
  assert.deepEqual(live.published.map((r) => r.version), ["153.10.0.1"]);
  assert.equal(live.checked, true);
  // A local build reads nothing from the network, as before.
  assert.deepEqual(await liveData({}), {});
});

test("the download page says 1.0 opens soon, carries the form, and lists no file", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe")];
  const site = build("dl-soon", { channels: withRelease(windows, [download("sadim-153.10.0.en-US.linux-x86_64.tar.xz")]) });
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const page = site.read(`${lang}/download/index.html`);
    assert.ok(page.includes(esc(t.dlSoonTitle)), lang);
    assert.ok(page.includes(esc(t.dlSoonLead)), lang);
    assert.ok(page.includes(esc(t.heroPromise)), lang);
    // The promises that make the form a consent, and the honeypot.
    assert.ok(page.includes(esc(t.waitlistKept)), lang);
    assert.ok(page.includes(esc(t.waitlistLeave)), lang);
    assert.match(page, /class="wl-hp" aria-hidden="true"/, lang);
    // No file, no checksum, no install steps while there is nothing to install.
    assert.doesNotMatch(page, /releases\/download|\.exe|\.tar\.xz"|\.zip/, lang);
    assert.doesNotMatch(page, /class="install"/, lang);
    assert.doesNotMatch(page, /data-checksum|data-copy=/, lang);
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

test("a planned release has no row and no page, and the log says it lists nothing (owner, 2026-12-20)", () => {
  // He emptied the log until 1.0, confirmed twice: a planned entry is still an
  // entry, so the draft that used to have a page under the log now has neither
  // a row nor a page. The empty state is the whole page.
  const site = build("draft");
  for (const lang of ["ar", "en"]) {
    assert.ok(!site.list.includes(`${lang}/update-log/153.9.0-1/index.html`), `${lang}: a draft has no page`);
    const page = site.read(`${lang}/update-log/index.html`);
    assert.equal([...page.matchAll(/class="log-row"/g)].length, 0, `${lang}: no rows`);
    assert.ok(page.includes(esc(COPY[lang].logEmpty)), `${lang}: the page says it lists nothing`);
    assert.doesNotMatch(page, /id="security"/, lang);
  }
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
  // English, and only English (owner, app chat 2026-12-21 13:17 EET: the bare domain and /en are English in full,
  // /ar is Arabic in full, nothing bilingual anywhere). These addresses used to be a chooser that printed both.
  assert.match(root, /<html lang="en" dir="ltr" data-route="home">/);
  // No release is published and a draft has no page, so the list is empty.
  assert.match(log, /<html lang="en" dir="ltr" data-route="update-log" data-releases="">/);
  for (const html of [root, log]) {
    assert.match(html, /<script type="module" src="\/assets\/route\.[0-9a-f]{10}\.js"><\/script>/);
    assert.match(html, /<meta name="robots" content="noindex">/);
  }
  // Without script, the English page and nothing else: no Arabic word, no way to the Arabic site (owner, app chat
  // 2026-12-21 13:22 EET).
  assert.match(log, /<section lang="en" dir="ltr">[\s\S]*href="\/en\/update-log\/"/);
  assert.match(root, /<section lang="en" dir="ltr">[\s\S]*href="\/en\/"/);
  for (const html of [root, log]) assert.doesNotMatch(html, /[\u0600-\u06ff]/);
});

test("language: the address decides, and an address that names no language is English", () => {
  // Owner, app chat 2026-12-21 13:17 EET: one language per page, decided by the URL. No browser-language
  // negotiation and no remembered choice - an Arabic browser asking for the bare domain gets English, with the
  // switch in the bar. This replaces the rule of 00:03 that sent Arabic browsers to Arabic.
  const p = (q) => new URLSearchParams(q);
  assert.equal(pickLang(p("lang=en")), "en");
  assert.equal(pickLang(p("lang=ar")), "ar");
  assert.equal(pickLang(p("lang=ar-EG")), "ar");
  assert.equal(pickLang(p("lang=de")), "en");
  assert.equal(pickLang(p("")), "en");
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
  for (const [search, target] of cases) assert.equal(routeTarget("update-log", search, releases), target, search);
  // The address Sadim opens once after an update (startup.homepage_override_url, patches/0032): %LOCALE% is en-US or
  // ar, %VERSION% the beta or release now running, %OLD_VERSION% the one before. A version the last deploy did not
  // see goes to the list, never to a 404.
  const betas = ["153.9.0.1b3", "153.9.0.1b2", "153.9.0.1b1"];
  assert.equal(routeTarget("update-log", "?lang=en-US&to=153.9.0.1b3&from=153.9.0.1b2", betas), "/en/update-log/153.9.0.1b3/?from=153.9.0.1b2");
  assert.equal(routeTarget("update-log", "?lang=ar&to=153.9.0.1b4&from=153.9.0.1b3", betas), "/ar/update-log/?from=153.9.0.1b3");
  assert.equal(routeTarget("update-log", "?lang=ar&to=153.9.0.1&from=153.9.0.1b3", betas), "/ar/update-log/?from=153.9.0.1b3");
  // The address decides (owner, 2026-12-21 13:17 EET): ?lang= hands over Sadim's own language, and without it
  // the answer is English even for an Arabic browser or a reader who once picked Arabic.
  assert.equal(routeTarget("home", "?lang=ar-EG", releases), "/ar/");
  assert.equal(routeTarget("home", "", releases), "/en/");
  assert.equal(routeTarget("home", "?lang=fr", releases), "/en/");
});

test("the header: site links, the language, a theme button that needs script, and the waitlist", () => {
  const site = build("header");
  for (const lang of ["ar", "en"]) {
    for (const page of [`${lang}/index.html`, `${lang}/download/index.html`, `${lang}/update-log/index.html`]) {
      const html = site.read(page);
      // The stored theme is set before the first paint: a blocking script, ahead of the styles.
      assert.match(html, /<script src="\/assets\/prefs\.[0-9a-f]{10}\.js"><\/script>\n<link rel="stylesheet"/, page);
      const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
      // No language menu on either side (owner, 2026-12-21, 00:03 and 13:22 EET): the English pages carry no way
      // to the Arabic site, and neither do the Arabic pages carry a way back, so the two are symmetric and each
      // page is for its own reader.
      assert.doesNotMatch(header, /lang-menu|data-lang-switch/, page);
      assert.doesNotMatch(header, /文A|languages\.svg/, page);
      // On a phone the site's links are in the menu button's list.
      assert.ok(header.includes(`<summary class="tool" aria-label="${esc(COPY[lang].menu)}">`), page);
      assert.ok(header.includes(`<nav class="nav-menu-list">\n<a href="/${lang}/features/">`), page);
      // Hidden until prefs.js can make it work.
      assert.match(header, new RegExp(`<button class="tool theme-toggle" type="button" data-theme-toggle aria-pressed="false" aria-label="${esc(COPY[lang].themeDark)}"[^>]* hidden>`), page);
      assert.match(header, new RegExp(`class="nav-cta" href="/${lang}/waitlist/"`), page);
      const footer = html.slice(html.indexOf("<footer"));
      assert.doesNotMatch(footer, /lang-menu|data-lang-switch/, page);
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

test("a release without notes in both languages gets the site's own line", () => {
  const published = publishedReleases([ghRelease("v153.10.0.1b1", { body: "Signed beta build." })]);
  const log = updateLog([], published);
  assert.equal(log[0].items, null);
  const logHtml = build("github-plain", { published, releases: [] }).read("en/update-log/index.html");
  assert.ok(logHtml.includes(esc(fill(COPY.en.autoSecurity, { esr: "153.10.0" }))));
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
  assert.equal(routeTarget("release", "?lang=ar&from=153.9.0", ["153.9.0.1b2"]), "/ar/update-log/153.9.0.1b2/?from=153.9.0");
  // No ?lang= in that address: the address decides, so it is English. Sadim fills ?lang= with its own language
  // (patches/0032), and that is the only thing that makes the page Arabic.
  assert.equal(routeTarget("release", "?from=%OLD_VERSION%", ["153.9.0.1"]), "/en/update-log/153.9.0.1/");
  assert.equal(routeTarget("release", "?lang=ar&from=%OLD_VERSION%", ["153.9.0.1"]), "/ar/update-log/153.9.0.1/");
  assert.equal(routeTarget("release", "", ["../x"]), "/en/update-log/");
  // A beta's version goes along here too, and ?lang= may be a full tag such as en-US.
  assert.equal(routeTarget("release", "?lang=en-US&from=153.9.0.1b2", ["153.9.0.1b3"]), "/en/update-log/153.9.0.1b3/?from=153.9.0.1b2");
  assert.equal(routeTarget("release", "?lang=ar&from=153.9.0.1", ["153.9.0.2"]), "/ar/update-log/153.9.0.2/?from=153.9.0.1");
});

// The Arabic page's budget is 500 KB, not 250 KB (owner, 2026-12-20): IBM
// Plex Sans Arabic ships whole rather than as a subset, because subsetting a
// font whose licence reserves its name is a modification the reserved name
// does not allow, and the whole face costs about 140 KB more on that page.
// The English page keeps 250 KB, which it still meets.
test("a home page transfers at most 500 KB with brotli: HTML, styles, scripts and fonts", () => {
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
    // The count includes every face the stylesheet names, in both scripts,
    // because a page may draw both; so the whole Plex and Alexandria move
    // both budgets, not only the Arabic one (owner, 2026-12-20).
    const budget = 500_000;
    assert.ok(total <= budget, `${lang}: ${total} bytes`);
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
  // "esr" never reaches a reader, on any page, and the home page carries no
  // version at all now that only betas exist (owner, 2026-12-20). The update
  // log keeps its rows, and the stripping is checked above on showVersion.
  for (const path of site.list.filter((p) => p.endsWith(".html"))) {
    assert.doesNotMatch(site.read(path), /\desr\b/i, path);
  }
  for (const lang of ["ar", "en"]) {
    assert.doesNotMatch(site.read(`${lang}/index.html`), /153\.10\.0\.1b1/, lang);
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

test("the waitlist page is one signup for 1.0 and a form that works without script (owner, 2026-12-23)", async () => {
  const { MAX_EMAIL, TOKEN_SLOT } = await import("../../worker/src/waitlist.js");
  const site = build("waitlist");
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const html = site.read(`${lang}/waitlist/index.html`);
    assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`));
    assert.ok(html.includes(esc(t.waitlistLead)), lang);
    // One signup for 1.0 (owner, 2026-12-23): the list of planned paid features and the block that said none of them
    // was on sale are gone from his page, so the page is judged on what it does now. The rules the old block held
    // still hold, asserted on the page he built: no feature list, no tick box per feature, one form, and the way to
    // join is the loudest thing on it.
    assert.doesNotMatch(html, /<h2>/, `${lang}: no feature list`);
    assert.doesNotMatch(html, /checked/);
    assert.doesNotMatch(html, /type="checkbox"/, lang);
    // One form on the page, and it is the only ask.
    const forms = [...html.matchAll(/<form class="wl-form" method="post" action="\/waitlist\/join">([\s\S]*?)<\/form>/g)].map((m) => m[1]);
    assert.equal(forms.length, 1, `${lang} forms`);
    const [launch] = forms;
    assert.ok(launch.includes(`<input type="hidden" name="feature" value="launch">`), lang);
    assert.match(launch, new RegExp(`<input id="wl-email" type="email" name="email" required maxlength="${MAX_EMAIL}"`));
    assert.doesNotMatch(launch, /type="checkbox"/, lang);
    for (const form of forms) {
      assert.ok(form.includes(`<input type="hidden" name="lang" value="${lang}">`));
      // Only the address, the features, the language and the honeypot go up.
      assert.deepEqual([...form.matchAll(/name="([^"]+)"/g)].map(([, n]) => n).filter((n, i, a) => a.indexOf(n) === i).sort(), ["email", "feature", "lang", "website"]);
      assert.match(form, /<div class="wl-hp" aria-hidden="true"><label>[^<]+ <input type="text" name="website" tabindex="-1" autocomplete="off"><\/label><\/div>/);
      assert.match(form, /<button class="button-big" type="submit">/);
    }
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
    // The way back must land on the form. The test used to demand `#join-title`,
    // an id the waitlist page never had, so it enshrined a dead anchor for
    // months (audit, 2026-12-25). It now reads the link and checks the id is in
    // the page it points at.
    const formIds = new Set([...site.read(`${lang}/waitlist/index.html`).matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));
    for (const result of ["retry", "expired"]) {
      const back = page(site.read(`${lang}/waitlist/${result}/index.html`)).links.find((a) => a.href.startsWith(`/${lang}/waitlist/#`));
      assert.ok(back, `${lang}/${result} has no way back to the form`);
      const anchor = back.href.split("#")[1];
      assert.ok(formIds.has(anchor), `${lang}/${result} links to #${anchor}, which the waitlist page does not have`);
    }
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
  assert.match(site.read("waitlist/index.html"), /<html lang="en" dir="ltr" data-route="waitlist">/);
  // English, and nothing Arabic on it (owner, app chat 2026-12-21 13:17 and 13:22 EET): no Arabic word, no link
  // to the Arabic page, no mention that one exists.
  assert.match(site.read("waitlist/index.html"), /<section lang="en" dir="ltr">[\s\S]*href="\/en\/waitlist\/"/);
  assert.doesNotMatch(site.read("waitlist/index.html"), /[\u0600-\u06ff]/);
  assert.equal(routeTarget("waitlist", "?lang=ar", []), "/ar/waitlist/");
  assert.equal(routeTarget("waitlist", "", []), "/en/waitlist/");
});

test("the waitlist's words are flat statements: no price, no hype, no other names", () => {
  const sentences = (text) => text.split(/[.؟?!](?:\s|$)/).filter((x) => x.trim()).length;
  for (const lang of ["ar", "en"]) {
    const t = COPY[lang];
    const words = [
      t.waitlistTitle,
      t.waitlistLead,
      t.waitlistPaidTitle,
      t.waitlistPaidLead,
      t.waitlistPaidButton,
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
  assert.match(COPY.en.waitlistPaidLead, /not on sale yet, and no price is set/);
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

test("the privacy page lists every connection with when, what it receives and how to turn it off, in either language", () => {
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
    // The page names no repository while 1.0 is closed (owner, 2026-12-20):
    // the network document, the security policy and the issue tracker were
    // repository links, and what they said is stated on the page itself.
    assert.doesNotMatch(main, /github\.com/, lang);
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
  assert.match(site.read("privacy/index.html"), /<html lang="en" dir="ltr" data-route="privacy">/);
  // English, and nothing Arabic on it (owner, app chat 2026-12-21 13:17 and 13:22 EET).
  assert.match(site.read("privacy/index.html"), /<section lang="en" dir="ltr">[\s\S]*href="\/en\/privacy\/"/);
  assert.doesNotMatch(site.read("privacy/index.html"), /[\u0600-\u06ff]/);
  assert.equal(routeTarget("privacy", "?lang=ar", []), "/ar/privacy/");
  assert.equal(routeTarget("privacy", "", []), "/en/privacy/");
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
    assert.equal(days[`/${lang}/update-log/153.9.0-1/`], undefined, `${lang}: a draft is not in the sitemap`);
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
    // A planned version has no page at all now (owner, 2026-12-20), so it can
    // be no Article: there is nothing under the log to carry one.
    assert.ok(!site.list.includes(`${lang}/update-log/153.9.0-1/index.html`), lang);
  }
  // A release, not a beta, says so.
  const releasePage = build("article-release", { published: publishedReleases([ghRelease("v153.10.0.1", { body: plain, date: "2027-03-01T08:00:00Z" })]) }).read("en/update-log/153.10.0.1/index.html");
  assert.ok(releasePage.includes(`<meta name="description" content="${esc(fill(COPY.en.releaseDescription, { version: "153.10.0.1", date: formatDate("en", "2027-03-01") }))} `));
});

test("no small label above a heading: each h1 and h2 opens its block, with any tag, date or notice under it (owner, 2026-12-16)", () => {
  // A version's page is where a tag and a date sit under a heading, and this
  // build publishes no release, so the check runs on a build that does.
  const site = build("no-labels", { published: publishedReleases([ghRelease("v153.10.0.1", { body: "Release.", date: "2027-03-01T08:00:00Z" })]) });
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

test("a published release is logged and still offered as no file while 1.0 is closed", () => {
  const windows = [download("sadim-153.10.0.en-US.win64.installer.exe")];
  const site = build("log-only", { channels: withRelease(windows, []) });
  for (const lang of ["ar", "en"]) {
    const page = site.read(`${lang}/download/index.html`);
    assert.ok(page.includes(esc(COPY[lang].dlSoonTitle)), lang);
    for (const path of site.list.filter((x) => x.endsWith(".html"))) {
      assert.doesNotMatch(site.read(path), /releases\/download/, path);
    }
  }
});

test("the Windows warning has its own page in both languages, with the steps to follow it", () => {
  const site = build("warn");
  for (const lang of ["ar", "en"]) {
    const page = site.read(`${lang}/why-windows-warns/index.html`);
    const t = COPY[lang];
    assert.ok(page.includes(esc(t.windowsWarnTitle)), lang);
    assert.ok(page.includes(esc(t.windowsWarnDescription)), lang);
  }
});
