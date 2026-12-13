// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The website's pages as HTML strings. Everything is readable without
// script: the home page's scenes move with scroll in CSS where the browser
// can (site.css), motion.js stands in where it cannot, and walkthrough.js
// pages through a release's steps and names the version the reader updated
// from.
//
// What changes with each release is data, never text in this file: the
// download buttons and versions (downloads.mjs), the update log and the
// "What's new" cards (releases.mjs updateLog, from site/releases/ and the
// published GitHub releases), SShield's figures (shield.mjs) and which
// systems have files (downloads.mjs PLATFORMS).
import { COPY } from "./copy.mjs";
import { PLATFORMS } from "./downloads.mjs";
import { dirOf, esc, fill, formatDate, formatNumber, otherLang, showVersion } from "./html.mjs";
import { icon } from "./icons.mjs";
import { heroPicture, installerPicture, scenePicture, settingsPicture, torPicture, vpnPicture } from "./scenes.mjs";

export const SITE = "https://sadimbrowser.sqr.workers.dev";
export const SOURCE = "https://github.com/SaqrCorp/SadimBrowser";

// The header and footer sit on Sadim's stage on every page (site.css,
// .stage), as do the home page's hero and download sections. All of it
// follows the reader's light or dark setting, or the header's theme button
// once they press it (prefs.js); the button is hidden without script.
function layout(lang, { title, description, path, canonical = path, body, assets, script = false, wide = false }) {
  const t = COPY[lang];
  const other = otherLang(lang);
  const alt = (l, p = path) => `/${l}${p}`;
  const scripts = [wide ? assets.motion : null, script ? assets.js : null].filter(Boolean);
  const switchLang = (cls) =>
    `<a class="${cls}" href="${alt(other)}" lang="${other}" hreflang="${other}" data-lang-switch>${icon("languages")}<span class="lang-name">${esc(t.switchLang)}</span></a>`;
  return `<!doctype html>
<html lang="${lang}" dir="${dirOf(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="#2b203d">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${alt(lang, canonical)}">
<link rel="alternate" hreflang="ar" href="${SITE}${alt("ar", canonical)}">
<link rel="alternate" hreflang="en" href="${SITE}${alt("en", canonical)}">
<link rel="alternate" hreflang="x-default" href="${SITE}${alt("en", canonical)}">
<link rel="icon" href="${assets.icon}" type="image/svg+xml">
${wide ? assets.headingFonts[lang].map((href) => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>\n`).join("") : ""}<script src="${assets.prefs}"></script>
<link rel="stylesheet" href="${assets.css}">
${scripts.map((src) => `<script src="${src}" defer></script>\n`).join("")}</head>
<body>
<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="bar stage">
<div class="wrap-wide bar-inner">
<a class="brand" href="/${lang}/"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</a>
<nav class="bar-nav">
<a href="/${lang}/#features">${esc(t.navFeatures)}</a>
<a href="/${lang}/#whats-new">${esc(t.navWhatsNew)}</a>
<a href="/${lang}/update-log/">${esc(t.navUpdateLog)}</a>
</nav>
<div class="bar-tools">
${switchLang("tool lang-switch")}
<button class="tool theme-toggle" type="button" data-theme-toggle aria-pressed="false" aria-label="${esc(t.themeDark)}" title="${esc(t.themeDark)}" hidden>${icon("moon", "i-moon")}${icon("sun", "i-sun")}</button>
<a class="nav-cta" href="/${lang}/#download">${icon("download")}${esc(t.navDownload)}</a>
</div>
</div>
</header>
<main id="main" tabindex="-1"${wide ? ' class="home"' : ""}>
${wide ? body : `<div class="wrap">\n${body}\n</div>`}
</main>
<footer class="foot stage">
<div class="wrap-wide foot-inner">
<div class="foot-brand">
<p class="brand"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</p>
<p class="foot-about">${esc(t.description)}</p>
</div>
<div class="foot-col">
<h2 class="foot-head">${esc(t.footSite)}</h2>
<ul class="foot-links">
<li><a href="/${lang}/#features">${esc(t.navFeatures)}</a></li>
<li><a href="/${lang}/#whats-new">${esc(t.navWhatsNew)}</a></li>
<li><a href="/${lang}/update-log/">${esc(t.navUpdateLog)}</a></li>
<li><a href="/${lang}/#download">${esc(t.navDownload)}</a></li>
</ul>
</div>
<div class="foot-col">
<h2 class="foot-head">${esc(t.footLanguage)}</h2>
<ul class="foot-links">
<li>${switchLang("lang-switch")}</li>
</ul>
</div>
<p class="foot-text">${esc(t.footer)}</p>
</div>
</footer>
</body>
</html>
`;
}

const megabytes = (bytes) => (bytes / 1e6).toFixed(1);

// The installer in the page's language comes first.
function fileOrder(lang) {
  const first = lang === "ar" ? "installerAr" : "installerEn";
  return (a, b) => (b.label === first) - (a.label === first);
}

function fileList(lang, files) {
  const t = COPY[lang];
  const items = [...files]
    .sort(fileOrder(lang))
    .map((f) => {
      const sum = f.sha256 ? `\n<details><summary>${esc(t.checksum)}</summary><code dir="ltr">${esc(f.sha256)}</code></details>` : "";
      return `<li>
<a href="${esc(f.url)}">${esc(t[f.label])}</a> <span class="meta">${esc(fill(t.size, { size: megabytes(f.size) }))}</span>${sum}
</li>`;
    })
    .join("\n");
  return `<ul class="files">\n${items}\n</ul>`;
}

// The Windows platform (from the release channel, else the beta channel:
// downloads.mjs) and the file its big button points at: the installer in the
// page's language, else the first file the build lists.
function windowsDownload(lang, platforms) {
  const windows = platforms.find((p) => p.key === "windows");
  if (!windows) return null;
  const file = [...windows.files].sort(fileOrder(lang))[0];
  return { ...windows, file };
}

// A beta build says so on its button and beside its version.
const isRelease = (platform) => platform?.channel === "release";
const ctaLabel = (t, platform) => (isRelease(platform) ? t.ctaWindowsRelease : t.ctaWindows);

function versionLine(lang, platform) {
  const t = COPY[lang];
  const line = fill(isRelease(platform) ? t.version : t.betaVersion, { version: showVersion(platform.version) });
  return platform.date ? `${line} · ${formatDate(lang, platform.date)}` : line;
}

function bigButton(t, windows) {
  return `<a class="button button-big" href="${esc(windows.file.url)}" data-channel="${windows.channel}">${icon("download")}${esc(ctaLabel(t, windows))}</a>`;
}

// Sadim is open source: the code sits one click from the main button.
const sourceButton = (t) => `<a class="button button-big button-source" href="${SOURCE}" rel="noopener">${esc(t.ctaSource)}</a>`;

// The newest planned version's page, if one is written, else the update log.
function plannedHref(lang, log) {
  const draft = log.find((r) => r.draft);
  return draft ? `/${lang}/update-log/${draft.version}/` : `/${lang}/update-log/`;
}

function heroAction(lang, platforms, log) {
  const t = COPY[lang];
  const windows = windowsDownload(lang, platforms);
  if (!windows) {
    return `<div class="cta-pending">
<p class="cta-pending-title">${esc(t.pendingTitle)}</p>
<p class="meta">${esc(t.pendingBody)}</p>
<p><a class="arrow-link" href="${plannedHref(lang, log)}">${esc(t.pendingPlanned)}</a></p>
<p>${sourceButton(t)}</p>
</div>`;
  }
  return `<div class="cta">
<div class="cta-buttons">${bigButton(t, windows)}${sourceButton(t)}</div>
<p class="meta">${esc(versionLine(lang, windows))} · ${esc(t.windows)}</p>
<p><a class="arrow-link" href="#download">${esc(t.ctaOther)}</a></p>
</div>`;
}

// SShield's figures from the signed bundle (shield.mjs); none, no section.
function statsSection(lang, shield) {
  if (!shield) return "";
  const t = COPY[lang];
  const stat = (n, caption) => `<div class="stat">
<dt>${esc(caption)}</dt>
<dd>${esc(formatNumber(lang, n))}</dd>
</div>`;
  return `<section class="stats" aria-labelledby="stats-title" data-reveal>
<div class="wrap-wide">
<h2 id="stats-title">${esc(t.statsTitle)}</h2>
<p class="lead">${esc(t.statsLead)}</p>
<dl class="stat-list">
${stat(shield.blockRules, t.statBlockRules)}
${stat(shield.dangerous, t.statDangerous)}
${stat(shield.lists, fill(t.statLists, { date: formatDate(lang, shield.issued) }))}
</dl>
</div>
</section>`;
}

// What a version brings, as lines: its GitHub notes, else its walkthrough's
// step titles, else the security line every version carries.
export function entryItems(lang, entry) {
  if (entry.items) return entry.items[lang];
  if (entry.steps) return entry.steps.map((s) => s.title[lang]);
  return [fill(COPY[lang].autoSecurity, { esr: entry.esr })];
}

function channelTag(lang, entry) {
  const t = COPY[lang];
  if (entry.draft) return `<span class="tag tag-planned">${esc(t.planned)}</span>`;
  return entry.channel === "beta" ? `<span class="tag tag-beta">${esc(t.channelBeta)}</span>` : `<span class="tag tag-release">${esc(t.channelRelease)}</span>`;
}

function releaseMeta(lang, entry) {
  return entry.draft ? "" : fill(COPY[lang].released, { date: formatDate(lang, entry.date) });
}

const MAX_CARDS = 3;
const MAX_CARD_ITEMS = 4;

// Published versions first, newest first, then what is planned.
function newsSection(lang, log) {
  if (!log.length) return "";
  const t = COPY[lang];
  const cards = [...log.filter((e) => !e.draft), ...log.filter((e) => e.draft)]
    .slice(0, MAX_CARDS)
    .map((entry) => {
      const items = entryItems(lang, entry).slice(0, MAX_CARD_ITEMS).map((item) => `<li>${esc(item)}</li>`).join("\n");
      const meta = releaseMeta(lang, entry);
      return `<li class="news-card" data-reveal>
<p class="news-meta">${channelTag(lang, entry)}${meta ? `<span>${esc(meta)}</span>` : ""}</p>
<h3><a href="/${lang}/update-log/${entry.version}/">${esc(fill(t.whatsNew, { version: showVersion(entry.version) }))}</a></h3>
${entry.summary ? `<p>${esc(entry.summary[lang])}</p>\n` : ""}<ul class="news-items">
${items}
</ul>
</li>`;
    })
    .join("\n");
  return `<section id="whats-new" class="news" aria-labelledby="news-title" data-shot="news">
<div class="wrap-wide">
<h2 id="news-title">${esc(t.newTitle)}</h2>
<ol class="news-list">
${cards}
</ol>
<p><a class="arrow-link" href="/${lang}/update-log/">${esc(t.newAll)}</a></p>
</div>
</section>`;
}

// Every system in PLATFORMS: its build and files, or why there are none.
function platformList(lang, platforms) {
  const t = COPY[lang];
  return PLATFORMS.map((platform) => {
    const build = platforms.find((p) => p.key === platform.key);
    const name = t[platform.key];
    if (platform.key === "windows") {
      return `<li class="platform"><span class="platform-name">${esc(name)}</span><span class="meta">${esc(build ? versionLine(lang, build) : t.platformPending)}</span></li>`;
    }
    if (!build) {
      return `<li class="platform"><span class="platform-name">${esc(name)}</span><span class="meta">${esc(platform.target ? t.platformPending : t.platformPlanned)}</span></li>`;
    }
    return `<li class="platform"><span class="platform-name">${esc(name)}</span><span class="meta">${esc(versionLine(lang, build))}</span>
${fileList(lang, build.files)}
</li>`;
  }).join("\n");
}

function downloadSection(lang, platforms, log) {
  const t = COPY[lang];
  const windows = windowsDownload(lang, platforms);
  const windowsCard = windows
    ? `${bigButton(t, windows)}
<p class="meta">${esc(versionLine(lang, windows))}</p>
<details class="all-files"><summary>${esc(t.allFiles)}</summary>
${fileList(lang, windows.files)}
</details>`
    : `<p class="pending-title">${esc(t.notReleased)}</p>
<p>${esc(t.pendingBody)}</p>
<p><a class="arrow-link" href="${plannedHref(lang, log)}">${esc(t.pendingPlanned)}</a></p>`;
  const install = windows
    ? `<div class="dl-block">
<h3>${esc(t.installTitle)}</h3>
<ol class="install">
${t.installSteps.map((step) => `<li>${esc(step)}</li>`).join("\n")}
</ol>
<p class="meta">${esc(t.unsigned)}</p>
</div>`
    : "";
  return `<section id="download" class="stage download" aria-labelledby="download-title" data-shot="download">
<div class="wrap-wide">
<h2 id="download-title">${esc(isRelease(windows) ? t.downloadTitleRelease : t.downloadTitle)}</h2>
${isRelease(windows) ? "" : `<p class="lead">${esc(t.downloadLead)}</p>\n`}<div class="dl-grid">
<div class="dl-main">
<div class="dl-card">
<h3>${esc(t.windows)}</h3>
${windowsCard}
</div>
${installerPicture(lang)}
</div>
<div class="dl-side">
${install}<div class="dl-block">
<h3>${esc(t.otherTitle)}</h3>
<ul class="platforms">
${platformList(lang, platforms)}
</ul>
</div>
<div class="dl-block">
<h3>${esc(t.techTitle)}</h3>
<ul class="tech">
${t.techRows.map((row) => `<li>${esc(row)}</li>`).join("\n")}
</ul>
</div>
</div>
</div>
</div>
</section>`;
}

// One scroll scene: its heading, then the picture held in place while its
// steps scroll past it (site.css .scene; assets/motion.js where scroll-driven
// animations are missing).
function scene(lang, s, ctx) {
  const steps = s.steps.map(([title, body], i) => `<li data-step="${i + 1}">
<h3>${esc(title)}</h3>
<p>${esc(body)}</p>
</li>`).join("\n");
  return `<section class="scene" id="${s.id}" aria-labelledby="${s.id}-title" data-shot="${s.id}">
<div class="wrap-wide scene-head">
<h2 id="${s.id}-title">${esc(s.title)}</h2>
<p class="lead">${esc(s.lead)}</p>
</div>
<div class="wrap-wide scene-body" data-steps="${s.steps.length}">
<div class="scene-stage"><div class="scene-pin" data-pin>
${scenePicture(lang, s.id, ctx)}
</div></div>
<ol class="scene-steps">
${steps}
</ol>
</div>
</section>`;
}

// What Sadim sends (docs/NETWORK.md), beside Settings' "Built into Sadim".
function privacySection(lang) {
  const t = COPY[lang];
  const rows = t.privacyRows.map(([what, when, carries]) => `<tr><th scope="row">${esc(what)}</th><td>${esc(when)}</td><td>${esc(carries)}</td></tr>`).join("\n");
  return `<section id="privacy" class="privacy" aria-labelledby="privacy-title" data-shot="privacy">
<div class="wrap-wide privacy-grid">
<div class="privacy-text">
<h2 id="privacy-title">${esc(t.privacyTitle)}</h2>
<p class="lead">${esc(t.privacyLead)}</p>
<table class="sends">
<thead><tr>${t.privacyHead.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>
<tbody>
${rows}
</tbody>
</table>
<p class="not-sent">${esc(t.privacyNot)}</p>
<p><a class="arrow-link" href="${SOURCE}/blob/main/docs/NETWORK.md">${esc(t.privacyMore)}</a></p>
</div>
<div class="privacy-shot" data-reveal>
${settingsPicture(lang)}
</div>
</div>
</section>`;
}

function torSection(lang) {
  const t = COPY[lang];
  return `<section id="tor" class="tor" aria-labelledby="tor-title" data-shot="tor">
<div class="wrap-wide">
<h2 id="tor-title">${esc(t.torTitle)}</h2>
<p class="lead">${esc(t.torLead)}</p>
<div class="tor-grid">
<div class="tor-item" data-reveal>
${torPicture(lang)}
<p>${esc(t.torBody)}</p>
</div>
<div class="tor-item" data-reveal>
${vpnPicture(lang)}
<p>${esc(t.vpnBody)}</p>
</div>
</div>
</div>
</section>`;
}

// Only docs/PERFORMANCE.md's figures, each with how it was taken.
function speedSection(lang) {
  const t = COPY[lang];
  const figures = t.speedRows
    .map(([value, unit, what, how]) => `<div class="figure" data-reveal>
<dt>${esc(what)}<span class="meta">${esc(how)}</span></dt>
<dd><bdi dir="ltr">${esc(value)}</bdi>${unit ? ` <span class="unit">${esc(unit)}</span>` : ""}</dd>
</div>`)
    .join("\n");
  return `<section id="speed" class="speed" aria-labelledby="speed-title" data-shot="speed">
<div class="wrap-wide">
<h2 id="speed-title">${esc(t.speedTitle)}</h2>
<p class="lead">${esc(t.speedLead)}</p>
<dl class="figures">
${figures}
</dl>
<p class="meta method">${esc(t.speedMethod)}</p>
<p><a class="arrow-link" href="${SOURCE}/blob/main/docs/PERFORMANCE.md">${esc(t.speedMore)}</a></p>
</div>
</section>`;
}

// `mark`: whether SShield's own mark is in the repository (site/build.mjs).
export function homePage(lang, { platforms, log = [], shield = null, assets }) {
  const t = COPY[lang];
  const ctx = { mark: Boolean(assets.sshieldMark) };
  // Until Windows has a release build, the page is the beta's.
  const release = isRelease(platforms.find((p) => p.key === "windows"));
  const scenes = Object.fromEntries(t.scenes.map((s) => [s.id, scene(lang, s, ctx)]));
  const more = t.more.map(([title, body]) => `<li data-reveal><h3>${esc(title)}</h3><p>${esc(body)}</p></li>`).join("\n");
  const body = `<section class="stage hero" aria-labelledby="hero-title" data-shot="hero">
<div class="wrap-wide hero-text">
${release ? "" : `<p class="channel">${esc(t.channel)}</p>\n`}<h1 id="hero-title">${esc(t.heroTitle)}</h1>
<p class="lead">${esc(t.heroLead)}</p>
${heroAction(lang, platforms, log)}
</div>
<div class="wrap-wide hero-shot">
${heroPicture(lang)}
</div>
</section>
<div id="features" class="features">
${scenes.arabic}
${scenes.shield}
${statsSection(lang, shield)}
${scenes.tabs}
${scenes.wasl}
${privacySection(lang)}
${torSection(lang)}
${speedSection(lang)}
</div>
${newsSection(lang, log)}
<section class="more" aria-labelledby="more-title" data-shot="more">
<div class="wrap-wide">
<h2 id="more-title">${esc(t.moreTitle)}</h2>
<ul class="more-list">
${more}
</ul>
</div>
</section>
${downloadSection(lang, platforms, log)}`;
  const title = release ? t.titleRelease : t.title;
  return layout(lang, { title, description: t.description, path: "/", body, assets, wide: true });
}

function updatedFrom(lang) {
  return `<p class="from" data-updated-from data-template="${esc(COPY[lang].updatedFrom)}" hidden></p>`;
}

function itemList(lang, entry) {
  return `<ul class="items">\n${entryItems(lang, entry).map((item) => `<li>${esc(item)}</li>`).join("\n")}\n</ul>`;
}

export function logPage(lang, { log, assets }) {
  const t = COPY[lang];
  const items = log
    .map((entry) => {
      const meta = releaseMeta(lang, entry);
      return `<li>
<p class="news-meta">${channelTag(lang, entry)}${meta ? `<span>${esc(meta)}</span>` : ""}</p>
<h2><a href="/${lang}/update-log/${entry.version}/">${esc(fill(t.whatsNew, { version: showVersion(entry.version) }))}</a></h2>
${entry.summary ? `<p>${esc(entry.summary[lang])}</p>\n` : ""}${itemList(lang, entry)}
</li>`;
    })
    .join("\n");
  const empty = log.some((r) => !r.draft) ? "" : `<p>${esc(t.logEmpty)}</p>\n`;
  const body = `<h1>${esc(t.logTitle)}</h1>
<p class="lead">${esc(t.logIntro)}</p>
${updatedFrom(lang)}
${empty}<ol class="log">
${items}
</ol>`;
  return layout(lang, { title: `${t.logTitle}: ${t.name}`, description: t.logIntro, path: "/update-log/", body, assets, script: true });
}

// One version's page. A version with a walkthrough (site/releases/) pages its
// steps; any version lists what it brings and links its GitHub release.
// `path` is where this copy is written; an alias points its canonical link at
// the version's own page.
export function releasePage(lang, { entry, assets, version = entry.version }) {
  const t = COPY[lang];
  const heading = fill(t.whatsNew, { version: showVersion(entry.version) });
  const meta = releaseMeta(lang, entry);
  const notice = entry.draft ? `<p class="notice">${esc(t.draftNotice)}</p>\n` : "";
  const steps = entry.steps
    ? `<section class="walkthrough" data-walkthrough data-step-of="${esc(t.stepOf)}" aria-label="${esc(heading)}">
<ol class="steps">
${entry.steps
  .map(
    (s, i) => `<li class="step" id="step-${i + 1}">
<h2 tabindex="-1">${esc(s.title[lang])}</h2>
<p>${esc(s.body[lang])}</p>
<p class="meta">${esc(fill(t.where, { where: s.where[lang] }))}</p>
</li>`,
  )
  .join("\n")}
</ol>
<div class="controls" hidden>
<button type="button" data-back>${esc(t.back)}</button>
<span data-count aria-live="polite"></span>
<button type="button" data-next>${esc(t.next)}</button>
<button type="button" class="quiet" data-all>${esc(t.showAll)}</button>
</div>
</section>\n`
    : "";
  // GitHub notes list what changed; a walkthrough already does for its own.
  const items = !entry.steps || entry.items ? `${itemList(lang, entry)}\n` : "";
  const security = entry.draft
    ? ""
    : `<section aria-labelledby="security">
<h2 id="security">${esc(t.securityTitle)}</h2>
<p>${esc(fill(t.securityBody, { esr: entry.esr }))}${entry.advisory ? ` <a href="${esc(entry.advisory)}">${esc(t.advisory)}</a>` : ""}</p>
</section>\n`;
  const github = entry.url ? `<p><a class="arrow-link" href="${esc(entry.url)}">${esc(t.releaseFiles)}</a></p>\n` : "";
  const body = `${notice}<p class="news-meta">${channelTag(lang, entry)}${meta ? `<span>${esc(meta)}</span>` : ""}</p>
<h1>${esc(heading)}</h1>
${updatedFrom(lang)}
${entry.summary ? `<p class="lead">${esc(entry.summary[lang])}</p>\n` : ""}${items}${steps}${security}${github}<p><a href="/${lang}/update-log/">${esc(t.allVersions)}</a></p>`;
  return layout(lang, {
    title: `${heading}: ${t.name}`,
    description: entry.summary?.[lang] ?? entryItems(lang, entry).join(" "),
    path: `/update-log/${version}/`,
    canonical: `/update-log/${entry.version}/`,
    body,
    assets,
    script: true,
  });
}

// A page with one block per language, for the addresses that pick a language
// in the browser (routePage).
function bilingualPage({ title, block, assets, head = "", attrs = "" }) {
  return `<!doctype html>
<html lang="ar" dir="rtl"${attrs}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="robots" content="noindex">
<title>${esc(title("ar"))} | ${esc(title("en"))}</title>
<link rel="icon" href="${assets.icon}" type="image/svg+xml">
<script src="${assets.prefs}"></script>
<link rel="stylesheet" href="${assets.css}">
${head}</head>
<body>
<main id="main" class="wrap not-found">
${LANG_ORDER.map((lang) => `<section lang="${lang}" dir="${dirOf(lang)}">\n${block(lang, COPY[lang])}\n</section>`).join("\n")}
</main>
</body>
</html>
`;
}

const LANG_ORDER = ["ar", "en"];

// A missing page, in one language: site/dist/<lang>/404.html. The Worker
// answers a path no asset matches with the one in the reader's language
// (worker/src/site.js).
export function notFoundPage(lang, { assets }) {
  const t = COPY[lang];
  return `<!doctype html>
<html lang="${lang}" dir="${dirOf(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="robots" content="noindex">
<title>${esc(t.notFoundTitle)} | ${esc(t.name)}</title>
<link rel="icon" href="${assets.icon}" type="image/svg+xml">
<script src="${assets.prefs}"></script>
<link rel="stylesheet" href="${assets.css}">
</head>
<body>
<main id="main" class="wrap not-found">
<h1>${esc(t.notFoundTitle)}</h1>
<p>${esc(t.notFoundBody)}</p>
<p><a href="/${lang}/">${esc(t.home)}</a></p>
</main>
</body>
</html>
`;
}

// /, /update-log/ and /update-log/<version>/ (the address release.yml gives
// the updater): route.js sends the reader on in their language (?lang=,
// else the browser's); without script, a link in each language.
export function routePage(kind, { versions = [], version = null, assets }) {
  const log = kind !== "home";
  const target = kind === "release" ? `update-log/${version}/` : log ? "update-log/" : "";
  const data = kind === "release" ? ` data-releases="${esc(version)}"` : kind === "update-log" ? ` data-releases="${esc(versions.join(" "))}"` : "";
  return bilingualPage({
    assets,
    attrs: ` data-route="${kind}"${data}`,
    head: `<script type="module" src="${assets.route}"></script>\n`,
    title: (lang) => (log ? COPY[lang].logTitle : COPY[lang].name),
    block: (lang, t) => `<h1>${esc(log ? t.logTitle : t.name)}</h1>
<p><a href="/${lang}/${target}">${esc(log ? t.logTitle : t.home)}</a></p>`,
  });
}
