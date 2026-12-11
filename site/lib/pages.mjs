// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The website's pages as HTML strings. Everything is readable without
// script; walkthrough.js only pages through the steps and names the version
// the reader updated from.
import { COPY } from "./copy.mjs";
import { dirOf, esc, fill, otherLang } from "./html.mjs";

export const SITE = "https://sadimbrowser.sqr.workers.dev";

function layout(lang, { title, description, path, body, assets, script = false }) {
  const t = COPY[lang];
  const other = otherLang(lang);
  const alt = (l) => `/${l}${path}`;
  return `<!doctype html>
<html lang="${lang}" dir="${dirOf(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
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
<header class="bar">
<div class="wrap bar-inner">
<a class="brand" href="/${lang}/"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</a>
<nav>
<a href="/${lang}/#download">${esc(t.navDownload)}</a>
<a href="/${lang}/update-log/">${esc(t.navUpdateLog)}</a>
<a href="${alt(other)}" lang="${other}" hreflang="${other}">${esc(t.switchLang)}</a>
</nav>
</div>
</header>
<main id="main" tabindex="-1">
<div class="wrap">
${body}
</div>
</main>
<footer class="foot">
<div class="wrap"><p>${esc(t.footer)}</p></div>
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

function downloadSection(lang, platforms) {
  const t = COPY[lang];
  if (platforms.length === 0) return `<p>${esc(t.notReleased)}</p>`;
  return platforms
    .map(({ key, version, files }) => {
      const items = [...files]
        .sort(fileOrder(lang))
        .map(
          (f) => `<li>
<a href="${esc(f.url)}">${esc(t[f.label])}</a> <span class="meta">${esc(fill(t.size, { size: megabytes(f.size) }))}</span>
<details><summary>${esc(t.checksum)}</summary><code dir="ltr">${esc(f.sha256)}</code></details>
</li>`,
        )
        .join("\n");
      const note = key === "windows" ? `<p class="meta">${esc(t.unsigned)}</p>` : "";
      return `<h3>${esc(t[key])}</h3>
<p class="meta">${esc(fill(t.version, { version }))}</p>
<ul class="files">
${items}
</ul>
${note}`;
    })
    .join("\n");
}

export function homePage(lang, { platforms, assets }) {
  const t = COPY[lang];
  const features = t.features.map(([title, body]) => `<li><h3>${esc(title)}</h3><p>${esc(body)}</p></li>`).join("\n");
  const cta = platforms.length
    ? `<a class="button" href="#download">${esc(t.downloadCta)}</a>`
    : `<p class="meta">${esc(t.notReleased)}</p>`;
  const body = `<section class="hero">
<h1>${esc(t.name)}</h1>
<p class="lead">${esc(t.tagline)}</p>
${cta}
</section>
<section aria-labelledby="features">
<h2 id="features">${esc(t.featuresTitle)}</h2>
<ul class="features">
${features}
</ul>
</section>
<section aria-labelledby="updates">
<h2 id="updates">${esc(t.updatesTitle)}</h2>
<p>${esc(t.updatesBody)}</p>
<p><a href="/${lang}/update-log/">${esc(t.navUpdateLog)}</a></p>
</section>
<section id="download" aria-labelledby="download-title">
<h2 id="download-title">${esc(t.downloadTitle)}</h2>
${downloadSection(lang, platforms)}
</section>`;
  return layout(lang, { title: t.title, description: t.description, path: "/", body, assets });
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
<meta name="color-scheme" content="light dark">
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
