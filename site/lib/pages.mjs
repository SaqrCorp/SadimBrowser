// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The website's pages as HTML strings. Everything is readable without
// script; walkthrough.js only pages through the steps and names the version
// the reader updated from.
import { COPY } from "./copy.mjs";
import { dirOf, esc, fill, otherLang } from "./html.mjs";
import { icon } from "./icons.mjs";
import { featurePicture, heroPicture } from "./pictures.mjs";

export const SITE = "https://sadimbrowser.sqr.workers.dev";

// The header and footer sit on Sadim's dark stage on every page (site.css,
// .stage); the home page puts its hero and download sections on it too, and
// everything else follows the reader's light or dark setting.
function layout(lang, { title, description, path, body, assets, script = false, wide = false }) {
  const t = COPY[lang];
  const other = otherLang(lang);
  const alt = (l) => `/${l}${path}`;
  return `<!doctype html>
<html lang="${lang}" dir="${dirOf(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="#2b203d">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${alt(lang)}">
<link rel="alternate" hreflang="ar" href="${SITE}${alt("ar")}">
<link rel="alternate" hreflang="en" href="${SITE}${alt("en")}">
<link rel="alternate" hreflang="x-default" href="${SITE}${alt("en")}">
<link rel="icon" href="${assets.icon}" type="image/svg+xml">
<link rel="stylesheet" href="${assets.css}">
</head>
<body>
<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="bar stage">
<div class="wrap-wide bar-inner">
<a class="brand" href="/${lang}/"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</a>
<nav>
<a class="nav-more" href="/${lang}/#features">${esc(t.navFeatures)}</a>
<a class="nav-more" href="/${lang}/update-log/">${esc(t.navUpdateLog)}</a>
<a href="${alt(other)}" lang="${other}" hreflang="${other}">${esc(t.switchLang)}</a>
<a class="nav-cta" href="/${lang}/#download">${icon("download")}${esc(t.navDownload)}</a>
</nav>
</div>
</header>
<main id="main" tabindex="-1"${wide ? ' class="home"' : ""}>
${wide ? body : `<div class="wrap">\n${body}\n</div>`}
</main>
<footer class="foot stage">
<div class="wrap-wide foot-inner">
<p class="brand"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</p>
<ul class="foot-links">
<li><a href="/${lang}/#download">${esc(t.navDownload)}</a></li>
<li><a href="/${lang}/update-log/">${esc(t.navUpdateLog)}</a></li>
<li><a href="${alt(other)}" lang="${other}" hreflang="${other}">${esc(t.switchLang)}</a></li>
</ul>
<p class="foot-text">${esc(t.footer)}</p>
</div>
</footer>
${script ? `<script src="${assets.js}" defer></script>\n` : ""}</body>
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
    .map(
      (f) => `<li>
<a href="${esc(f.url)}">${esc(t[f.label])}</a> <span class="meta">${esc(fill(t.size, { size: megabytes(f.size) }))}</span>
<details><summary>${esc(t.checksum)}</summary><code dir="ltr">${esc(f.sha256)}</code></details>
</li>`,
    )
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
const versionLine = (t, platform) => fill(isRelease(platform) ? t.version : t.betaVersion, { version: platform.version });

function bigButton(t, windows) {
  return `<a class="button button-big" href="${esc(windows.file.url)}" data-channel="${windows.channel}">${icon("download")}${esc(ctaLabel(t, windows))}</a>`;
}

// The planned version's walkthrough, if one is written, else the update log.
function plannedHref(lang, releases) {
  const draft = releases.find((r) => r.draft);
  return draft ? `/${lang}/update-log/${draft.version}/` : `/${lang}/update-log/`;
}

function heroAction(lang, platforms, releases) {
  const t = COPY[lang];
  const windows = windowsDownload(lang, platforms);
  if (!windows) {
    return `<div class="cta-pending">
<p class="cta-pending-title">${esc(t.pendingTitle)}</p>
<p><a class="arrow-link" href="${plannedHref(lang, releases)}">${esc(t.pendingPlanned)}</a></p>
</div>`;
  }
  return `<div class="cta">
${bigButton(t, windows)}
<p class="meta">${esc(versionLine(t, windows))} · ${esc(t.windows)}</p>
<p><a class="arrow-link" href="#download">${esc(t.ctaOther)}</a></p>
</div>`;
}

function downloadSection(lang, platforms, releases) {
  const t = COPY[lang];
  const windows = windowsDownload(lang, platforms);
  const linux = platforms.find((p) => p.key === "linux");
  const windowsCard = windows
    ? `${bigButton(t, windows)}
<p class="meta">${esc(versionLine(t, windows))}</p>
<details class="all-files"><summary>${esc(t.allFiles)}</summary>
${fileList(lang, windows.files)}
</details>`
    : `<p class="pending-title">${esc(t.notReleased)}</p>
<p>${esc(t.pendingBody)}</p>
<p><a class="arrow-link" href="${plannedHref(lang, releases)}">${esc(t.pendingPlanned)}</a></p>`;
  const install = windows
    ? `<div class="dl-block">
<h3>${esc(t.installTitle)}</h3>
<ol class="install">
${t.installSteps.map((step) => `<li>${esc(step)}</li>`).join("\n")}
</ol>
<p class="meta">${esc(t.unsigned)}</p>
</div>`
    : "";
  const linuxBlock = linux
    ? `<h4>${esc(t.linux)}</h4>
<p class="meta">${esc(versionLine(t, linux))}</p>
${fileList(lang, linux.files)}`
    : `<p>${esc(t.otherLinux)}</p>`;
  return `<section id="download" class="stage download" aria-labelledby="download-title">
<div class="wrap-wide">
<h2 id="download-title">${esc(isRelease(windows) ? t.downloadTitleRelease : t.downloadTitle)}</h2>
${isRelease(windows) ? "" : `<p class="lead">${esc(t.downloadLead)}</p>\n`}
<div class="dl-grid">
<div class="dl-card">
<h3>${esc(t.windows)}</h3>
${windowsCard}
</div>
<div class="dl-side">
${install}<div class="dl-block">
<h3>${esc(t.otherTitle)}</h3>
${linuxBlock}
<p>${esc(t.otherLater)}</p>
</div>
</div>
</div>
</div>
</section>`;
}

export function homePage(lang, { platforms, releases = [], assets }) {
  const t = COPY[lang];
  // Until Windows has a release build, the page is the beta's.
  const release = isRelease(platforms.find((p) => p.key === "windows"));
  const features = t.features
    .map(
      (f) => `<article class="feature" id="${f.id}">
<div class="feature-text">
<h3>${esc(f.title)}</h3>
<p>${esc(f.body)}</p>
</div>
${featurePicture(lang, f.id)}
</article>`,
    )
    .join("\n");
  const more = [...t.more, [t.updatesTitle, t.updatesBody]]
    .map(([title, body]) => `<li><h3>${esc(title)}</h3><p>${esc(body)}</p></li>`)
    .join("\n");
  const body = `<section class="stage hero" aria-labelledby="hero-title">
<div class="wrap-wide hero-text">
${release ? "" : `<p class="channel">${esc(t.channel)}</p>\n`}<h1 id="hero-title">${esc(t.heroTitle)}</h1>
<p class="lead">${esc(t.heroLead)}</p>
${heroAction(lang, platforms, releases)}
</div>
<div class="wrap-wide hero-shot">
${heroPicture(lang)}
</div>
</section>
<section id="features" class="features" aria-labelledby="features-title">
<div class="wrap-wide">
<h2 id="features-title">${esc(t.featuresTitle)}</h2>
${features}
</div>
</section>
<section class="more" aria-labelledby="more-title">
<div class="wrap-wide">
<h2 id="more-title">${esc(t.moreTitle)}</h2>
<ul class="more-list">
${more}
</ul>
<p><a class="arrow-link" href="/${lang}/update-log/">${esc(t.navUpdateLog)}</a></p>
</div>
</section>
${downloadSection(lang, platforms, releases)}`;
  const title = release ? t.titleRelease : t.title;
  return layout(lang, { title, description: t.description, path: "/", body, assets, wide: true });
}

function releaseMeta(lang, release) {
  const t = COPY[lang];
  return release.draft ? t.planned : fill(t.released, { date: release.date });
}

function updatedFrom(lang) {
  return `<p class="from" data-updated-from data-template="${esc(COPY[lang].updatedFrom)}" hidden></p>`;
}

export function logPage(lang, { releases, assets }) {
  const t = COPY[lang];
  const items = releases
    .map(
      (r) => `<li>
<h2><a href="/${lang}/update-log/${r.version}/">${esc(fill(t.whatsNew, { version: r.version }))}</a></h2>
<p class="meta">${esc(releaseMeta(lang, r))}</p>
<p>${esc(r.summary[lang])}</p>
</li>`,
    )
    .join("\n");
  const empty = releases.some((r) => !r.draft) ? "" : `<p>${esc(t.logEmpty)}</p>\n`;
  const body = `<h1>${esc(t.logTitle)}</h1>
<p class="lead">${esc(t.logIntro)}</p>
${updatedFrom(lang)}
${empty}<ol class="log">
${items}
</ol>`;
  return layout(lang, { title: `${t.logTitle}: ${t.name}`, description: t.logIntro, path: "/update-log/", body, assets, script: true });
}

export function releasePage(lang, { release, assets }) {
  const t = COPY[lang];
  const heading = fill(t.whatsNew, { version: release.version });
  const steps = release.steps
    .map(
      (s, i) => `<li class="step" id="step-${i + 1}">
<h2 tabindex="-1">${esc(s.title[lang])}</h2>
<p>${esc(s.body[lang])}</p>
<p class="meta">${esc(fill(t.where, { where: s.where[lang] }))}</p>
</li>`,
    )
    .join("\n");
  const notice = release.draft ? `<p class="notice">${esc(t.draftNotice)}</p>\n` : "";
  const security = release.advisory
    ? `<section aria-labelledby="security">
<h2 id="security">${esc(t.securityTitle)}</h2>
<p>${esc(fill(t.securityBody, { esr: release.esr }))} <a href="${esc(release.advisory)}">${esc(t.advisory)}</a></p>
</section>\n`
    : "";
  const body = `${notice}<h1>${esc(heading)}</h1>
<p class="meta">${esc(releaseMeta(lang, release))}</p>
${updatedFrom(lang)}
<p class="lead">${esc(release.summary[lang])}</p>
<section class="walkthrough" data-walkthrough data-step-of="${esc(t.stepOf)}" aria-label="${esc(heading)}">
<ol class="steps">
${steps}
</ol>
<div class="controls" hidden>
<button type="button" data-back>${esc(t.back)}</button>
<span data-count aria-live="polite"></span>
<button type="button" data-next>${esc(t.next)}</button>
<button type="button" class="quiet" data-all>${esc(t.showAll)}</button>
</div>
</section>
${security}<p><a href="/${lang}/update-log/">${esc(t.allVersions)}</a></p>`;
  return layout(lang, {
    title: `${heading}: ${t.name}`,
    description: release.summary[lang],
    path: `/update-log/${release.version}/`,
    body,
    assets,
    script: true,
  });
}

// A page with one block per language, for addresses that have no language.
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

export function notFoundPage({ assets }) {
  return bilingualPage({
    assets,
    title: (lang) => COPY[lang].notFoundTitle,
    block: (lang, t) => `<h1>${esc(t.notFoundTitle)}</h1>
<p>${esc(t.notFoundBody)}</p>
<p><a href="/${lang}/">${esc(t.home)}</a></p>`,
  });
}

// / and /update-log/: route.js sends the reader on in their language
// (?lang=, else the browser's); without script, a link in each language.
export function routePage(kind, { releases, assets }) {
  const log = kind === "update-log";
  const versions = releases.map((r) => r.version).join(" ");
  return bilingualPage({
    assets,
    attrs: ` data-route="${kind}"${log ? ` data-releases="${esc(versions)}"` : ""}`,
    head: `<script type="module" src="${assets.route}"></script>\n`,
    title: (lang) => (log ? COPY[lang].logTitle : COPY[lang].name),
    block: (lang, t) => `<h1>${esc(log ? t.logTitle : t.name)}</h1>
<p><a href="/${lang}/${log ? "update-log/" : ""}">${esc(log ? t.logTitle : t.home)}</a></p>`,
  });
}
