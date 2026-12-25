// The test suite's own seam: a built page read as data. These tests are for the
// reader itself, so they use fixture strings rather than the site's build.
import assert from "node:assert/strict";
import test from "node:test";

const { page } = await import("./page.mjs");

const FIXTURE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>سَديم — متصفح</title>
<meta name="description" content="A browser that does the heavy lifting.">
<meta name="robots" content="index,follow">
<meta property="og:title" content="Sadim">
<meta property="og:image" content="https://example.test/card.png">
<link rel="canonical" href="https://example.test/ar/">
<link rel="alternate" hreflang="en" href="https://example.test/en/">
<link rel="stylesheet" href="/assets/site.abc123.css">
<script type="application/ld+json">{"@type":"SoftwareApplication","name":"Sadim"}</script>
</head>
<body>
<h1 id="hero-title">A browser that does the <span class="a-accent">heavy lifting</span>.</h1>
<h2>Second &amp; last</h2>
<img src="/assets/a.webp" srcset="/assets/a.webp 1x" alt="" width="1229" height="768" loading="lazy">
<img src="/assets/b.webp" alt="The shield" width="407" height="904">
<a href="/en/" hreflang="en">English</a>
</body>
</html>`;

test("the page's own language and direction", () => {
  const p = page(FIXTURE);
  assert.equal(p.lang, "ar");
  assert.equal(p.dir, "rtl");
});

test("title, description and canonical are read once, without markup", () => {
  const p = page(FIXTURE);
  assert.equal(p.title, "سَديم — متصفح");
  assert.equal(p.description, "A browser that does the heavy lifting.");
  assert.equal(p.canonical, "https://example.test/ar/");
});

test("headings keep their level, their text without markup, and their id", () => {
  const p = page(FIXTURE);
  assert.deepEqual(
    p.headings.map((h) => [h.level, h.text, h.id]),
    [
      [1, "A browser that does the heavy lifting.", "hero-title"],
      [2, "Second & last", ""],
    ],
  );
});

test("an image with no alt is not the same as an image with an empty alt", () => {
  const p = page(FIXTURE);
  assert.deepEqual(
    p.images.map((i) => [i.src, i.alt]),
    [
      ["/assets/a.webp", ""],
      ["/assets/b.webp", "The shield"],
    ],
  );
});

test("meta name and meta property are kept apart", () => {
  const p = page(FIXTURE);
  assert.equal(p.meta.robots, "index,follow");
  assert.equal(p.meta["og:title"], undefined);
  assert.equal(p.og["og:title"], "Sadim");
  assert.equal(p.og["og:image"], "https://example.test/card.png");
});

test("structured data arrives as objects, and alternates as pairs", () => {
  const p = page(FIXTURE);
  assert.deepEqual(p.jsonld, [{ "@type": "SoftwareApplication", name: "Sadim" }]);
  assert.deepEqual(p.alternates, [{ hreflang: "en", href: "https://example.test/en/" }]);
});

test("links carry their href, their hreflang and their text", () => {
  const p = page(FIXTURE);
  assert.deepEqual(p.links.at(-1), { href: "/en/", hreflang: "en", rel: "", text: "English" });
});
