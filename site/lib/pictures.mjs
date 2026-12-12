// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The pictures of the browser on the home page, drawn in HTML and CSS: no
// screenshot to keep current, nothing loaded from elsewhere, and every word
// in it is in COPY or DEMO. Each picture is one role="img" with a label that
// says what it shows; what is inside is presentation. Sizes are in em, and
// site.css sets the em from the picture's width, so a picture scales as one
// piece. What they show follows docs/DESIGN.md (one toolbar row, tabs above
// the address bar, the Wasl panel on the sidebar's side, the address left to
// right) and the strings the browser uses (shield.ftl, the Wasl panel's
// messages.json).
//
// Motion (site.css, assets/motion.js): the markup is the last frame, so a
// reader without script or with reduced motion sees the finished picture.
// The hero plays once: tabs slide in, SShield blocks the article's ads and
// its counts tick up (data-count), Wasl's answer is written word by word
// (data-type). Each feature picture loops a short demo while it is on screen.
import { COPY, DEMO } from "./copy.mjs";
import { dirOf, esc } from "./html.mjs";
import { icon } from "./icons.mjs";

// Arabic content inside a picture on either page.
const ar = (text, cls = "") => `<span${cls ? ` class="${cls}"` : ""} lang="ar" dir="rtl">${esc(text)}</span>`;

function picture(cls, label, inner) {
  return `<div class="pic ${cls}" role="img" aria-label="${esc(label)}">
<div class="pic-scale">
${inner}
</div>
</div>`;
}

function address() {
  return `<bdi class="url-text" dir="ltr"><span class="url-host">${esc(DEMO.host)}</span><span class="url-path">${esc(DEMO.path)}</span></bdi>`;
}

function tabs(lang, { titles = null } = {}) {
  const t = COPY[lang];
  if (titles) {
    return `<div class="win-tabs">
<span class="tab is-on">${icon("globe", "fav")}<span class="tab-title">${esc(titles[0])}</span>${icon("close", "tab-x")}</span>
<span class="tab">${icon("globe", "fav")}<span class="tab-title">${esc(titles[1])}</span></span>
${icon("plus", "win-new")}
<span class="win-caption">${icon("minus")}${icon("square")}${icon("close")}</span>
</div>`;
  }
  return `<div class="win-tabs">
<span class="tab is-on">${icon("globe", "fav")}${ar(DEMO.query, "tab-title")}${icon("close", "tab-x")}</span>
<span class="tab"><span class="fav fav-nour"></span>${ar(DEMO.query, "tab-title")}</span>
<span class="tab"><span class="fav fav-sadim"></span><span class="tab-title">${esc(t.logTitle)}</span></span>
${icon("plus", "win-new")}
<span class="win-caption">${icon("minus")}${icon("square")}${icon("close")}</span>
</div>`;
}

function toolbar({ shieldOpen = false } = {}) {
  return `<div class="win-bar">
${icon("sidebar", "bar-extra")}${icon("back", "flip")}${icon("forward", "flip bar-extra")}${icon("reload", "bar-extra")}
<span class="url"><span class="url-id${shieldOpen ? " is-open" : ""}">${icon("tracking")}${icon("lock")}</span>${address()}</span>
${icon("puzzle", "bar-extra")}${icon("menu")}
</div>`;
}

function waslPanel(lang, { chat = true, typing = false } = {}) {
  const c = COPY[lang].chrome;
  const thread = chat
    ? `<p class="msg msg-user" lang="ar" dir="rtl">${esc(DEMO.question)}</p>
<p class="msg msg-wasl" lang="ar" dir="rtl" data-type>${esc(DEMO.answer)}</p>`
    : `<p class="wasl-empty">${esc(c.emptyBody)}</p>`;
  const composer = typing
    ? `<span class="composer-text"><span class="typed">${esc(c.ask)}</span></span>`
    : `<span class="composer-text">${esc(c.placeholder)}</span>`;
  return `<div class="wasl">
<div class="wasl-head"><span class="wasl-mark"></span><span class="wasl-name">${esc(c.wasl)}</span><span class="wasl-temp">${esc(c.temporaryChat)}</span>${icon("close", "wasl-x")}</div>
<div class="wasl-thread">
<div class="chip">${icon("file")}<span class="chip-text"><span class="chip-label">${esc(c.attached)}</span>${ar(DEMO.query, "chip-title")}<bdi class="chip-host" dir="ltr">${esc(DEMO.host)}</bdi></span><span class="chip-preview">${icon("eye")}${esc(c.preview)}</span></div>
${thread}
</div>
<div class="composer">${icon("paperclip")}${composer}<span class="send">${icon("send")}</span></div>
</div>`;
}

// An ad slot on the Arabic page, drawn as boxes, that SShield blocks in the
// motion; its "Blocked" mark is the browser's, in the reader's language.
function ad(lang, cls) {
  const c = COPY[lang].chrome;
  return `<div class="ad ${cls}"><span class="ad-label">${esc(COPY.ar.chrome.ad)}</span><span class="ad-art"></span><span class="ad-art ad-art-2"></span><span class="ad-tag" lang="${lang}" dir="${dirOf(lang)}">${icon("shieldCheck")}${esc(c.blocked)}</span></div>`;
}

// The article in the hero's window: Arabic, right to left, whatever the
// language of the window around it. Its ads sit over the page, as sticky
// ads do, so blocking them moves nothing.
function articlePage(lang) {
  const paragraphs = DEMO.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("\n");
  return `<div class="page article" lang="ar" dir="rtl">
<p class="art-title">${esc(DEMO.articleTitle)}</p>
<p class="art-byline">${esc(DEMO.byline)}</p>
<div class="art-body">
${paragraphs}
</div>
${ad(lang, "ad-box")}
${ad(lang, "ad-sticky")}
</div>`;
}

function shieldPanel(lang, { counts = DEMO.counts, live = false } = {}) {
  const c = COPY[lang].chrome;
  const count = (n) => `<span class="count"${live ? ` data-count="${n}"` : ""}>${n}</span>`;
  return `<div class="shield">
<div class="shield-row">${icon("shieldCheck", "shield-icon")}<span class="shield-text"><span class="shield-site">${esc(c.shieldSite)}</span><span class="shield-desc">${esc(c.shieldBlocks)}</span></span><span class="toggle is-on"><span></span></span></div>
<ul class="shield-counts">
<li><span>${esc(c.ads)}</span>${count(counts.ads)}</li>
<li><span>${esc(c.trackers)}</span>${count(counts.trackers)}</li>
</ul>
<p class="shield-link">${esc(c.shieldSettings)}</p>
</div>`;
}

// The hero: a whole window with the Wasl panel open on an article whose ads
// SShield blocks, and the site panel with SShield beside it. docs/SHIELD.md
// section 7 keeps SShield out of the address bar, so the picture shows it
// where the browser does: in the panel that opens from the site's icon at the
// start of the address. On a phone site.css keeps the active tab, the
// address, the Wasl panel and the site panel, at a size that stays readable.
export function heroPicture(lang) {
  const t = COPY[lang];
  return picture(
    "pic-hero",
    t.shotLabel,
    `<div class="win">
${tabs(lang)}
${toolbar({ shieldOpen: true })}
<div class="win-body">
${waslPanel(lang)}
${articlePage(lang)}
</div>
</div>
<div class="float">${shieldPanel(lang, { live: true })}</div>`,
  );
}

function arabicWindow() {
  const items = DEMO.arMenu.map((item) => `<li>${esc(item)}</li>`).join("");
  return `<div class="win win-small" lang="ar" dir="rtl">
${tabs("ar", { titles: DEMO.arTabs })}
${toolbar()}
<div class="win-body"><div class="page page-menu"><ul class="menu loop">${items}</ul></div></div>
</div>`;
}

function privacyCard(lang) {
  const rows = COPY[lang].privacyRows
    .map((row) => `<li><span>${esc(row)}</span><span class="toggle is-on flips"><span></span></span></li>`)
    .join("\n");
  return `<div class="card">
<p class="card-title">${icon("tracking")}<span>${esc(COPY[lang].privacyCardTitle)}</span></p>
<ul class="settings">
${rows}
</ul>
</div>`;
}

function addonsCard(lang) {
  const t = COPY[lang];
  const rows = t.addons
    .map(([name, desc]) => `<li><span class="addon-icon">${icon("puzzle")}</span><span class="addon-text"><span class="addon-name">${esc(name)}</span><span class="addon-desc">${esc(desc)}</span></span><span class="toggle is-on flips"><span></span></span></li>`)
    .join("\n");
  return `<div class="card">
<p class="card-title">${icon("puzzle")}<span>${esc(t.addonsTitle)}</span></p>
<p class="field">${icon("search")}<span>${esc(t.addonsSearch)}</span></p>
<ul class="addons">
${rows}
</ul>
</div>`;
}

// A page with three ads above the site panel; the loop clears them.
function shieldDemo(lang) {
  const c = COPY[lang].chrome;
  const tiles = [1, 2, 3].map(() => `<span class="mini-ad"><span>${esc(c.ad)}</span></span>`).join("");
  return `<div class="mini-page"><span class="mini-line"></span><span class="mini-line mini-short"></span><span class="mini-ads">${tiles}</span><span class="mini-line"></span></div>
<div class="card card-panel">${shieldPanel(lang)}</div>`;
}

export function featurePicture(lang, id) {
  const feature = COPY[lang].features.find((f) => f.id === id);
  if (!feature) throw new Error(`no feature ${id}`);
  const inner = {
    shield: () => shieldDemo(lang),
    wasl: () => `<div class="card card-wasl">${waslPanel(lang, { chat: false, typing: true })}</div>`,
    arabic: () => arabicWindow(),
    privacy: () => privacyCard(lang),
    addons: () => addonsCard(lang),
  }[id];
  if (!inner) throw new Error(`no picture for the feature ${id}`);
  return picture(`pic-feature pic-${id}`, feature.label, inner());
}
