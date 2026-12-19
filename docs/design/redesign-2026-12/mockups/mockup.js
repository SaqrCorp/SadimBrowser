// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Draws one screen of one redesign direction at 1366 by 768, as the Today captures are taken:
//   index.html?dir=a|b&screen=frame-h|frame-v|newtab|wasl|menus|settings|firstrun&lang=en|ar&theme=light|dark
// Optional: &time=, &count= match the Today capture of that row (its clock and SShield's count).
// The page in the frame is a picture of the live page that tools/render.mjs takes at the size window.pageRect
// gives and hands to window.setPage(). Tab titles and icons, and the picture of the day, come from the Today
// capture (tools/capture.py), copied into ../scratch/today/ with the icons for each colour scheme filled in. Icons are Sadim's Saqr Icons and marks from the
// repository, read in place; nothing is drawn by hand except the shapes.

import { STRINGS, SEP } from "./strings.js";

const ROOT = "../../../../";
const TODAY = "../scratch/today/";
const q = new URLSearchParams(location.search);
const DIR = q.get("dir") === "b" ? "b" : "a";
const SCREEN = q.get("screen") || "frame-h";
const LANG = q.get("lang") === "ar" ? "ar" : "en";
const THEME = q.get("theme") === "dark" ? "dark" : "light";
const S = { ...STRINGS[LANG] };
if (q.get("time")) S.time = q.get("time");
if (q.get("count")) S.shieldCount = q.get("count");
const RTL = LANG === "ar";
const DARK = THEME === "dark";

const ICONS = {
  back: "theme/browser/themes/shared/icons/back.svg",
  forward: "theme/browser/themes/shared/icons/forward.svg",
  reload: "theme/toolkit/themes/shared/icons/reload.svg",
  menu: "theme/browser/themes/shared/icons/menu.svg",
  sidebar: "theme/browser/themes/shared/icons/sidebar-expanded.svg",
  history: "theme/browser/themes/shared/icons/history.svg",
  reader: "theme/browser/themes/shared/icons/reader-mode.svg",
  close: "theme/toolkit/themes/shared/icons/close.svg",
  minus: "theme/toolkit/themes/shared/icons/minus.svg",
  plus: "theme/browser/themes/shared/sadim/icons/plus.svg",
  star: "theme/browser/themes/shared/sadim/icons/star.svg",
  sliders: "theme/browser/themes/shared/sadim/icons/sliders-horizontal.svg",
  search: "theme/browser/themes/shared/sadim/icons/search.svg",
  settings: "theme/browser/themes/shared/sadim/icons/settings.svg",
  layers: "theme/browser/themes/shared/sadim/icons/layers.svg",
  focus: "theme/browser/themes/shared/sadim/icons/focus.svg",
  chevron: "theme/browser/themes/shared/sadim/icons/chevron-right.svg",
  down: "homepage/lib/icons/chevron-down.svg",
  maximize: "theme/browser/themes/shared/sadim/icons/maximize.svg",
  "venetian-mask": "theme/browser/themes/shared/sadim/icons/venetian-mask.svg",
  "globe-lock": "theme/browser/themes/shared/sadim/icons/globe-lock.svg",
  "app-window": "theme/browser/themes/shared/sadim/icons/app-window.svg",
  globe: "theme/browser/themes/shared/sadim/icons/globe.svg",
  sun: "homepage/lib/icons/sun.svg",
  sofa: "theme/browser/themes/shared/sadim/tabs/sofa.svg",
  briefcase: "theme/browser/themes/shared/sadim/tabs/briefcase.svg",
  paperclip: "extensions/wasl/extension/icons/paperclip.svg",
  send: "extensions/wasl/extension/icons/arrow-up.svg",
  pen: "extensions/wasl/extension/icons/square-pen.svg",
  file: "extensions/wasl/extension/icons/file-text.svg",
  wasl: "theme/browser/themes/shared/sadim/wasl.svg",
  x: "theme/browser/themes/shared/sadim/icons/x.svg",
};

// Icons that point along the reading direction turn over in Arabic, as Firefox turns them.
const FLIP = new Set(["back", "forward", "chevron"]);

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (typeof props === "string") {
    el.className = props;
  } else if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const ic = (name, cls = "") =>
  h("span", { class: `i ${FLIP.has(name) ? "flip " : ""}${cls}`.trim(), "data-i": name, "aria-hidden": "true" });
const btn = (name, cls = "") => h("span", `tb ${cls}`.trim(), ic(name));
const img = (src, cls = "") => h("img", { class: cls, src, alt: "" });
const auto = (text, cls = "") => h("span", { class: cls, dir: "auto" }, text);

async function text(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.text();
}

async function loadIcons() {
  const rules = await Promise.all(
    Object.entries(ICONS).map(async ([name, path]) => {
      const svg = (await text(ROOT + path))
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/context-(fill|stroke)-opacity/g, "1")
        .replace(/context-(fill|stroke)/g, "#000")
        .replace(/currentColor/g, "#000");
      return `.i[data-i="${name}"]{--m:url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")}`;
    })
  );
  document.head.append(h("style", null, rules.join("\n")));
}

// An SVG mark as a picture, with its own light and dark rules settled for this theme; `fill` repaints a one-colour
// mark, as the new tab paints the plain mark in its text colour.
async function mark(path, dark = DARK, fill = null) {
  let svg = (await text(ROOT + path))
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/@media\s*\(prefers-color-scheme:\s*dark\)/g, dark ? "@media all" : "@media not all");
  if (fill) svg = svg.replace(/fill="white"/g, `fill="${fill}"`);
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const M = {};
async function loadMarks() {
  [M.sadim, M.sadimDark, M.sadimWhite, M.sadimInk, M.waslLight, M.waslDark, M.nourLight, M.nourDark, M.sshield] = await Promise.all([
    mark("brand/sadim/sadim-mark.svg"),
    mark("brand/sadim/sadim-mark-dark.svg"),
    mark("brand/sadim/sadim-mark-white.svg"),
    mark("brand/sadim/sadim-mark-white.svg", DARK, "#14151b"),
    mark("extensions/wasl/extension/icons/wasl.svg", false),
    mark("extensions/wasl/extension/icons/wasl.svg", true),
    mark("search/nour.svg", false),
    mark("search/nour.svg", true),
    // SShield's button keeps SShield's own gold mark, never recoloured (theme/browser/themes/shared/sadim/urlbar.css)
    mark("components/sadimshield/content/sshield-icon.svg"),
  ]);
  M.wasl = DARK ? M.waslDark : M.waslLight;
  M.nour = DARK ? M.nourDark : M.nourLight;
}

let TABS = [];
let PICTURE = null;
async function loadToday() {
  try {
    TABS = JSON.parse(await text(`${TODAY}tabs-${LANG}-${THEME}.json`).catch(() => text(`${TODAY}tabs-${LANG}.json`)));
  } catch {
    TABS = [{ title: S.host }];
  }
  for (const tab of TABS) {
    if (!tab.icon && tab.url?.includes("nourengine")) tab.icon = M.nour;
  }
  try {
    PICTURE = JSON.parse(await text(`${TODAY}picture.json`));
    PICTURE.src = TODAY + PICTURE.file;
  } catch {
    PICTURE = null;
  }
}

const fav = (tab, cls = "fav") =>
  tab?.icon ? h("span", cls, img(tab.icon)) : h("span", `${cls} none`, ic(tab?.settings ? "settings" : "globe"));

// ----------------------------------------------------------------------------------------------- shared pieces

function urlText() {
  return h("span", { class: "url", dir: "ltr" }, h("b", null, S.host), h("span", "path", S.path));
}

function menuRows(items, { hover, icons = false } = {}) {
  return items.map(item => {
    if (item === SEP) return h("div", "sep");
    if (item === "zoom") {
      return h(
        "div",
        "mi zoom",
        h("span", "label", S.zoom),
        h("span", "zctl", btn("minus"), h("span", "zval", S.zoomValue), btn("plus"), btn("maximize"))
      );
    }
    const [label, key] = item;
    return h(
      "div",
      { class: `mi${label === hover ? " hover" : ""}` },
      h("span", "label", label),
      key === ">" ? ic("chevron", "sub") : key ? h("span", { class: "key", dir: "ltr" }, key) : null
    );
  });
}

function switchEl(on = false) {
  return h("span", { class: `switch${on ? " on" : ""}` }, h("span", "knob"));
}

function pageShot() {
  return h("div", "page web", h("img", { class: "shot", alt: "" }));
}

function picture(cls = "pic") {
  return PICTURE ? h("img", { class: cls, src: PICTURE.src, alt: "" }) : h("div", `${cls} none`);
}

// The new tab's three "Where you left off" rows: the capture's second, third and first tabs.
function resumeRows() {
  return [1, 2, 0].map(i => TABS[i]).filter(Boolean).map(tab => h("li", null, fav(tab), auto(tab.title, "t")));
}

// ---------------------------------------------------------------------------------------------- Direction A

function aTabstrip(tabs, selected) {
  return h(
    "div",
    "tabstrip",
    tabs.map((tab, i) =>
      h("div", { class: `tab${i === selected ? " sel" : ""}` }, fav(tab), auto(tab.title, "title"), ic("close", "x"))
    ),
    h("span", "tb newtab", ic("plus")),
    h("span", "spring"),
    h("span", "tb", ic("down"))
  );
}

function aNavbar({ url, focused, sidebarOpen, menuOpen } = {}) {
  let field;
  if (url === "settings") {
    field = [h("span", "idbox", img(M.sadimWhite, "idmark"), S.identity), h("span", { class: "url", dir: "ltr" }, S.settingsUrl)];
  } else if (url === "empty") {
    field = [h("span", "nourbtn", img(M.nourDark)), h("span", "ph", S.address)];
  } else {
    field = [h("span", "site", ic("sliders")), urlText(), h("span", "end", ic("reader"), h("span", "sshield", img(M.sshield)), ic("star"))];
  }
  return h(
    "div",
    "navbar",
    btn("sidebar", sidebarOpen ? "on" : ""),
    btn("back", "off"),
    btn("forward", "off"),
    btn("reload"),
    h("div", { class: `urlbar${focused ? " focus" : ""}` }, field),
    btn("layers"),
    btn("focus"),
    btn("menu", menuOpen ? "on" : "")
  );
}

function aWindow({ tabs = TABS, selected = 0, nav = {}, body, layout = "h" }) {
  if (layout === "v") {
    return h(
      "div",
      "win v",
      aNavbar({ ...nav, sidebarOpen: true }),
      h(
        "div",
        "body",
        h(
          "div",
          "vtabs",
          tabs.map((tab, i) => h("div", { class: `vtab${i === selected ? " sel" : ""}` }, fav(tab), auto(tab.title, "title"))),
          h("div", "vtab add", ic("plus"), h("span", "title", S.newTab)),
          h("span", "spring"),
          h("div", "launch", btn("settings"), btn("history"), btn("star"), btn("wasl"))
        ),
        body
      )
    );
  }
  return h("div", "win h", aTabstrip(tabs, selected), aNavbar(nav), h("div", "body", body));
}

function aFrame(layout) {
  return aWindow({ layout, body: pageShot() });
}

function aNewtabPage() {
  return h(
    "div",
    "page paper newtab",
    h(
      "header",
      "mast",
      img(DARK ? M.sadimDark : M.sadim, "mk"),
      h("span", "word", S.identity),
      h("span", "spring"),
      h("span", "txtbtn", ic("settings"), S.customise)
    ),
    h(
      "div",
      "spread",
      h(
        "section",
        "lead",
        h("h1", "headline", h("span", "wd", S.weekday), h("span", null, S.day)),
        S.hijri ? h("p", "hijri", S.hijri) : null,
        h("p", "sub", ic("sun"), h("span", null, `${S.time} ${S.ampm}`), h("span", "dot", "·"), S.weather),
        h("div", "search", img(M.nour, "nour"), h("span", "ph", S.address)),
        h(
          "div",
          "pair",
          h("section", "resume", h("h2", null, S.resume), h("p", "meta", S.resumeWhen), h("ul", null, resumeRows())),
          h(
            "section",
            "count",
            h("h2", null, S.shield),
            h("div", "num", S.shieldCount),
            h("p", null, S.shieldBlocked),
            h("span", "link", S.shieldSettings)
          )
        )
      ),
      h(
        "figure",
        "plate",
        picture(),
        h("figcaption", null, h("b", null, S.pictureOfDay), h("span", { dir: "auto" }, S.pictureTitle), h("span", "credit", S.pictureCredit)),
        h("div", "news", h("div", null, h("b", null, S.news), h("span", null, S.newsOffer)), h("label", null, h("span", null, S.newsShow), switchEl()))
      )
    )
  );
}

function aWaslSidebar() {
  return h(
    "div",
    "sidebar",
    h("div", "launcher", btn("history"), btn("star"), btn("wasl", "on"), h("span", "spring"), btn("settings")),
    h(
      "div",
      "panel ink",
      h("header", null, img(M.waslDark, "wmark"), h("b", null, S.wasl), h("span", "spring"), btn("pen"), h("span", "avatar", RTL ? "ك" : "K"), btn("x")),
      h(
        "div",
        "convo",
        h(
          "div",
          "turn you",
          h("p", "who", S.you),
          h("p", "att", ic("file"), h("span", null, S.pageSent), h("span", "sep", "·"), auto(TABS[0]?.title ?? "", "t")),
          h("p", "ask", S.askSummarise)
        ),
        h("div", "turn bot", h("p", "who", img(M.waslDark, "wsmall"), S.wasl), S.answer.map(p => h("p", null, p)))
      ),
      h(
        "footer",
        "composer",
        h("div", "field", S.writeMessage),
        h("div", "row", btn("paperclip"), h("label", "browse", switchEl(), S.browse), h("span", "spring"), h("span", "send", ic("send"))),
        h("p", "foot", S.browseOff)
      )
    )
  );
}

function aWasl() {
  return aWindow({ nav: { sidebarOpen: true }, body: [aWaslSidebar(), pageShot()] });
}

function aMenus() {
  const win = aWindow({ nav: { menuOpen: true }, body: pageShot() });
  win.append(
    h("div", "menu app", menuRows(S.appMenu)),
    h("div", "menu ctx", h("div", "navrow", btn("back"), btn("forward"), btn("reload"), btn("star")), h("div", "sep"), menuRows(S.contextMenu, { hover: S.contextHover }))
  );
  return win;
}

function aSettingsPage() {
  return h(
    "div",
    "page paper settings",
    h(
      "nav",
      "rail",
      h("div", "railhead", img(M.sadimDark, "mk"), h("b", null, S.settings)),
      h("div", "find", ic("search"), h("span", null, S.findInSettings)),
      S.rail.map(group => h("div", "rgroup", group.map((name, i) => h("div", { class: `ri${name === S.general ? " sel" : ""}` }, name))))
    ),
    h(
      "main",
      "content",
      h("h1", null, S.general),
      h(
        "section",
        "grp",
        h("h2", null, S.saqrId),
        h("p", "desc", S.saqrIdLine),
        h("div", "kv", h("div", null, h("b", null, S.notSignedIn), h("span", null, S.notSignedInLine)), h("span", "primary", S.signIn)),
        h("p", "note", S.signInLine)
      ),
      h(
        "section",
        "grp",
        h("h2", null, S.built),
        h("p", "desc", S.builtLine),
        h("dl", "built", S.builtTiles.map(([name, state]) => h("div", null, h("dt", null, name), h("dd", null, state))))
      ),
      h("section", "grp", h("h2", null, S.startup), h("label", "check", h("span", "box on"), S.restore))
    )
  );
}

function aSettings() {
  const tabs = [...TABS, { title: S.settings, icon: null, settings: true }];
  return aWindow({ tabs, selected: tabs.length - 1, nav: { url: "settings" }, body: aSettingsPage() });
}

function aFirstrun() {
  const choice = (n, title, options, extra) =>
    h(
      "li",
      null,
      h("span", "n", n),
      h("div", "q", h("b", null, title), extra ?? null),
      options
    );
  const seg = (a, b) => h("div", "seg", h("span", "on", a), h("span", null, b));
  const page = h(
    "div",
    "page paper firstrun",
    h(
      "div",
      "fr",
      img(DARK ? M.sadimDark : M.sadim, "mk"),
      h("h1", null, S.setupTitle),
      h("p", "lede", S.setupLine),
      h(
        "ol",
        "choices",
        choice(RTL ? "١" : "1", S.steps[0], RTL ? seg(S.arabic, S.english) : seg(S.english, S.arabic)),
        choice(RTL ? "٢" : "2", S.steps[1], seg(S.tabsTop, S.tabsSide)),
        choice(RTL ? "٣" : "3", S.steps[2], seg(S.standard, S.strict), h("span", "hint", S.standardBody)),
        choice(RTL ? "٤" : "4", S.steps[3], h("label", "check", h("span", "box"), S.defaultAsk))
      ),
      h("div", "actions", h("span", "link", S.importLink), h("span", "primary big", S.startBrowsing))
    )
  );
  return aWindow({ tabs: [{ title: S.setupTitle, icon: M.sadim }], nav: { url: "empty", focused: false }, body: page });
}

function aNewtab() {
  return aWindow({ tabs: [{ title: S.newTab, icon: M.sadim }], nav: { url: "empty", focused: true }, body: aNewtabPage() });
}

// ---------------------------------------------------------------------------------------------- Direction B

function bTabrow(tabs, selected) {
  return h(
    "div",
    "tabrow",
    h("div", "island space", ic("sofa"), h("span", null, S.spaces[0]), h("span", "dots", h("i", "on"), h("i"))),
    tabs.map((tab, i) =>
      h("div", { class: `island tab${i === selected ? " sel" : ""}` }, fav(tab), auto(tab.title, "title"), i === selected ? ic("x", "x") : null)
    ),
    h("div", "island tb newtab", ic("plus"))
  );
}

function bToolrow({ url, focused, waslOpen, menuOpen, vertical } = {}) {
  let field;
  if (url === "settings") {
    field = [h("span", "site", ic("settings")), h("span", "host", S.settings), h("span", "end", ic("star"))];
  } else if (url === "empty") {
    field = [img(M.nour, "nour"), h("span", "ph", S.address)];
  } else {
    field = [h("span", "site", ic("sliders")), h("span", { class: "host", dir: "ltr" }, S.host), h("span", "end", h("span", "sshield", img(M.sshield)), ic("star"))];
  }
  return h(
    "div",
    "toolrow",
    h("div", "island nav", btn("sidebar", vertical ? "on" : ""), btn("back", "off"), btn("forward", "off"), btn("reload")),
    h("div", { class: `cmd${focused ? " focus" : ""}${url === "empty" ? " empty" : ""}` }, field),
    h("div", "island tools", btn("layers"), btn("focus"), btn("wasl", waslOpen ? "on" : ""), btn("menu", menuOpen ? "on" : ""))
  );
}

function bWindow({ tabs = TABS, selected = 0, tool = {}, body, layout = "h", cls = "" }) {
  if (layout === "v") {
    return h(
      "div",
      `win v ${cls}`.trim(),
      bToolrow({ ...tool, vertical: true }),
      h(
        "div",
        "body",
        h(
          "div",
          "card side",
          h("div", "spacehead", ic("sofa"), h("b", null, S.spaces[0])),
          tabs.map((tab, i) => h("div", { class: `vtab${i === selected ? " sel" : ""}` }, fav(tab), auto(tab.title, "title"))),
          h("div", "vtab add", ic("plus"), h("span", "title", S.newTab)),
          h("span", "spring"),
          h("div", "spacepick", h("span", "sp on", ic("sofa")), h("span", "sp", ic("briefcase")), h("span", "spring"), btn("settings"), btn("history"), btn("star"))
        ),
        body
      )
    );
  }
  return h("div", `win h ${cls}`.trim(), bTabrow(tabs, selected), bToolrow(tool), h("div", "body", body));
}

const bCard = el => {
  el.classList.add("card");
  return el;
};

function bFrame(layout) {
  return bWindow({ layout, body: bCard(pageShot()) });
}

// The new tab's one sheet: the plain mark (black on light, white on dark), the picture's credit and Customise on its
// first line, the blocks under it.
function bHomeSheet() {
  return h(
    "div",
    "sheet",
    h(
      "header",
      null,
      img(DARK ? M.sadimWhite : M.sadimInk, "mk"),
      h("b", null, S.identity),
      h("span", "spring"),
      h("span", "credit", `${S.pictureOfDay}: `, h("span", { dir: "auto" }, S.pictureTitle), `${RTL ? "، " : ", "}${S.pictureCredit}`),
      h("span", "txtbtn", ic("settings"), S.customise)
    ),
    h(
      "div",
      "cols",
      h(
        "section",
        null,
        h("h2", null, S.today),
        h("div", "big", h("span", null, S.time), h("small", null, S.ampm)),
        h("p", null, S.date, S.hijri ? h("span", "hijri", S.hijri) : null),
        h("p", "wx", ic("sun"), S.weather)
      ),
      h("section", null, h("h2", null, S.resume), h("p", "meta", S.resumeWhen), h("ul", null, resumeRows())),
      h("section", null, h("h2", null, S.shield), h("div", "big", S.shieldCount), h("p", null, S.shieldBlocked), h("span", "link", S.shieldSettings)),
      h("section", null, h("h2", null, S.news), h("p", null, S.newsOffer), h("label", "news", h("span", null, S.newsShow), switchEl()))
    )
  );
}

function bRoom(extra) {
  return [picture("room"), bHomeSheet(), extra].filter(Boolean);
}

function bNewtab() {
  const win = bWindow({ tabs: [{ title: S.newTab, icon: M.sadim }], tool: { url: "empty", focused: true }, body: null, cls: "room-picture" });
  win.prepend(...bRoom());
  return win;
}

function bWaslCard() {
  return h(
    "aside",
    "card wasl",
    h("header", null, img(M.wasl, "wmark"), h("b", null, S.wasl), h("span", "spring"), btn("pen"), h("span", "avatar", RTL ? "ك" : "K"), btn("x")),
    h(
      "div",
      "convo",
      h("div", "bubble", h("p", "att", ic("file"), h("span", null, S.pageSent), auto(TABS[0]?.title ?? "", "t")), h("p", null, S.askSummarise)),
      h("div", "answer", S.answer.map(p => h("p", null, p)))
    ),
    h(
      "footer",
      "composer",
      h("div", "field", h("span", "ph", S.writeMessage), h("div", "row", btn("paperclip"), h("label", "browse", switchEl(), S.browse), h("span", "spring"), h("span", "send", ic("send")))),
      h("p", "foot", S.browseOff)
    )
  );
}

function bWasl() {
  return bWindow({ tool: { waslOpen: true }, body: [bCard(pageShot()), bWaslCard()] });
}

function bGroups(items, hover) {
  const groups = [[]];
  for (const item of items) {
    if (item === SEP) groups.push([]);
    else groups.at(-1).push(item);
  }
  return groups.filter(g => g.length).map(g => (g[0] === "zoom" ? menuRows(g)[0] : h("div", "group", menuRows(g, { hover }))));
}

function bMenus() {
  const win = bWindow({ tool: { menuOpen: true }, body: bCard(pageShot()) });
  // The first four commands become the tile row; the rest keep their groups, and Quit stays a plain row at the foot.
  const groups = [[]];
  for (const item of S.appMenu.slice(5)) {
    if (item === SEP) groups.push([]);
    else groups.at(-1).push(item);
  }
  const app = h(
    "div",
    "panel app",
    h("div", "tiles", S.tiles.map(([label, icon]) => h("div", "tile", ic(icon), h("span", null, label)))),
    groups.map((g, i) =>
      g[0] === "zoom"
        ? h(
            "div",
            "zoomrow",
            h("span", "label", S.zoom),
            h("span", "seg", h("span", null, ic("minus")), h("span", "v", S.zoomValue), h("span", null, ic("plus"))),
            btn("maximize")
          )
        : h("div", i === groups.length - 1 ? "foot" : "group", menuRows(g))
    )
  );
  const ctx = h(
    "div",
    "panel ctx",
    h("div", "navseg", btn("back"), btn("forward"), btn("reload"), btn("star")),
    bGroups(S.contextMenu, S.contextHover)
  );
  win.append(app, ctx);
  return win;
}

function bSettingsPage() {
  return h(
    "div",
    "page card settings",
    h(
      "div",
      "ov",
      h("h1", null, S.overviewTitle),
      h("div", "find", ic("search"), h("span", null, S.findInSettings)),
      h(
        "div",
        "idcard",
        h("div", null, h("b", null, S.saqrId), h("span", null, S.notSignedInLine)),
        h("span", "primary", S.signIn)
      ),
      h(
        "div",
        "grid",
        S.overview.map(([name, state]) => h("div", "oc", h("b", null, name), h("span", null, state.replace("{count}", S.shieldCount))))
      )
    )
  );
}

function bSettings() {
  const tabs = [...TABS, { title: S.settings, icon: null, settings: true }];
  return bWindow({ tabs, selected: tabs.length - 1, tool: { url: "settings" }, body: bSettingsPage() });
}

function bFirstrun() {
  const win = bWindow({ tabs: [{ title: S.newTab, icon: M.sadim }], tool: { url: "empty", focused: false }, body: null, cls: "room-picture with-setup" });
  const step = (n, title, value) =>
    h("div", "acc", h("span", "n", n), h("b", null, title), h("span", "val", value), ic("chevron", "chev"));
  const setup = h(
    "aside",
    "setup",
    h("header", null, img(DARK ? M.sadimDark : M.sadim, "mk"), h("b", null, S.setupCard), h("span", "of", S.stepOf)),
    h("p", "note", S.setupNote),
    h(
      "div",
      "acc open",
      h("div", "acch", h("span", "n", RTL ? "١" : "1"), h("b", null, S.steps[0])),
      h(
        "div",
        "accb",
        h("label", "radio on", h("span", "dot"), RTL ? S.arabic : S.english),
        h("label", "radio", h("span", "dot"), RTL ? S.english : S.arabic),
        h("span", "primary", S.continue)
      )
    ),
    step(RTL ? "٢" : "2", S.steps[1], S.tabsTop),
    step(RTL ? "٣" : "3", S.steps[2], S.standard),
    step(RTL ? "٤" : "4", S.steps[3], S.notNow),
    h("span", "spring"),
    h("footer", null, h("span", "link", S.importLink), h("span", "link quiet", S.skip))
  );
  win.prepend(...bRoom(setup));
  return win;
}

// ----------------------------------------------------------------------------------------------------- build

const BUILD = {
  a: {
    "frame-h": () => aFrame("h"),
    "frame-v": () => aFrame("v"),
    newtab: aNewtab,
    wasl: aWasl,
    menus: aMenus,
    settings: aSettings,
    firstrun: aFirstrun,
  },
  b: {
    "frame-h": () => bFrame("h"),
    "frame-v": () => bFrame("v"),
    newtab: bNewtab,
    wasl: bWasl,
    menus: bMenus,
    settings: bSettings,
    firstrun: bFirstrun,
  },
};

async function decoded(root) {
  await document.fonts.ready;
  await Promise.all([...root.querySelectorAll("img")].map(i => (i.complete && i.naturalWidth ? null : i.decode().catch(() => null))));
}

async function main() {
  const html = document.documentElement;
  html.lang = LANG;
  html.dir = RTL ? "rtl" : "ltr";
  html.classList.add(`dir-${DIR}`, THEME, `screen-${SCREEN}`);
  document.title = `${DIR.toUpperCase()} ${SCREEN} ${LANG} ${THEME}`;
  document.head.append(h("link", { rel: "stylesheet", href: `${DIR}.css` }));
  await Promise.all([loadIcons(), loadMarks()]);
  await loadToday();
  const win = BUILD[DIR][SCREEN]();
  document.body.replaceChildren(win);
  await decoded(document.body);
  const page = document.querySelector(".page.web");
  if (page) {
    const r = page.getBoundingClientRect();
    window.pageRect = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
    // Opened on its own, show the live page the last render took at this size; the renderer sets it afresh.
    page.querySelector(".shot").src = `../scratch/pages/${LANG}-${window.pageRect.width}x${window.pageRect.height}.png`;
  } else {
    window.pageRect = null;
  }
  window.setPage = async url => {
    const shot = document.querySelector(".page.web .shot");
    shot.src = url;
    await shot.decode();
    return true;
  };
  window.mockupReady = true;
}

main().catch(e => {
  document.body.textContent = String(e?.stack || e);
  window.mockupError = String(e);
});
