// The whole site, checked as a reader meets it: one build, every page, the
// invariants an audit of the output found worth keeping. These tests exist
// because a dead anchor and a cardless page shipped in the same week; each one
// below failed against that build.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { after, test } from "node:test";
import { buildSite } from "../build.mjs";
import { page } from "./page.mjs";

const tmp = mkdtempSync(join(tmpdir(), "sadim-site-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

const out = buildSite({ out: join(tmp, "site") });
const files = readdirSync(out, { recursive: true }).map((f) => String(f).replaceAll("\\", "/")).filter((f) => statSync(join(out, f)).isFile());
const html = files.filter((f) => f.endsWith(".html"));
const read = (f) => readFileSync(join(out, f), "utf8");
const pages = Object.fromEntries(html.map((f) => [f, page(read(f))]));
const ORIGIN = "https://sadim.saqrcorp.tech";

// A link's target as a file inside the build, or null for a link that leaves.
function targetOf(href, from) {
  if (/^[a-z]+:/i.test(href)) return null;
  const [path] = href.split("#");
  if (path === "") return from;
  if (path.endsWith("/")) return `${path.slice(1)}index.html`;
  return path.slice(1);
}

const idsOf = (file) => new Set([...read(file).matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));

test("every internal link lands on a file the build wrote", () => {
  const broken = [];
  for (const file of html) {
    for (const { href } of pages[file].links) {
      const target = targetOf(href, file);
      if (target && !existsSync(join(out, target))) broken.push(`${file} -> ${href}`);
    }
  }
  assert.deepEqual(broken, []);
});

// The one that shipped: six links pointed at #join-title and #check, ids no
// page has, and a test asserted the dead href instead of the id.
test("every fragment link lands on an id in the page it points at", () => {
  const broken = [];
  for (const file of html) {
    for (const { href } of pages[file].links) {
      const [path, hash] = href.split("#");
      if (!hash || /^[a-z]+:/i.test(href)) continue;
      const target = targetOf(href, file);
      if (!existsSync(join(out, target))) continue;
      if (!idsOf(target).has(hash)) broken.push(`${file} -> ${href} (no id in ${target})`);
    }
  }
  assert.deepEqual(broken, []);
});

test("every page has one h1, and its headings never skip a level", () => {
  for (const file of html) {
    const { headings } = pages[file];
    assert.equal(headings.filter((h) => h.level === 1).length, 1, `${file}: h1 count`);
    headings.reduce((previous, heading) => {
      if (previous && heading.level - previous > 1) assert.fail(`${file}: h${previous} then h${heading.level}`);
      return heading.level;
    }, 0);
  }
});

test("every image has alt text, its size, and files that exist", () => {
  for (const file of html) {
    for (const image of pages[file].images) {
      assert.notEqual(image.alt, null, `${file}: ${image.src} has no alt`);
      assert.ok(image.width > 0 && image.height > 0, `${file}: ${image.src} has no width/height`);
      assert.ok(existsSync(join(out, image.src.replace(/^\//, ""))), `${file}: ${image.src} is not in the build`);
    }
  }
});

test("every page a search engine may index says what it is, in an absolute address", () => {
  for (const file of html) {
    if (/noindex/.test(pages[file].meta.robots ?? "")) continue;
    const { title, description, canonical } = pages[file];
    assert.ok(title.length > 0, `${file}: no title`);
    assert.ok(description.length >= 50, `${file}: description is ${description.length} characters`);
    assert.ok(description.length <= 165, `${file}: description is ${description.length} characters: ${description}`);
    assert.ok(canonical.startsWith(`${ORIGIN}/`), `${file}: canonical is "${canonical}"`);
  }
});

// The 404 was the only page in the build with no card, so a dead link unfurled
// bare in every chat app.
test("every page carries a preview card, and the card image is in the build", () => {
  for (const file of html) {
    for (const key of ["og:title", "og:description", "og:image", "og:url", "og:type"]) {
      assert.ok(pages[file].og[key], `${file}: no ${key}`);
    }
    const image = pages[file].og["og:image"];
    assert.ok(image.startsWith(`${ORIGIN}/`), `${file}: og:image is not absolute: ${image}`);
    assert.ok(existsSync(join(out, image.slice(ORIGIN.length + 1))), `${file}: og:image is not in the build: ${image}`);
    assert.equal(pages[file].meta["twitter:card"], "summary_large_image", `${file}: no twitter card`);
  }
});

test("the site loads nothing from another origin, and runs no inline script", () => {
  for (const file of html) {
    const { scripts, links, body } = pages[file];
    for (const src of scripts) assert.match(src, /^\/assets\//, `${file}: a script from elsewhere: ${src}`);
    // A link to another site is fine; loading from one is not. Only the
    // resources a browser fetches are checked.
    for (const { href, rel } of links) {
      if (/stylesheet|preload|prefetch|icon|manifest/.test(rel)) assert.match(href, /^\//, `${file}: loads ${rel} from elsewhere: ${href}`);
    }
    for (const image of pages[file].images) assert.match(image.src, /^\/assets\//, `${file}: image from elsewhere: ${image.src}`);
    assert.doesNotMatch(body, /<script(?![^>]*\ssrc="\/assets\/)/, `${file}: inline script`);
    assert.doesNotMatch(body, /\sstyle="/, `${file}: inline style`);
  }
});

test("the sitemap lists every page that may be indexed, and nothing that is not built", () => {
  const sitemap = readFileSync(join(out, "sitemap.xml"), "utf8");
  const listed = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url.slice(ORIGIN.length + 1)));
  for (const file of html) {
    if (/noindex/.test(pages[file].meta.robots ?? "")) continue;
    const address = file.replace(/index\.html$/, "");
    assert.ok(listed.has(address), `${file} may be indexed and is not in the sitemap`);
  }
  for (const address of listed) {
    assert.ok(existsSync(join(out, `${address}index.html`)), `the sitemap lists ${address}, which the build does not write`);
  }
  assert.match(readFileSync(join(out, "robots.txt"), "utf8"), /^Sitemap: https:\/\/sadim\.saqrcorp\.tech\/sitemap\.xml$/m);
});

test("Arabic and English have the same addresses", () => {
  const routes = (lang) => html.filter((f) => f.startsWith(`${lang}/`)).map((f) => f.slice(lang.length));
  assert.deepEqual(routes("ar").sort(), routes("en").sort());
});

test("an indexed page points its alternates at itself, in the other language", () => {
  for (const file of html) {
    const { alternates, canonical, lang, dir } = pages[file];
    assert.equal(dir, lang === "ar" ? "rtl" : "ltr", `${file}: direction`);
    if (/noindex/.test(pages[file].meta.robots ?? "")) continue;
    const self = alternates.find((a) => a.hreflang === lang);
    assert.equal(self?.href, canonical, `${file}: no alternate pointing at itself`);
    const other = lang === "ar" ? "en" : "ar";
    if (lang === "ar") assert.equal(alternates.find((a) => a.hreflang === other)?.href, canonical.replace("/ar/", "/en/"), `${file}: pair`);
    assert.equal(alternates.find((a) => a.hreflang === "x-default")?.href, canonical.replace(`/${lang}/`, "/en/"), `${file}: x-default`);
  }
});

// Issue #235: the hero carried its palette as literals, so a change had no name
// and a search for a colour did not say what it was for. The values moved into
// tokens with no pixel moved (computed styles identical across 8 views); this
// keeps them from drifting back.
test("the first screen reads its colours from named tokens", () => {
  const css = readFileSync(new URL("../assets/site.css", import.meta.url), "utf8");
  for (const token of ["--a-night", "--a-night-ink", "--a-night-cool", "--a-night-soft", "--a-accent", "--a-plate-night", "--a-plate-day", "--a-ink"]) {
    assert.match(css, new RegExp(`${token}:\\s*#[0-9a-f]{6};`), `${token} is what the hero's ground, ink or accent is called`);
  }
  const hero = css.slice(css.indexOf("/* Home hero:"));
  for (const literal of ["#0b0716", "#bfb0f5", "#f4f1ea", "#cbc6da", "#292442", "#f5f2fc"]) {
    assert.doesNotMatch(hero, new RegExp(`:\\s*${literal};`), `${literal} is written as a literal in the hero; use its token`);
  }
});
