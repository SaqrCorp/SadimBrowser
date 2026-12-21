// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The website's pages as HTML strings. Everything is readable without
// script: download.js only picks the reader's system for the download
// button, shows a download's next step and copies a link or a command at a
// press, walkthrough.js pages through a release's steps and names the
// version the reader updated from, prefs.js keeps the theme and closes the
// menus and marks the parts that move as they come into view, and motion.js
// plays the home page's scenes, whose markup is their last frame. Motion is
// one system (site.css, Motion): a part marked data-reveal arrives once, a
// picture marked data-story plays its task once and rests.
//
// What changes with each release is data, never text in this file: the
// download buttons and versions (downloads.mjs), the update log
// (releases.mjs updateLog, from site/releases/ and the published GitHub
// releases) and which systems have files (downloads.mjs PLATFORMS).
//
// The pictures of the browser are screenshots of a built Sadim
// (site/assets/shots/README.md), one per language and scheme at two widths.
import { readFileSync } from "node:fs";
import { COPY } from "./copy.mjs";
import { PLATFORMS } from "./downloads.mjs";
import { dirOf, esc, fill, formatDate, formatNumber, otherLang, showVersion } from "./html.mjs";
import { art, icon, scene } from "./icons.mjs";
import { HOME_A } from "./home-a.mjs";
import { allStamps } from "./shots.mjs";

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
  ["helpEmail", () => `mailto:${HOSTS.contact}`],
];

// Saqr Tech's own pages on the company site, as product sites of other
// software companies link theirs: who makes the product (Company), and the
// company's privacy policy and terms beside Sadim's licence (Legal). Each page exists in both languages
// (checked 2026-12-15). [copy key, address for a language].
const companyContact = (lang) => `${COMPANY(lang)}company/contact/`;
export const COMPANY_PAGES = [["companyAbout", (lang) => `${COMPANY(lang)}company/`]];
export const LEGAL = [
  ["legalCompanyPrivacy", (lang) => `${COMPANY(lang)}legal/privacy/`],
  ["legalCompanyTerms", (lang) => `${COMPANY(lang)}legal/terms/`],
];

// /.well-known/security.txt (RFC 9116): where to report a security problem,
// as .github/SECURITY.md says. It expires 180 days after the build; the site
// is built at least once a day (deploy-site.yml).
export function securityTxt(now = new Date()) {
  const expires = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 180));
  return [
    `Contact: mailto:${HOSTS.securityContact}`,
    `Expires: ${expires.toISOString()}`,
    "Preferred-Languages: en, ar",
    `Canonical: ${SITE}/.well-known/security.txt`,
    "",
  ].join("\n");
}

// Each screenshot's widths (site/assets/shots/<name>-<lang>-<scheme>-<w>.webp)
// and its height at the largest one. Each is cut to the one thing its words
// describe (owner, 2026-12-17), at the width the page draws it and twice that;
// `homephone` is the phone crop.
export const SHOTS = {
  // No `home` entry: the hero recording replaced the whole-window still, and the eight files went with it
  // (main, 2026-12-21). The two the repository's own README shows live in docs/images, outside the site.
  homephone: { widths: [440, 880], height: 427 },
  shield: { widths: [407, 814], height: 904 },
  // No `tabs` entry: the row is out until its picture can be retaken without a repository's name in it (main, 2026-12-20)
  tor: { widths: [712, 1424], height: 866 },
  count: { widths: [460, 920], height: 820 },
  wasl: { widths: [460, 920], height: 1010 },
  nour: { widths: [619, 1238], height: 468 },
  actions: { widths: [619, 1238], height: 1051 },
  split: { widths: [900, 1800], height: 1520 },
  reader: { widths: [704, 1408], height: 606 },
  vpn: { widths: [712, 1424], height: 1213 },
  savers: { widths: [712, 1424], height: 941 },
  arc: { widths: [359, 718], height: 713 },
  updates: { widths: [520, 1040], height: 958 },
};

// The hero swaps to its phone crop at this width and under.
const PHONE = 600;

function shotSet(name, lang, scheme, assets) {
  const spec = SHOTS[name];
  const url = (width) => {
    const file = `${name}-${lang}-${scheme}-${width}.webp`;
    const href = assets.shots[file];
    if (!href) throw new Error(`site/assets/shots/${file} is missing`);
    return href;
  };
  const big = spec.widths.at(-1);
  return { src: url(big), srcset: spec.widths.map((w) => `${url(w)} ${w}w`).join(", "), width: big, height: spec.height };
}

// One screenshot in the page's light and dark schemes: site.css shows the one
// that matches the page (the system's setting, or the header's theme button),
// and a hidden lazy image is never fetched. Every one but the hero's when it
// nears the screen. `lang` names the language the browser in the picture
// speaks. `phone` names the crop a phone gets in place of `name` (the hero's).
function shot(name, lang, alt, assets, { sizes, eager = false, phone = null }) {
  if (eager) return heroShot(name, lang, alt, assets, sizes, phone);
  return ["light", "dark"]
    .map((scheme) => {
      const s = shotSet(name, lang, scheme, assets);
      const img = `<img class="shot shot-${scheme}" src="${s.src}" srcset="${s.srcset}" sizes="${sizes}" width="${s.width}" height="${s.height}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
      if (!phone) return img;
      const p = shotSet(phone, lang, scheme, assets);
      return `<picture class="shot-${scheme}">
<source media="(max-width: ${PHONE}px)" srcset="${p.srcset}" sizes="calc(100vw - 32px)" width="${p.width}" height="${p.height}">
${img}
</picture>`;
    })
    .join("\n");
}

// The hero is one <picture>, not the two screenshots above: it comes first in
// the page, so a browser fetched both of them and site.css hid one, ~220 KB for
// a picture nobody saw (2026-12-19 review). The dark sources follow the
// system's setting; prefs.js switches them off, or past it, when the reader
// picked a theme, and data-media is the media without the scheme, so a dark
// page on a light system still gets the dark screenshot.
function heroShot(name, lang, alt, assets, sizes, phone) {
  const light = shotSet(name, lang, "light", assets);
  const dark = shotSet(name, lang, "dark", assets);
  const sources = [];
  if (phone) {
    const phoneLight = shotSet(phone, lang, "light", assets);
    const phoneDark = shotSet(phone, lang, "dark", assets);
    sources.push(
      `<source data-dark data-media="(max-width: ${PHONE}px)" media="(max-width: ${PHONE}px) and (prefers-color-scheme: dark)" srcset="${phoneDark.srcset}" sizes="calc(100vw - 32px)" width="${phoneDark.width}" height="${phoneDark.height}">`,
      `<source media="(max-width: ${PHONE}px)" srcset="${phoneLight.srcset}" sizes="calc(100vw - 32px)" width="${phoneLight.width}" height="${phoneLight.height}">`,
    );
  }
  sources.push(`<source data-dark data-media="all" media="(prefers-color-scheme: dark)" srcset="${dark.srcset}" sizes="${sizes}">`);
  return `<picture data-hero>
${sources.join("\n")}
<img class="shot" src="${light.src}" srcset="${light.srcset}" sizes="${sizes}" width="${light.width}" height="${light.height}" alt="${esc(alt)}" decoding="async">
</picture>`;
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
// launch/hosts.json, then the names it is also searched by, its GitHub
// organisation and domain as one word and as two (as the company site's own
// node names them), the company site's root, its 512 px icon as the logo
// (the company site's own node names the same file), and in sameAs only the
// GitHub organisation that owns SOURCE. Never a social account: Saqr Tech has
// none (owner, 2026-12-15). Every other node names it as its publisher by
// that @id with its name and address (owner, 2026-12-18).
const COMPANY_ORIGIN = `https://${HOSTS.family.company}`;
export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${COMPANY_ORIGIN}/#organization`,
  name: OPERATOR.en,
  alternateName: [OPERATOR.ar, "SaqrCorp", "Saqr Corp"],
  url: `${COMPANY_ORIGIN}/`,
  logo: { "@type": "ImageObject", url: `${COMPANY_ORIGIN}/brand/icon-512.png`, width: 512, height: 512 },
};
const ORGANIZATION_REF = { "@id": ORGANIZATION["@id"], name: ORGANIZATION.name, url: ORGANIZATION.url };

// Sadim's names, as people search for it in both languages (owner,
// 2026-12-18): the name in each language (COPY name) and the others, which
// structured data and /llms.txt give as alternateName. Sadim's page on the
// company site, in each language, is its sameAs: the company site's own
// SoftwareApplication node names this site the same way.
export const SADIM_NAMES = [COPY.en.name, COPY.en.searchName, "Sadim web browser", COPY.ar.name, "متصفح سديم"];
export const COMPANY_PRODUCT = (lang) => `${COMPANY(lang)}products/sadim/`;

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
    // The English pages declare no other locale (owner, 2026-12-21, 00:03).
    ...(lang === "en" ? [] : [["og:locale:alternate", alternate]]),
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
// `nodes` are a page's own (a release's Article). Every node targets a
// language, never a country: no areaServed, address or region (owner,
// 2026-12-18).
function structuredData(lang, { crumbs, software, assets, nodes = [] }) {
  const t = COPY[lang];
  const home = `${SITE}/${lang}/`;
  // The English pages name Sadim in Latin letters only and declare one
  // language (owner, 2026-12-21, 00:03); the Arabic pages are untouched.
  const names = (exclude) => SADIM_NAMES.filter((n) => n !== exclude && (lang !== "en" || /^[\x20-\x7E]+$/.test(n)));
  // The WebSite keeps one name in both languages, so search engines read one
  // site name for the host; the browser takes the page's language's.
  const graph = [
    {
      "@type": "WebSite",
      "@id": `${home}#website`,
      url: home,
      name: COPY.en.name,
      alternateName: names(COPY.en.name),
      description: t.description,
      inLanguage: lang,
      publisher: ORGANIZATION_REF,
    },
    ORGANIZATION,
  ];
  if (software) {
    graph.push({
      "@type": "SoftwareApplication",
      "@id": `${home}#browser`,
      name: t.name,
      alternateName: names(t.name),
      description: t.description,
      url: home,
      sameAs: (lang === "en" ? ["en"] : ["en", "ar"]).map(COMPANY_PRODUCT),
      image: `${SITE}${assets.social.card[lang]}`,
      applicationCategory: "BrowserApplication",
      operatingSystem: systems(software),
      inLanguage: lang === "en" ? lang : ["ar", "en"],
      publisher: ORGANIZATION_REF,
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

// An inner page's title: its heading, then ": Sadim Browser" (the words
// people search, COPY searchName), unless the heading already names Sadim
// ("Download Sadim", not "Download Sadim: Sadim Browser").
const titleEnd = (t) => `: ${t.searchName}`;
const titled = (t, heading) => (heading.includes(t.name) ? heading : `${heading}${titleEnd(t)}`);

const navLinks = (lang, t) => [
  [`/${lang}/features/`, t.navFeatures],
  [`/${lang}/privacy/`, t.navPrivacy],
  [`/${lang}/update-log/`, t.navUpdateLog],
];

// The language menu, in the header's end and the footer (owner, 2026-12-16):
// a globe and this page's language by its own name, which opens a small menu
// of both languages, as large sites' language pickers do. A <details>, so it
// opens without script; prefs.js only closes it on a click outside or
// Escape. The other language's entry is a plain link to this page in it.
// `href` is this page in the other language; the missing page has none.
function langMenu(lang, href, cls) {
  // The English pages carry no language menu and no way to the Arabic site
  // (owner, 2026-12-21, 00:03): "the browser is the subject; a visitor reading
  // the English page should never learn that an Arabic version exists." The
  // Arabic pages keep theirs, untouched.
  if (lang === "en") return "";
  const t = COPY[lang];
  const other = otherLang(lang);
  const items = ["ar", "en"]
    .map((l) =>
      l === lang
        ? `<li><span class="menu-item" aria-current="true" lang="${l}">${icon("check")}<span>${esc(COPY[l].langName)}</span></span></li>`
        : `<li><a class="menu-item" href="${href}" lang="${other}" hreflang="${other}" data-lang-switch><span class="i"></span><span>${esc(COPY[l].langName)}</span></a></li>`,
    )
    .join("\n");
  return `<details class="menu lang-menu ${cls}" data-menu>
<summary class="tool" aria-label="${esc(t.footLanguage)}: ${esc(t.langName)}">${icon("globe")}<span class="lang-name">${esc(t.langName)}</span></summary>
<ul class="menu-list">
${items}
</ul>
</details>`;
}

// The header on every page: the name, the site's links, then the language,
// the theme and Download. Under 960 px the header is the name, Download and
// the menu button (owner, 2026-12-17): the links, the other language and the
// theme move into the menu's list. `switchTo` is this page in the other
// language; the missing page has none, since it has no address of its own.
function header(lang, { switchTo = null } = {}) {
  const t = COPY[lang];
  const links = navLinks(lang, t);
  const other = otherLang(lang);
  const menuLang = switchTo && lang !== "en"
    ? `<a class="menu-extra" href="${switchTo}" lang="${other}" hreflang="${other}" data-lang-switch>${icon("globe")}<span>${esc(COPY[other].langName)}</span></a>\n`
    : "";
  return `<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="bar">
<div class="wrap-wide bar-inner">
<a class="brand" href="/${lang}/"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</a>
<nav class="bar-nav">
${links.map(([href, text]) => `<a href="${href}">${esc(text)}</a>`).join("\n")}
</nav>
<div class="bar-tools">
${switchTo ? `${langMenu(lang, switchTo, "bar-lang")}\n` : ""}<button class="tool theme-toggle" type="button" data-theme-toggle aria-pressed="false" aria-label="${esc(t.themeDark)}" title="${esc(t.themeDark)}" hidden>${icon("moon", "i-moon")}${icon("sun", "i-sun")}</button>
<a class="nav-cta" href="/${lang}/waitlist/"><span>${esc(t.heroJoin)}</span></a>
<details class="menu nav-menu" data-menu>
<summary class="tool" aria-label="${esc(t.menu)}">${icon("menu", "i-open")}${icon("close", "i-close")}</summary>
<nav class="nav-menu-list">
${[...links, [`/${lang}/waitlist/`, t.heroJoin]].map(([href, text]) => `<a href="${href}">${esc(text)}</a>`).join("\n")}
${menuLang}<button class="menu-extra menu-theme" type="button" data-theme-toggle aria-pressed="false" hidden>${icon("moon")}<span>${esc(t.themeDark)}</span>${icon("check", "i-on")}</button>
</nav>
</details>
</div>
</div>
</header>`;
}

// The header and footer on every page. A `wide` page (home, download) lays
// out its own sections; the others sit in one reading column. The footer is
// short (owner, 2026-12-16: under 0.6 of a phone screen): the name with
// "Sadim by Saqr Tech" (Firefox's "Powered by Mozilla", Orion's "Made by
// Kagi"), three short columns (Sadim, Help, and Saqr Tech with its other
// products), then one line with the copyright, Saqr Tech's privacy policy
// and terms, the licence and the language menu, and the notice Mozilla's
// trademark policy asks for. Everything follows the reader's light or dark
// setting, or the header's theme button once they press it (prefs.js); the
// button is hidden without script.
// `crumbs` are the steps after the home page to this one, [name, path] each
// (default: this page, named by its title before ": Sadim Browser"); `software` is
// the builds on a page that offers the browser and `nodes` the page's own
// schema.org nodes (structuredData).
function layout(lang, { title, description, path, canonical = path, body, assets, scripts = [], wide = false, noindex = false, crumbs, software = null, nodes = [], bodyClass = "" }) {
  const t = COPY[lang];
  const other = otherLang(lang);
  const alt = (l, p = path) => `/${l}${p}`;
  const url = `${SITE}${alt(lang, canonical)}`;
  const steps = canonical === "/" ? [] : (crumbs ?? [[title.endsWith(titleEnd(t)) ? title.slice(0, -titleEnd(t).length) : title, canonical]]);
  const link = ([href, text, cls]) => `<li><a href="${href}"${cls ? ` class="${cls}"` : ""}>${esc(text)}</a></li>`;
  // The copyright line names the operator from launch/hosts.json, in the
  // page's digits. Once Saqr Tech is registered, its registered legal name,
  // registered address and registration number go on this line (as Proton AG
  // and Brave Software, Inc. show theirs), and operator.en and operator.ar in
  // launch/hosts.json become the registered name.
  const copyright = `© ${formatNumber(lang, YEAR, { useGrouping: false })} ${OPERATOR[lang]}`;
  const column = (id, head, links) => `<nav class="foot-col" aria-labelledby="foot-${id}">
<h2 class="foot-head" id="foot-${id}">${esc(head)}</h2>
<ul class="foot-links">
${links.map(link).join("\n")}
</ul>
</nav>`;
  return `<!doctype html>
<html lang="${lang}" dir="${dirOf(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">\n' : ""}<link rel="canonical" href="${url}">
${lang === "ar" ? `<link rel="alternate" hreflang="ar" href="${SITE}${alt("ar", canonical)}">\n` : ""}<link rel="alternate" hreflang="en" href="${SITE}${alt("en", canonical)}">
<link rel="alternate" hreflang="x-default" href="${SITE}${alt("en", canonical)}">
${shareTags(lang, { title, description, url, assets })}${iconLinks(assets)}<link rel="manifest" href="/${lang}/manifest.webmanifest">
${wide ? assets.headingFonts[lang].map((href) => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>\n`).join("") : ""}<script src="${assets.prefs}"></script>
<link rel="stylesheet" href="${assets.css}">
${scripts.map((src) => `<script src="${src}" defer></script>\n`).join("")}${noindex ? "" : structuredData(lang, { crumbs: steps, software, assets, nodes })}</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
${header(lang, { switchTo: alt(other) })}
<main id="main" tabindex="-1"${wide ? ' class="wide"' : ""}>
${wide ? body : `<div class="wrap">\n${body}\n</div>`}
</main>
<footer class="foot">
<div class="wrap-wide">
<div class="foot-grid">
<div class="foot-brand">
<p class="brand"><span class="mark" aria-hidden="true"></span>${esc(t.name)}</p>
</div>
${column("sadim", t.footSadim, [
  // The site's one door is the waitlist (owner, 2026-12-20): the footer's
  // first link used to be Download, and nothing on the site leads to a
  // download that does not exist yet.
  [`/${lang}/waitlist/`, t.footWaitlist],
  [`/${lang}/update-log/`, t.navUpdateLog],
  [`/${lang}/privacy/`, t.privacyPageTitle],
  // The page for readers arriving from a browser that is closing (owner,
  // 2026-12-21: ن7). It is here so it is one link from every page, the home
  // page included, rather than a page nothing points at.
  [`/${lang}/arc/`, ARC[lang].heading, "arc-link"],
])}
${column("help", t.footHelp, HELP.map(([key, href]) => [href(lang), t[key]]))}
${column("company", t.footCompany, [...COMPANY_PAGES, ...FAMILY].map(([key, href]) => [href(lang), t[key]]))}
</div>
<div class="foot-text">
<div class="foot-line">
<p>${esc(copyright)}</p>
<ul class="foot-legal">
${LEGAL.map(([key, href]) => link([href(lang), t[key]])).join("\n")}
</ul>
${langMenu(lang, alt(other), "foot-lang")}
</div>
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

// The files a page offers, the installer in the page's language first. An
// English page names no Arabic (owner, 2026-12-18; copy.mjs, Regional), so
// it leaves the Arabic installer out: both installers put the same browser,
// with both languages, on the computer (docs/INSTALL.md), and the releases
// on GitHub still list every file (releasesLink).
function offered(lang, files) {
  const first = lang === "ar" ? "installerAr" : "installerEn";
  return files.filter((f) => lang === "ar" || f.label !== "installerAr").sort((a, b) => (b.label === first) - (a.label === first));
}

// The download page's own anchor for the Linux commands, from any page.
const linuxInstall = (lang) => `/${lang}/download/#linux-install`;

// What to do once a download finishes, beside the link that started it:
// download.js shows it when the link is pressed, inside a status region, so a
// screen reader reads it too. On the download page it names the file; the
// home page's hero shows no version (owner, 2026-12-17), so there it names
// the kind of file. A Windows file is checked before it is opened or
// extracted: on the download page the step shows the file's own command
// under it, outside the status region so no checksum is read aloud; the
// hero shows no checksum either, so it links to that command. The Linux
// install commands check the package first (linuxCommands). A file with no
// published checksum says so first, and then the zip's step leaves out how
// to get past Windows' warning. [the step with a check, the step without
// one, the kind of file].
const NEXT = {
  installerEn: ["nextInstallerCheck", "nextInstaller", "nextFileInstaller"],
  installerAr: ["nextInstallerCheck", "nextInstaller", "nextFileInstaller"],
  portable: ["nextPortableCheck", "nextPortable", "nextFilePortable"],
  linuxPackage: ["nextLinux", "nextLinux", "nextFilePackage"],
};

function nextStep(lang, file, { named = false } = {}) {
  const t = COPY[lang];
  const [checked, unchecked, kind] = NEXT[file.label];
  const name = named ? `<bdi dir="ltr">${esc(file.name)}</bdi>` : esc(t[kind]);
  const commands = `<a href="${linuxInstall(lang)}">${esc(t.nextCommands)}</a>`;
  const status = (words) => `<div class="next-step" role="status"><p hidden>${words}</p></div>`;
  if (!file.sha256) return status(`${esc(t.noChecksum)} ${fill(esc(t[unchecked]), { file: name, commands })}`);
  const check = named ? esc(t.nextCheckBelow) : `<a href="/${lang}/download/#check-${file.label}">${esc(t.nextCheckLink)}</a>`;
  const step = status(fill(esc(t[checked]), { file: name, commands, check }));
  if (!named || file.label === "linuxPackage") return step;
  const cmd = checkCommand("windows", file);
  return `${step}
<div class="next-check" hidden><code dir="ltr">${shell(cmd)}</code>
${copyButton("quiet copy", cmd, t.copyCommand, t.copied, t.copyFailed)}</div>`;
}

// A button that copies `text` and says so on its label, which is a polite
// live region; download.js shows it only where the browser has
// navigator.clipboard.writeText.
function copyButton(cls, text, label, copied, failed) {
  return `<button class="${cls}" type="button" data-copy="${esc(text)}" data-copied="${esc(copied)}" data-copy-failed="${esc(failed)}" hidden>${icon("copy")}<span aria-live="polite">${esc(label)}</span></button>`;
}

function fileList(lang, files) {
  const t = COPY[lang];
  const items = offered(lang, files)
    .map((f) => {
      const sum = f.sha256 ? `\n<details><summary>${esc(t.checksum)}</summary><code dir="ltr">${esc(f.sha256)}</code></details>` : "";
      return `<li>
<a href="${esc(f.url)}">${icon("download")}<span>${esc(t[f.label])}</span></a> <span class="meta">${esc(fill(t.size, { size: megabytes(lang, f.size) }))}</span>${sum}
${nextStep(lang, f, { named: true })}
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

// A system's build with the file its button points at: the installer in the
// page's language, else the first file the build lists. A build that offers
// this page no file, such as one with only the Arabic installer on an
// English page, is not released there: it has no button, and its card and
// its closing row say so.
function offeredBuild(lang, platforms, key) {
  const build = platforms.find((p) => p.key === key);
  const file = build && offered(lang, build.files)[0];
  return file ? { ...build, file } : null;
}

// The systems with a download button, Windows first.
function buttons(lang, platforms) {
  return ["windows", "linux"].flatMap((key) => offeredBuild(lang, platforms, key) ?? []);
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

// The download button for the reader's system. The button names the system;
// the versions, dates and what each system needs are on the download page,
// beside the files (owner, 2026-12-16 and 2026-12-17: no spec sheet on the
// home page). Without script it is the first system with files (Windows);
// download.js shows the reader's own when it has files, and on a computer
// without files says so under the button. Each system's button is in the
// page either way, with its next step under it.
function downloadButtons(lang, list) {
  const t = COPY[lang];
  return `<div class="cta-os" data-os-pick>
${list
  .map(
    (build, i) => `<div class="cta-one" data-os="${build.key}"${i ? " hidden" : ""}>
${bigButton(t, build)}
${nextStep(lang, build.file)}
</div>`,
  )
  .join("\n")}
<p class="meta no-files" data-no-files hidden>${esc(t.noFiles)}</p>
</div>`;
}

// On a phone (download.js finds Android or iOS) the download buttons give way
// to this: what Sadim runs on, then a way to get the download page onto the
// reader's computer. "Send me the link" opens the phone's share sheet where
// it has one, else a new email with the link in it; "Copy link" copies it.
// Nothing is sent or stored by the site.
function phoneSend(lang) {
  const t = COPY[lang];
  const link = `${SITE}/${lang}/download/`;
  const mail = `mailto:?subject=${encodeURIComponent(t.phoneMailSubject)}&body=${encodeURIComponent(link)}`;
  return `<div class="phone-send" data-phone hidden>
<p class="phone-title">${esc(t.phoneTitle)}</p>
<p class="meta">${esc(t.phoneBody)}</p>
<div class="cta-row">
<a class="button button-big" href="${esc(mail)}" data-share="${link}" data-share-title="${esc(t.name)}" data-share-failed="${esc(t.phoneShareFailed)}">${icon("mail")}<span>${esc(t.phoneSend)}</span></a>
${copyButton("quiet button-big", link, t.phoneCopy, t.phoneCopied, t.phoneCopyFailed)}
</div>
</div>`;
}

// The newest planned version's page, if one is written, else the update log.
function plannedHref(lang, log) {
  const draft = log.find((r) => r.draft);
  return draft ? `/${lang}/update-log/${draft.version}/` : `/${lang}/update-log/`;
}

// One of the website's drawings that points a direction: right to left has
// its own file (docs/design/ILLUSTRATIONS.md section 10).
const facing = (lang, name, cls, options) => art(dirOf(lang) === "rtl" ? `${name}-rtl` : name, cls, options);

// A drawing that plays its own story when it comes into view (site.css,
// Motion); the stage's drawings play as part of the stage's.
const STORY = { story: true };

// What the site panel's screenshot on the stage counts as blocked on its
// page (its alt says the same), drawn beside it as the marks it stopped.
const SHIELD_COUNT = 3;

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

// The Windows installer is unsigned, and Windows warns once before it runs.
// The reader meets that on the next click, so the hero says it first, beside
// the button it belongs to, and links to the steps that follow the warning.
const HERO_UNSIGNED = {
  en: "The Windows installer isn't signed yet, so Windows warns once before it runs.",
  ar: "مثبّت ويندوز غير موقّع بعد، فينبّه ويندوز مرة قبل تشغيله.",
};
const HERO_UNSIGNED_LINK = { en: "What to do", ar: "ما العمل" };

// One action in the hero, and the page's only download (owner, 2026-12-17):
// the download for the reader's system, or on a phone the way to send the
// link to a computer. It keeps the id the browser's own link names
// (settings/prefs.js, /?lang=…#download). The source code is in the footer.
function heroAction(lang, platforms, log) {
  const t = COPY[lang];
  const list = buttons(lang, platforms);
  if (!list.length) {
    return `<div class="cta" id="download" data-reveal="3">
${pending(lang, log)}
<p>${arrowLink(`/${lang}/download/`, t.allFiles)}</p>
</div>`;
  }
  return `<div class="cta" id="download" data-reveal="3">
<div class="cta-row" data-computer>
${downloadButtons(lang, list)}
</div>
${phoneSend(lang)}
<p data-computer>${arrowLink(`/${lang}/download/`, t.allFiles)}</p>
${list.some((b) => b.key === "windows") ? `<p class="cta-note" data-computer>${esc(HERO_UNSIGNED[lang])} ${arrowLink(`/${lang}/why-windows-warns/`, HERO_UNSIGNED_LINK[lang])}</p>` : ""}
</div>`;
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

// One feature on the features page: its words at the start, its picture at
// the end on Sadim's violet tint; the same on every row, so the page reads as
// one surface (owner, 2026-12-17). Each picture is cut to the one thing its
// words describe and drawn at its own size, never stretched. The words and
// then the picture arrive as the row comes into view (site.css, Motion).
function featureRow(lang, f, assets, { heading = "h3" } = {}) {
  const t = COPY[lang];
  const w = SHOTS[f.shot].widths[0];
  const sizes = `(min-width: ${w + 64}px) ${w}px, calc(100vw - 64px)`;
  const still = shot(f.shot, lang, f.alt, assets, { sizes });
  // The figure stands as a statement, with no link into the repository: the
  // site links nothing there until the release (owner, 2026-12-20).
  const proof = f.proof ? `<p class="proof">${esc(f.proof)}</p>\n` : "";
  return `<section class="feature" id="${f.id}" aria-labelledby="${f.id}-title">
<div class="feature-text" data-reveal="1">
<${heading} id="${f.id}-title">${esc(f.title)}</${heading}>
<p class="lead">${esc(f.body)}</p>
${proof}</div>
<figure class="frame frame-${f.shot}" data-reveal="2">
${still}
</figure>
</section>`;
}

// A capture stands on the page only when the manifest says which build and commit it came from: an unstamped
// file is a picture nobody can check, and the page keeps its drawing until the capture is retaken (2026-12-21).
const STAMPED = new Set(allStamps().filter((s) => s.commit).map((s) => s.name));

// The scene each of the home page's features plays (site/scenes,
// docs/design/MOTION-GRAPHICS.md).
const SCENE = { blocked: "sshield", tabs: "tabs", tor: "tor" };

// One of the home page's three features: its heading and words beside its
// scene, the browser doing what the words say, drawn in the page. As the
// scene comes into view it tells the task once, within five seconds, and
// rests on its last frame, which is its markup (motion.js; site.css,
// Motion).
function featureShow(lang, f) {
  return `<section class="show" id="${f.id}" aria-labelledby="${f.id}-title">
<div class="show-text" data-reveal="1">
<h3 id="${f.id}-title">${esc(f.title)}</h3>
<p class="lead">${esc(f.body)}</p>
</div>
<figure class="scene scene-${SCENE[f.id]}" data-reveal="2" data-story>
${scene(SCENE[f.id], dirOf(lang))}
</figure>
</section>`;
}

// The home page's three features, the blocker first, as three rows whose
// captures stand at the end, the start and the end (one under another on a
// phone), then the way to every feature. Each heading is what the reader does
// or gets. The research behind the page decided what to say and in what
// order (owner, 2026-12-16) and, from the reference sites (owner,
// 2026-12-18; docs/research/2026-12-18-browser-sites.md), that each feature
// is shown large. The pictures are captures, not drawings: the drawn scenes
// came off on 2026-12-20 with the diagram (owner).
function featuresSection(lang, assets) {
  const t = COPY[lang];
  return `<section id="features" class="features" aria-labelledby="features-title">
<div class="wrap-wide">
<h2 id="features-title" class="features-title" data-reveal="1">${esc(t.featuresTitle)}</h2>
${t.features.map((f) => featureShow(lang, f)).join("\n")}
<p class="features-more" data-reveal="1">${arrowLink(`/${lang}/features/`, t.everythingLink)}</p>
</div>
</section>`;
}

// The page's last words: the closing line, then one large row per system
// that leads to its files on the download page. The hero has the page's one
// download button; these are links, not a second one. Versions stay on the
// download page, so a row only says when a system has no file for this page
// yet, as its card does.
function closingSection(lang, platforms) {
  const t = COPY[lang];
  const row = (p, i) => {
    const meta = offeredBuild(lang, platforms, p.key) ? "" : `<span class="meta">${esc(t.notReleased)}</span>`;
    return `<li data-reveal="${Math.min(i + 3, 5)}"><a class="os-row" href="/${lang}/download/#${p.key}"><span class="os-name">${esc(t[`${p.key}Name`])}</span>${meta}${icon("chevron", "flip")}</a></li>`;
  };
  return `<section class="closing" aria-labelledby="closing-title">
<div class="wrap-wide">
<h2 id="closing-title" data-reveal="1">${esc(t.closingTitle)}</h2>
${art("download", "art-download", STORY)}
<p class="lead" data-reveal="2">${esc(t.closingBody)}</p>
<ul class="os-rows">
${PLATFORMS.filter((p) => p.target).map(row).join("\n")}
</ul>
</div>
</section>`;
}

// The newest version, as on the update log: its heading links its page, then
// the day it came out (or that it is planned), its summary or else up to
// three of its lines, and the way to every version. A planned version is
// shown only while nothing is published. The summary comes first because a
// walkthrough's step titles name SShield, and the home page's words name no
// other product.
function whatsNewSection(lang, log) {
  const t = COPY[lang];
  const entry = log.find((e) => !e.draft) ?? log[0];
  // Nothing here until a release ships: while only betas exist, a row on the
  // home page presents a beta as the build people can have, and the page
  // would be claiming a version nobody can download (owner, 2026-12-20).
  if (!entry || entry.channel === "beta") return "";
  return `<section class="whats-new" aria-labelledby="whats-new-title">
<div class="wrap-wide">
<h2 id="whats-new-title" data-reveal="1">${esc(t.whatsNewTitle)}</h2>
${facing(lang, "changes", "art-changes", STORY)}
<ol class="log" data-reveal="2">
${logRow(lang, entry)}
</ol>
<p data-reveal="3">${arrowLink(`/${lang}/update-log/`, t.allVersions)}</p>
</div>
</section>`;
}

// One version in an index row, as on the update log: its version and
// channel, the day it came out, and one line, the whole row a link to its
// page.
function logRow(lang, entry) {
  const t = COPY[lang];
  const meta = releaseMeta(lang, entry);
  const line = entry.summary ? entry.summary[lang] : entryItems(lang, entry)[0];
  return `<li>
<a class="log-row" href="/${lang}/update-log/${entry.version}/">
<span class="log-version">${esc(fill(t.whatsNew, { version: showVersion(entry.version) }))}</span>
<span class="log-meta">${channelTag(lang, entry)}${meta ? `<span>${esc(meta)}</span>` : ""}</span>
<span class="log-line">${esc(line)}</span>
</a>
</li>`;
}

// The home page (owner, 2026-12-16 and 2026-12-17): one surface, the page's
// own colour from the header to the footer. One fixed headline, the outcome
// for the person, with one word in the accent colour; one line on what Sadim
// is; the download. Then the stage: Sadim's own new tab, large, on a deep
// violet sheet the width of the screen, flush with the features under it. On
// load the headline's parts and then the window arrive once. As the site
// panel comes into view it shows SShield at work once: it opens, what it
// stopped arrives one by one and is struck out, then the count; then it
// rests (site.css, Motion). A phone gets the new tab's corner, cut so its
// words stay readable, and the same story in a row above it.
// Then the three features, each a row with its scene, the browser doing the
// task, which plays once as it comes into view; every feature; what's new.
// One download, in the hero. No other Saqr Tech product and no claim without
// its picture. The website's own drawings frame the stage and mark each
// section (site/drawings, docs/design/ILLUSTRATIONS.md section 10). No panel
// behind any part but the stage.
// The hero's one action is the waitlist (owner, 2026-12-20): the download
// becomes a signup until the release opens. It posts to the Worker's
// /waitlist/join (worker/src/waitlist.js) with the launch feature hidden, so
// the confirm, leave and prune machinery is the one already running, and it
// works with no script. The `website` field is the same honeypot.
// The first section below the fold: the claim each language can carry, with
// the audit's numbers beside it (owner, 2026-12-20). Arabic carries the
// language; English carries the blocking, because an English page names no
// Arabic at all (site/lib/copy.mjs, regional rule 2026-12-18).
function proofSection(lang) {
  const t = COPY[lang];
  return `<section class="proof" aria-labelledby="proof-title">
<div class="wrap-wide">
<h2 id="proof-title" data-reveal="1">${esc(t.proofTitle)}</h2>
<p class="lead" data-reveal="2">${esc(t.proofLead)}</p>
<dl class="proof-facts">
${t.proofFacts.map(([term, text]) => `<div><dt>${esc(term)}</dt><dd>${esc(text)}</dd></div>`).join("\n")}
</dl>
</div>
</section>`;
}

function heroSignup(lang) {
  const t = COPY[lang];
  return `<div class="cta" id="join" data-reveal="3">
<div class="cta-row"><a class="button button-big" href="/${lang}/waitlist/"><span>${esc(t.heroJoin)}</span></a></div>
<p class="cta-note">${esc(t.heroPromise)}</p>
</div>`;
}

// One word of the sentence carries the mark's violet (owner via main,
// 2026-12-20). It is named in the copy so moving it is a one-line change.
function accented(sentence, word) {
  const at = sentence.indexOf(word);
  if (at < 0) throw new Error(`the sentence has no "${word}" to colour`);
  return `${esc(sentence.slice(0, at))}<span class="a-accent">${esc(word)}</span>${esc(sentence.slice(at + word.length))}`;
}

// The first screen carries the browser itself: a stranger judging a browser has to see one, and the recording
// that follows starts below the fold on a laptop, where only its tab strip shows (owner via main, 2026-12-21). This
// is a capture of the whole window from a named build, stamped in site/assets/shots/manifest.json like every other
// picture the page shows, and its caption says so.
// A caption that names the build, with the Latin token isolated so an Arabic sentence does not reorder it
// (owner via main, 2026-12-21: the number and the token ran into the Arabic around them).
function withBuild(template, build) {
  const [before, after] = String(template).split("{build}");
  if (after === undefined) throw new Error("a caption that names the build must have {build} in it");
  return `${esc(before)}<bdi dir="ltr">${esc(build)}</bdi>${esc(after)}`;
}

// The recording's build, read from the record the recorder wrote beside the clip, so the page cannot name a build
// the clip does not have. record.py writes it from the binary's own application.ini.
const CLIPS = Object.fromEntries(
  ["ar", "en"].map((lang) => {
    const info = JSON.parse(readFileSync(new URL(`../assets/media/hero-${lang}.json`, import.meta.url), "utf8"));
    if (!info.build || !info.commit) throw new Error(`site/assets/media/hero-${lang}.json names no build`);
    return [lang, info];
  }),
);

function heroFirst(lang, a, assets) {
  const url = (width) => {
    const href = assets.shots[`home-${lang}-light-${width}.webp`];
    if (!href) throw new Error(`site/assets/shots/home-${lang}-light-${width}.webp is missing`);
    return href;
  };
  return `<figure class="a-first" data-reveal="2">
<picture>
<source srcset="${url(1229)} 1229w, ${url(2458)} 2458w" sizes="(min-width: 1024px) 46vw, calc(100vw - 40px)">
<img class="a-first-img" src="${url(1229)}" width="1229" height="691" alt="${esc(a.firstAlt)}" decoding="async">
</picture>
</figure>`;
}

export function homePage(lang, { platforms, log = [], assets }) {
  const t = COPY[lang];
  const a = HOME_A[lang];
  // Until a system has a release build, the page is the beta's.
  const release = isRelease(buttons(lang, platforms)[0]);
  // The page as the owner set it on 2026-12-21, after reading the last one and
  // saying it was still static and still generic, and naming the bar: zen and
  // dia. One sentence saying what the browser does, set as the loudest thing on
  // the page; one line under it; one action; the window itself at real scale,
  // running off both edges with no frame around it; then one section that reads
  // a real capture close up, and the Arabic claim on the Arabic page only. No
  // feature grid, no cards, no drawings: the drawings are on /features/, where
  // each one is the figure of the feature it describes.
  const body = `<div class="a-stage">
<section class="a-hero" aria-labelledby="hero-title">
<div class="wrap-wide a-hero-grid">
<div class="a-hero-text">
<h1 id="hero-title" data-reveal="1">${accented(a.sentence, a.accent)}</h1>
<div class="a-acts a-hero-acts" data-reveal="3">
<a class="button button-big" href="/${lang}/waitlist/"><span>${esc(a.close.button)}</span></a>
</div>
<p class="a-os" data-reveal="3">${esc(t.heroPlatforms)}</p>
<p class="a-promise a-hero-promise" data-reveal="3">${esc(a.close.promise)}</p>
</div>
${heroFirst(lang, a, assets)}
</div>
</section>

</div>
<section class="a-shield" aria-labelledby="shield-title">
<div class="wrap-wide a-shield-grid">
<div class="a-shield-text">
<h2 id="shield-title" data-reveal="1">${esc(a.shield.title)}</h2>
${a.shield.body.map((para) => `<p data-reveal="2">${esc(para)}</p>`).join("\n")}
</div>
<figure class="a-fig a-fig-shield" data-reveal="2">
${shot("shield", lang, a.shield.alt, assets, { sizes: "(min-width: 960px) 34rem, calc(100vw - 40px)" })}
<figcaption class="a-figcap">${esc(a.shield.caption)}</figcaption>
</figure>
</div>
</section>
<section class="a-savers a-shield" aria-labelledby="savers-title">
<div class="wrap-wide a-shield-grid">
<div class="a-shield-text">
<h2 id="savers-title" data-reveal="1">${esc(a.savers.title)}</h2>
<p data-reveal="2">${esc(a.savers.body)}</p>
<p class="a-measured" data-reveal="2">${esc(a.savers.measure)}</p>
<p class="a-src" data-reveal="2">${esc(a.savers.method)}</p>
</div>
<figure class="a-fig a-fig-savers" data-reveal="2">
${shot("savers", lang, a.savers.caption, assets, { sizes: "(min-width: 960px) 34rem, calc(100vw - 40px)" })}
<figcaption class="a-figcap">${esc(a.savers.caption)}</figcaption>
</figure>
</div>
</section>
<section class="a-moves" aria-labelledby="moves-title">
<div class="wrap-wide">
<h2 id="moves-title" data-reveal="1">${esc(a.moves.title)}</h2>
<div class="a-moves-band">
${a.moves.items
  .map(
    (m, i) => `<figure class="a-move a-move-${i + 1}" data-reveal="2" data-story>
${scene(["sshield", "tabs", "tor"][i], dirOf(lang))}
<figcaption><span class="a-move-num">${esc(m.num)}</span><span class="a-move-name">${esc(m.name)}</span><span class="a-move-line">${esc(m.line)}</span></figcaption>
</figure>`,
  )
  .join("\n")}
</div>
</div>
</section>
<section class="a-close">
<div class="wrap-wide">
${a.close.title ? `<h2>${esc(a.close.title)}</h2>` : ""}
<p>${esc(a.close.body)}</p>
${a.arabic ? `<p class="a-arabic-body" data-reveal="2">${esc(a.arabic.body)}</p>
<p class="a-src">${esc(a.arabic.source)}</p>` : ""}
<div class="a-acts"><a class="button button-big" href="/${lang}/waitlist/"><span>${esc(a.close.button)}</span></a></div>
<p class="a-promise">${esc(a.close.promise)}</p>
</div>
</section>`;
  const title = release ? t.titleRelease : t.title;
  return layout(lang, { title, description: t.description, path: "/", body, assets, scripts: [assets.motion], wide: true, software: platforms, bodyClass: "home-a" });
}

// One version in an index row, as on the update log: its version and
// channel, the day it came out, and one line, the whole row a link to its
// page.
// /<lang>/features/: every feature, each with its picture from the browser,
// in the home page's rows, after a list of their headings that links each
// row. A figure measured on Sadim stands beside the feature it measures,
// with the way to how it was measured (`proof`).
export function featuresPage(lang, { assets }) {
  const t = COPY[lang];
  const body = `<div class="wrap-wide page-head">
<h1 data-reveal="1">${esc(t.everythingTitle)}</h1>
<p class="lead" data-reveal="2">${esc(t.everythingLead)}</p>
<nav class="jump" aria-label="${esc(t.jumpLabel)}" data-reveal="3">
<ul>
${t.everything.map((f) => `<li><a href="#${f.id}">${esc(f.title)}</a></li>`).join("\n")}
</ul>
</nav>
</div>
<div class="wrap-wide everything">
${t.everything.map((f) => featureRow(lang, f, assets, { heading: "h2" })).join("\n")}
</div>`;
  return layout(lang, { title: titled(t, t.everythingTitle), description: t.everythingDescription, path: "/features/", body, assets, wide: true });
}

// A command as the page shows it, with each option (-p, -C, -eq) kept whole
// where the command wraps, so none splits after its hyphen (site.css .opt).
// The copy buttons copy the command itself.
function shell(command) {
  return esc(command).replace(/(^| )(-[A-Za-z]+)(?= |$)/g, '$1<span class="opt">$2</span>');
}

// The command that checks one file against its SHA-256 in the file's
// folder: it prints OK (a terminal) or True (PowerShell) when they match, so
// nothing is compared by eye, and it names the file, so it checks no other.
function checkCommand(key, file) {
  return key === "linux" ? `echo "${file.sha256}  ${file.name}" | sha256sum -c` : `(Get-FileHash .\\${file.name}).Hash -eq "${file.sha256}"`;
}

// Linux has no installer: the package and the commands that install it,
// with the real file name once there is one (docs/INSTALL.md), and then a
// button that copies them all. With the package's checksum they check it
// first, and each ends in && so it runs only if the one before it worked: a
// package that is missing, damaged or another release's stops them before
// anything is extracted or linked.
function linuxCommands(lang, build) {
  const t = COPY[lang];
  const file = build?.files.find((f) => f.label === "linuxPackage");
  const name = file?.name ?? "sadim-<version>.en-US.linux-x86_64.tar.xz";
  // One block per command: a long one wraps with its continuation indented,
  // so each still reads as one line and copies as one (site.css .cmd).
  const lines = [
    ...(file?.sha256 ? [checkCommand("linux", file)] : []),
    "mkdir -p ~/.local/opt ~/.local/bin ~/.local/share/applications ~/.local/share/icons",
    `tar -xJf ${name} -C ~/.local/opt`,
    "ln -sf ~/.local/opt/sadim/sadim ~/.local/bin/sadim",
    "cp ~/.local/opt/sadim/sadim.desktop ~/.local/share/applications/",
    // hicolor only: icons/ also holds the updater's own picture.
    "cp -r ~/.local/opt/sadim/icons/hicolor ~/.local/share/icons/",
  ].map((line, i, all) => (i < all.length - 1 ? `${line} &&` : line));
  const pre = `<pre dir="ltr"><code>${lines.map((line) => `<span class="cmd">${shell(line)}\n</span>`).join("")}</code></pre>`;
  return file ? `${pre}\n${copyButton("quiet copy", lines.join("\n"), t.copyCommands, t.copied, t.copyFailed)}` : pre;
}

// /<lang>/download/: one column per system Sadim builds, with its files and
// how to install them, then how to check a file and where every release is.
// download.js marks the reader's system, which site.css sets on Sadim's
// violet tint, and says which it is. The columns arrive after the heading.
export function downloadPage(lang, { platforms, log = [], assets }) {
  const t = COPY[lang];
  // No drawing above the heading (owner, 2026-12-20): a window dropping into a
  // box with the mark was a lot of line for one idea, and nothing in it said
  // download except the arrow. A download page does not need a picture of
  // downloading.
  const body = `<div class="wrap-wide page-head">
<h1 data-reveal="1">${esc(t.dlSoonTitle)}</h1>
<p class="lead" data-reveal="2">${esc(t.dlSoonLead)}</p>
</div>
<div class="wrap-wide dl-soon" id="join">
<form class="wl-form" method="post" action="/waitlist/join">
<input type="hidden" name="lang" value="${lang}">
<input type="hidden" name="feature" value="launch">
<label class="wl-field" for="dl-email">${esc(t.waitlistEmail)}</label>
<input id="dl-email" type="email" name="email" required maxlength="254" autocomplete="email" inputmode="email" spellcheck="false" dir="ltr" placeholder="${esc(t.heroEmailHint)}">
<div class="wl-hp" aria-hidden="true"><label>${esc(t.waitlistHoneypot)} <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<button class="button-big" type="submit">${esc(t.heroJoin)}</button>
</form>
<p class="meta">${esc(t.heroPromise)}</p>
<p class="meta">${esc(t.waitlistKept)}</p>
<p class="meta">${esc(t.waitlistLeave)}</p>
</div>`;
  return layout(lang, { title: titled(t, t.dlSoonPageTitle), description: t.dlSoonDescription, path: "/download/", body, assets, wide: true, software: platforms });
}

export function whyWindowsPage(lang, { assets }) {
  const t = COPY[lang];
  const steps = t.windowsWarnSteps
    .map(
      (s, i) => `<li class="step" id="step-${i + 1}">
<h2>${esc(s.title)}</h2>
<p>${esc(s.body)}</p>
</li>`,
    )
    .join("\n");
  const body = `<div class="page-head">
<h1 data-reveal="1">${esc(t.windowsWarnTitle)}</h1>
<p class="lead" data-reveal="2">${esc(t.windowsWarnLead)}</p>
</div>
${art("windows-warn", "art-warn")}
<p>${esc(t.windowsWarnBody)}</p>
<ol class="steps">
${steps}
</ol>
<section class="note" aria-labelledby="warn-signing">
<h2 id="warn-signing">${esc(t.windowsWarnSigningTitle)}</h2>
<p>${esc(t.windowsWarnSigning)}</p>
</section>
<div class="cta-row">
<a class="button" href="/${lang}/download/">${icon("download")}<span>${esc(t.windowsWarnDownload)}</span></a>
<a class="button button-quiet" href="/${lang}/download/#check">${esc(t.windowsWarnCheck)}</a>
</div>`;
  return layout(lang, {
    title: titled(t, t.windowsWarnTitle),
    description: t.windowsWarnDescription,
    path: "/why-windows-warns/",
    body,
    assets,
  });
}

function updatedFrom(lang) {
  return `<p class="from" data-updated-from data-template="${esc(COPY[lang].updatedFrom)}" hidden></p>`;
}

function itemList(lang, entry) {
  return `<ul class="items">\n${entryItems(lang, entry).map((item) => `<li>${esc(item)}</li>`).join("\n")}\n</ul>`;
}

// The update log as an index: one row per version (logRow). Published
// versions only; a planned one is listed only while nothing is published.
export function logPage(lang, { log, assets }) {
  const t = COPY[lang];
  const published = log.filter((e) => !e.draft);
  const items = (published.length ? published : log).map((entry) => logRow(lang, entry)).join("\n");
  const empty = published.length ? "" : `<div class="log-empty">\n${art("not-yet", "art-empty", STORY)}\n<p>${esc(t.logEmpty)}</p>\n</div>\n`;
  const body = `<div class="wrap-wide page-head">
<h1 data-reveal="1">${esc(t.logTitle)}</h1>
<p class="lead" data-reveal="2">${esc(t.logIntro)}</p>
${updatedFrom(lang)}
</div>
<div class="wrap-wide log-page">
${empty}<ol class="log">
${items}
</ol>
</div>`;
  return layout(lang, { title: titled(t, t.logTitle), description: t.logDescription, path: "/update-log/", body, assets, scripts: [assets.js], wide: true });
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
  const notes = !entry.steps || entry.items
    ? `<section class="note" aria-labelledby="note-for-you">\n<h2 id="note-for-you">${esc(t.noteForYou)}</h2>\n${itemList(lang, entry)}\n</section>\n`
    : "";
  const known = entry.known ? `<section class="note" aria-labelledby="note-known">\n<h2 id="note-known">${esc(t.noteKnown)}</h2>\n<p>${esc(entry.known[lang])}</p>\n</section>\n` : "";
  const security = entry.draft
    ? ""
    : `<section aria-labelledby="security">
<h2 id="security">${esc(t.securityTitle)}</h2>
<p>${esc(fill(t.securityBody, { esr: entry.esr }))}${entry.advisory ? ` <a href="${esc(entry.advisory)}">${esc(t.advisory)}</a>` : ""}</p>
</section>\n`;
  const github = entry.url ? `<p>${arrowLink(esc(entry.url), t.releaseFiles)}</p>\n` : "";
  const body = `<h1>${esc(heading)}</h1>
${notice}${updatedFrom(lang)}
${entry.summary ? `<p class="lead">${esc(entry.summary[lang])}</p>\n` : ""}${notes}${known}${steps}${security}${github}<div class="news-foot">\n<p class="news-meta">${channelTag(lang, entry)}<span class="log-version">${esc(showVersion(entry.version))}</span>${meta ? `<span>${esc(meta)}</span>` : ""}</p>\n</div>
<p><a href="/${lang}/update-log/">${esc(t.allVersions)}</a></p>`;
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
// /<lang>/arc/ (owner, 2026-12-21: ن7): the page a person searching for Arc's
// closing should land on. Arc closes on 22 December 2026, the date and the
// instruction to save Spaces and tabs as a list of links come from Arc's own
// sunset notice, and the import is Sadim's own (arcimport/, patches 0140 to
// 0146). The same words are served on /<lang>/waitlist/ when a campaign link
// carries source=arc-users; that variant is built by worker/src/waitlist.js
// from this page's section, so the words live here and only here.
export const ARC = {
  en: {
    title: "Coming from Arc? Sadim brings your spaces and tabs across",
    description: "Arc stops working on 22 December 2026. Sadim's import brings your spaces, pinned tabs, bookmarks, passwords and history, and it arrives with the first release.",
    heading: "Coming from Arc?",
    line: "We are sorry and sad to hear that Arc is closing. The import from Arc is built: spaces, pinned tabs, bookmarks, passwords and history.",
    save: "Arc's own notice says it stops working on macOS and Windows on 22 December 2026, and that you can save your Spaces and tabs as a list of links before then. Do that now: the import cannot bring back what Arc deletes.",
    state: "The import arrives with the first release. We have not run it against a real Arc export yet, and we will before then.",
    faq: [
      ["What happens to Arc on 22 December 2026?", "Arc for macOS and Windows stops working, you can no longer sign in to your Arc account, and Arc's services are turned off. Arc's own notice says you will not be able to open Arc to get to your Spaces, tabs or other browsing data."],
      ["Can I still get my data out of Arc?", "Yes, until 22 December 2026. Arc's own notice says you can save your Spaces and tabs as a list of links before then, and that Arc deletes account data within 30 days of deactivation."],
      ["What does Sadim bring across from Arc?", "Spaces, pinned tabs, bookmarks, saved passwords and history. The import is built and arrives with the first release."],
      ["Can I import from Arc today?", "No. Sadim's first release is not out yet, and the import has not been run against a real Arc export. It arrives with the first release, and it will be tested against a real export before then."],
    ],
    cta: "Join the waitlist",
    promise: "Two emails: one to confirm, one when 1.0 opens.",
  },
  ar: {
    title: "قادم من Arc؟ سديم ينقل مساحاتك وتبويباتك",
    description: "Arc يتوقف في ٢٢ ديسمبر ٢٠٢٦. والاستيراد من Arc في سديم ينقل المساحات والتبويبات المثبتة والمفضلة وكلمات المرور والسجل، ويصل مع الإصدار الأول.",
    heading: "قادم من Arc؟",
    line: "نأسف ونحزن لسماع خبر إغلاق متصفح Arc. والاستيراد من Arc مبني في سديم: المساحات، والتبويبات المثبتة، والمفضلة، وكلمات المرور، والسجل.",
    save: "تقول نشرة Arc نفسها إنه يتوقف على macOS وويندوز في ٢٢ ديسمبر ٢٠٢٦، وإنه يمكنك حفظ مساحاتك وتبويباتك في قائمة روابط قبل ذلك. افعلها الآن: الاستيراد لا يعيد ما حذفه Arc.",
    state: "يصل الاستيراد مع الإصدار الأول. لم نجرّبه بعد على تصدير حقيقي من Arc، وسنجرّبه قبل ذلك.",
    faq: [
      ["ماذا يحدث لـ Arc في ٢٢ ديسمبر ٢٠٢٦؟", "يتوقف Arc على macOS وويندوز، ولا يمكنك تسجيل الدخول إلى حسابك، وتُوقف خدمات Arc. وتقول نشرة Arc نفسها إنك لن تستطيع فتح Arc للوصول إلى مساحاتك وتبويباتك وبيانات التصفح."],
      ["هل يمكنني إخراج بياناتي من Arc؟", "نعم، حتى ٢٢ ديسمبر ٢٠٢٦. تقول نشرة Arc إنه يمكنك حفظ مساحاتك وتبويباتك في قائمة روابط قبل ذلك، وإن Arc يحذف بيانات الحساب خلال ٣٠ يوما من إيقافه."],
      ["ما الذي ينقله سديم من Arc؟", "المساحات، والتبويبات المثبتة، والمفضلة، وكلمات المرور المحفوظة، والسجل. الاستيراد مبني ويصل مع الإصدار الأول."],
      ["هل أستطيع الاستيراد من Arc اليوم؟", "لا. الإصدار الأول من سديم لم يصدر بعد، والاستيراد لم يجرَّب على تصدير حقيقي من Arc. يصل مع الإصدار الأول، وسنجرّبه على تصدير حقيقي قبل ذلك."],
    ],
    cta: "انضم إلى قائمة الانتظار",
    promise: "رسالتان: واحدة للتأكيد، وواحدة عند فتح ١٫٠.",
  },
};

export function arcPage(lang, { assets }) {
  const a = ARC[lang];
  const body = `<section class="a-arc">
<div class="wrap-wide">
<h1>${esc(a.heading)}</h1>
<p>${esc(a.line)}</p>
<p>${esc(a.save)}</p>
<p class="a-arc-state">${esc(a.state)}</p>
</div>
</section>
<div class="wrap-wide dl-soon">
<p><a class="button button-big" href="/${lang}/waitlist/"><span>${esc(a.cta)}</span></a></p>
<p class="meta">${esc(a.promise)}</p>
</div>`;
  // Structured data the page can stand behind: the questions it answers, with
  // the answers it gives, and the product the page is about. No rating, no
  // review count, no date we have not verified (owner via main, 2026-12-21).
  const nodes = [
    {
      "@type": "FAQPage",
      "@id": `${SITE}/${lang}/arc/#faq`,
      mainEntity: a.faq.map(([q, answer]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];
  return layout(lang, { title: a.title, description: a.description, path: "/arc/", crumbs: [[a.heading, "/arc/"]], body, assets, wide: true, nodes });
}

export function waitlistPage(lang, { assets }) {
  const t = COPY[lang];
  const features = t.waitlistFeatures
    .map(([id, name, title, body, note]) => `<li id="${id}">${icon(name)}<div>
<h2>${esc(title)}</h2>
<p>${esc(body)}</p>
${note ? `<p class="meta">${esc(note)}</p>\n` : ""}</div></li>`)
    .join("\n");

  const body = `<div class="wrap-wide page-head">
<h1 data-reveal="1">${esc(t.waitlistTitle)}</h1>
<p class="lead" data-reveal="2">${esc(t.waitlistLead)}</p>
</div>
<div class="wrap-wide dl-soon" id="join">
<form class="wl-form" method="post" action="/waitlist/join">
<input type="hidden" name="lang" value="${lang}">
<input type="hidden" name="feature" value="launch">
<label class="wl-field" for="wl-email">${esc(t.waitlistEmail)}</label>
<input id="wl-email" type="email" name="email" required maxlength="254" autocomplete="email" inputmode="email" spellcheck="false" dir="ltr" placeholder="${esc(t.heroEmailHint)}">
<div class="wl-hp" aria-hidden="true"><label>${esc(t.waitlistHoneypot)} <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<button class="button-big" type="submit">${esc(t.heroJoin)}</button>
</form>
<p class="meta">${esc(t.heroPromise)}</p>
<p class="meta">${esc(t.waitlistKept)}</p>
<p class="meta">${esc(t.waitlistLeave)}</p>
</div>
<section class="wrap-wide wl-paid" aria-labelledby="paid-title">
<h2 id="paid-title">${esc(t.waitlistPaidTitle)}</h2>
<p class="lead">${esc(t.waitlistPaidLead)}</p>
<ul class="wl-features">
${features}
</ul>
<p class="wl-next"><a class="button-big" href="#join">${esc(t.waitlistPaidButton)}</a></p>
<p class="meta">${esc(t.waitlistPromise)}</p>
</section>`;
  return layout(lang, { title: titled(t, t.waitlistTitle), description: t.waitlistDescription, path: "/waitlist/", body, assets, wide: true });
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

// /<lang>/waitlist/confirm/: what the email's confirm link opens. As with the
// leave link, the GET only shows the page: the button posts the token, so a
// mail provider's link scanner that opens the link confirms no one (audit
// SAD-9).
export function waitlistConfirmPage(lang, { assets }) {
  const t = COPY[lang];
  const body = `<h1>${esc(t.waitlistConfirmTitle)}</h1>
<p class="lead">${esc(t.waitlistConfirmBody)}</p>
<form class="wl-form" method="post" action="/waitlist/confirm?t=__WAITLIST_TOKEN__">
<button class="button-big" type="submit">${esc(t.waitlistConfirmButton)}</button>
</form>
<p><a href="/${lang}/">${esc(t.home)}</a></p>`;
  return layout(lang, { title: titled(t, t.waitlistConfirmTitle), description: t.waitlistConfirmBody, path: "/waitlist/confirm/", body, assets, noindex: true });
}

// The day the privacy page's text last changed; change it with the text.
export const PRIVACY_UPDATED = "2026-12-16";

// The day each indexed page's own words last changed (copy.mjs and this
// file), YYYY-MM-DD; change it with them, as PRIVACY_UPDATED. Search engines
// read it as sitemap.xml's <lastmod> (pageUpdated), so it moves when a page
// does and never with the daily rebuild.
export const PAGE_UPDATED = {
  home: "2026-12-19",
  features: "2026-12-17",
  download: "2026-12-19",
  privacy: PRIVACY_UPDATED,
  waitlist: "2026-12-18",
  "update-log": "2026-12-18",
  "why-windows-warns": "2026-12-19",
  arc: "2026-12-21",
};

const newest = (dates) => dates.filter(Boolean).sort().at(-1);

// When a page last changed, YYYY-MM-DD: its words (PAGE_UPDATED), or what it
// shows from data when that is newer. The home page shows the newest
// versions, their files and SShield's figures; the download page the files
// and the versions; the update log the versions. A version's page is as new
// as its release day (`entry`); a planned version has none, so it takes the
// update log's words' day. Everything here comes from the build's inputs, so
// two builds of the same data give the same days.
export function pageUpdated(kind, { log = [], platforms = [], entry = null } = {}) {
  const released = log.filter((e) => !e.draft).map((e) => e.date);
  const files = platforms.map((p) => p.date);
  switch (kind) {
    case "release":
      return entry.date ?? PAGE_UPDATED["update-log"];
    case "home":
      return newest([PAGE_UPDATED.home, ...released, ...files]);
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
// and Download are where they are on every page, and shows the site's
// drawing of a page that is not there and the broken link, then the way home and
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
<div class="ill-card">
${art("lost", "art-lost", STORY)}
</div>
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

// /, /features/, /waitlist/, /privacy/, /update-log/ and /update-log/<version>/ (the
// address release.yml gives the updater): route.js sends the reader on in
// their language (?lang=, else the browser's); without script, a link in each
// language.
const SINGLE = {
  features: ["everythingTitle", "everythingTitle", "everythingLead"],
  waitlist: ["waitlistTitle", "waitlistFormTitle", "waitlistLead"],
  privacy: ["privacyPageTitle", "privacyPageTitle", "privacyPageLead"],
  "why-windows-warns": ["windowsWarnTitle", "windowsWarnTitle", "windowsWarnDescription"],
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

const UNESC = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const unesc = (text) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => UNESC[e]).replace(/[\u2066-\u2069]/g, "");

// The pages /llms.txt lists in each language.
export const LLMS_PAGES = ["/", "/features/", "/download/", "/privacy/", "/update-log/", "/why-windows-warns/"];

// /llms.txt (https://llmstxt.org): what Sadim is, its names, who makes it
// and where, for AI assistants and answer engines, in Markdown. The two
// descriptions are the home pages' own, and each page's line is its title
// and description as built, so it says what the pages say and nothing more.
// `pages` are [path, html] as build.mjs writes them.
export function llmsTxt(pages) {
  const built = new Map(pages.map(([path, html]) => [path, html]));
  const line = (lang, rest) => {
    const html = built.get(`${lang}${rest}`);
    if (!html) throw new Error(`/llms.txt lists ${lang}${rest}, which was not built`);
    const title = unesc(html.match(/<title>([^<]*)<\/title>/)[1]);
    const description = unesc(html.match(/<meta name="description" content="([^"]*)">/)[1]);
    return `- [${title}](${SITE}/${lang}${rest}): ${description}`;
  };
  const section = (lang) => `## ${COPY[lang].langName}\n\n${LLMS_PAGES.map((rest) => line(lang, rest)).join("\n")}`;
  return `# ${COPY.en.name}

> ${COPY.en.description}

${COPY.ar.description}

- Names: ${SADIM_NAMES.join(", ")}
- Made by: [${OPERATOR.en} (${OPERATOR.ar})](${ORGANIZATION.url}), also searched as ${ORGANIZATION.alternateName.filter((n) => n !== OPERATOR.ar).join(" and ")}
- Sadim on ${OPERATOR.en}'s site: ${COMPANY_PRODUCT("en")} and ${COMPANY_PRODUCT("ar")}
- Website: ${SITE}/en/ and ${SITE}/ar/
- ${COPY.en.footer}
- ${COPY.ar.footer}

${section("en")}

${section("ar")}
`;
}

