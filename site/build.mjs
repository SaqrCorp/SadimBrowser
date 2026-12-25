// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Builds Sadim's website into site/dist/ for Workers static assets
// (updates/worker/wrangler.toml). Node 24, no packages.
//
//   node site/build.mjs [out-dir]
//
// Pages: /ar/ and /en/, /<lang>/download/, /<lang>/privacy/, /<lang>/waitlist/ with the seven
// pages its form and its emails' links lead to (worker/src/waitlist.js), /<lang>/update-log/ and one page
// per version, from data only (site/lib/pages.mjs): updates/channels.json
// and the notes in site/releases/ always; with SITE_LIVE_DATA=1 (deploy-site.yml) also the
// published GitHub releases (GITHUB_REPOSITORY, GITHUB_TOKEN; lib/github.mjs).
// A failed releases request stops the build. With the releases
// read, a channels.json build is offered only once its release is published.
// So a build without SITE_LIVE_DATA=1 can offer a build the live site does not, and the browser's structured
// data follows it: `downloadUrl` and `operatingSystem` are written only when a platform has files
// (pages.mjs structuredData). A sandbox build and the deployed build therefore disagree there while both are
// correct for their inputs, and the deployed one is the one to trust about what the site says (2026-12-21).
// Asset names carry a hash of their bytes, so they can be cached for a year.
// Also sitemap.xml (from the pages as built, each with the day it last
// changed: pages.mjs pageUpdated), robots.txt, /llms.txt (pages.mjs llmsTxt),
// /.well-known/security.txt,
// IndexNow's key file (lib/indexnow.mjs), /favicon.ico and
// a web manifest per language; the link preview cards and icons are drawn by
// site/scripts/social.mjs into site/assets/social/.
import { COPY } from "./lib/copy.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { releaseDownloads } from "./lib/downloads.mjs";
import { fetchReleases } from "./lib/github.mjs";
import { LANGS } from "./lib/html.mjs";
import { INDEXNOW_KEY, INDEXNOW_KEY_FILE } from "./lib/indexnow.mjs";
import { allStamps, captureStatus } from "./lib/shots.mjs";
import { downloadPage, featuresPage, homePage, llmsTxt, logPage, manifest, notFoundPage, pageUpdated, privacyPage, releasePage, routePage, securityTxt, SITE, sitemap, WAITLIST_DONE, waitlistConfirmPage, waitlistDonePage, waitlistLeavePage, waitlistPage, whyWindowsPage } from "./lib/pages.mjs";
import { loadReleases, updateLog } from "./lib/releases.mjs";

const SITE_DIR = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(SITE_DIR);
const FONTS = join(REPO, "theme/toolkit/themes/shared/sadim/fonts");

// The faces and ranges of theme/toolkit/themes/shared/sadim/tokens.css.
const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const LATIN_EXT = "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";
const ARABIC = "U+0600-06FF, U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFC";
// IBM Plex Sans Arabic's letters are 0.77 of Sora's x-height; 130% evens them (tokens.css).
const ARABIC_METRICS = "size-adjust: 130%; ascent-override: 75%; descent-override: 22%; line-gap-override: 0%;";
const FACES = [
  ...[400, 500, 600].flatMap((w) => [
    { family: "Sora", weight: w === 600 ? "600 700" : w, file: `sora-latin-${w}-normal.woff2`, range: LATIN },
    { family: "Sora", weight: w === 600 ? "600 700" : w, file: `sora-latin-ext-${w}-normal.woff2`, range: LATIN_EXT },
    // IBM Plex Sans Arabic as IBM publishes it: the whole face, not a
    // subset. Its licence reserves the name "Plex", and subsetting is a
    // modification that the reserved name does not allow (OFL FAQ 2.6,
    // checked 2026-12-20). ARABIC_METRICS still evens its x-height to Sora's.
    { family: "IBM Plex Sans Arabic", weight: w === 600 ? "600 700" : w, file: `ibm-plex-sans-arabic-${w}.woff2`, extra: ARABIC_METRICS },
  ]),
  // IBM Plex Mono for the label system (owner via main, 2026-12-20): Latin
  // only. The Arabic labels keep IBM Plex Sans Arabic at the same size, with
  // no tracking at all, because tracking breaks Arabic letter joining, so the
  // mono label system does not transfer to Arabic.
  // This one face is the latin subset as Google Fonts publishes it, not the
  // 49 KB whole face: the whole face took the Arabic page's transfer to
  // 516,712 bytes, over the 500 KB budget. The whole-face rule above exists
  // because Arabic coverage cannot be cut into Google's blocks; Latin can.
  { family: "IBM Plex Mono", weight: 400, file: "ibm-plex-mono-400.woff2", range: LATIN },
  // Alexandria, the Arabic display face (owner, 2026-12-20), self-hosted and
  // whole: the variable file as Google Fonts publishes it, no subsetting and
  // no metric overrides, so headings are the drawn face.
  { family: "Alexandria", weight: "100 900", file: "alexandria-arabic-subset.woff2" },
  // Headings are the product's own faces (2026-12-24): Sora for Latin and IBM Plex Sans Arabic for Arabic, the two
  // the browser itself draws with. The display pair of 2026-12-21 (Instrument Serif and Amiri) is gone from the site:
  // a serif headline with an italic accent word is what every generated landing page looks like, and the browser
  // sites the page is measured against (chrome, safari, firefox, brave, zen, dia) all set their headlines in their
  // own product face. The files stay in theme/ for the browser; the site no longer ships them.
];
const LICENCES = ["Sora-OFL.txt", "IBMPlexSansArabic-OFL.txt", "IBMPlexMono-OFL.txt", "Alexandria-OFL.txt"];

// form-action 'self': the waitlist's form posts to the Worker on this origin
// (worker/src/waitlist.js); nothing else on the site has a form.
// manifest-src 'self': each page's /<lang>/manifest.webmanifest.
// Strict-Transport-Security and Cross-Origin-Opener-Policy are also on every
// answer the Worker makes itself (worker/src/headers.js, with the same values).
// Cache-Control: no-store on the pages (owner via main, 2026-12-20): a
// programmatic fetch of /en/ answered with a copy seven hours old while a
// browser got the current page, and that stale read was raised as a defect on
// the site. A page nothing between us and the reader may keep cannot go stale.
// The hashed files under /assets/ keep their year in the rule below, which
// drops this one first: rules are applied one after another, so a later
// Cache-Control adds to an earlier one rather than replacing it.
// Cross-Origin-Resource-Policy: same-origin on the pages' own styles, scripts,
// fonts and pictures, but not on the link preview cards and icons in
// /assets/social/, which other sites' link previews may load.
// If a path ever needs a policy of its own, it has to REPLACE the site-wide one, not add to it.
// Cloudflare's _headers merges blocks, so a second `Content-Security-Policy` line becomes a second
// header, and a browser enforces every policy it is given: the intersection of the two. A draft that
// fetched its own documents under a block that added a policy was refused by the site-wide
// `default-src 'none'` and painted nothing; the `!` line that drops the inherited header fixed it.
// Any new block with its own policy needs that first line, and `connect-src` if it fetches anything.
const HEADERS = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; media-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Cross-Origin-Opener-Policy: same-origin
  Cache-Control: no-store
/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
  Cross-Origin-Resource-Policy: same-origin
/assets/social/*
  ! Cross-Origin-Resource-Policy
  Cross-Origin-Resource-Policy: cross-origin
`;

function hashed(name, bytes) {
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
  const dot = name.lastIndexOf(".");
  return `${name.slice(0, dot)}.${hash}${name.slice(dot)}`;
}

function write(out, path, content) {
  const file = join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// Copies one asset under /assets/ with a hashed name; returns its address.
function asset(out, name, bytes) {
  const file = hashed(name, bytes);
  write(out, `assets/${file}`, bytes);
  return `/assets/${file}`;
}

// Pictures site.css names by file name (url("…")): the Sadim mark in its
// gradient, the deeper one on a light page and the lifted one on a dark page.
const CSS_IMAGES = {
  "sadim-mark.svg": "brand/sadim/sadim-mark.svg",
  "sadim-mark-dark.svg": "brand/sadim/sadim-mark-dark.svg",
};

// Screenshots of a built Sadim (site/assets/shots/README.md), WebP only.
const SHOTS_DIR = join(SITE_DIR, "assets/shots");
// The home page's scenes (site/lib/icons.mjs scene): the engine, then each
// scene's timeline, in one block so nothing reaches the page's global scope.
const SCENES_DIR = join(SITE_DIR, "scenes");
const motionJs = () =>
  `{\n${[join(SITE_DIR, "assets/motion.js"), ...readdirSync(SCENES_DIR).filter((name) => name.endsWith(".js")).sort().map((name) => join(SCENES_DIR, name))].map((file) => readFileSync(file, "utf8")).join("\n")}}\n`;
// The Arc note, and only when the address asks for it (owner, 2026-12-21: Arc appears nowhere except behind its
// own parameter). It lives in its own module instead of the waitlist page's HTML, so no page a reader opens
// without the parameter holds the word; arc.js loads it when the address carries source, from or ref with arc.
const arcNoteJs = () => {
  const note = (lang) => ({
    before: { title: COPY[lang].arcTitle, body: COPY[lang].arcBody },
    after: { title: COPY[lang].waitlistArcTitleAfter, body: [COPY[lang].waitlistArcBodyAfter] },
  });
  return `// Generated by site/build.mjs from site/lib/copy.mjs: the note the waitlist page shows when the address asks\n// for it. Not a page of its own.\nexport default ${JSON.stringify({ ar: note("ar"), en: note("en") }, null, 2)};\n`;
};
// Link preview cards and icons (site/scripts/social.mjs).
const SOCIAL_DIR = join(SITE_DIR, "assets/social");
const social = (out, name) => asset(out, `social/${name}`, readFileSync(join(SOCIAL_DIR, name)));

function buildAssets(out) {
  const icon = asset(out, "sadim-mark-auto.svg", readFileSync(join(REPO, "brand/sadim/sadim-mark-auto.svg")));
  const urls = {};
  const faces = FACES.map((face) => {
    const url = (urls[face.file] = asset(out, `fonts/${face.file}`, readFileSync(join(FONTS, face.file))));
    const extra = face.extra ? `\n  ${face.extra}` : "";
    const range = face.range ? `\n  unicode-range: ${face.range};` : "";
    return `@font-face {\n  font-family: "${face.family}";\n  font-weight: ${face.weight};\n  font-display: swap;\n  src: url("${url}") format("woff2");${range}${extra}\n}`;
  });
  for (const licence of LICENCES) write(out, `assets/fonts/${licence}`, readFileSync(join(FONTS, licence)));
  let css = readFileSync(join(SITE_DIR, "assets/site.css"), "utf8");
  for (const [name, path] of Object.entries(CSS_IMAGES)) {
    const ref = `url("${name}")`;
    if (!css.includes(ref)) throw new Error(`site.css no longer uses ${name}; drop it from CSS_IMAGES`);
    css = css.replaceAll(ref, `url("${asset(out, name, readFileSync(join(REPO, path)))}")`);
  }
  const unknown = css.match(/url\("(?!\/assets\/)[^"]+"\)/);
  if (unknown) throw new Error(`site.css names ${unknown[0]}, which is not in CSS_IMAGES`);
  return {
    icon,
    css: asset(out, "site.css", `${faces.join("\n")}\n\n${css}`),
    js: asset(out, "walkthrough.js", readFileSync(join(SITE_DIR, "assets/walkthrough.js"))),
    download: asset(out, "download.js", readFileSync(join(SITE_DIR, "assets/download.js"))),
    route: asset(out, "route.js", readFileSync(join(SITE_DIR, "assets/route.js"))),
    prefs: asset(out, "prefs.js", readFileSync(join(SITE_DIR, "assets/prefs.js"))),
    arc: asset(out, "arc.js", readFileSync(join(SITE_DIR, "assets/arc.js"))),
    motion: asset(out, "motion.js", motionJs()),
    arcNote: asset(out, "arc-note.js", arcNoteJs()),
    social: {
      card: { ar: social(out, "card-ar.png"), en: social(out, "card-en.png") },
      icon32: social(out, "icon-32.png"),
      icon48: social(out, "icon-48.png"),
      icon192: social(out, "icon-192.png"),
      icon512: social(out, "icon-512.png"),
      maskable: social(out, "icon-maskable-512.png"),
      apple: social(out, "apple-touch-icon.png"),
    },
    shots: Object.fromEntries(
      readdirSync(SHOTS_DIR)
        .filter((name) => name.endsWith(".webp"))
        .map((name) => [name, asset(out, `shots/${name}`, readFileSync(join(SHOTS_DIR, name)))]),
    ),
    // Preload the face the hero headline is drawn in, so it does not reflow
    // after first paint: Sora on a Latin page, IBM Plex Sans Arabic on an
    // Arabic one, each with the weight the headline is set in.
    headingFonts: {
      ar: [urls["ibm-plex-sans-arabic-600.woff2"], urls["ibm-plex-sans-arabic-400.woff2"]],
      en: [urls["sora-latin-600-normal.woff2"], urls["sora-latin-400-normal.woff2"]],
    },
  };
}

export function buildSite({
  out = join(SITE_DIR, "dist"),
  channels = JSON.parse(readFileSync(join(REPO, "updates/channels.json"), "utf8")),
  releases = loadReleases(join(SITE_DIR, "releases")),
  published = [],
  checked = false,
  now = new Date(),
} = {}) {
  rmSync(out, { recursive: true, force: true });
  const assets = buildAssets(out);
  // Every page under /ar/ and /en/, by address, with the day it last changed
  // (an indexed page's), for sitemap.xml.
  const pages = [];
  const page = (path, html, updated) => {
    write(out, path, html);
    if (path.endsWith("/index.html")) pages.push([path.slice(0, -"index.html".length), html, updated]);
  };
  const platforms = releaseDownloads(channels, published, { checked });
  // The log carries nothing until 1.0 (owner, 2026-12-20, confirmed twice): no
  // beta and no planned entry. A draft is a version that does not exist yet, so
  // it has no row and no page of its own; the first row is 1.0, on the day it
  // ships. The page says it lists nothing, and lists nothing.
  const log = updateLog(releases, published).filter((entry) => !entry.draft);
  const updated = (kind, entry) => pageUpdated(kind, { log, platforms, entry });
  for (const lang of LANGS) {
    page(`${lang}/index.html`, homePage(lang, { platforms, log, assets }), updated("home"));
    page(`${lang}/features/index.html`, featuresPage(lang, { assets }), updated("features"));
    page(`${lang}/download/index.html`, downloadPage(lang, { platforms, log, assets }), updated("download"));
    page(`${lang}/privacy/index.html`, privacyPage(lang, { assets }), updated("privacy"));
    page(`${lang}/why-windows-warns/index.html`, whyWindowsPage(lang, { assets }), updated("why-windows-warns"));
    page(`${lang}/update-log/index.html`, logPage(lang, { log, assets }), updated("update-log"));
    write(out, `${lang}/404.html`, notFoundPage(lang, { assets }));
    page(`${lang}/waitlist/index.html`, waitlistPage(lang, { assets }), updated("waitlist"));
    for (const done of WAITLIST_DONE) page(`${lang}/waitlist/${done}/index.html`, waitlistDonePage(lang, { page: done, assets }));

  // Two drafts of a different home page, behind a path that cannot be mistaken for the site (owner via main,
  // 2026-12-21). Not in the sitemap, noindex in the head, nothing on the site links here.
    page(`${lang}/waitlist/leave/index.html`, waitlistLeavePage(lang, { assets }));
    page(`${lang}/waitlist/confirm/index.html`, waitlistConfirmPage(lang, { assets }));
    for (const entry of log) {
      for (const version of [entry.version, ...entry.aliases]) {
        page(`${lang}/update-log/${version}/index.html`, releasePage(lang, { entry, version, assets }), updated("release", entry));
      }
    }
    write(out, `${lang}/manifest.webmanifest`, manifest(lang, { assets }));
  }
  const versions = log.flatMap((entry) => [entry.version, ...entry.aliases]);
  write(out, "index.html", routePage("home", { assets }));
  write(out, "features/index.html", routePage("features", { assets }));
  write(out, "waitlist/index.html", routePage("waitlist", { assets }));
  write(out, "privacy/index.html", routePage("privacy", { assets }));
  write(out, "why-windows-warns/index.html", routePage("why-windows-warns", { assets }));
  write(out, "update-log/index.html", routePage("update-log", { versions, assets }));
  for (const version of versions) write(out, `update-log/${version}/index.html`, routePage("release", { version, assets }));
  write(out, "_headers", HEADERS);
  write(out, "sitemap.xml", sitemap(pages));
  // Every crawler may read every page, search engines' and AI assistants'
  // alike (owner, 2026-12-18); the pages kept out of results say so
  // themselves (noindex).
  write(out, "robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  write(out, "llms.txt", llmsTxt(pages));
  write(out, ".well-known/security.txt", securityTxt(now));
  // The key alone, no newline: IndexNow fetches it to check a ping is ours.
  write(out, INDEXNOW_KEY_FILE, INDEXNOW_KEY);
  // Asked for by name, so never hashed.
  write(out, "favicon.ico", readFileSync(join(SOCIAL_DIR, "favicon.ico")));
  write(out, "apple-touch-icon.png", readFileSync(join(SOCIAL_DIR, "apple-touch-icon.png")));
  return out;
}

// The data a deploy reads from the network (SITE_LIVE_DATA=1); nothing for a
// local build, which uses the repository's files only.
export async function liveData(env = process.env, fetchImpl = fetchReleases) {
  if (env.SITE_LIVE_DATA !== "1") return {};
  const fetched = await fetchImpl({ repo: env.GITHUB_REPOSITORY, token: env.GITHUB_TOKEN });
  // The owner's rule (2026-12-20): the log carries nothing until 1.0, so a beta
  // that is published as a GitHub prerelease does not reach the site. The
  // filter lives here, where the deploy reads the network, and not in
  // buildSite: a test that hands the builder its own releases decides for
  // itself, and the site's own build lists releases only.
  const published = fetched.filter((release) => release.channel !== "beta");
  console.log(`${published.length} published releases, ${fetched.length - published.length} betas not listed`);
  return { published, checked: true };
}

if (process.argv[1] && basename(process.argv[1]) === "build.mjs") {
  // One optional argument, an output directory. Anything else is refused: an
  // unknown flag used to become the output directory, so `node site/build.mjs
  // --help` wrote the whole site into site/--help/ (197 files, 2026-12-23).
  const arg = process.argv[2];
  if (arg !== undefined && (arg.startsWith("-") || process.argv.length > 3)) {
    console.error("usage: node site/build.mjs [outDir]   (default: site/dist)");
    process.exit(2);
  }
  const live = await liveData();
  reportCaptures();
  const out = buildSite({ ...live, ...(arg ? { out: arg } : {}) });
  console.log(`Built ${out}`);
}

// Names the pictures that are not of the code being deployed. The captions
// promise "captured from the running build", and until now nothing compared the
// commit a capture records with the one being built: the hero showed a build
// nine days and six commits old without a word (2026-12-25). A warning, not a
// failure: a stale picture must not stop a copy fix from shipping, but it has to
// be visible in the log the deploy keeps. SITE_SHOTS_STRICT=1 turns it into a
// failure for the day the owner wants the pictures enforced.
export function reportCaptures({ captures = allStamps(), head, isAncestor, env = process.env } = {}) {
  const git = (args) => execFileSync("git", args, { cwd: SITE_DIR, stdio: "pipe" }).toString().trim();
  const resolve = () => {
    if (head) return head;
    try { return git(["rev-parse", "HEAD"]); } catch { return null; }
  };
  const contains = isAncestor ?? ((commit, tip) => {
    try { execFileSync("git", ["merge-base", "--is-ancestor", commit, tip], { cwd: SITE_DIR, stdio: "pipe" }); return true; } catch { return false; }
  });
  const tip = resolve();
  if (!tip) {
    console.log("captures: no git checkout here, provenance not checked");
    return null;
  }
  const status = captureStatus(captures, { head: tip, isAncestor: contains });
  const { summary } = status;
  console.log(`captures: ${summary.total} · ${summary.current} of this commit · ${summary.behind} behind · ${summary.orphan} from a commit this history no longer has · ${summary.unstamped} unstamped`);
  for (const c of [...status.behind, ...status.orphan].slice(0, 6)) {
    console.log(`  ${c.file} was captured at ${c.commit.slice(0, 7)} (${c.capturedAt}); the site ships ${tip.slice(0, 7)}`);
  }
  const drifted = summary.behind + summary.orphan;
  if (drifted && env.SITE_SHOTS_STRICT === "1") {
    console.error(`SITE_SHOTS_STRICT=1 and ${drifted} capture(s) are not of this commit`);
    process.exit(1);
  }
  return status;
}
