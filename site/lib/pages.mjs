// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The website's pages as HTML strings. Everything is readable without
// script: download.js only picks the reader's system for the download
// button, walkthrough.js pages through a release's steps and names the
// version the reader updated from, and the sections rise into place with
// CSS scroll timelines where the browser has them (site.css).
//
// What changes with each release is data, never text in this file: the
// download buttons and versions (downloads.mjs), the update log and the
// "What's new" cards (releases.mjs updateLog, from site/releases/ and the
// published GitHub releases), SShield's figures (shield.mjs) and which
// systems have files (downloads.mjs PLATFORMS).
//
// The pictures of the browser are screenshots of a built Sadim
// (site/assets/shots/README.md), one per language and scheme at two widths.
import { readFileSync } from "node:fs";
import { COPY } from "./copy.mjs";
import { PLATFORMS } from "./downloads.mjs";
import { dirOf, esc, fill, formatDate, formatNumber, otherLang, showVersion } from "./html.mjs";
import { drawing, icon } from "./icons.mjs";

export const SITE = "https://sadim.saqrcorp.tech";
export const SOURCE = "https://github.com/SaqrCorp/SadimBrowser";

// Saqr Tech's other products, linked from every page's footer and the
// header, with their hosts from launch/hosts.json (hosts for the ones Sadim
// calls, family for the ones it only links). The company site has a page per
// language. [copy key, address for a language].
const HOSTS = JSON.parse(readFileSync(new URL("../../launch/hosts.json", import.meta.url), "utf8"));
export const COMPANY = (lang) => `https://${HOSTS.family.company}/${lang}/`;
// The operator's name in each language, the one legal-name constant
// (launch/hosts.json operator): the footer's endorsement and copyright line
// and the publisher in structured data read it from here.
export const OPERATOR = HOSTS.operator;
export const FAMILY = [
  // ?ref= is the sign-up code (SaqrCorp/Wasl packages/core/src/signupRef.ts):
  // Wasl keeps the first code a device sees and counts the accounts made after
  // it. A channel label, nothing about the reader.
  ["familyWasl", () => `https://${HOSTS.hosts.wasl}/?ref=sadim`],
  ["familyNour", () => `https://${HOSTS.family.nour}/`],
  ["familySShield", () => `https://${HOSTS.family.sshield}/`],
  ["familyIcons", () => `https://${HOSTS.hosts.icons}/`],
];

// Saqr Tech Community, the forum and help centre, linked from every page's
// footer: Sadim's help articles, its forum, and its ideas, where members
// suggest changes and vote on them. Its host is in launch/hosts.json family.
// [copy key, address for a language].
const COMMUNITY = `https://${HOSTS.family.community}`;
export const HELP = [
  ["helpCentre", (lang) => `${COMMUNITY}/${lang}/help/sadim`],
  ["helpCommunity", (lang) => `${COMMUNITY}/${lang}/forum/sadim`],
  ["helpFeedback", (lang) => `${COMMUNITY}/${lang}/forum/sadim?kind=idea`],
  ["helpSecurity", () => `${SOURCE}/blob/main/.github/SECURITY.md`],
  ["helpEmail", () => `mailto:${HOSTS.contact}`],
];

// Saqr Tech's own pages on the company site, as product sites of other
// software companies link theirs: who makes the product, its news and how to
// reach it (Company), and the company's privacy policy and terms beside
// Sadim's own policy and licence (Legal). Each page exists in both languages
// (checked 2026-12-15). [copy key, address for a language].
const companyContact = (lang) => `${COMPANY(lang)}company/contact/`;
export const COMPANY_PAGES = [
  ["companyAbout", (lang) => `${COMPANY(lang)}company/`],
  ["companyNews", (lang) => `${COMPANY(lang)}news/`],
  ["companyContact", companyContact],
];
export const LEGAL = [
  ["privacyPageTitle", (lang) => `/${lang}/privacy/`],
  ["legalCompanyPrivacy", (lang) => `${COMPANY(lang)}legal/privacy/`],
  ["legalCompanyTerms", (lang) => `${COMPANY(lang)}legal/terms/`],
  ["footLicence", () => `${SOURCE}/blob/main/LICENSE`],
];

// /.well-known/security.txt (RFC 9116): where to report a security problem,
// as .github/SECURITY.md says. It expires 180 days after the build; the site
// is built at least once a day (deploy-site.yml).
export function securityTxt(now = new Date()) {
  const expires = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 180));
  return [
    `Contact: ${SOURCE}/security/advisories/new`,
    `Contact: mailto:${HOSTS.securityContact}`,
    `Expires: ${expires.toISOString()}`,
    "Preferred-Languages: en, ar",
    `Canonical: ${SITE}/.well-known/security.txt`,
    `Policy: ${SOURCE}/blob/main/.github/SECURITY.md`,
    "",
  ].join("\n");
}

// Each screenshot's widths (site/assets/shots/<name>-<lang>-<scheme>-<w>.webp)
// and its height at the largest one.
export const SHOTS = {
  tabs: { widths: [720, 1280], height: 800 },
  sidebar: { widths: [720, 1280], height: 800 },
  newtab: { widths: [720, 1280], height: 800 },
  tor: { widths: [720, 1280], height: 800 },
  settings: { widths: [720, 1280], height: 800 },
  shield: { widths: [600, 880], height: 720 },
};

// One screenshot in the page's light and dark schemes: site.css shows the one
// that matches the page (the system's setting, or the header's theme button),
// and a hidden lazy image is never fetched. The hero's image comes first in
// the page, so it is fetched at once; every other one when it nears the
// screen. `lang` names the language the browser in the picture speaks.
function shot(name, lang, alt, assets, { sizes, eager = false }) {
  const spec = SHOTS[name];
  const url = (scheme, width) => {
    const file = `${name}-${lang}-${scheme}-${width}.webp`;
    const href = assets.shots[file];
    if (!href) throw new Error(`site/assets/shots/${file} is missing`);
    return href;
  };
  const big = spec.widths.at(-1);
  return ["light", "dark"]
    .map((scheme) => {
      const srcset = spec.widths.map((w) => `${url(scheme, w)} ${w}w`).join(", ");
      const load = eager ? "" : ' loading="lazy"';
      return `<img class="shot shot-${scheme}" src="${url(scheme, big)}" srcset="${srcset}" sizes="${sizes}" width="${big}" height="${spec.height}" alt="${esc(alt)}"${load} decoding="async">`;
    })
    .join("\n");
}

// Link previews and search results (site/scripts/social.mjs draws the cards
// and icons; build.mjs copies them into assets.social). The theme colour is
// Sadim's violet, which colours the browser's bar on phones and a shared
// link's stripe in chat apps. og:locale follows the site's own locales
// (html.mjs: en-GB for English).
export const THEME = "#6c4f98";
export const CARD = { width: 1200, height: 630 };
const OG_LOCALE = { ar: "ar_AR", en: "en_GB" };
// Saqr Tech, who publishes Sadim (the footer, README.md), as the one company
// node every Saqr Tech site writes with the same @id, so search engines read
// them as one publisher: the trade name in both languages from
// launch/hosts.json, the company site's root, its 512 px icon as the logo
// (the company site's own node names the same file), and in sameAs only the
// GitHub organisation that owns SOURCE. Never a social account: Saqr Tech has
// none (owner, 2026-12-15).
const COMPANY_ORIGIN = `https://${HOSTS.family.company}`;
export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${COMPANY_ORIGIN}/#organization`,
  name: OPERATOR.en,
  alternateName: OPERATOR.ar,
  url: `${COMPANY_ORIGIN}/`,
  logo: { "@type": "ImageObject", url: `${COMPANY_ORIGIN}/brand/icon-512.png`, width: 512, height: 512 },
  sameAs: [SOURCE.slice(0, SOURCE.lastIndexOf("/"))],
};
const ORGANIZATION_REF = { "@id": ORGANIZATION["@id"] };

// The icons every page names: the mark that follows the page's scheme, PNGs
// for search results and systems that want a raster (48 is the smallest
// Google shows), and the opaque one iOS puts on a home screen.
function iconLinks(assets) {
  const s = assets.social;
  return `<link rel="icon" href="${assets.icon}" type="image/svg+xml">
<link rel="icon" href="${s.icon32}" sizes="32x32" type="image/png">
<link rel="icon" href="${s.icon48}" sizes="48x48" type="image/png">
<link rel="icon" href="${s.icon192}" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="${s.apple}">
`;
}

// Open Graph and X card tags: the same title, description and address as the
// page, and the card in the page's language (`lang`), or the card with both
// languages on a page that speaks both (`lang` null: bilingualPage).
function shareTags(lang, { title, description, url, assets }) {
  const [card, siteName, alt, locale, alternate] = lang
    ? [assets.social.card[lang], COPY[lang].name, COPY[lang].shareAlt, OG_LOCALE[lang], OG_LOCALE[otherLang(lang)]]
    : [assets.social.card.both, `${COPY.ar.name} | ${COPY.en.name}`, `${COPY.ar.shareAltBoth} ${COPY.en.shareAltBoth}`, OG_LOCALE.ar, OG_LOCALE.en];
  const image = `${SITE}${card}`;
  const meta = (attr, key, value) => `<meta ${attr}="${key}" content="${esc(value)}">\n`;
  return [
    ["og:type", "website"],
    ["og:site_name", siteName],
    ["og:title", title],
    ["og:description", description],
    ["og:url", url],
    ["og:locale", locale],
    ["og:locale:alternate", alternate],
    ["og:image", image],
    ["og:image:type", "image/png"],
    ["og:image:width", CARD.width],
    ["og:image:height", CARD.height],
    ["og:image:alt", alt],
  ]
    .map(([key, value]) => meta("property", key, value))
    .concat(
      [
        ["twitter:card", "summary_large_image"],
        ["twitter:title", title],
        ["twitter:description", description],
        ["twitter:image", image],
        ["twitter:image:alt", alt],
        ["theme-color", THEME],
      ].map(([key, value]) => meta("name", key, value)),
    )
    .join("");
}

// The systems Sadim has files for, else the ones it builds for (PLATFORMS
// with a target), by their English names.
function systems(platforms) {
  const keys = platforms.length ? platforms.map((p) => p.key) : PLATFORMS.filter((p) => p.target).map((p) => p.key);
  return keys.map((key) => COPY.en[`${key}Name`]).join(", ");
}

// schema.org data for search engines: the site and its publisher on every
// indexed page, the browser itself where it is offered (`software`: the
// builds, from downloads.mjs), and the way back to the home page on every
// other page. The download address only once there is a file to download.
// No Offer: a price of 0 is shown as "Free" in search results, and the site
// does not sell Sadim by its price (owner, 2026-12-16, site/lib/copy.mjs).
// `nodes` are a page's own (a release's Article).
function structuredData(lang, { crumbs, software, assets, nodes = [] }) {
  const t = COPY[lang];
  const home = `${SITE}/${lang}/`;
  const graph = [
    { "@type": "WebSite", "@id": `${home}#website`, url: home, name: COPY.en.name, alternateName: COPY.ar.name, inLanguage: lang, publisher: ORGANIZATION_REF },
    ORGANIZATION,
  ];
  if (software) {
    const versions = [...new Set(software.map((p) => showVersion(p.version)))];
    graph.push({
      "@type": "SoftwareApplication",
      "@id": `${home}#browser`,
      name: COPY.en.name,
      alternateName: COPY.ar.name,
      description: t.description,
      url: home,
      image: `${SITE}${assets.social.card[lang]}`,
      applicationCategory: "BrowserApplication",
      operatingSystem: systems(software),
      inLanguage: ["ar", "en"],
      license: `${SOURCE}/blob/main/LICENSE`,
      publisher: ORGANIZATION_REF,
      ...(versions.length === 1 ? { softwareVersion: versions[0] } : {}),
      ...(software.length ? { downloadUrl: `${home}download/` } : {}),
    });
  }
  if (crumbs.length) {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [[t.home, "/"], ...crumbs].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE}/${lang}${path}` })),
    });
  }
  graph.push(...nodes);
  // A data block, never run (so the policy's script-src does not apply); "<"
  // is escaped so no string can close the element.
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${json}</script>\n`;
}

// The year on the copyright line: the build's, as the site is built at least
// once a day (deploy-site.yml).
const YEAR = new Date().getUTCFullYear();

// An inner page's title: its heading, then ": Sadim", unless the heading
// already names Sadim ("Download Sadim", not "Download Sadim: Sadim").
const titled = (t, heading) => (heading.includes(t.name) ? heading : `${heading}: ${t.name}`);

const navLinks = (lang, t) => [
  [`/${lang}/#features`, t.navFeatures],
  [`/${lang}/#privacy`, t.navPrivacy],
  [`/${lang}/#whats-new`, t.navWhatsNew],
  [`/${lang}/update-log/`, t.navUpdateLog],
];

// The link to this page in the other language, in the header and the footer.
const langSwitch = (lang, href, cls) => {
  const other = otherLang(lang);
  return `<a class="${cls}" href="${href}" lang="${other}" hreflang="${other}" data-lang-switch>${icon("languages")}<span class="lang-name">${esc(COPY[lang].switchLang)}</span></a>`;
};

// The header on every page: the name, the site's links, then the language,
// the theme and Download. `switchTo` is this page in the other language;
// the missing page has none, since it has no address of its own.
function header(lang, { switchTo = null } = {}) {
  const t = COPY[lang];
  return `<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="bar">
<div class="wrap-wide bar-inner">
<a class="brand" href="/${lang}/"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</a>
<nav class="bar-nav">
${navLinks(lang, t).map(([href, text]) => `<a href="${href}">${esc(text)}</a>`).join("\n")}
<a class="bar-company" href="${COMPANY(lang)}">${esc(t.navCompany)}</a>
</nav>
<div class="bar-tools">
${switchTo ? `${langSwitch(lang, switchTo, "tool lang-switch")}\n` : ""}<button class="tool theme-toggle" type="button" data-theme-toggle aria-pressed="false" aria-label="${esc(t.themeDark)}" title="${esc(t.themeDark)}" hidden>${icon("moon", "i-moon")}${icon("sun", "i-sun")}</button>
<a class="nav-cta" href="/${lang}/download/">${icon("download")}<span>${esc(t.navDownload)}</span></a>
</div>
</div>
</header>`;
}

// The panel under the header. Its words are the owner's, written and turned
// on or off on Wasl's dashboard, so the page holds only an empty, hidden
// frame: prefs.js asks Wasl's list of panels (PANELS) for the one with the
// id "sadim", fills the text and the link in the page's language and shows
// it, unless the reader closed that version of it in the last 30 days.
// Without script, or when Wasl does not answer or lists no "sadim" panel,
// nothing shows. The link is left out unless the panel has a label and the
// address is a path on this site or https on one of PANEL_LINK_HOSTS.
export const PANELS = `https://${HOSTS.hosts.wasl}/api/panels`;
// Saqr Tech's hosts a panel may link to, each with its subdomains: the
// company's domain and the two workers.dev subdomains its Workers answer on.
const PANEL_LINK_HOSTS = [HOSTS.family.company, "sqr.workers.dev", "sshield.workers.dev"];
const panelAttrs = ` data-panels="${esc(PANELS)}" data-panel-hosts="${esc(PANEL_LINK_HOSTS.join(" "))}"`;

function waitlistPanel(lang) {
  const t = COPY[lang];
  return `<aside class="waitlist-panel wrap-wide" data-waitlist-panel hidden>
<div class="waitlist-panel-box">
<p><span data-waitlist-panel-text></span> <a data-waitlist-panel-link hidden></a></p>
<button class="tool waitlist-panel-close" type="button" data-waitlist-panel-close aria-label="${esc(t.waitlistPanelClose)}" title="${esc(t.waitlistPanelClose)}">${icon("x")}</button>
</div>
</aside>
`;
}

// The header and footer on every page. A `wide` page (home, download) lays
// out its own sections; the others sit in one reading column. The footer
// follows the pattern of other software companies' product sites: the
// product's name with "Sadim by Saqr Tech" (Firefox's "Powered by Mozilla",
// Orion's "Made by Kagi"), then Download, Sadim, Help, Company (with Saqr
// Tech's other products) and Legal, then the copyright line and the notice
// Mozilla's trademark policy asks for. Everything follows the reader's light
// or dark setting, or the header's theme button once they press it
// (prefs.js); the button is hidden without script.
// `crumbs` are the steps after the home page to this one, [name, path] each
// (default: this page, named by its title before ": Sadim"); `software` is
// the builds on a page that offers the browser and `nodes` the page's own
// schema.org nodes (structuredData). Every page
// but the waitlist's own carries the panel (waitlistPanel), and its <html>
// tells prefs.js where to ask for the panel's words.
function layout(lang, { title, description, path, canonical = path, body, assets, scripts = [], wide = false, noindex = false, crumbs, software = null, nodes = [] }) {
  const t = COPY[lang];
  const hasPanel = !path.startsWith("/waitlist/");
  const panel = hasPanel ? waitlistPanel(lang) : "";
  const other = otherLang(lang);
  const alt = (l, p = path) => `/${l}${p}`;
  const url = `${SITE}${alt(lang, canonical)}`;
  const steps = canonical === "/" ? [] : (crumbs ?? [[title.endsWith(`: ${t.name}`) ? title.slice(0, -`: ${t.name}`.length) : title, canonical]]);
  const switchLang = (cls) => langSwitch(lang, alt(other), cls);
  const link = ([href, text]) => `<li><a href="${href}">${esc(text)}</a></li>`;
  // The copyright line names the operator from launch/hosts.json, in the
  // page's digits. Once Saqr Tech is registered, its registered legal name,
  // registered address and registration number go on this line (as Proton AG
  // and Brave Software, Inc. show theirs), and operator.en and operator.ar in
  // launch/hosts.json become the registered name.
  const copyright = `© ${formatNumber(lang, YEAR, { useGrouping: false })} ${OPERATOR[lang]}`;
  return `<!doctype html>
<html lang="${lang}" dir="${dirOf(lang)}"${hasPanel ? panelAttrs : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">\n' : ""}<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="ar" href="${SITE}${alt("ar", canonical)}">
<link rel="alternate" hreflang="en" href="${SITE}${alt("en", canonical)}">
<link rel="alternate" hreflang="x-default" href="${SITE}${alt("en", canonical)}">
${shareTags(lang, { title, description, url, assets })}${iconLinks(assets)}<link rel="manifest" href="/${lang}/manifest.webmanifest">
${wide ? assets.headingFonts[lang].map((href) => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>\n`).join("") : ""}<script src="${assets.prefs}"></script>
<link rel="stylesheet" href="${assets.css}">
${scripts.map((src) => `<script src="${src}" defer></script>\n`).join("")}${noindex ? "" : structuredData(lang, { crumbs: steps, software, assets, nodes })}</head>
<body>
${header(lang, { switchTo: alt(other) })}
${panel}<main id="main" tabindex="-1"${wide ? ' class="wide"' : ""}>
${wide ? body : `<div class="wrap">\n${body}\n</div>`}
</main>
<footer class="foot">
<div class="wrap-wide">
<div class="foot-grid">
<div class="foot-brand">
<p class="brand"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</p>
<p class="foot-about">${esc(t.heroLine)}</p>
<p class="foot-about"><a href="${COMPANY(lang)}">${esc(fill(t.footBy, { name: t.name, operator: OPERATOR[lang] }))}</a></p>
</div>
<nav class="foot-col" aria-labelledby="foot-download">
<h2 class="foot-head" id="foot-download">${esc(t.footDownload)}</h2>
<ul class="foot-links">
${[
  [`/${lang}/download/#windows`, t.windowsName],
  [`/${lang}/download/#linux`, t.linuxName],
  [`/${lang}/download/`, t.allFiles],
  [`/${lang}/update-log/`, t.navUpdateLog],
].map(link).join("\n")}
</ul>
</nav>
<nav class="foot-col" aria-labelledby="foot-sadim">
<h2 class="foot-head" id="foot-sadim">${esc(t.footSadim)}</h2>
<ul class="foot-links">
${[
  [`/${lang}/#features`, t.navFeatures],
  [`/${lang}/#whats-new`, t.navWhatsNew],
  [`${SOURCE}/blob/main/docs/NETWORK.md`, t.footNetwork],
  [`/${lang}/waitlist/`, t.footWaitlist],
  [SOURCE, t.footSource],
].map(link).join("\n")}
</ul>
</nav>
<nav class="foot-col" aria-labelledby="foot-help">
<h2 class="foot-head" id="foot-help">${esc(t.footHelp)}</h2>
<ul class="foot-links">
${HELP.map(([key, href]) => link([href(lang), t[key]])).join("\n")}
</ul>
</nav>
<nav class="foot-col" aria-labelledby="foot-company">
<h2 class="foot-head" id="foot-company">${esc(t.footCompany)}</h2>
<ul class="foot-links">
${COMPANY_PAGES.map(([key, href]) => link([href(lang), t[key]])).join("\n")}
</ul>
<h2 class="foot-head">${esc(t.footFamily)}</h2>
<ul class="foot-links">
${FAMILY.map(([key, href]) => link([href(lang), t[key]])).join("\n")}
</ul>
</nav>
<nav class="foot-col" aria-labelledby="foot-legal">
<h2 class="foot-head" id="foot-legal">${esc(t.footLegal)}</h2>
<ul class="foot-links">
${LEGAL.map(([key, href]) => link([href(lang), t[key]])).join("\n")}
</ul>
<h2 class="foot-head">${esc(t.footLanguage)}</h2>
<ul class="foot-links">
<li>${switchLang("lang-switch")}</li>
</ul>
</nav>
</div>
<div class="foot-text">
<p>${esc(copyright)}</p>
<p>${esc(t.footer)}</p>
</div>
</div>
</footer>
</body>
</html>
`;
}

// In the page's digits: Arabic-Indic on Arabic pages (owner, 2026-12-15).
const megabytes = (lang, bytes) => formatNumber(lang, Number((bytes / 1e6).toFixed(1)), { minimumFractionDigits: 1 });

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
<a href="${esc(f.url)}">${icon("download")}<span>${esc(t[f.label])}</span></a> <span class="meta">${esc(fill(t.size, { size: megabytes(lang, f.size) }))}</span>${sum}
</li>`;
    })
    .join("\n");
  return `<ul class="files">\n${items}\n</ul>`;
}

// A beta build says so on its button and beside its version.
const isRelease = (platform) => platform?.channel === "release";

const CTA = {
  windows: ["ctaWindows", "ctaWindowsRelease"],
  linux: ["ctaLinux", "ctaLinuxRelease"],
};

// The systems with a download button, Windows first, each with the file its
// button points at: the installer in the page's language, else the first
// file the build lists.
function buttons(lang, platforms) {
  return ["windows", "linux"].flatMap((key) => {
    const build = platforms.find((p) => p.key === key);
    if (!build) return [];
    return [{ ...build, file: [...build.files].sort(fileOrder(lang))[0] }];
  });
}

function versionLine(lang, platform) {
  const t = COPY[lang];
  const line = fill(isRelease(platform) ? t.version : t.betaVersion, { version: showVersion(platform.version) });
  return platform.date ? `${line} · ${formatDate(lang, platform.date)}` : line;
}

function bigButton(t, build) {
  const [beta, release] = CTA[build.key];
  return `<a class="button button-big" href="${esc(build.file.url)}" data-channel="${build.channel}">${icon("download")}<span>${esc(t[isRelease(build) ? release : beta])}</span></a>`;
}

// The download button for the reader's system. Without script it is the
// first system with files (Windows); download.js shows the reader's own
// when it has files, and on a phone or another system without files says
// so under the button. Each system's button is in the page either way.
function downloadButtons(lang, list) {
  const t = COPY[lang];
  return `<div class="cta-os" data-os-pick>
${list
  .map(
    (build, i) => `<div class="cta-one" data-os="${build.key}"${i ? " hidden" : ""}>
${bigButton(t, build)}
<p class="meta">${esc(versionLine(lang, build))} · ${esc(t[build.key])}</p>
</div>`,
  )
  .join("\n")}
<p class="meta no-files" data-no-files hidden>${esc(t.noFiles)}</p>
</div>`;
}

// The newest planned version's page, if one is written, else the update log.
function plannedHref(lang, log) {
  const draft = log.find((r) => r.draft);
  return draft ? `/${lang}/update-log/${draft.version}/` : `/${lang}/update-log/`;
}

const arrowLink = (href, text) => `<a class="arrow-link" href="${href}"><span>${esc(text)}</span>${icon("chevron", "flip")}</a>`;

// Before anything is published there is nothing to download, and the hero
// says so instead of offering a button that leads nowhere.
function pending(lang, log) {
  const t = COPY[lang];
  return `<div class="pending">
<p class="pending-title">${esc(t.pendingTitle)}</p>
<p class="meta">${esc(t.pendingBody)}</p>
<div class="cta-row">
<a class="button button-big" href="${plannedHref(lang, log)}"><span>${esc(t.pendingPlanned)}</span></a>
</div>
</div>`;
}

// One action in the hero: the download for the reader's system. The source
// code is in the footer.
function heroAction(lang, platforms, log) {
  const t = COPY[lang];
  const list = buttons(lang, platforms);
  if (!list.length) {
    return `${pending(lang, log)}
<p>${arrowLink(`/${lang}/download/`, t.allFiles)}</p>`;
  }
  return `<div class="cta">
<div class="cta-row">
${downloadButtons(lang, list)}
</div>
<p>${arrowLink(`/${lang}/download/`, t.allFiles)}</p>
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
  return `<section class="stats rise" aria-labelledby="stats-title">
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

// Published versions, newest first; what is planned only while nothing is
// published (docs/DESIGN.md: no planning status beside a real release).
function newsSection(lang, log) {
  if (!log.length) return "";
  const t = COPY[lang];
  const published = log.filter((e) => !e.draft);
  const cards = (published.length ? published : log)
    .slice(0, MAX_CARDS)
    .map((entry) => {
      const items = entryItems(lang, entry).slice(0, MAX_CARD_ITEMS).map((item) => `<li>${esc(item)}</li>`).join("\n");
      const meta = releaseMeta(lang, entry);
      return `<li class="news-card">
<p class="news-meta">${channelTag(lang, entry)}${meta ? `<span>${esc(meta)}</span>` : ""}</p>
<h3><a href="/${lang}/update-log/${entry.version}/">${esc(fill(t.whatsNew, { version: showVersion(entry.version) }))}</a></h3>
${entry.summary ? `<p>${esc(entry.summary[lang])}</p>\n` : ""}<ul class="news-items">
${items}
</ul>
</li>`;
    })
    .join("\n");
  return `<section id="whats-new" class="news band rise" aria-labelledby="news-title">
<div class="wrap-wide">
<h2 id="news-title">${esc(t.newTitle)}</h2>
<ol class="news-list">
${cards}
</ol>
<p>${arrowLink(`/${lang}/update-log/`, t.newAll)}</p>
</div>
</section>`;
}

// Every system Sadim builds for (PLATFORMS with a target): its build, or
// that it is not released. `files` lists each build's files (the download
// page); without it each system gets one line (the home page). Systems
// without a target are not shown: the site says what exists.
function platformList(lang, platforms, { files = false } = {}) {
  const t = COPY[lang];
  return `<ul class="platforms">
${PLATFORMS.filter((platform) => platform.target).map((platform) => {
  const build = platforms.find((p) => p.key === platform.key);
  const state = build ? versionLine(lang, build) : t.notReleased;
  const list = build && files ? `\n${fileList(lang, build.files)}` : "";
  return `<li class="platform" data-platform="${platform.key}"><span class="platform-name">${esc(t[platform.key])}</span><span class="meta">${esc(state)}</span>${list}</li>`;
}).join("\n")}
</ul>`;
}

// The home page's download band: the button for the reader's system, the
// systems Sadim runs on, and the way to every file. Nothing that is not on
// sale yet: the paid features' waitlist is linked from the footer.
function downloadBand(lang, platforms, log) {
  const t = COPY[lang];
  const list = buttons(lang, platforms);
  const release = isRelease(list[0]);
  const action = list.length
    ? downloadButtons(lang, list)
    : `<p class="pending-title">${esc(t.pendingTitle)}</p>
<p class="meta">${esc(t.pendingBody)}</p>
<p>${arrowLink(plannedHref(lang, log), t.pendingPlanned)}</p>`;
  return `<section id="download" class="download band band-tint rise" aria-labelledby="download-title">
<div class="wrap-wide download-grid">
<div class="download-main">
<h2 id="download-title">${esc(release ? t.downloadTitleRelease : t.downloadTitle)}</h2>
${action}
<p>${arrowLink(`/${lang}/download/`, t.allFiles)}</p>
</div>
<div class="download-side">
<h3>${esc(t.otherTitle)}</h3>
${platformList(lang, platforms)}
</div>
</div>
</section>`;
}

// One feature: its words, then its screenshot in a frame. Rows alternate
// sides on a wide screen (site.css).
function featureRow(lang, f, i, assets) {
  const name = f.shot;
  const sizes = name === "shield" ? "(min-width: 960px) 560px, 92vw" : "(min-width: 960px) 680px, 92vw";
  const points = f.points.length ? `<ul class="points">\n${f.points.map((p) => `<li>${esc(p)}</li>`).join("\n")}\n</ul>\n` : "";
  const extra = f.extra ? `<h3>${icon("server")}<span>${esc(f.extraTitle)}</span></h3>\n<p>${esc(f.extra)}</p>\n` : "";
  return `<section class="feature${i % 2 ? " feature-flip" : ""} rise" id="${f.id}" aria-labelledby="${f.id}-title">
<div class="feature-text">
<h2 id="${f.id}-title">${esc(f.title)}</h2>
<p class="lead">${esc(f.body)}</p>
${points}${extra}</div>
<figure class="frame frame-${name}">
${shot(name, lang, f.alt, assets, { sizes })}
</figure>
</section>`;
}

// What Sadim sends (docs/NETWORK.md), with the way to the privacy page. On a
// phone each row stands as a block with its column names above the values
// (site.css, data-label), so nothing scrolls sideways; the ARIA roles keep it
// a table to a screen reader once CSS changes its display.
function privacySection(lang) {
  const t = COPY[lang];
  const [, whenHead, carriesHead] = t.privacyHead;
  const rows = t.privacyRows
    .map(([what, when, carries]) => `<tr role="row"><th scope="row" role="rowheader">${esc(what)}</th><td role="cell" data-label="${esc(whenHead)}">${esc(when)}</td><td role="cell" data-label="${esc(carriesHead)}">${esc(carries)}</td></tr>`)
    .join("\n");
  return `<section id="privacy" class="privacy band rise" aria-labelledby="privacy-title">
<div class="wrap-wide">
<h2 id="privacy-title">${esc(t.privacyTitle)}</h2>
<p class="lead">${esc(t.privacyLead)}</p>
<div class="table-scroll">
<table class="sends" role="table" aria-labelledby="privacy-title">
<thead role="rowgroup"><tr role="row">${t.privacyHead.map((h) => `<th scope="col" role="columnheader">${esc(h)}</th>`).join("")}</tr></thead>
<tbody role="rowgroup">
${rows}
</tbody>
</table>
</div>
<p class="not-sent">${esc(t.privacyNot)}</p>
<p>${arrowLink(`/${lang}/privacy/`, t.privacyPageLink)}</p>
<p>${arrowLink(`${SOURCE}/blob/main/docs/NETWORK.md`, t.privacyMore)}</p>
</div>
</section>`;
}

export function homePage(lang, { platforms, log = [], shield = null, assets }) {
  const t = COPY[lang];
  // Until a system has a release build, the page is the beta's.
  const release = isRelease(buttons(lang, platforms)[0]);
  const facts = t.facts.map(([id, name, text]) => `<li><a href="#${id}">${icon(name)}<span>${esc(text)}</span></a></li>`).join("\n");
  const features = t.features.map((f, i) => featureRow(lang, f, i, assets) + (f.id === "shield" ? `\n${statsSection(lang, shield)}` : "")).join("\n");
  const more = t.more.map(([name, title, body]) => `<li>${icon(name)}<h3>${esc(title)}</h3><p>${esc(body)}</p></li>`).join("\n");
  const body = `<section class="hero" aria-labelledby="hero-title">
<div class="wrap-wide hero-text">
${release ? "" : `<p class="channel">${esc(t.channel)}</p>\n`}<h1 id="hero-title">${esc(t.heroTitle)}</h1>
<p class="hero-line">${esc(t.heroLine)}</p>
${heroAction(lang, platforms, log)}
</div>
<div class="wrap-wide">
<figure class="frame frame-hero">
${shot("tabs", lang, t.heroAlt, assets, { sizes: "(min-width: 1240px) 1160px, 94vw", eager: true })}
</figure>
<p class="meta shot-note">${esc(t.shotNote)}</p>
</div>
</section>
<nav class="facts" aria-label="${esc(t.navFeatures)}">
<ul class="wrap-wide">
${facts}
</ul>
</nav>
<div id="features" class="features wrap-wide">
${features}
</div>
<section class="more band rise" aria-labelledby="more-title">
<div class="wrap-wide">
<h2 id="more-title">${esc(t.moreTitle)}</h2>
<ul class="more-list">
${more}
</ul>
</div>
</section>
${privacySection(lang)}
${newsSection(lang, log)}
${downloadBand(lang, platforms, log)}`;
  const title = release ? t.titleRelease : t.title;
  return layout(lang, { title, description: t.description, path: "/", body, assets, scripts: [assets.download], wide: true, software: platforms });
}

// Linux has no installer: the package and four commands, with the real file
// name once there is one (docs/INSTALL.md).
function linuxCommands(build) {
  const name = build?.files.find((f) => f.label === "linuxPackage")?.name ?? "sadim-<version>.en-US.linux-x86_64.tar.xz";
  // One block per command: a long one wraps with its continuation indented,
  // so each still reads as one line and copies as one (site.css .cmd).
  const lines = [
    "mkdir -p ~/.local/opt ~/.local/bin ~/.local/share/applications ~/.local/share/icons",
    `tar -xJf ${name} -C ~/.local/opt`,
    "ln -sf ~/.local/opt/sadim/sadim ~/.local/bin/sadim",
    "cp ~/.local/opt/sadim/sadim.desktop ~/.local/share/applications/",
    // hicolor only: icons/ also holds the updater's own picture.
    "cp -r ~/.local/opt/sadim/icons/hicolor ~/.local/share/icons/",
  ];
  return `<pre dir="ltr"><code>${lines.map((line) => `<span class="cmd">${esc(line)}\n</span>`).join("")}</code></pre>`;
}

// /<lang>/download/: one card per system Sadim builds, with its files and how
// to install them, then how to check a file and where every release is. download.js marks the reader's system and says which it is.
export function downloadPage(lang, { platforms, log = [], assets }) {
  const t = COPY[lang];
  const card = (key) => {
    const build = platforms.find((p) => p.key === key);
    const head = `<h2 id="${key}-title">${esc(t[key])}</h2>
<p class="meta">${esc(build ? versionLine(lang, build) : t.notReleased)}</p>`;
    const files = build
      ? `${bigButton(t, { ...build, file: [...build.files].sort(fileOrder(lang))[0] })}
<h3>${esc(t.filesTitle)}</h3>
${fileList(lang, build.files)}`
      : `<p class="pending-title">${esc(t.pendingTitle)}</p>
<p>${esc(t.pendingBody)}</p>
<p>${arrowLink(plannedHref(lang, log), t.pendingPlanned)}</p>`;
    const install =
      key === "windows"
        ? `<ol class="install">\n${t.installSteps.map((s) => `<li>${esc(s)}</li>`).join("\n")}\n</ol>\n<p>${esc(t.unsigned)}</p>`
        : `<p>${esc(t.linuxSteps[0])}</p>\n${linuxCommands(build)}\n<p class="meta">${esc(t.linuxSteps[1])}</p>`;
    return `<section class="dl-card" id="${key}" data-platform="${key}" data-name="${esc(t[`${key}Name`])}" aria-labelledby="${key}-title">
${head}
${files}
<h3>${esc(t.installTitle)}</h3>
${install}
<h3>${esc(t.needsTitle)}</h3>
<p>${esc(t[`${key}Needs`])}</p>
</section>`;
  };
  // The commands that print a file's SHA-256, for each system with a file.
  const fileName = (key, label) => platforms.find((p) => p.key === key)?.files.find((f) => f.label === label)?.name;
  const checks = [
    [t.checkLinux, "sha256sum ", fileName("linux", "linuxPackage")],
    [t.checkWindows, "Get-FileHash .\\", fileName("windows", lang === "ar" ? "installerAr" : "installerEn")],
  ].filter(([, , name]) => name);
  const checkList = checks.length
    ? `<dl class="check-cmds">\n${checks.map(([where, cmd, name]) => `<dt>${esc(where)}</dt><dd><code dir="ltr">${esc(cmd + name)}</code></dd>`).join("\n")}\n</dl>\n`
    : "";
  const body = `<section class="dl-head">
<div class="wrap-wide">
<h1>${esc(t.downloadPageTitle)}</h1>
<p class="lead">${esc(t.downloadPageLead)}</p>
<p class="detected" data-detected data-template="${esc(t.detected)}" data-other="${esc(t.detectedOther)}" hidden></p>
</div>
</section>
<div class="wrap-wide dl-page">
<div class="dl-cards">
${PLATFORMS.filter((p) => p.target).map((p) => card(p.key)).join("\n")}
</div>
<div class="dl-more">
<section class="dl-block" aria-labelledby="check-title">
<h2 id="check-title">${icon("keyRound")}<span>${esc(t.checkTitle)}</span></h2>
<p>${esc(t.checkBody)}</p>
${checkList}<p>${arrowLink(`${SOURCE}/releases`, t.releasesLink)}</p>
</section>
<section class="dl-block" aria-labelledby="notes-title">
<h2 id="notes-title">${esc(t.notesTitle)}</h2>
<p>${esc(t.notesBody)}</p>
<p>${arrowLink(`/${lang}/update-log/`, t.navUpdateLog)}</p>
</section>
<section class="dl-block" aria-labelledby="tech-title">
<h2 id="tech-title">${esc(t.techTitle)}</h2>
<ul class="tech">
${t.techRows.map((row) => `<li>${esc(row)}</li>`).join("\n")}
</ul>
</section>
</div>
</div>`;
  return layout(lang, {
    title: titled(t, t.downloadPageTitle),
    description: t.downloadDescription,
    path: "/download/",
    body,
    assets,
    scripts: [assets.download],
    wide: true,
    software: platforms,
  });
}

function updatedFrom(lang) {
  return `<p class="from" data-updated-from data-template="${esc(COPY[lang].updatedFrom)}" hidden></p>`;
}

function itemList(lang, entry) {
  return `<ul class="items">\n${entryItems(lang, entry).map((item) => `<li>${esc(item)}</li>`).join("\n")}\n</ul>`;
}

// Published versions only; a planned one is listed only while nothing is
// published, as on the home page (newsSection).
export function logPage(lang, { log, assets }) {
  const t = COPY[lang];
  const published = log.filter((e) => !e.draft);
  const items = (published.length ? published : log)
    .map((entry) => {
      const meta = releaseMeta(lang, entry);
      return `<li>
<p class="news-meta">${channelTag(lang, entry)}${meta ? `<span>${esc(meta)}</span>` : ""}</p>
<h2><a href="/${lang}/update-log/${entry.version}/">${esc(fill(t.whatsNew, { version: showVersion(entry.version) }))}</a></h2>
${entry.summary ? `<p>${esc(entry.summary[lang])}</p>\n` : ""}${itemList(lang, entry)}
</li>`;
    })
    .join("\n");
  const empty = published.length ? "" : `<p>${esc(t.logEmpty)}</p>\n`;
  const body = `<h1>${esc(t.logTitle)}</h1>
<p class="lead">${esc(t.logIntro)}</p>
${updatedFrom(lang)}
${empty}<ol class="log">
${items}
</ol>`;
  return layout(lang, { title: titled(t, t.logTitle), description: t.logDescription, path: "/update-log/", body, assets, scripts: [assets.js] });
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
  const github = entry.url ? `<p>${arrowLink(esc(entry.url), t.releaseFiles)}</p>\n` : "";
  const body = `${notice}<p class="news-meta">${channelTag(lang, entry)}${meta ? `<span>${esc(meta)}</span>` : ""}</p>
<h1>${esc(heading)}</h1>
${updatedFrom(lang)}
${entry.summary ? `<p class="lead">${esc(entry.summary[lang])}</p>\n` : ""}${items}${steps}${security}${github}<p><a href="/${lang}/update-log/">${esc(t.allVersions)}</a></p>`;
  const description = releaseDescription(lang, entry);
  return layout(lang, {
    title: titled(t, heading),
    description,
    path: `/update-log/${version}/`,
    canonical: `/update-log/${entry.version}/`,
    crumbs: [
      [t.logTitle, "/update-log/"],
      [heading, `/update-log/${entry.version}/`],
    ],
    body,
    assets,
    scripts: [assets.js],
    nodes: entry.draft ? [] : [releaseArticle(lang, { entry, heading, description, assets })],
  });
}

// A version's search description: its summary, or for a GitHub release
// without one, which version it is and when it came out, then its lines, so
// two versions with the same lines (the security line alone) still differ.
function releaseDescription(lang, entry) {
  if (entry.summary) return entry.summary[lang];
  const t = COPY[lang];
  const line = entry.date ? fill(entry.channel === "beta" ? t.betaDescription : t.releaseDescription, { version: showVersion(entry.version), date: formatDate(lang, entry.date) }) : "";
  return [line, ...entryItems(lang, entry)].filter(Boolean).join(" ");
}

// A published version's page as an Article: written and published by Saqr
// Tech (the shared company node) on the day it came out, with the card in the
// page's language as its picture. A planned version has no date yet, so it
// gets none. The headline drops the marks that keep a version left to right
// in Arabic text (whatsNew), which only a page needs. dateModified is the
// release day as well: the site has no later date for a version's notes, and
// sitemap.xml gives the same day (pageUpdated).
function releaseArticle(lang, { entry, heading, description, assets }) {
  const url = `${SITE}/${lang}/update-log/${entry.version}/`;
  return {
    "@type": "Article",
    "@id": `${url}#article`,
    headline: heading.replace(/[\u2066-\u2069]/g, ""),
    description,
    url,
    mainEntityOfPage: url,
    inLanguage: lang,
    datePublished: entry.date,
    dateModified: pageUpdated("release", { entry }),
    author: ORGANIZATION_REF,
    publisher: ORGANIZATION_REF,
    image: `${SITE}${assets.social.card[lang]}`,
    isPartOf: { "@id": `${SITE}/${lang}/#website` },
  };
}

// /<lang>/waitlist/: Sadim's planned paid features, then a form that asks
// for an email address and the features. It posts to the Worker
// (worker/src/waitlist.js), which answers with one of the two pages below;
// no script is needed. The `website` field is a honeypot: hidden from people
// and from screen readers, so only a bot fills it.
export function waitlistPage(lang, { assets }) {
  const t = COPY[lang];
  const features = t.waitlistFeatures
    .map(([id, name, title, body, note]) => `<li id="${id}">${icon(name)}<div>
<h2>${esc(title)}</h2>
<p>${esc(body)}</p>
${note ? `<p class="meta">${esc(note)}</p>\n` : ""}</div></li>`)
    .join("\n");
  const boxes = t.waitlistFeatures
    .map(([id, , title]) => `<label class="wl-check"><input type="checkbox" name="feature" value="${id}"><span>${esc(title)}</span></label>`)
    .join("\n");
  const body = `<h1>${esc(t.waitlistTitle)}</h1>
<p class="lead">${esc(t.waitlistLead)}</p>
<ul class="wl-features">
${features}
</ul>
<section class="wl-join" aria-labelledby="join-title">
<h2 id="join-title">${esc(t.waitlistFormTitle)}</h2>
<form class="wl-form" method="post" action="/waitlist/join">
<input type="hidden" name="lang" value="${lang}">
<label class="wl-field" for="wl-email">${esc(t.waitlistEmail)}</label>
<input id="wl-email" type="email" name="email" required maxlength="254" autocomplete="email" inputmode="email" spellcheck="false" dir="ltr">
<fieldset class="wl-pick">
<legend>${esc(t.waitlistPick)}</legend>
${boxes}
</fieldset>
<div class="wl-hp" aria-hidden="true"><label>${esc(t.waitlistHoneypot)} <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<button class="button-big" type="submit">${esc(t.waitlistButton)}</button>
</form>
<p class="meta">${esc(t.waitlistPromise)}</p>
<p class="meta">${esc(t.waitlistKept)}</p>
<p class="meta">${esc(t.waitlistLeave)}</p>
</section>`;
  return layout(lang, { title: titled(t, t.waitlistTitle), description: t.waitlistDescription, path: "/waitlist/", body, assets });
}

// The pages the Worker sends a reader to (worker/src/waitlist.js), each kept
// out of search results: after the form, /<lang>/waitlist/joined/ (also for
// an address already on the list, and for the honeypot) or .../retry/; after
// the email's links, .../confirmed/, .../left/, or .../expired/ for a confirm
// link whose row is gone.
export const WAITLIST_DONE = ["joined", "retry", "confirmed", "left", "expired"];
const DONE_KEYS = {
  joined: ["waitlistJoinedTitle", "waitlistJoinedBody"],
  retry: ["waitlistRetryTitle", "waitlistRetryBody"],
  confirmed: ["waitlistConfirmedTitle", "waitlistConfirmedBody"],
  left: ["waitlistLeftTitle", "waitlistLeftBody"],
  expired: ["waitlistExpiredTitle", "waitlistExpiredBody"],
};

export function waitlistDonePage(lang, { page, assets }) {
  const t = COPY[lang];
  const [title, text] = DONE_KEYS[page].map((key) => t[key]);
  const back = ["retry", "expired"].includes(page) ? `<p>${arrowLink(`/${lang}/waitlist/#join-title`, t.waitlistBack)}</p>` : `<p><a href="/${lang}/">${esc(t.home)}</a></p>`;
  const body = `<h1>${esc(title)}</h1>
<p class="lead">${esc(text)}</p>
${page === "joined" ? `<p class="meta">${esc(t.waitlistLeave)}</p>\n` : ""}${back}`;
  return layout(lang, { title: titled(t, title), description: text, path: `/waitlist/${page}/`, body, assets, noindex: true });
}

// /<lang>/waitlist/leave/: what the email's leave link opens. The Worker
// serves this page for GET /waitlist/leave?t=<token> with the row's token in
// place of __WAITLIST_TOKEN__ (worker/src/waitlist.js TOKEN_SLOT); only the
// button's POST deletes anything, so a link scanner that opens the link
// removes no one.
export function waitlistLeavePage(lang, { assets }) {
  const t = COPY[lang];
  const body = `<h1>${esc(t.waitlistLeaveTitle)}</h1>
<p class="lead">${esc(t.waitlistLeaveBody)}</p>
<form class="wl-form" method="post" action="/waitlist/leave?t=__WAITLIST_TOKEN__">
<button class="button-big" type="submit">${esc(t.waitlistLeaveButton)}</button>
</form>
<p><a href="/${lang}/">${esc(t.home)}</a></p>`;
  return layout(lang, { title: titled(t, t.waitlistLeaveTitle), description: t.waitlistLeaveBody, path: "/waitlist/leave/", body, assets, noindex: true });
}

// The day the privacy page's text last changed; change it with the text.
export const PRIVACY_UPDATED = "2026-12-14";

// The day each indexed page's own words last changed (copy.mjs and this
// file), YYYY-MM-DD; change it with them, as PRIVACY_UPDATED. Search engines
// read it as sitemap.xml's <lastmod> (pageUpdated), so it moves when a page
// does and never with the daily rebuild.
export const PAGE_UPDATED = {
  home: "2026-12-16",
  download: "2026-12-16",
  privacy: PRIVACY_UPDATED,
  waitlist: "2026-12-16",
  "update-log": "2026-12-15",
};

const newest = (dates) => dates.filter(Boolean).sort().at(-1);

// When a page last changed, YYYY-MM-DD: its words (PAGE_UPDATED), or what it
// shows from data when that is newer. The home page shows the newest
// versions, their files and SShield's figures; the download page the files
// and the versions; the update log the versions. A version's page is as new
// as its release day (`entry`); a planned version has none, so it takes the
// update log's words' day. Everything here comes from the build's inputs, so
// two builds of the same data give the same days.
export function pageUpdated(kind, { log = [], platforms = [], shield = null, entry = null } = {}) {
  const released = log.filter((e) => !e.draft).map((e) => e.date);
  const files = platforms.map((p) => p.date);
  switch (kind) {
    case "release":
      return entry.date ?? PAGE_UPDATED["update-log"];
    case "home":
      return newest([PAGE_UPDATED.home, ...released, ...files, shield?.issued]);
    case "download":
      return newest([PAGE_UPDATED.download, ...released, ...files]);
    case "update-log":
      return newest([PAGE_UPDATED["update-log"], ...released]);
    default:
      if (!Object.hasOwn(PAGE_UPDATED, kind)) throw new Error(`no PAGE_UPDATED day for ${kind}`);
      return PAGE_UPDATED[kind];
  }
}

// /<lang>/privacy/: the privacy policy (docs/PRIVACY.md), in the reading
// column. What stays on the device, then every connection Sadim makes on its
// own (docs/NETWORK.md) with who receives it, when, what it receives and how
// to turn it off, then what is never sent, crash summaries, websites and
// add-ons, this website, and where to write. The Windows installer's first
// screen links it (packaging/windows/installer/sadim-window.nsh, act
// "privacy"), so its address stays /<lang>/privacy/.
export function privacyPage(lang, { assets }) {
  const t = COPY[lang];
  const connections = t.privacyConnections
    .map(([who, when, what, off]) => `<li>
<h3>${esc(who)}</h3>
<dl>
<dt>${esc(t.privacyWhen)}</dt><dd>${esc(when)}</dd>
<dt>${esc(t.privacyWhat)}</dt><dd>${esc(what)}</dd>
<dt>${esc(t.privacyOff)}</dt><dd>${esc(off)}</dd>
</dl>
</li>`)
    .join("\n");
  const body = `<h1>${esc(t.privacyPageTitle)}</h1>
<p class="lead">${esc(t.privacyPageLead)}</p>
<p class="meta">${esc(fill(t.privacyUpdated, { date: formatDate(lang, PRIVACY_UPDATED) }))}</p>
<section aria-labelledby="local">
<h2 id="local">${esc(t.privacyLocalTitle)}</h2>
<p>${esc(t.privacyLocal)}</p>
</section>
<section aria-labelledby="sends">
<h2 id="sends">${esc(t.privacySendsTitle)}</h2>
<p>${esc(t.privacySendsLead)}</p>
<ul class="connections">
${connections}
</ul>
<p>${arrowLink(`${SOURCE}/blob/main/docs/NETWORK.md`, t.privacyMore)}</p>
</section>
<section aria-labelledby="never">
<h2 id="never">${esc(t.privacyNeverTitle)}</h2>
<p>${esc(t.privacyNot)}</p>
<p>${esc(t.privacyNever)}</p>
</section>
<section aria-labelledby="crash">
<h2 id="crash">${esc(t.privacyCrashTitle)}</h2>
<p>${esc(t.privacyCrash)}</p>
<p>${esc(t.privacyCrashKept)}</p>
</section>
<section aria-labelledby="others">
<h2 id="others">${esc(t.privacyOthersTitle)}</h2>
<p>${esc(t.privacyOthers)}</p>
</section>
<section aria-labelledby="site">
<h2 id="site">${esc(t.privacySiteTitle)}</h2>
<p>${esc(t.privacySite)}</p>
<p>${esc(t.privacyWaitlist)}</p>
<p>${arrowLink(`/${lang}/waitlist/`, t.waitlistTitle)}</p>
</section>
<section aria-labelledby="contact">
<h2 id="contact">${esc(t.privacyContactTitle)}</h2>
<p>${esc(t.privacyContact)}</p>
<ul>
<li><a href="${companyContact(lang)}">${esc(t.privacyContactCompany)}</a></li>
<li><a href="${SOURCE}/blob/main/.github/SECURITY.md">${esc(t.privacySecurity)}</a></li>
<li><a href="${SOURCE}/issues">${esc(t.privacyIssues)}</a></li>
</ul>
</section>`;
  return layout(lang, { title: titled(t, t.privacyPageTitle), description: t.privacyDescription, path: "/privacy/", body, assets });
}

// A page with one block per language, for the addresses that pick a language
// in the browser (routePage). Kept out of search results, but a shared link
// to it still gets a preview in both languages: `description` names each
// language's line and `path` is its address.
function bilingualPage({ title, description, path, block, assets, head = "", attrs = "" }) {
  const both = (pick) => `${pick("ar")} | ${pick("en")}`;
  return `<!doctype html>
<html lang="ar" dir="rtl"${attrs}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="robots" content="noindex">
<title>${esc(both(title))}</title>
<meta name="description" content="${esc(both(description))}">
${shareTags(null, { title: both(title), description: both(description), url: `${SITE}${path}`, assets })}${iconLinks(assets)}<script src="${assets.prefs}"></script>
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
// (worker/src/site.js). It keeps the site's header, so the name, the links
// and Download are where they are on every page, and shows the drawing the
// browser's own error pages use for a broken link, then the way home and
// the way to the files. No language switch: the address has no page in the
// other language either.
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
${iconLinks(assets)}<script src="${assets.prefs}"></script>
<link rel="stylesheet" href="${assets.css}">
</head>
<body>
${header(lang)}
<main id="main" tabindex="-1" class="wrap not-found">
${drawing("error-malformed-url")}
<h1>${esc(t.notFoundTitle)}</h1>
<p class="lead">${esc(t.notFoundBody)}</p>
<div class="cta-row">
<a class="button" href="/${lang}/">${esc(t.home)}</a>
<a class="button button-quiet" href="/${lang}/download/">${icon("download")}<span>${esc(t.navDownload)}</span></a>
</div>
</main>
</body>
</html>
`;
}

// /, /waitlist/, /privacy/, /update-log/ and /update-log/<version>/ (the
// address release.yml gives the updater): route.js sends the reader on in
// their language (?lang=, else the browser's); without script, a link in each
// language.
const SINGLE = {
  waitlist: ["waitlistTitle", "waitlistFormTitle", "waitlistLead"],
  privacy: ["privacyPageTitle", "privacyPageTitle", "privacyPageLead"],
};

export function routePage(kind, { versions = [], version = null, assets }) {
  if (Object.hasOwn(SINGLE, kind)) {
    const [title, link, lead] = SINGLE[kind];
    return bilingualPage({
      assets,
      attrs: ` data-route="${kind}"`,
      head: `<script type="module" src="${assets.route}"></script>\n`,
      title: (lang) => COPY[lang][title],
      description: (lang) => COPY[lang][lead],
      path: `/${kind}/`,
      block: (lang, t) => `<h1>${esc(t[title])}</h1>
<p><a href="/${lang}/${kind}/">${esc(t[link])}</a></p>`,
    });
  }
  const log = kind !== "home";
  const target = kind === "release" ? `update-log/${version}/` : log ? "update-log/" : "";
  const data = kind === "release" ? ` data-releases="${esc(version)}"` : kind === "update-log" ? ` data-releases="${esc(versions.join(" "))}"` : "";
  return bilingualPage({
    assets,
    attrs: ` data-route="${kind}"${data}`,
    head: `<script type="module" src="${assets.route}"></script>\n`,
    title: (lang) => (log ? COPY[lang].logTitle : COPY[lang].name),
    description: (lang) => (log ? COPY[lang].logIntro : COPY[lang].description),
    path: `/${target}`,
    block: (lang, t) => `<h1>${esc(log ? t.logTitle : t.name)}</h1>
<p><a href="/${lang}/${target}">${esc(log ? t.logTitle : t.home)}</a></p>`,
  });
}

// /<lang>/manifest.webmanifest: the name and icons a system shows for the
// site in that language (site/scripts/social.mjs draws the icons).
export function manifest(lang, { assets }) {
  const t = COPY[lang];
  const s = assets.social;
  const data = {
    id: `/${lang}/`,
    name: t.name,
    short_name: t.name,
    description: t.description,
    lang,
    dir: dirOf(lang),
    start_url: `/${lang}/`,
    scope: "/",
    display: "browser",
    theme_color: THEME,
    background_color: "#ffffff",
    icons: [
      { src: s.icon192, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: s.icon512, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: s.maskable, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return `${JSON.stringify(data, null, 2)}\n`;
}

// sitemap.xml from the pages as built: every page under /ar/ and /en/ that
// is indexed and is its own canonical address, each with the day it last
// changed (<lastmod>, pageUpdated) and its other language (hreflang), as
// layout() links them. A page added to build.mjs joins it with no edit here,
// and stops the build if it is indexed and has no day.
// `pages` are [path, html, YYYY-MM-DD or undefined].
export function sitemap(pages) {
  const indexed = new Map();
  const modified = new Map();
  for (const [path, html, updated] of pages) {
    const [, lang, rest] = path.match(/^(ar|en)(\/.*)$/) ?? [];
    if (!lang || /<meta name="robots" content="noindex">/.test(html)) continue;
    if (!html.includes(`<link rel="canonical" href="${SITE}/${lang}${rest}">`)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(updated ?? "")) throw new Error(`${path}: an indexed page needs the day it last changed for sitemap.xml, not ${updated}`);
    indexed.set(rest, [...(indexed.get(rest) ?? []), lang]);
    modified.set(`${lang}${rest}`, updated);
  }
  const alternates = (rest) =>
    [...["ar", "en"].map((l) => [l, l]), ["x-default", "en"]]
      .map(([hreflang, l]) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${SITE}/${l}${esc(rest)}"/>`)
      .join("\n");
  const urls = [...indexed]
    .filter(([, langs]) => langs.length === 2)
    .sort(([a], [b]) => a.length - b.length || a.localeCompare(b))
    .flatMap(([rest]) => ["ar", "en"].map((lang) => `  <url>\n    <loc>${SITE}/${lang}${esc(rest)}</loc>\n    <lastmod>${modified.get(`${lang}${rest}`)}</lastmod>\n${alternates(rest)}\n  </url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
`;
}
