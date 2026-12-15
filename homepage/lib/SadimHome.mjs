/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's home page on Firefox's new tab (internal newtab notes; owner, 2026-12-15): at the top the day, a wide frame
 * with the greeting, the time, the date and the weather at its bottom inline start, on the picture of the day (its
 * credit always shown at the bottom inline end) or on a flat tone that follows the hour; under it Firefox's search box
 * with the Sadim mark, two quiet switches (shortcuts and news), the news list with Nour's markets under it where News
 * opens, the cards (prayer times and qibla), SShield's state beside what it did on your sites today, the labelled
 * Customize button at the bottom inline start and its panel, and the search engine button at the start of the search
 * box, where Firefox draws the engine's icon, with its menu of engines. Firefox's React page keeps the Sadim mark, the
 * search box and the shortcuts; this module adds its own elements beside them (the engine button inside the search
 * box's wrapper, over the icon) and never edits Firefox's, except one id on the shortcuts' section for its switch's
 * aria-controls.
 *
 * A new state redraws only what changed (update): a switch never rebuilds the page around it, and News opens at once,
 * with a note while Nour's stories are on their way (showNews).
 *
 * It runs in the new tab's content process and only talks to SadimHomeFeed in the parent, through the page's own
 * activity-stream channel. Nothing here fetches from the network.
 *
 * Motion (docs/DESIGN.md, Motion): nothing animates on load. The panel and the engine menu open from their buttons
 * with a 150 ms opacity and 4 px move, and close at once; instant with reduced motion.
 */

import {
  LAYOUTS,
  NAME_MAX,
  PRAYER_METHODS,
  cleanName,
  dayToneOf,
  greetingOf,
  keepFocus,
  layoutOf,
  menuMove,
  methodFor,
  toFahrenheit,
} from "./SadimHomeRules.mjs";
import {
  PRAYERS,
  formatGregorian,
  formatHijri,
  formatNumber,
  formatTime,
  formatTimeParts,
  isRamadan,
  prayerTimes,
  qibla,
} from "./SadimHomeFormat.mjs";
import { barHeights } from "./SadimHomeProtection.mjs";

const TO_MAIN = "ActivityStream:ContentToMain";
const FROM_MAIN = "ActivityStream:MainToContent";
const ICONS = "chrome://newtab/content/sadim/icons/";
const BUILT_IN = "chrome://newtab/content/sadim/wallpaper.svg";

const state = {
  settings: null,
  firefox: null,
  image: null,
  protection: null,
  // An SShield action the page is waiting on ("check"), until the next state arrives
  busy: null,
  weather: null,
  here: null,
  news: null,
  // Nour's markets rows (SadimHomeFeed parseMarkets), shown under the news
  markets: null,
  private: false,
  // The visible search engines ({ id, name, icon }) and the default's id, from the parent
  engines: [],
  defaultId: null,
  cities: [],
  query: "",
};
let strings = {};
let locale = "en-US";
// News as the person last switched it, until a state from the parent agrees (a state sent before the click says
// otherwise and must not turn the switch back); null when they agree.
let newsWanted = null;

/** Hello, with whether this tab is on screen: the weather is asked for only for a visible new tab. */
function hello() {
  send({ kind: "hello", visible: document.visibilityState === "visible" });
}

function send(data) {
  RPMSendAsyncMessage(TO_MAIN, {
    type: "SADIM_HOME",
    data,
    meta: { from: "ActivityStream:Content", to: "ActivityStream:Main" },
  });
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) {
      continue;
    }
    if (key === "class") {
      node.className = value;
    } else if (key === "text") {
      node.textContent = value;
    } else if (key.startsWith("on")) {
      node.addEventListener(key.slice(2), value);
    } else if (key in node && typeof value !== "string") {
      node[key] = value;
    } else {
      node.setAttribute(key, value === true ? "" : value);
    }
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

/**
 * Puts `nodes` (elements and strings; null and false are skipped) in `part` only when they differ from what it shows,
 * compared by their markup. A state that changes nothing in a part leaves its elements, its focus and its pictures
 * alone, so the page never visibly rebuilds when one switch changes. Every handler on these elements is drawn from
 * what the markup shows, so equal markup means equal behaviour.
 */
function update(part, nodes) {
  const next = nodes.flat().filter(n => n !== null && n !== undefined && n !== false);
  const signature = next.map(n => (typeof n === "string" ? n : n.outerHTML)).join("\u0000");
  if (part.sadimSignature !== signature) {
    part.sadimSignature = signature;
    part.replaceChildren(...next);
  }
}

function icon(name, extra = "") {
  return el("span", { class: `sadim-icon ${extra}`, "aria-hidden": "true", style: `--icon: url("${ICONS}${name}.svg")` });
}

function t(id, args) {
  const text = strings[id] ?? id;
  return args ? text.replace(/\{\s*\$(\w+)\s*\}/g, (m, k) => (k in args ? args[k] : m)) : text;
}

function digits() {
  return state.settings?.digits ? "arab" : "latn";
}

function cityName(city) {
  return locale.startsWith("ar") ? city.ar || city.en : city.en;
}

// Elements, made once.

const root = el("div", { id: "sadim-home" });
const topbar = el("footer", { class: "sadim-topbar" });
/*
 * The day at the top (owner, 2026-12-15): one wide frame, the picture of the day or a flat tone for the hour, with the
 * greeting over the time, date and weather at its bottom inline start and the picture's credit at the other end. In
 * the source the greeting comes first, so a screen reader starts with it.
 */
const background = el("div", { class: "sadim-background", "aria-hidden": "true" });
const greetBlock = el("div", { class: "sadim-hero-greet" });
const clock = el("div", { class: "sadim-hero-day", role: "group" });
const heroPanel = el("div", { class: "sadim-hero-panel" }, greetBlock, clock);
const credit = el("p", { class: "sadim-credit" });
const hero = el("section", { class: "sadim-hero" }, background, heroPanel, credit);
// SShield's state beside what it did on your sites today, under the search box and whatever the switches open.
const shieldBlock = el("section", { class: "sadim-block sadim-block-shield" });
const sitesBlock = el("section", { class: "sadim-block sadim-block-sites" });
const protection = el("div", { class: "sadim-protection" }, shieldBlock, sitesBlock);
const switches = el("div", { class: "sadim-switches", role: "group" });
const customise = el("button", {
  class: "sadim-customise",
  type: "button",
  "aria-haspopup": "dialog",
  "aria-expanded": "false",
  onclick: () => openPanel(),
});
const cards = el("section", { class: "sadim-cards" });
const news = el("section", { class: "sadim-news", id: "sadim-news" });
const panel = el("dialog", { class: "sadim-panel" });
const engineButton = el("button", {
  class: "sadim-engine",
  type: "button",
  "aria-haspopup": "menu",
  "aria-expanded": "false",
  "aria-controls": "sadim-engine-menu",
  onclick: () => (engineMenu.hidden ? openEngineMenu() : closeEngineMenu(true)),
  onkeydown: e => {
    // Enter and Space open it as the button's click; ArrowDown too, as a native menu button.
    if (e.key === "ArrowDown" && engineMenu.hidden) {
      e.preventDefault();
      openEngineMenu();
    }
  },
});
const engineMenu = el("div", {
  class: "sadim-engine-menu",
  id: "sadim-engine-menu",
  role: "menu",
  "aria-labelledby": "sadim-engine-menu-title",
  hidden: true,
  onkeydown: e => engineMenuKey(e),
});
const enginePicker = el("div", { class: "sadim-engine-picker", hidden: true }, engineButton, engineMenu);

// The day's frame: the picture of the day, Sadim's own picture, or a flat tone for the hour, framed at the top.

function renderHero() {
  const s = state.settings;
  let url = null;
  if (s.background === "daily") {
    url = state.image?.url ?? BUILT_IN;
  } else if (s.background === "sadim") {
    url = BUILT_IN;
  }
  document.body.classList.toggle("sadim-image", !!url);
  background.hidden = !url;
  background.style.backgroundImage = url ? `url("${url}")` : "";
  // The credit is always shown under the picture it names (title, author, licence and source, as CC BY-SA asks)
  const image = s.background === "daily" ? state.image : null;
  const comma = t("sadim-home-credit-separator");
  const parts = image
    ? [
        el("span", { class: "sadim-visually-hidden", text: `${t("sadim-home-credit-label")}: ` }),
        el("a", { href: image.pageURL, rel: "noreferrer", text: image.title }),
        comma,
        t("sadim-home-credit-by", { author: image.author || t("sadim-home-credit-unknown") }),
        comma,
        image.licenceURL ? el("a", { href: image.licenceURL, rel: "noreferrer", text: image.licence }) : image.licence,
        comma,
        t("sadim-home-credit-source"),
      ]
    : [];
  update(credit, parts);
  credit.hidden = !image;
  hero.hidden = greetBlock.hidden && clock.hidden && !url;
}

// The clock card: the time, the Gregorian date and the Hijri date, each isolated so its digits keep their order.

function prayerSettings() {
  return { method: state.settings.method, madhab: state.settings.madhab };
}

function renderClock() {
  const s = state.settings;
  const now = new Date();
  const city = s.city || null;
  const lines = [];
  if (s.clock) {
    // As Nour's card: the figures left to right, isolated, then the day period smaller («3:32 ص», "3:32 AM")
    const { time, period } = formatTimeParts(now, locale, digits());
    lines.push(
      el(
        "time",
        { class: "sadim-time", datetime: now.toISOString() },
        el("bdi", { dir: "ltr", text: time }),
        period ? el("span", { class: "sadim-ampm", text: period }) : null
      )
    );
    lines.push(el("div", { class: "sadim-date" }, el("bdi", { text: formatGregorian(now, locale, digits()) })));
  }
  if (s.hijri) {
    lines.push(el("div", { class: "sadim-hijri" }, el("bdi", { text: formatHijri(now, locale, digits()) })));
  }
  if (s.ramadan && isRamadan(now, city?.tz)) {
    if (city) {
      const today = prayerTimes(city, prayerSettings(), now);
      const tomorrow = prayerTimes(city, prayerSettings(), new Date(now.getTime() + 86400000));
      const iftar = today.maghrib > now ? today.maghrib : tomorrow.maghrib;
      const suhoor = today.fajr > now ? today.fajr : tomorrow.fajr;
      lines.push(
        el(
          "div",
          { class: "sadim-ramadan" },
          el("span", { text: t("sadim-home-iftar", { time: formatTime(iftar, locale, digits(), city.tz) }) }),
          el("span", { text: t("sadim-home-suhoor", { time: formatTime(suhoor, locale, digits(), city.tz) }) })
        )
      );
    } else {
      lines.push(
        el("button", {
          class: "sadim-link",
          type: "button",
          text: t("sadim-home-ramadan-city"),
          onclick: () => openPanel("city"),
        })
      );
    }
  }
  // When (time, dates, Ramadan) and the sky side by side in the frame, wrapping under each other when narrow
  const sky = weatherLines();
  update(clock, [
    lines.length ? el("div", { class: "sadim-day-when" }, lines) : null,
    sky.length ? el("div", { class: "sadim-day-sky" }, sky) : null,
  ]);
  clock.hidden = !lines.length && !sky.length;
  clock.setAttribute("aria-label", t("sadim-home-clock-label"));
}

// Cards under the shortcuts.

function card(kind, title, ...body) {
  return el("article", { class: `sadim-card sadim-card-${kind}`, "aria-label": title }, el("h2", { text: title }), ...body);
}

const CONDITION_ICON = {
  clear: ["sun", "moon"],
  partly: ["cloud-sun", "cloud-moon"],
  cloudy: ["cloud", "cloud"],
  fog: ["cloud-fog", "cloud-fog"],
  rain: ["cloud-rain", "cloud-rain"],
  snow: ["cloud-snow", "cloud-snow"],
  thunder: ["cloud-lightning", "cloud-lightning"],
};

function temperature(celsius) {
  const f = state.settings.units === "f";
  const value = Math.round(f ? toFahrenheit(celsius) : celsius);
  // Isolated left to right, so "17°C" keeps its order inside an Arabic sentence.
  return `\u2066${formatNumber(value, locale, digits())}°${f ? "F" : "C"}\u2069`;
}

function chooseCity() {
  return el("button", { class: "sadim-link", type: "button", text: t("sadim-home-choose-city"), onclick: () => openPanel("city") });
}

/**
 * The weather under the date in the same block, as Nour's home draws it: the icon, the temperature and the sky; the
 * day's range; the place with a "change" link to the city picker. Drawn only with a reading; a failed call, a null
 * weather, the Weather switch off or a private or Tor window leaves the time and date alone.
 */
function weatherLines() {
  const w = state.settings.weather && !state.private ? state.weather : null;
  if (!w) {
    return [];
  }
  const condition = t(`sadim-home-weather-${w.condition}`);
  return [
    el(
      "p",
      { class: "sadim-weather-now" },
      icon(CONDITION_ICON[w.condition][w.night ? 1 : 0]),
      el("bdi", { class: "sadim-weather-temp", text: temperature(w.temp) }),
      el("span", { class: "sadim-weather-condition", text: condition })
    ),
    el(
      "p",
      { class: "sadim-weather-sky" },
      w.high !== null ? el("bdi", { text: t("sadim-home-weather-range", { high: temperature(w.high), low: temperature(w.low) }) }) : null
    ),
    el(
      "p",
      { class: "sadim-weather-place" },
      el("bdi", { text: state.here?.name ?? "" }),
      " · ",
      el("button", { class: "sadim-link", type: "button", text: t("sadim-home-weather-change"), onclick: () => openPanel("city") })
    ),
  ];
}

/**
 * The search engine button: the default engine's icon and a small chevron at the start of the search box, where
 * Firefox draws the engine's icon (home.css hides Firefox's and moves its words along). It opens a menu of the visible
 * engines, a check on the default, and Search settings. Picking an engine makes it the default for every window, as
 * Settings, Search does. Hidden in a private or Tor window, and when the search service gives no default.
 */
function renderEngine() {
  const engines = state.private ? [] : state.engines ?? [];
  const current = engines.find(engine => engine.id === state.defaultId) ?? null;
  enginePicker.hidden = !current;
  if (!current) {
    closeEngineMenu(false);
    return;
  }
  const label = t("sadim-home-engine-button", { engine: current.name });
  engineButton.setAttribute("aria-label", label);
  engineButton.title = label;
  update(engineButton, [engineIcon(current), icon("chevron-down", "sadim-engine-chevron")]);
  if (!engineMenu.hidden) {
    renderEngineMenu();
  }
}

/** The engine's own icon, or the search icon when it has none the page may show. */
function engineIcon(engine) {
  return engine.icon
    ? el("img", { class: "sadim-engine-icon", src: engine.icon, alt: "", draggable: "false" })
    : icon("search", "sadim-engine-icon");
}

function menuItems() {
  return [...engineMenu.querySelectorAll('[role="menuitemradio"], [role="menuitem"]')];
}

function renderEngineMenu() {
  const focused = engineMenu.contains(document.activeElement) ? menuItems().indexOf(document.activeElement) : -1;
  engineMenu.replaceChildren(
    el("p", { class: "sadim-engine-menu-title", id: "sadim-engine-menu-title", "aria-hidden": "true", text: t("sadim-home-engine-menu") }),
    ...(state.engines ?? []).map(engine =>
      el(
        "button",
        {
          class: "sadim-engine-item",
          type: "button",
          role: "menuitemradio",
          "aria-checked": String(engine.id === state.defaultId),
          tabindex: "-1",
          onclick: () => pickEngine(engine.id),
        },
        engineIcon(engine),
        el("span", { class: "sadim-engine-name", text: engine.name }),
        icon("check", "sadim-engine-check")
      )
    ),
    el("div", { class: "sadim-engine-separator", role: "separator" }),
    el(
      "button",
      {
        class: "sadim-engine-item sadim-engine-settings",
        type: "button",
        role: "menuitem",
        tabindex: "-1",
        onclick: () => {
          closeEngineMenu(true);
          send({ kind: "searchSettings" });
        },
      },
      el("span", { class: "sadim-engine-name", text: t("sadim-home-engine-settings") })
    )
  );
  if (focused >= 0) {
    menuItems()[Math.min(focused, menuItems().length - 1)]?.focus();
  }
}

/** Opens the menu under its button, the default engine focused, so the arrows start from the current choice. */
function openEngineMenu() {
  renderEngineMenu();
  engineMenu.hidden = false;
  engineButton.setAttribute("aria-expanded", "true");
  engineMenu.classList.remove("sadim-open");
  // The opening state is drawn first, then the open one, so the 150 ms opacity and move run once.
  requestAnimationFrame(() => requestAnimationFrame(() => engineMenu.classList.add("sadim-open")));
  const items = menuItems();
  (items.find(item => item.getAttribute("aria-checked") === "true") ?? items[0])?.focus();
}

function closeEngineMenu(returnFocus) {
  if (engineMenu.hidden) {
    return;
  }
  engineMenu.hidden = true;
  engineMenu.classList.remove("sadim-open");
  engineButton.setAttribute("aria-expanded", "false");
  if (returnFocus) {
    engineButton.focus();
  }
}

/** Arrows, Home, End and a first letter move (menuMove); Escape closes and returns focus; Tab closes and moves on. */
function engineMenuKey(e) {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    closeEngineMenu(true);
    return;
  }
  if (e.key === "Tab") {
    // Back to the button first, so Tab moves on from it, as from a native menu
    closeEngineMenu(true);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  const items = menuItems();
  const next = menuMove(e.key, items.indexOf(document.activeElement), items.length, items.map(item => item.textContent));
  if (next >= 0) {
    e.preventDefault();
    items[next].focus();
  }
}

function pickEngine(id) {
  closeEngineMenu(true);
  if (id !== state.defaultId) {
    // Shown at once; the parent's state follows when the search service has made it the default.
    state.defaultId = id;
    renderEngine();
    send({ kind: "engine", id });
  }
}

/**
 * The greeting, by the hour on this device, with the name typed in the customise panel when there is one; the frame's
 * plain tone follows the same hour (dayToneOf), with a fourth for the night.
 */
function renderGreeting() {
  const hour = new Date().getHours();
  const period = greetingOf(hour);
  const name = state.settings.name;
  // The name between isolates, so a Latin name keeps its place in an Arabic greeting and the other way round
  const text = name ? t(`sadim-home-greeting-named-${period}`, { name: `\u2068${name}\u2069` }) : t(`sadim-home-greeting-${period}`);
  update(greetBlock, [el("h1", { class: "sadim-greeting", text })]);
  greetBlock.hidden = !!state.private;
  hero.dataset.tone = dayToneOf(hour);
}

// The two protection blocks (SadimHomeProtection.mjs): SShield's state with the one thing to do about it and the sites
// where it is off; then what it stopped today on the sites you opened, and the week.

const SHIELD_ICON = {
  current: "shield-check",
  stale: "shield-check",
  expired: "shield-exclamation-point",
  none: "shield-exclamation-point",
  failed: "shield-exclamation-point",
  off: "shield-off",
  unavailable: "shield-exclamation-point",
};

function shieldAction(op) {
  send({ kind: "shield", op });
  if (op === "check" || op === "on") {
    state.busy = "check";
    renderShield();
  }
}

/** A number in the page's digits, isolated so it keeps its place beside Arabic words. */
function number(value) {
  return el("bdi", { class: "sadim-number", text: formatNumber(value, locale, digits()) });
}

function renderShield() {
  const p = state.settings.stats && !state.private ? state.protection : null;
  shieldBlock.hidden = !p;
  if (!p) {
    update(shieldBlock, []);
    return;
  }
  const level = p.level === "strict" ? t("sadim-home-shield-level-strict") : t("sadim-home-shield-level-standard");
  const detail =
    p.state === "current" || p.state === "stale"
      ? [level, p.issued ? t("sadim-home-shield-lists", { date: formatShortDate(p.issued) }) : null].filter(Boolean).join(" · ")
      : null;
  // A state that needs something gets one button for it; Settings is always a link at the head's end
  let action = null;
  if (state.busy === "check") {
    action = el("p", { class: "sadim-note", role: "status", text: t("sadim-home-shield-checking") });
  } else if (p.action) {
    action = el("button", {
      class: "sadim-action",
      type: "button",
      text: t(`sadim-home-shield-do-${p.action}`),
      onclick: () => shieldAction(p.action),
    });
  }
  const settings = el("button", { class: "sadim-link", type: "button", text: t("sadim-home-shield-settings"), onclick: () => send({ kind: "shield", op: "settings" }) });
  const exceptions = p.exceptions.length
    ? el(
        "div",
        { class: "sadim-exceptions" },
        el("h3", { text: t("sadim-home-shield-off-on") }),
        el(
          "ul",
          {},
          p.exceptions.map(x =>
            el(
              "li",
              {},
              el("bdi", { class: "sadim-site", text: x.site }),
              el("span", {
                class: "sadim-note",
                text: x.until ? t("sadim-home-shield-until", { time: formatTime(new Date(x.until), locale, digits()) }) : t("sadim-home-shield-always"),
              }),
              el("button", {
                class: "sadim-link",
                type: "button",
                text: t("sadim-home-shield-resume"),
                "aria-label": t("sadim-home-shield-resume-label", { site: x.site }),
                onclick: () => send({ kind: "shield", op: "resume", site: x.site }),
              })
            )
          )
        ),
        p.exceptionCount > p.exceptions.length
          ? el("p", { class: "sadim-note" }, t("sadim-home-shield-off-count"), " ", number(p.exceptionCount))
          : null
      )
    : null;
  shieldBlock.className = `sadim-block sadim-block-shield sadim-shield-${p.state}`;
  shieldBlock.setAttribute("aria-label", t("sadim-home-shield-title"));
  update(shieldBlock, [
    el(
      "div",
      { class: "sadim-shield-head" },
      icon(SHIELD_ICON[p.state], "sadim-shield-icon"),
      el(
        "div",
        {},
        el("h2", {}, el("bdi", { text: "SShield" }), " ", el("span", { class: "sadim-shield-state", text: t(`sadim-home-shield-${p.state}`) })),
        detail ? el("p", { class: "sadim-note", text: detail }) : null
      ),
      settings
    ),
    action,
    exceptions,
  ]);
}

/** A short date ("11 Dec", «١١ ديسمبر») for when SShield's lists were issued. */
function formatShortDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(`${locale}-u-nu-${digits()}`, { day: "numeric", month: "short" }).format(date);
}

function renderSites() {
  const p = state.settings.stats && !state.private ? state.protection : null;
  sitesBlock.hidden = !p;
  if (!p) {
    update(sitesBlock, []);
    return;
  }
  const today = p.today;
  const kinds = [
    ["ads", today.ads],
    ["trackers", today.trackers],
    ["dangerous", today.dangerous],
    ["other", today.other],
    ["cleaned", today.cleaned],
  ].filter(([, n]) => n > 0);
  const sites = p.sites.length
    ? el(
        "ol",
        { class: "sadim-sites", "aria-label": t("sadim-home-sites-list") },
        p.sites.map(row => el("li", {}, el("bdi", { class: "sadim-site", text: row.site }), number(row.stopped)))
      )
    : el("p", { class: "sadim-note", text: t("sadim-home-sites-empty") });
  const heights = barHeights(p.week);
  const weekday = new Intl.DateTimeFormat(`${locale}-u-nu-${digits()}`, { weekday: "short" });
  const week = el(
    "div",
    { class: "sadim-week" },
    el("p", { class: "sadim-week-head" }, el("span", { text: t("sadim-home-sites-week") }), number(p.weekStopped)),
    el(
      "ol",
      { class: "sadim-bars", "aria-label": t("sadim-home-sites-week") },
      p.week.map((d, i) => {
        const [y, m, day] = d.day.split("-").map(Number);
        const name = weekday.format(new Date(y, m - 1, day, 12));
        return el(
          "li",
          { class: i === p.week.length - 1 ? "sadim-today" : null, title: `${name}: ${formatNumber(d.stopped, locale, digits())}` },
          el("span", { class: "sadim-bar", style: `--bar: ${heights[i]}`, "aria-hidden": "true" }),
          el("span", { class: "sadim-visually-hidden" }, `${name}: `, number(d.stopped))
        );
      })
    )
  );
  const tracking = Object.entries(p.tracking).filter(([, n]) => n > 0);
  sitesBlock.setAttribute("aria-label", t("sadim-home-sites-title"));
  const parts = [
    el(
      "div",
      { class: "sadim-stopped" },
      el("h2", { text: t("sadim-home-sites-title") }),
      el("p", {}, el("span", { class: "sadim-visually-hidden", text: t("sadim-home-sites-stopped") }), number(today.stopped))
    ),
    kinds.length
      ? el(
          "ul",
          { class: "sadim-kinds" },
          kinds.map(([kind, n]) => el("li", { class: kind === "dangerous" ? "sadim-strong" : null }, el("span", { text: t(`sadim-home-kind-${kind}`) }), number(n)))
        )
      : null,
    el("div", { class: "sadim-sites-week" }, sites, week),
    tracking.length
      ? el(
          "p",
          { class: "sadim-note sadim-tracking" },
          el("span", { text: t("sadim-home-tracking-title") }),
          " ",
          ...tracking.flatMap(([kind, n], i) => [i ? t("sadim-home-credit-separator") : "", t(`sadim-home-tracking-${kind}`), " ", number(n)])
        )
      : null,
    el(
      "p",
      { class: "sadim-block-foot" },
      el("span", { class: "sadim-note", text: t("sadim-home-sites-local") }),
      el("button", { class: "sadim-link", type: "button", text: t("sadim-home-sites-report"), onclick: () => send({ kind: "protections" }) })
    ),
  ];
  update(sitesBlock, parts);
}

/**
 * Two quiet text switches under the search box, Shortcuts and News, off by default: Nour's words with a chevron that
 * turns while the section is shown. Each is a real button that says open or closed (aria-expanded) and names the
 * section it shows (aria-controls). The buttons are made once and only their state changes, so a click keeps focus
 * on the button that was clicked, whatever the parent sends afterwards.
 */
const SHORTCUTS_ID = "sadim-shortcuts";
function quietSwitch(id, label, controls, onToggle) {
  return el(
    "button",
    {
      class: "sadim-switch",
      type: "button",
      id,
      "aria-expanded": "false",
      "aria-controls": controls,
      onclick: e => onToggle(e.currentTarget.getAttribute("aria-expanded") !== "true"),
    },
    el("span", { text: label }),
    icon("chevron-down")
  );
}

function renderSwitches() {
  if (!switches.childElementCount) {
    switches.append(
      quietSwitch("sadim-switch-shortcuts", t("sadim-home-shortcuts"), SHORTCUTS_ID, showShortcuts),
      quietSwitch("sadim-switch-news", t("sadim-home-news"), news.id, showNews)
    );
    switches.setAttribute("aria-label", t("sadim-home-blocks"));
  }
  const [shortcutsSwitch, newsSwitch] = switches.children;
  shortcutsSwitch.setAttribute("aria-expanded", String(!!state.firefox.topsites));
  newsSwitch.setAttribute("aria-expanded", String(!!state.settings.news));
  switches.hidden = !!state.private;
}

/** Firefox draws the shortcuts itself when its pref changes; the switch says so at once. */
function showShortcuts(on) {
  state.firefox.topsites = on;
  renderSwitches();
  send({ kind: "firefox", name: "feeds.topsites", value: on });
}

/**
 * News opens where it is asked for, at once (owner, 2026-12-15): the switch, the panel's toggle and the list change
 * before the parent answers, the list saying Nour's stories are on their way until they come. Before, the page waited
 * for the parent's whole state (the news fetched, then the engines and SShield read) and then drew every block again,
 * which looked like the page reloading.
 */
function showNews(on) {
  newsWanted = on;
  state.settings.news = on;
  renderSwitches();
  renderCards();
  place();
  rerenderPanel();
  set("news", on);
}

function prayerCard() {
  const s = state.settings;
  if (!s.city) {
    return card("prayer", t("sadim-home-prayer-title"), chooseCity());
  }
  const now = new Date();
  const times = prayerTimes(s.city, prayerSettings(), now);
  const rows = PRAYERS.map(name =>
    el(
      "li",
      { class: name === times.next ? "sadim-next" : null, "aria-current": name === times.next ? "time" : null },
      el("span", { text: t(`sadim-home-prayer-${name}`) }),
      el("time", { text: formatTime(times[name], locale, digits(), s.city.tz) })
    )
  );
  const bearing = qibla(s.city);
  return card(
    "prayer",
    t("sadim-home-prayer-title"),
    el("p", { class: "sadim-note", text: cityName(s.city) }),
    el("ol", { class: "sadim-prayers" }, rows),
    el(
      "p",
      { class: "sadim-qibla" },
      el("span", { class: "sadim-icon sadim-needle", "aria-hidden": "true", style: `--icon: url("${ICONS}navigation-2.svg"); rotate: ${bearing}deg` }),
      el("span", { text: t("sadim-home-qibla", { degrees: formatNumber(bearing, locale, digits()) }) })
    ),
    el("p", { class: "sadim-note", text: t(`sadim-home-method-${methodFor(s.method, s.city.cc)}`) })
  );
}

/** A market's day, `YYYY-MM-DD` as its source gives it, as a short date in the page's digits; never moved by the time zone. */
function formatDay(day) {
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(`${locale}-u-nu-${digits()}`, { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
}

/** Nour's markets under the news: name, figure, change with its direction in words, then the day and the source. */
function marketsList(rows, heading) {
  const fixed = places => ({ minimumFractionDigits: places, maximumFractionDigits: places });
  const items = rows.map(row => {
    const value = formatNumber(row.value, locale, digits(), fixed(row.decimals)) + (row.percent ? "%" : "");
    // A percent change when Nour gives one; a yield's change is in points, as Nour sends it
    const change =
      row.changePct !== null
        ? `${formatNumber(row.changePct, locale, digits(), { ...fixed(2), signDisplay: "exceptZero" })}%`
        : row.change !== null
          ? formatNumber(row.change, locale, digits(), { ...fixed(row.decimals), signDisplay: "exceptZero" })
          : null;
    return el(
      "li",
      {},
      el("bdi", { class: "sadim-market-name", title: row.name || null, text: row.short }),
      el(
        "span",
        { class: "sadim-market-figure" },
        el("bdi", { class: "sadim-number", text: value }),
        change
          ? el(
              "span",
              { class: "sadim-market-change" },
              row.direction ? el("span", { class: "sadim-visually-hidden", text: t(`sadim-home-markets-${row.direction}`) }) : null,
              el("bdi", { text: change })
            )
          : null
      ),
      // The day, then who published it, each isolated: a Latin source name keeps its order in Arabic
      el("span", { class: "sadim-note" }, el("bdi", { text: formatDay(row.asOf) }), row.source ? " · " : null, row.source ? el("bdi", { text: row.source }) : null)
    );
  });
  return [
    el(heading, { class: "sadim-markets-title", text: t("sadim-home-markets-title") }),
    el("ul", { class: "sadim-markets" }, items),
    el("p", { class: "sadim-note", text: t("sadim-home-markets-note") }),
  ];
}

function renderCards() {
  const s = state.settings;
  const list = [s.prayer && prayerCard()].filter(Boolean);
  update(cards, list);
  cards.hidden = !list.length;
  /*
   * Nour's news and markets, under the switches as soon as News is on: the stories, each a whole row that takes a tone
   * on hover; while they are on their way (the parent has none yet: null) a note says so, and when Nour has none
   * another note says that, so the switch always opens something.
   */
  const on = s.news && !state.private;
  const stories = on ? state.news ?? [] : [];
  const markets = on ? state.markets ?? [] : [];
  const waiting = on && state.news === null;
  update(news, [
    on ? el("h2", { text: t("sadim-home-news-title") }) : null,
    stories.length
      ? el(
          "ul",
          { class: "sadim-stories" },
          stories.map(story =>
            el(
              "li",
              {},
              el(
                "a",
                { class: "sadim-story", href: story.url, rel: "noreferrer" },
                el("span", { class: "sadim-story-title", text: story.title }),
                el("span", { class: "sadim-note", text: story.site })
              )
            )
          )
        )
      : null,
    on && !stories.length
      ? el("p", { class: "sadim-note sadim-news-state", role: "status", text: t(waiting ? "sadim-home-news-loading" : "sadim-home-news-empty") })
      : null,
    markets.length ? marketsList(markets, "h3") : null,
  ]);
  news.hidden = !on;
}

/**
 * Keep the day's frame at the top of the page, before Firefox's own page, the two switches just under the search box,
 * and after the shortcuts the news (where its switch opens it), the cards and the protection blocks, inside Firefox's
 * content column, whatever React re-renders.
 */
function place() {
  const app = document.getElementById("root");
  if (app && hero.nextElementSibling !== app) {
    app.before(hero);
  }
  const content = document.querySelector("#root main.content");
  if (!content) {
    if (news.parentNode !== root) {
      root.append(news, cards, protection);
    }
    return;
  }
  const box = content.querySelector(":scope > .search-wrapper, :scope > div:has(.search-handoff-button, .search-inner-wrapper)");
  if (box && box.nextElementSibling !== switches) {
    box.after(switches);
  }
  // Inside the search box's wrapper, which React renders empty and Firefox's search element is added to, so the
  // button sits over the box's start and follows it when the box sticks to the top.
  const inner = box?.querySelector(".search-inner-wrapper");
  if (inner && enginePicker.parentNode !== inner) {
    inner.append(enginePicker);
  }
  const anchor = content.querySelector(":scope > .top-sites, :scope > section.top-sites, :scope > div:has(> .top-sites)");
  const shortcuts = content.querySelector("section.top-sites");
  if (shortcuts && shortcuts.id !== SHORTCUTS_ID) {
    shortcuts.id = SHORTCUTS_ID;
  }
  // With neither, at the column's end; never placed after one of its own, which would move them on every mutation
  const after = anchor ?? (switches.parentNode === content ? switches : null);
  const placed =
    news.parentNode === content &&
    news.nextElementSibling === cards &&
    cards.nextElementSibling === protection &&
    (after ? after.nextElementSibling === news : !protection.nextElementSibling);
  if (!placed) {
    if (after) {
      after.after(news, cards, protection);
    } else {
      content.append(news, cards, protection);
    }
  }
}

// The customise panel.

function toggle(id, label, pressed, onToggle, description) {
  return el("moz-toggle", {
    id,
    label,
    description: description || null,
    pressed: !!pressed,
    ontoggle: e => onToggle(e.target.pressed),
  });
}

function set(name, value) {
  send({ kind: "set", name, value });
  // A new switch or city needs a new reading; the panel is open, so this tab is on screen.
  if (name === "weather" || name === "city") {
    hello();
  }
}

function radioGroup(name, label, value, options, onChange) {
  return el(
    "moz-radio-group",
    { name, label, value, onchange: e => onChange(e.currentTarget.value) },
    options.map(([v, l, d]) => el("moz-radio", { value: v, label: l, description: d || null, checked: v === value }))
  );
}

function select(id, label, value, options, onChange) {
  return el(
    "moz-select",
    { id, label, value: String(value), onchange: e => onChange(e.target.value) },
    options.map(([v, l]) => el("moz-option", { value: String(v), label: l }))
  );
}

function cityPicker() {
  const s = state.settings;
  const input = el("moz-input-search", {
    id: "sadim-city-search",
    label: t("sadim-home-city-label"),
    placeholder: t("sadim-home-city-placeholder"),
    value: state.query,
    oninput: e => {
      state.query = e.target.value;
      send({ kind: "cities", query: state.query });
    },
  });
  const results = el(
    "ul",
    { class: "sadim-cities", "aria-label": t("sadim-home-city-results") },
    state.cities.map(city =>
      el(
        "li",
        {},
        el("button", {
          type: "button",
          text: `${cityName(city)}, ${new Intl.DisplayNames([locale], { type: "region" }).of(city.cc)}`,
          onclick: () => {
            state.query = "";
            state.cities = [];
            set("city", city);
          },
        })
      )
    )
  );
  const current = s.city
    ? el(
        "p",
        { class: "sadim-city-current" },
        el("span", { text: t("sadim-home-city-current", { city: cityName(s.city) }) }),
        el("button", { class: "sadim-link", type: "button", text: t("sadim-home-city-clear"), onclick: () => set("city", "") })
      )
    : el("p", { class: "sadim-note", text: t("sadim-home-city-none") });
  return el("div", { class: "sadim-city", id: "sadim-city" }, current, input, results, el("p", { class: "sadim-note", text: t("sadim-home-city-source") }));
}

function renderPanel() {
  const s = state.settings;
  const ff = state.firefox;
  const layout = layoutOf(s);
  const needsCity = s.weather || s.prayer || s.ramadan;
  const parts = [
    el(
      "div",
      { class: "sadim-panel-head" },
      el("h2", { id: "sadim-panel-title", text: t("sadim-home-panel-title") }),
      el("moz-button", {
        type: "icon ghost",
        iconsrc: "chrome://global/skin/icons/close.svg",
        title: t("sadim-home-panel-close"),
        "aria-label": t("sadim-home-panel-close"),
        onclick: () => closePanel(),
      })
    ),
    radioGroup(
      "sadim-layout",
      t("sadim-home-layout"),
      layout,
      Object.keys(LAYOUTS).map(name => [name, t(`sadim-home-layout-${name}`), t(`sadim-home-layout-${name}-description`)]),
      value => send({ kind: "layout", layout: value })
    ),
    layout === "custom" ? el("p", { class: "sadim-note", text: t("sadim-home-layout-custom") }) : null,
    radioGroup(
      "sadim-background",
      t("sadim-home-background"),
      s.background,
      [
        ["daily", t("sadim-home-background-daily"), t("sadim-home-background-daily-description")],
        ["plain", t("sadim-home-background-plain")],
        ["sadim", t("sadim-home-background-sadim")],
      ],
      value => set("background", value)
    ),
    el("moz-input-text", {
      id: "sadim-name",
      label: t("sadim-home-name"),
      description: t("sadim-home-name-description"),
      value: s.name,
      maxlength: String(NAME_MAX),
      onchange: e => {
        const name = cleanName(e.target.value);
        e.target.value = name;
        set("name", name);
      },
    }),
    // What the page shows by default, then what it adds only when asked, then the regional blocks (off everywhere)
    el("h3", { text: t("sadim-home-blocks") }),
    toggle("sadim-toggle-mark", t("sadim-home-mark"), ff.mark, v => send({ kind: "firefox", name: "hideLogo", value: !v }), t("sadim-home-mark-description")),
    toggle("sadim-toggle-clock", t("sadim-home-clock"), s.clock, v => set("clock", v), t("sadim-home-clock-description")),
    toggle("sadim-toggle-weather", t("sadim-home-weather"), s.weather, v => set("weather", v), t("sadim-home-weather-description")),
    s.weather
      ? select("sadim-units", t("sadim-home-units"), s.units, [["c", t("sadim-home-units-c")], ["f", t("sadim-home-units-f")]], v =>
          set("units", v)
        )
      : null,
    toggle("sadim-toggle-stats", t("sadim-home-stats"), s.stats, v => set("stats", v), t("sadim-home-stats-description")),
    el("h3", { text: t("sadim-home-optional") }),
    el("p", { class: "sadim-note", text: t("sadim-home-optional-description") }),
    toggle("sadim-toggle-news", t("sadim-home-news"), s.news, showNews, t("sadim-home-news-description")),
    toggle("sadim-toggle-shortcuts", t("sadim-home-shortcuts"), ff.topsites, showShortcuts, t("sadim-home-shortcuts-description")),
    ff.topsites
      ? select(
          "sadim-rows",
          t("sadim-home-shortcuts-rows"),
          ff.rows,
          [1, 2, 3, 4].map(n => [n, formatNumber(n, locale, digits())]),
          v => send({ kind: "firefox", name: "topSitesRows", value: Number(v) })
        )
      : null,
    ff.topsites && ff.sponsoredAvailable
      ? toggle("sadim-toggle-sponsored", t("sadim-home-sponsored"), ff.sponsored, v =>
          send({ kind: "firefox", name: "showSponsoredTopSites", value: v })
        )
      : null,
    el("h3", { text: t("sadim-home-regional") }),
    toggle("sadim-toggle-hijri", t("sadim-home-hijri"), s.hijri, v => set("hijri", v), t("sadim-home-hijri-description")),
    toggle("sadim-toggle-prayer", t("sadim-home-prayer"), s.prayer, v => set("prayer", v), t("sadim-home-prayer-description")),
    s.prayer
      ? select("sadim-method", t("sadim-home-method"), s.method, PRAYER_METHODS.map(m => [m, t(`sadim-home-method-${m}`)]), v => set("method", v))
      : null,
    s.prayer
      ? select("sadim-madhab", t("sadim-home-madhab"), s.madhab, [["shafi", t("sadim-home-madhab-shafi")], ["hanafi", t("sadim-home-madhab-hanafi")]], v =>
          set("madhab", v)
        )
      : null,
    toggle("sadim-toggle-ramadan", t("sadim-home-ramadan"), s.ramadan, v => set("ramadan", v), t("sadim-home-ramadan-description")),
    toggle("sadim-toggle-digits", t("sadim-home-digits"), s.digits === true, v => set("digits", v), t("sadim-home-digits-description")),
    s.news
      ? toggle("sadim-toggle-markets-regional", t("sadim-home-markets-regional"), s.marketsRegional, v => set("marketsRegional", v), t("sadim-home-markets-regional-description"))
      : null,
    needsCity ? cityPicker() : null,
    el(
      "div",
      { class: "sadim-panel-foot" },
      el("button", { class: "sadim-link", type: "button", text: t("sadim-home-more-settings"), onclick: () => sendFirefox("SETTINGS_OPEN") })
    ),
  ];
  panel.replaceChildren(...parts.filter(Boolean));
}


/** A Firefox new tab action (Firefox's own SETTINGS_OPEN, which its customise panel sends). */
function sendFirefox(type) {
  RPMSendAsyncMessage(TO_MAIN, { type, meta: { from: "ActivityStream:Content", to: "ActivityStream:Main" } });
}

function openPanel(section) {
  renderPanel();
  if (!panel.open) {
    panel.showModal();
    customise.setAttribute("aria-expanded", "true");
    panel.classList.remove("sadim-open");
    // The opening state is drawn first, then the open one, so the 150 ms opacity and move run once.
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add("sadim-open")));
  }
  const target = section === "city" ? panel.querySelector("#sadim-city-search") : panel.querySelector("moz-radio-group");
  target?.scrollIntoView({ block: "nearest" });
  target?.focus();
}

function closePanel() {
  panel.classList.remove("sadim-open");
  panel.close();
}

panel.addEventListener("close", () => {
  customise.setAttribute("aria-expanded", "false");
  customise.focus();
});
// A click on the backdrop closes the panel, as Firefox's own customise panel does.
panel.addEventListener("click", e => {
  if (e.target === panel) {
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      closePanel();
    }
  }
});

function rerenderPanel() {
  if (!panel.open || !stringsReady) {
    return;
  }
  const focusedId = document.activeElement?.id;
  renderPanel();
  const again = focusedId && panel.querySelector(`#${CSS.escape(focusedId)}`);
  if (again) {
    again.focus();
  }
}

// Everything, from the latest state.

let stringsReady = false;

function render() {
  if (!state.settings || !stringsReady) {
    return;
  }
  document.documentElement.toggleAttribute("sadim-home-ready", true);
  document.body.classList.toggle("sadim-private", !!state.private);
  customise.hidden = !!state.private;
  renderClock();
  renderGreeting();
  renderHero();
  renderShield();
  renderSites();
  protection.hidden = shieldBlock.hidden && sitesBlock.hidden;
  renderSwitches();
  renderEngine();
  renderCards();
  place();
}

async function start() {
  await document.l10n.ready;
  locale = document.documentElement.lang || "en-US";
  const messages = await document.l10n.formatValues(STRING_IDS.map(id => ({ id })));
  strings = Object.fromEntries(STRING_IDS.map((id, i) => [id, messages[i]]));
  // A labelled button (owner, 2026-12-15), so the panel and the blocks it adds are easy to find
  customise.title = t("sadim-home-customise");
  customise.append(icon("settings"), el("span", { text: t("sadim-home-customise-button") }));
  panel.setAttribute("aria-labelledby", "sadim-panel-title");
  hero.setAttribute("aria-label", t("sadim-home-top-label"));
  cards.hidden = true;
  news.hidden = true;
  protection.hidden = true;
  cards.setAttribute("aria-label", t("sadim-home-cards-label"));
  // The engine menu closes on a click outside it or when focus leaves it, as a native menu does.
  document.addEventListener("pointerdown", e => !enginePicker.contains(e.target) && closeEngineMenu(false));
  enginePicker.addEventListener("focusout", e => e.relatedTarget && !enginePicker.contains(e.relatedTarget) && closeEngineMenu(false));
  topbar.append(customise);
  // Before Firefox's page, so the customise panel is reached early by keyboard
  root.append(topbar, panel);
  document.body.append(root);

  stringsReady = true;
  render();
  openFromAddress();

  new MutationObserver(() => state.settings && place()).observe(document.getElementById("root"), {
    childList: true,
    subtree: true,
  });
  // The clock moves on the minute; the dates and prayer times follow.
  const tick = () => {
    if (state.settings) {
      keepFocus(document, [clock, greetBlock, cards, news], () => {
        renderClock();
        renderGreeting();
        renderHero();
        if (state.settings.prayer) {
          renderCards();
          place();
        }
      });
    }
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  };
  tick();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      hello();
    }
  });
}

const STRING_IDS = [
  "sadim-home-customise",
  "sadim-home-customise-button",
  "sadim-home-clock-label",
  "sadim-home-cards-label",
  "sadim-home-credit-by",
  "sadim-home-credit-separator",
  "sadim-home-credit-unknown",
  "sadim-home-credit-source",
  "sadim-home-iftar",
  "sadim-home-suhoor",
  "sadim-home-ramadan-city",
  "sadim-home-top-label",
  ...["morning", "afternoon", "evening"].map(p => `sadim-home-greeting-named-${p}`),
  "sadim-home-shield-title",
  ...["current", "stale", "expired", "none", "failed", "off", "unavailable"].map(st => `sadim-home-shield-${st}`),
  "sadim-home-shield-level-standard",
  "sadim-home-shield-level-strict",
  "sadim-home-shield-lists",
  "sadim-home-shield-checking",
  "sadim-home-shield-do-on",
  "sadim-home-shield-do-check",
  "sadim-home-shield-settings",
  "sadim-home-shield-off-on",
  "sadim-home-shield-off-count",
  "sadim-home-shield-until",
  "sadim-home-shield-always",
  "sadim-home-shield-resume",
  "sadim-home-shield-resume-label",
  "sadim-home-sites-title",
  "sadim-home-sites-stopped",
  "sadim-home-sites-list",
  "sadim-home-sites-empty",
  "sadim-home-sites-week",
  "sadim-home-sites-local",
  "sadim-home-sites-report",
  ...["ads", "trackers", "dangerous", "other", "cleaned"].map(k => `sadim-home-kind-${k}`),
  "sadim-home-tracking-title",
  ...["trackers", "cookies", "cryptominers", "fingerprinters", "social"].map(k => `sadim-home-tracking-${k}`),
  "sadim-home-name",
  "sadim-home-name-description",
  "sadim-home-weather-title",
  "sadim-home-weather-clear",
  "sadim-home-weather-partly",
  "sadim-home-weather-cloudy",
  "sadim-home-weather-fog",
  "sadim-home-weather-rain",
  "sadim-home-weather-snow",
  "sadim-home-weather-thunder",
  "sadim-home-weather-range",
  "sadim-home-weather-change",
  "sadim-home-greeting-morning",
  "sadim-home-greeting-afternoon",
  "sadim-home-greeting-evening",
  "sadim-home-credit-label",
  "sadim-home-choose-city",
  "sadim-home-prayer-title",
  ...PRAYERS.map(p => `sadim-home-prayer-${p}`),
  "sadim-home-qibla",
  "sadim-home-news-title",
  "sadim-home-news-loading",
  "sadim-home-news-empty",
  "sadim-home-markets-title",
  "sadim-home-markets-up",
  "sadim-home-markets-down",
  "sadim-home-markets-flat",
  "sadim-home-markets-note",
  "sadim-home-city-label",
  "sadim-home-city-placeholder",
  "sadim-home-city-results",
  "sadim-home-city-current",
  "sadim-home-city-clear",
  "sadim-home-city-none",
  "sadim-home-city-source",
  "sadim-home-panel-title",
  "sadim-home-panel-close",
  "sadim-home-layout",
  ...Object.keys(LAYOUTS).flatMap(n => [`sadim-home-layout-${n}`, `sadim-home-layout-${n}-description`]),
  "sadim-home-layout-custom",
  "sadim-home-background",
  "sadim-home-background-daily",
  "sadim-home-background-daily-description",
  "sadim-home-background-plain",
  "sadim-home-background-sadim",
  "sadim-home-blocks",
  "sadim-home-optional",
  "sadim-home-optional-description",
  "sadim-home-mark",
  "sadim-home-mark-description",
  "sadim-home-shortcuts",
  "sadim-home-shortcuts-description",
  "sadim-home-shortcuts-rows",
  "sadim-home-sponsored",
  "sadim-home-clock",
  "sadim-home-clock-description",
  "sadim-home-stats",
  "sadim-home-stats-description",
  "sadim-home-weather",
  "sadim-home-weather-description",
  "sadim-home-units",
  "sadim-home-units-c",
  "sadim-home-units-f",
  "sadim-home-news",
  "sadim-home-news-description",
  "sadim-home-regional",
  "sadim-home-hijri",
  "sadim-home-hijri-description",
  "sadim-home-prayer",
  "sadim-home-prayer-description",
  "sadim-home-method",
  ...PRAYER_METHODS.map(m => `sadim-home-method-${m}`),
  "sadim-home-madhab",
  "sadim-home-madhab-shafi",
  "sadim-home-madhab-hanafi",
  "sadim-home-ramadan",
  "sadim-home-ramadan-description",
  "sadim-home-digits",
  "sadim-home-digits-description",
  "sadim-home-markets-regional",
  "sadim-home-markets-regional-description",
  "sadim-home-more-settings",
  "sadim-home-engine-button",
  "sadim-home-engine-menu",
  "sadim-home-engine-settings",
];

// Listen before anything else, so a reply is never missed. The page's first hello can reach the parent before the
// new tab's feeds exist (they start with the first new tab); Firefox's own first state arriving means they do, so the
// page asks again then.
RPMAddMessageListener(FROM_MAIN, ({ data: action }) => {
  if (action?.type === "NEW_TAB_INITIAL_STATE" && !state.settings) {
    hello();
    return;
  }
  if (action?.type !== "SADIM_HOME_STATE") {
    return;
  }
  if (action.data.cities) {
    if (action.data.query === state.query) {
      state.cities = action.data.cities;
      rerenderPanel();
    }
    return;
  }
  const first = !state.settings;
  Object.assign(state, action.data);
  state.busy = null;
  if (newsWanted !== null && !state.private) {
    if (state.settings.news === newsWanted) {
      newsWanted = null;
    } else {
      state.settings.news = newsWanted;
    }
  }
  render();
  rerenderPanel();
  if (first) {
    openFromAddress();
  }
});

/** Settings, Home links to about:home#sadim-customize (patches/0122), which opens this panel. */
function openFromAddress() {
  if (stringsReady && state.settings && location.hash === "#sadim-customize" && !panel.open) {
    openPanel();
  }
}
window.addEventListener("hashchange", openFromAddress);
hello();

start().catch(e => console.error("Sadim home", e));
