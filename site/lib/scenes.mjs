// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Sadim's interface, drawn in HTML and CSS for the home page: no screenshot to
// keep current, nothing loaded from elsewhere, every word from COPY or DEMO.
// Each picture is one role="img" with a label that says what it shows; what
// is inside is presentation. Sizes are in em and site.css sets the em from the
// picture's width, so a picture scales as one piece.
//
// What each draws, and where it comes from (values in docs/design/REDESIGN.md
// and the files named):
// - the window: tabs on the frame, the chosen tab and the toolbar on the deck,
//   the page inset 8 px at 12 px, toolbar buttons and the address field as
//   pills, the Sadim mark as the menu button (theme/.../sadim/browser.css,
//   tabs/tabs.css);
// - the SShield button at the address field's inline end, its count and the
//   site panel under it: pull request #39 (urlbar.css). With that branch's
//   mark in the repository (components/sadimshield/content/sshield-icon.svg)
//   the button shows it on an ink disc; until then, the shield-check icon;
// - the new tab's four blocks and search box: #40 (homepage/lib/home.css);
// - Retype in the field's menu: #42; tab groups as folders: #38; the
//   "Built into Sadim" tiles: #41; the one-window installer: #43;
// - the Wasl panel (extensions/wasl/extension/panel), drawn in Sadim's tones:
//   its gold send button and avatar are ink here, since the site shows no
//   Saqr Tech gold;
// - the Tor window's violet line and badge (components/tor/content/
//   tor-window.css) and the VPN panel (vpn/).
//
// Scroll scenes: the parts that change carry data-in="k" (shown from step k)
// or data-out="k" (gone from step k). The markup is the last step, so a
// reader without script, without scroll-driven animations or with reduced
// motion sees the finished picture (site.css, assets/motion.js).
import { COPY, DEMO } from "./copy.mjs";
import { dirOf, esc } from "./html.mjs";
import { icon } from "./icons.mjs";

// Text inside a picture, in a given language.
const say = (lang, text, cls = "") => `<span${cls ? ` class="${cls}"` : ""} lang="${lang}" dir="${dirOf(lang)}">${esc(text)}</span>`;
const ltr = (text, cls = "") => `<bdi${cls ? ` class="${cls}"` : ""} dir="ltr">${esc(text)}</bdi>`;

function picture(cls, label, inner) {
  return `<div class="pic ${cls}" role="img" aria-label="${esc(label)}">
<div class="pic-scale">
${inner}
</div>
</div>`;
}

// The browser's own digits: SShield's count follows the interface language,
// Arabic-Indic in an Arabic window (#39, sadim-shield-button).
const digits = (lang, n) => new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-GB").format(n);

const winAttrs = (lang, cls = "", extra = "") => `class="win${cls ? ` ${cls}` : ""}" lang="${lang}" dir="${dirOf(lang)}"${extra}`;

function favicon(kind) {
  if (kind === "sadim") return `<span class="fav fav-sadim"></span>`;
  if (kind === "nour") return `<span class="fav fav-nour"></span>`;
  return icon(kind, "fav");
}

function tab(title, { on = false, fav = "globe" } = {}) {
  return `<span class="tab${on ? " is-on" : ""}">${favicon(fav)}<span class="tab-title">${esc(title)}</span>${on ? icon("close", "tab-x") : ""}</span>`;
}

function strip(tabs) {
  return `<div class="w-strip">
${tabs}
${icon("plus", "w-new")}
<span class="w-caption">${icon("minus")}${icon("square")}${icon("close")}</span>
</div>`;
}

const pageTabs = (lang, n = 3) => DEMO[lang].tabs.slice(0, n).map((title, i) => tab(title, { on: i === 0, fav: i === 0 ? "globe" : i === 1 ? "nour" : "globe" })).join("\n");

function address(lang) {
  const d = DEMO[lang];
  return `<bdi class="url-text" dir="ltr"><span class="url-host">${esc(d.host)}</span><span class="url-path">${esc(d.path)}</span></bdi>`;
}

// SShield's button: a 22 px disc around a 16 px mark, then the count.
function shieldDisc(mark) {
  return `<span class="ss-disc">${mark ? `<span class="ss-mark"></span>` : icon("shieldCheck")}</span>`;
}

function shieldButton(lang, { mark, inAt = null, openAt = null }) {
  const n = DEMO.counts.ads + DEMO.counts.trackers;
  const press = openAt ? `<span class="ss-press" data-in="${openAt}"></span>` : "";
  return `<span class="ss-btn"${inAt ? ` data-in="${inAt}"` : ""}>${press}${shieldDisc(mark)}<span class="ss-count">${digits(lang, n)}</span></span>`;
}

// The toolbar: back, forward, reload, the address field, the menu button.
// `field` is the field's content; `before` sits ahead of the field.
function toolbar({ field, before = "" }) {
  return `<div class="w-bar">
${icon("back", "flip")}${icon("forward", "flip w-extra")}${icon("reload")}
${before}<span class="url">${field}</span>
${icon("download", "w-extra")}<span class="w-menu"></span>
</div>`;
}

const pageField = (lang, extra = "") => `<span class="url-site">${icon("lock")}</span>${address(lang)}${extra}`;
const emptyField = (lang) => `${icon("search", "url-glass")}<span class="url-ph">${esc(DEMO[lang].searchPlaceholder)}</span>`;

// An article in the page, with two ads over it that SShield blocks.
function article(lang, { ads = null, paragraphs = 3 } = {}) {
  const d = DEMO[lang];
  const ad = (cls) => `<span class="ad ${cls}"><span class="ad-label">${esc(d.ad)}</span><span class="ad-art"></span><span class="ad-art ad-art-2"></span></span>`;
  const adLayer = ads ? `\n<span class="ads" data-out="${ads}">${ad("ad-box")}${ad("ad-banner")}</span>` : "";
  return `<div class="page article">
<p class="art-title">${esc(d.articleTitle)}</p>
<p class="art-byline">${esc(d.byline)}</p>
<div class="art-body">
${d.paragraphs.slice(0, paragraphs).map((p) => `<p>${esc(p)}</p>`).join("\n")}
</div>${adLayer}
</div>`;
}

// The hero: a window on the new tab (#40). Its blocks rise in turn once.
export function heroPicture(lang) {
  const d = DEMO[lang];
  const bars = Array.from({ length: 7 }, (_, i) => `<span class="wk b${i + 1}"></span>`).join("");
  const kinds = d.kinds.map(([name, n]) => `<li><span>${esc(name)}</span><span class="nt-n">${esc(n)}</span></li>`).join("");
  return picture(
    "pic-hero",
    COPY[lang].heroLabel,
    `<div ${winAttrs(lang)}>
${strip([tab(d.newTab, { on: true, fav: "sadim" }), tab(d.tabs[1], { fav: "nour" }), tab(d.tabs[2])].join("\n"))}
${toolbar({ field: emptyField(lang) })}
<div class="w-body">
<div class="page nt">
<div class="nt-top">
<div class="nt-block nt-shield">
<p class="nt-head">${icon("shieldCheck", "nt-icon")}<span class="nt-title">${esc(d.shieldOn)}</span></p>
<p class="nt-meta">${esc(d.shieldLevel)}</p>
</div>
<div class="nt-block nt-greet">
<p class="nt-greeting">${esc(d.greeting)}</p>
<p class="nt-meta">${esc(d.date)}</p>
</div>
<div class="nt-block nt-today">
<p class="nt-title">${esc(d.todayTitle)}</p>
<p class="nt-stopped"><span class="nt-big">${esc(d.stopped)}</span><span class="nt-meta">${esc(d.stoppedToday)}</span></p>
<ul class="nt-kinds">${kinds}</ul>
<p class="nt-week"><span class="nt-meta">${esc(d.week)}</span><span class="bars">${bars}</span></p>
<p class="nt-foot"><span>${esc(d.onDevice)}</span><span class="nt-link">${esc(d.report)}</span></p>
</div>
<div class="nt-block nt-day">
<p class="nt-time">${ltr(d.time)}</p>
<p class="nt-weather">${icon("cloudSun", "nt-sky")}<span class="nt-temp">${esc(d.weather)}</span><span>${esc(d.sky)}</span></p>
<p class="nt-meta">${esc(d.highLow)}</p>
</div>
</div>
<div class="nt-search">
<span class="nt-mark"></span>
<p class="nt-box">${icon("search")}<span>${esc(d.searchPlaceholder)}</span></p>
</div>
</div>
</div>
</div>`,
  );
}

// A page with a search field over a short article, for the Arabic scene.
function fieldPage(lang, field) {
  const d = DEMO[lang];
  return `<div class="page site">
<p class="site-field">${icon("search")}<span class="field-text">${field}</span></p>
<p class="art-title">${esc(d.articleTitle)}</p>
<div class="art-body">
${d.paragraphs.slice(0, 2).map((p) => `<p>${esc(p)}</p>`).join("\n")}
</div>
</div>`;
}

// Arabic: the English window, then the same window in Arabic, then Retype
// (#42) turns lvpfh into مرحبا in the field's menu. Both windows are the same
// on both pages, since the two languages are what it shows.
function arabicScene() {
  const ar = DEMO.ar;
  const en = DEMO.en;
  const field = `<span class="ft ft-ph" data-out="3">${esc(ar.searchLabel)}</span><span class="ft" data-out="4"><span data-in="3">${ltr(ar.retypeFrom)}</span></span><span class="ft ft-done" data-in="4">${esc(ar.retypeTo)}</span>`;
  const items = ar.editMenu.map((item) => `<li>${esc(item)}</li>`).join("");
  return `<div class="stack">
<div ${winAttrs("en", "win-en", ' data-out="2"')}>
${strip(pageTabs("en"))}
${toolbar({ field: pageField("en") })}
<div class="w-body">${fieldPage("en", `<span class="ft ft-ph">${esc(en.searchLabel)}</span>`)}</div>
</div>
<div ${winAttrs("ar", "win-ar", ' data-in="2"')}>
${strip(pageTabs("ar"))}
${toolbar({ field: pageField("ar") })}
<div class="w-body">${fieldPage("ar", field)}</div>
<div class="ctx" data-out="4"><div data-in="3"><ul class="menu">${items}<li class="menu-sep"></li><li class="is-hi">${esc(ar.retype)}</li></ul></div></div>
</div>
</div>`;
}

// SShield: an article with ads, then the ads go and the button counts what it
// stopped, then its site panel opens under it (#39).
function shieldScene(lang, { mark }) {
  const d = DEMO[lang];
  const hosts = ["ads.adnet.example", "pixel.metrics.example", "cdn.banners.example"].map((h) => `<li>${ltr(h)}</li>`).join("");
  return `<div ${winAttrs(lang)}>
${strip(pageTabs(lang))}
${toolbar({ field: pageField(lang, shieldButton(lang, { mark, inAt: 2, openAt: 3 })) })}
<div class="w-body">${article(lang, { ads: 2 })}</div>
<div class="ss-panel" data-in="3">
<p class="ssp-head">${shieldDisc(mark)}<span class="ssp-title">${esc(d.shieldSite)}</span><span class="toggle is-on"><span></span></span></p>
<p class="ssp-desc">${esc(d.shieldDesc)}</p>
<ul class="ssp-counts">
<li><span>${esc(d.ads)}</span><span>${digits(lang, DEMO.counts.ads)}</span></li>
<li><span>${esc(d.trackers)}</span><span>${digits(lang, DEMO.counts.trackers)}</span></li>
</ul>
<ul class="ssp-hosts">${hosts}</ul>
<p class="ssp-link">${esc(d.shieldSettings)}</p>
</div>
</div>`;
}

// Tabs: the strip above the address bar, then the same tabs in the sidebar
// with the address bar at its top, then a group as a folder and the spaces.
function tabsScene(lang) {
  const d = DEMO[lang];
  const rows = d.tabs.map((title, i) => `<li class="vtab${i === 0 ? " is-on" : ""}">${favicon(i === 1 ? "nour" : "globe")}<span class="tab-title">${esc(title)}</span></li>`).join("\n");
  const group = d.groupTabs.map((title) => `<li class="vtab vtab-in">${favicon("globe")}<span class="tab-title">${esc(title)}</span></li>`).join("");
  return `<div class="stack">
<div ${winAttrs(lang, "", ' data-out="2"')}>
${strip(pageTabs(lang))}
${toolbar({ field: pageField(lang) })}
<div class="w-body">${article(lang, { paragraphs: 2 })}</div>
</div>
<div ${winAttrs(lang, "win-v", ' data-in="2"')}>
<div class="w-side">
<div class="side-bar">${icon("back", "flip")}${icon("forward", "flip")}${icon("reload")}<span class="w-menu"></span></div>
<p class="url url-full">${pageField(lang)}</p>
<ul class="vtabs">
${rows}
<li class="vgroup" data-in="3"><p class="vgroup-name">${icon("folderOpen")}<span>${esc(d.group)}</span></p><ul>${group}</ul></li>
</ul>
<p class="spaces" data-in="3"><span class="space is-on">${icon("house")}</span><span class="space">${icon("briefcase")}</span><span class="space">${icon("plus")}</span></p>
</div>
<div class="w-main">${article(lang, { paragraphs: 2 })}</div>
</div>
</div>`;
}

// Wasl: the panel on the sidebar's side, empty, then with the page attached
// and a question, then the answer.
function waslScene(lang) {
  const d = DEMO[lang];
  const suggestions = d.suggestions.map((s) => `<li>${esc(s)}</li>`).join("");
  return `<div ${winAttrs(lang)}>
${strip(pageTabs(lang))}
${toolbar({ field: pageField(lang) })}
<div class="w-body">
<div class="wasl">
<p class="wasl-head"><span class="wasl-mark"></span><span class="wasl-name">${esc(d.wasl)}</span>${icon("newChat", "wasl-new")}<span class="wasl-avatar">${esc(d.initial)}</span></p>
<div class="wasl-thread">
<div class="wasl-empty" data-out="2">
<span class="wasl-mark wasl-mark-big"></span>
<p class="wasl-hello">${esc(d.hello)}</p>
<p class="wasl-body">${esc(d.emptyBody)}</p>
<ul class="wasl-sugg">${suggestions}</ul>
</div>
<div class="wasl-chat">
<div class="wasl-ask" data-in="2">
<p class="chip">${icon("file")}<span class="chip-text"><span class="chip-label">${esc(d.attached)}</span><span class="chip-title">${esc(d.articleTitle)}</span></span><span class="chip-preview">${icon("eye")}${esc(d.preview)}</span></p>
<p class="msg msg-user">${esc(d.question)}</p>
</div>
<p class="msg msg-wasl" data-in="3">${esc(d.answer)}</p>
</div>
</div>
<p class="composer">${icon("paperclip")}<span class="composer-text">${esc(d.placeholder)}</span><span class="send">${icon("send")}</span></p>
</div>
${article(lang, { paragraphs: 3 })}
</div>
</div>`;
}

const SCENES = { arabic: () => arabicScene(), shield: (lang, ctx) => shieldScene(lang, ctx), tabs: (lang) => tabsScene(lang), wasl: (lang) => waslScene(lang) };

export function scenePicture(lang, id, ctx) {
  const scene = COPY[lang].scenes.find((s) => s.id === id);
  if (!scene || !SCENES[id]) throw new Error(`no scene ${id}`);
  return picture(`pic-scene pic-${id}`, scene.label, SCENES[id](lang, ctx));
}

// Settings, the first card of General: "Built into Sadim" (#41). The VPN
// tile's network icon comes with that branch; until then, the server icon.
const TILE_ICONS = ["shieldCheck", "server", "globeLock", null, "search", "panelTop"];

export function settingsPicture(lang) {
  const d = DEMO[lang];
  const tiles = d.tiles
    .map(([label, desc], i) => `<li>${TILE_ICONS[i] ? icon(TILE_ICONS[i], "tile-icon") : `<span class="tile-icon wasl-mark"></span>`}<span class="tile-label">${esc(label)}</span><span class="tile-desc">${esc(desc)}</span></li>`)
    .join("\n");
  return picture(
    "pic-settings",
    COPY[lang].settingsLabel,
    `<div class="set" lang="${lang}" dir="${dirOf(lang)}">
<p class="set-title">${icon("settings")}<span>${esc(d.settings)}</span></p>
<p class="set-head">${esc(d.builtIn)}</p>
<p class="set-desc">${esc(d.builtInBody)}</p>
<ul class="tiles">
${tiles}
</ul>
</div>`,
  );
}

// The Tor window: the violet line, the badge, and the connection page whose
// bar fills as it comes into view.
export function torPicture(lang) {
  const d = DEMO[lang];
  return picture(
    "pic-tor",
    COPY[lang].torLabel,
    `<div ${winAttrs(lang, "win-tor")}>
${strip(tab(d.torPage, { on: true, fav: "torWindow" }))}
${toolbar({ before: `<span class="tor-badge">${icon("torWindow")}<span>${esc(d.tor)}</span></span>`, field: emptyField(lang) })}
<div class="w-body">
<div class="page tor-page">
<div class="tor-card">
<p class="tor-h">${icon("torWindow", "tor-big")}<span>${esc(d.torPage)}</span></p>
<p class="tor-intro">${esc(d.torIntro)}</p>
<p class="tor-status">${icon("connected")}<span>${esc(d.torConnected)}</span></p>
<span class="tor-bar"><span class="tor-fill" data-fill></span></span>
<p class="tor-ready">${esc(d.torReady)}</p>
</div>
</div>
</div>
</div>`,
  );
}

export function vpnPicture(lang) {
  const d = DEMO[lang];
  const scopes = d.vpnScopes.map((s, i) => `<li${i === 0 ? ' class="is-on"' : ""}><span class="radio"></span><span>${esc(s)}</span></li>`).join("");
  return picture(
    "pic-vpn",
    COPY[lang].vpnLabel,
    `<div class="vpn" lang="${lang}" dir="${dirOf(lang)}">
<p class="vpn-status">${icon("vpnOn", "vpn-icon")}<span>${esc(d.vpnOn)}</span></p>
<p class="vpn-conn">${icon("fileKey")}<span class="vpn-name"><span>${esc(d.vpnName)}</span><span class="vpn-server">${esc(d.vpnServer)}</span></span></p>
<p class="vpn-label">${esc(d.vpnScope)}</p>
<ul class="vpn-scopes">${scopes}</ul>
</div>`,
  );
}

// The installer's first screen (#43). Its "for you only" row has the user
// icon in that branch; the house stands in until it is on main.
export function installerPicture(lang) {
  const d = DEMO[lang];
  const rowIcons = ["house", "folder", "appWindow"];
  const rows = d.installRows
    .map(([label, value], i) => `<li>${icon(rowIcons[i])}<span class="inst-row">${esc(label)}</span>${value ? `<span class="inst-value">${i === 1 ? ltr(value) : esc(value)}</span>` : ""}</li>`)
    .join("\n");
  return picture(
    "pic-installer",
    COPY[lang].installerLabel,
    `<div class="inst" lang="${lang}" dir="${dirOf(lang)}">
<p class="inst-band"><span class="w-menu"></span><span>${esc(COPY[lang].name)}</span></p>
<div class="inst-body">
<p class="inst-title">${esc(d.installTitle)}</p>
<p class="inst-lead">${esc(d.installLead)}</p>
<ul class="inst-card">
${rows}
</ul>
</div>
<p class="inst-foot"><span class="inst-note">${icon("shieldCheck")}<span>${esc(d.installNote)}</span></span><span class="inst-btn">${esc(d.installOptions)}</span><span class="inst-btn inst-primary">${esc(d.installButton)}</span></p>
</div>`,
  );
}
