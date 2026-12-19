/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's home page on Firefox's new tab (internal home-page notes, section 8; internal identity notes, New tab).
 * By default (the internal new-tab-hero decision, owner 2026-12-17): the picture of the day behind everything, and only
 * the Sadim mark and Firefox's search box in the middle. Every block is a quiet card in one row at the bottom: Today
 * (the time, the date and the weather), SShield's weekly count, Where you left off (Read later and closed tabs, shown once
 * there is one), prayer times in MENA once turned on, and Headlines from Nour, which is off and offers its own switch. Each card is one switch behind the customise button at the top inline end,
 * where the shortcuts are too. The picture's credit sits behind an info button. Firefox's React page keeps the Sadim
 * mark, the search box and the shortcuts; this module adds its own elements beside them and never edits Firefox's.
 *
 * It runs in the new tab's content process and only talks to SadimHomeFeed in the parent, through the page's own
 * activity-stream channel. Nothing here fetches from the network.
 *
 * Motion (docs/DESIGN.md, Motion): nothing animates on load. The panel opens from its button with a 150 ms opacity
 * and 4 px move, and closes at once; instant with reduced motion.
 */

import { LAYOUTS, PRAYER_METHODS, keepFocus, layoutOf, methodFor, resumeRows, resumeWhen, toFahrenheit } from "./SadimHomeRules.mjs";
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

const TO_MAIN = "ActivityStream:ContentToMain";
const FROM_MAIN = "ActivityStream:MainToContent";
const ICONS = "chrome://newtab/content/sadim/icons/";
const BUILT_IN = "chrome://newtab/content/sadim/wallpaper.svg";

const state = {
  settings: null,
  // Whether the region is in MENA: the Regional switches and cards show only then (SadimHomeFeed).
  regional: false,
  // The number of the state drawn: a state from the feed with a lower one is older and is dropped.
  seq: 0,
  firefox: null,
  image: null,
  shield: null,
  weather: null,
  here: null,
  news: null,
  resume: null,
  private: false,
  cities: [],
  query: "",
};
let strings = {};
let locale = "en-US";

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
const background = el("div", { class: "sadim-background", "aria-hidden": "true" });
const topbar = el("header", { class: "sadim-topbar" });
const gear = el("button", {
  class: "sadim-gear",
  type: "button",
  "aria-haspopup": "dialog",
  "aria-expanded": "false",
  onclick: () => openPanel(),
});
const cards = el("section", { class: "sadim-cards" });
const creditButton = el("button", {
  class: "sadim-credit-button",
  type: "button",
  "aria-expanded": "false",
  "aria-controls": "sadim-credit-text",
  onclick: () => toggleCredit(),
});
const creditText = el("p", { class: "sadim-credit-text", id: "sadim-credit-text" });
const credit = el("div", { class: "sadim-credit" }, creditButton, creditText);
const panel = el("dialog", { class: "sadim-panel" });

// The background: the picture of the day, Sadim's own picture, or the page's plain surface.

function renderBackground() {
  const s = state.settings;
  let url = null;
  if (s.background === "daily") {
    url = state.image?.url ?? BUILT_IN;
  } else if (s.background === "sadim") {
    url = BUILT_IN;
  }
  document.body.classList.toggle("sadim-image", !!url);
  background.style.backgroundImage = url ? `url("${url}")` : "";
  creditText.replaceChildren();
  if (s.background === "daily" && state.image) {
    const image = state.image;
    const licence = image.licenceURL
      ? el("a", { href: image.licenceURL, rel: "noreferrer", text: image.licence })
      : image.licence;
    const comma = t("sadim-home-credit-separator");
    creditText.append(
      el("a", { href: image.pageURL, rel: "noreferrer", text: image.title }),
      comma,
      // Each piece isolated, so a Latin name and licence keep their place in an Arabic credit
      el("bdi", { text: t("sadim-home-credit-by", { author: `\u2068${image.author || t("sadim-home-credit-unknown")}\u2069` }) }),
      comma,
      licence,
      comma,
      t("sadim-home-credit-source")
    );
  } else if (url === BUILT_IN) {
    // Sadim's own picture has a credit too, so the info button always answers "where is this from?"
    creditText.append(t("sadim-home-credit-sadim"));
  }
  const hidden = !creditText.childNodes.length;
  if (credit.hidden !== hidden) {
    credit.hidden = hidden;
    // Whether the button needs to rise above the cards
    measureCards();
  }
}

/** The credit opens from its info button on a click or on keyboard focus, and closes with Escape or a second click. */
function toggleCredit(open = creditButton.getAttribute("aria-expanded") !== "true") {
  creditButton.setAttribute("aria-expanded", String(open));
}

// The cards in the row at the bottom, each with its icon and title.

function card(kind, title, iconName, ...body) {
  return el(
    "article",
    { class: `sadim-card sadim-card-${kind}`, "aria-label": title },
    el("h2", {}, icon(iconName), title),
    ...body
  );
}

function prayerSettings() {
  return { method: state.settings.method, madhab: state.settings.madhab };
}

/**
 * Today: the time large, the dates under it, the weather ("17°C Partly cloudy, Cairo") and Ramadan's times, each
 * isolated so its digits keep their order. The weather is drawn only with a reading; a failed call, a null weather,
 * the Weather switch off or a private or Tor window leaves the card without it, and the card goes when it is empty.
 */
function todayCard() {
  const s = state.settings;
  const now = new Date();
  const city = s.city || null;
  const parts = [];
  const day = [];
  if (s.clock) {
    // The figures left to right, isolated, then the day period at the heading's size («9:41 ص», "9:41 AM")
    const { time, period } = formatTimeParts(now, locale, digits());
    parts.push(
      el(
        "time",
        { class: "sadim-figure sadim-time", datetime: now.toISOString() },
        el("bdi", { dir: "ltr", text: time }),
        period ? el("span", { class: "sadim-ampm", text: period }) : null
      )
    );
    day.push(el("bdi", { text: formatGregorian(now, locale, digits()) }));
  }
  if (s.hijri) {
    day.push(el("bdi", { class: "sadim-hijri", text: formatHijri(now, locale, digits()) }));
  }
  if (day.length) {
    parts.push(el("p", { class: "sadim-dates" }, day.flatMap((d, i) => (i ? [" · ", d] : [d]))));
  }
  const w = s.weather && !state.private ? state.weather : null;
  if (w) {
    const place = state.here?.name ?? "";
    parts.push(
      el(
        "p",
        { class: "sadim-weather", "aria-label": t("sadim-home-weather-title") },
        icon(CONDITION_ICON[w.condition][w.night ? 1 : 0]),
        el("bdi", {
          text: t(place ? "sadim-home-weather-line" : "sadim-home-weather-line-noplace", {
            temp: temperature(w.temp),
            condition: t(`sadim-home-weather-${w.condition}`),
            place,
          }),
        })
      )
    );
  }
  if (s.ramadan && isRamadan(now, city?.tz)) {
    const ramadan = el("p", { class: "sadim-ramadan" });
    if (city) {
      const today = prayerTimes(city, prayerSettings(), now);
      const tomorrow = prayerTimes(city, prayerSettings(), new Date(now.getTime() + 86400000));
      const iftar = today.maghrib > now ? today.maghrib : tomorrow.maghrib;
      const suhoor = today.fajr > now ? today.fajr : tomorrow.fajr;
      ramadan.append(
        el("span", { text: t("sadim-home-iftar", { time: formatTime(iftar, locale, digits(), city.tz) }) }),
        el("span", { text: t("sadim-home-suhoor", { time: formatTime(suhoor, locale, digits(), city.tz) }) })
      );
    } else {
      ramadan.append(
        el("button", { class: "sadim-link", type: "button", text: t("sadim-home-ramadan-city"), onclick: () => openPanel("city") })
      );
    }
    parts.push(ramadan);
  }
  return parts.length ? card("today", t("sadim-home-today-title"), "calendar", ...parts) : null;
}

/**
 * SShield (owner, 2026-12-17): what SShield blocked this week or, by the customise panel's choice, in total, counted
 * on the device by SShield itself
 * (components/sadimshield/SadimShieldCount.sys.mjs). The number of ads and trackers large, a plain line under it, the
 * dangerous pages it stopped when there were any, and a link to SShield's settings. No zero: with nothing blocked this
 * week the feed sends null and the card does not show. Never in a private or Tor window.
 */
function shieldCard() {
  const week = state.shield;
  if (!week || state.private || !(week.blocked > 0 || week.harmful > 0)) {
    return null;
  }
  const figure = n => formatNumber(n, locale, digits());
  return card(
    "shield",
    t("sadim-home-shield-title"),
    "shield-check",
    week.blocked > 0 ? el("p", { class: "sadim-figure" }, el("bdi", { text: figure(week.blocked) })) : null,
    week.blocked > 0
      ? el("p", { class: "sadim-note", text: t(week.period === "all" ? "sadim-home-shield-blocked-total" : "sadim-home-shield-blocked") })
      : null,
    week.harmful > 0
      ? el("p", { class: "sadim-note" }, el("bdi", { text: t("sadim-home-shield-harmful", { figure: figure(week.harmful) }) }))
      : null,
    el(
      "p",
      { class: "sadim-foot" },
      el("button", {
        class: "sadim-link",
        type: "button",
        text: t("sadim-home-shield-open"),
        onclick: () => send({ kind: "shield" }),
      })
    )
  );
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

function prayerCard() {
  const s = state.settings;
  if (!s.city) {
    return card("prayer", t("sadim-home-prayer-title"), "moon", chooseCity());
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
    "moon",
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

/**
 * Headlines from Nour. On: its first two stories, each on at most two lines with its site, or a line saying Nour has
 * none yet. Off: one short line and its own switch (owner, 2026-12-17), with a button that hides the offer; never in a
 * private or Tor window or the Focused layout.
 */
function newsCard() {
  const s = state.settings;
  const title = t("sadim-home-news-title");
  if (s.news) {
    const stories = (state.news ?? []).slice(0, 2);
    return card(
      "news",
      title,
      "newspaper",
      stories.length
        ? el(
            "ul",
            { class: "sadim-headlines" },
            stories.map(story =>
              el(
                "li",
                {},
                el("a", { href: story.url, rel: "noreferrer", text: story.title }),
                el("span", { class: "sadim-note", text: story.site })
              )
            )
          )
        : el("p", { class: "sadim-note", text: t("sadim-home-news-empty") })
    );
  }
  if (!s.newsOffer || state.private || layoutOf(s) === "focused") {
    return null;
  }
  const offer = card(
    "news",
    title,
    "newspaper",
    el("p", { class: "sadim-note", text: t("sadim-home-news-offer") }),
    el(
      "button",
      {
        class: "sadim-card-switch",
        type: "button",
        role: "switch",
        "aria-checked": "false",
        onclick: e => {
          e.currentTarget.setAttribute("aria-checked", "true");
          set("news", true);
        },
      },
      el("span", { class: "sadim-card-switch-label", text: t("sadim-home-news-show") }),
      el("span", { class: "sadim-card-switch-track", "aria-hidden": "true" })
    )
  );
  offer.classList.add("sadim-card-offer");
  offer.querySelector("h2").append(
    el(
      "button",
      {
        class: "sadim-card-hide",
        type: "button",
        title: t("sadim-home-news-hide"),
        "aria-label": t("sadim-home-news-hide"),
        onclick: () => set("newsOffer", false),
      },
      icon("x")
    )
  );
  return offer;
}

/** Where you left off's group heading: this hour, today, yesterday, n days ago (resumeWhen), in the page's language. */
function when(at) {
  const format = new Intl.RelativeTimeFormat(`${locale}-u-nu-${digits()}`, { numeric: "auto" });
  return format.format(...resumeWhen(at));
}

/**
 * Where you left off: the newest pages saved for Read later and tabs closed in normal windows, then the week's
 * visited pages no tab has open, three rows. Each row is the page's icon and its title across the row's width; when it
 * was, or "Read later", is a line before the rows it heads, shown only where it changes (resumeRows). A click asks the
 * feed to open the item it listed (a saved page in reader view, a closed tab where it was, a visited page in this tab).
 * Nothing to list, a private or Tor window, or the Focused layout: no card.
 */
function resumeCard() {
  const items = state.resume ?? [];
  if (!items.length || state.private) {
    return null;
  }
  return card(
    "resume",
    t("sadim-home-resume-title"),
    "book-open-text",
    el(
      "ul",
      { class: "sadim-resume" },
      resumeRows(items, item => (item.kind === "later" ? t("sadim-home-resume-later") : when(item.at))).flatMap(
        ({ item, label }) => [
          label && el("li", { class: "sadim-resume-when sadim-note", text: label }),
          el(
            "li",
            {},
            el(
              "button",
              { type: "button", title: item.host, onclick: () => send({ kind: "resume", id: item.id }) },
              item.icon
                ? el("img", { class: "sadim-resume-icon", src: item.icon, alt: "" })
                : icon("globe", "sadim-resume-icon"),
              el("span", { class: "sadim-resume-title", dir: "auto", text: item.title })
            )
          ),
        ].filter(Boolean)
      )
    )
  );
}

function renderCards() {
  const s = state.settings;
  const list = [todayCard(), s.shield && shieldCard(), s.resume && resumeCard(), s.prayer && prayerCard(), newsCard()].filter(
    Boolean
  );
  cards.replaceChildren(...list);
  cards.hidden = !list.length;
  // A fixed row keeps its box when a card comes or goes, so its observer does not fire; measure it here
  measureCards();
}

/**
 * Keep the cards after the shortcuts inside Firefox's content column, whatever React re-renders, and the picture's
 * credit after them. In a window with room home.css puts the row at the window's bottom and the credit in its corner;
 * the page then keeps its height free at its end (--sadim-cards-block), so the shortcuts scroll clear of it.
 */
function place() {
  const content = document.querySelector("#root main.content");
  if (!content) {
    if (cards.parentNode !== root || credit.parentNode !== root) {
      root.append(cards, credit);
    }
    return;
  }
  const box = content.querySelector(":scope > .search-wrapper, :scope > div:has(.search-handoff-button, .search-inner-wrapper)");
  const anchor = content.querySelector(":scope > .top-sites, :scope > section.top-sites, :scope > div:has(> .top-sites)");
  const after = anchor ?? (box ?? content.lastElementChild);
  if (after?.nextElementSibling !== cards) {
    if (after) {
      after.after(cards);
    } else {
      content.append(cards);
    }
  }
  if (cards.nextElementSibling !== credit) {
    cards.after(credit);
  }
}

/**
 * The lowest edge of the page's middle: the mark, the search box and the shortcuts, whichever is shown, as if the page
 * were scrolled to its top. Firefox wraps the shortcuts in a section with display: contents, which has no box of its
 * own, so the walk goes through such wrappers to the blocks inside (the shortcuts were missed and the row covered them
 * at 1366 by 768, which the owner reported on 2026-12-18; SadimBrowser #128). The cards and anything fixed or absolute
 * over the page do not count.
 */
function middleBottom() {
  let bottom = 0;
  const walk = parent => {
    for (const child of parent.children) {
      if (child === cards || child === credit) {
        continue;
      }
      const style = getComputedStyle(child);
      if (style.display === "contents") {
        walk(child);
      } else if (style.display !== "none" && style.position !== "fixed" && style.position !== "absolute") {
        const rect = child.getBoundingClientRect();
        if (rect.height) {
          bottom = Math.max(bottom, rect.bottom + window.scrollY);
        }
      }
    }
  };
  const content = document.querySelector("#root main.content");
  if (content) {
    walk(content);
  }
  return bottom;
}

/** The room the credit's info button takes above the row when the row reaches the button's corner, or 0. */
function creditAbove(row) {
  if (credit.hidden) {
    return 0;
  }
  const button = creditButton.getBoundingClientRect();
  return button.right > row.left && button.left < row.right ? Math.ceil(button.height) + 8 : 0;
}

/**
 * The row, with the credit's button when it sits above the row, stays at the window's bottom only while it clears the
 * middle by --sadim-space-6. In a shorter window (a 1366 by 768 screen leaves about 680 px for the page) the middle
 * first moves up by the overlap (--sadim-middle-lift, never above --sadim-space-12 from the top); if that is not
 * enough the row follows the shortcuts instead of covering them or the search box.
 */
function overlap() {
  const bottom = middleBottom();
  if (!bottom) {
    return 0;
  }
  const row = cards.getBoundingClientRect();
  return bottom + 24 + creditAbove(row) - row.top;
}

function measureCards() {
  const html = document.documentElement;
  html.removeAttribute("sadim-cards-flow");
  html.removeAttribute("sadim-credit-flow");
  html.style.setProperty("--sadim-middle-lift", "0px");
  let fixed = !cards.hidden && getComputedStyle(cards).position === "fixed";
  // A row that does not fit the window's width even with its cards at their narrowest follows the page instead.
  const tooWide = () => cards.scrollWidth > cards.clientWidth + 1;
  if (fixed && (overlap() > 0 || tooWide())) {
    if (!tooWide()) {
      html.style.setProperty("--sadim-middle-lift", `${Math.ceil(overlap())}px`);
    }
    if (tooWide() || overlap() > 0) {
      html.style.setProperty("--sadim-middle-lift", "0px");
      html.setAttribute("sadim-cards-flow", "");
      fixed = false;
    }
  }
  const height = fixed ? Math.ceil(cards.getBoundingClientRect().height) : 0;
  html.style.setProperty("--sadim-cards-block", `${height}px`);
  // The credit's info button sits in the bottom corner; a row that reaches that corner, as in the sidebar layout,
  // carries it above the row instead of under a card (overlap() kept room for it). While the row follows the page the
  // credit follows the row, at its inline end, so it never sits over a card or a shortcut as the page scrolls.
  const row = cards.getBoundingClientRect();
  if (fixed && creditAbove(row)) {
    html.style.setProperty("--sadim-credit-block", `${Math.ceil(window.innerHeight - row.top) + 8}px`);
  } else {
    html.style.removeProperty("--sadim-credit-block");
  }
  html.toggleAttribute("sadim-credit-flow", !fixed && !cards.hidden);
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
    el("h3", { text: t("sadim-home-blocks") }),
    toggle("sadim-toggle-mark", t("sadim-home-mark"), ff.mark, v => send({ kind: "firefox", name: "hideLogo", value: !v })),
    toggle("sadim-toggle-shortcuts", t("sadim-home-shortcuts"), ff.topsites, v => send({ kind: "firefox", name: "feeds.topsites", value: v })),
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
    toggle("sadim-toggle-clock", t("sadim-home-clock"), s.clock, v => set("clock", v)),
    toggle("sadim-toggle-shield", t("sadim-home-shield"), s.shield, v => set("shield", v), t("sadim-home-shield-description")),
    s.shield
      ? select(
          "sadim-shield-period",
          t("sadim-home-shield-period"),
          s.shieldPeriod,
          [["week", t("sadim-home-shield-period-week")], ["all", t("sadim-home-shield-period-all")]],
          v => set("shieldPeriod", v)
        )
      : null,
    toggle("sadim-toggle-weather", t("sadim-home-weather"), s.weather, v => set("weather", v), t("sadim-home-weather-description")),
    s.weather
      ? select("sadim-units", t("sadim-home-units"), s.units, [["c", t("sadim-home-units-c")], ["f", t("sadim-home-units-f")]], v =>
          set("units", v)
        )
      : null,
    toggle("sadim-toggle-resume", t("sadim-home-resume"), s.resume, v => set("resume", v), t("sadim-home-resume-description")),
    toggle("sadim-toggle-news", t("sadim-home-news"), s.news, v => set("news", v), t("sadim-home-news-description")),
    // Only in MENA (owner, 2026-12-18); elsewhere the feed sends these blocks off and no switch names them.
    ...(state.regional
      ? [
          el("h3", { text: t("sadim-home-regional") }),
          toggle("sadim-toggle-hijri", t("sadim-home-hijri"), s.hijri, v => set("hijri", v)),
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
        ]
      : []),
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
    gear.setAttribute("aria-expanded", "true");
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
  gear.setAttribute("aria-expanded", "false");
  gear.focus();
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
  gear.hidden = !!state.private;
  renderBackground();
  renderCards();
  place();
}

async function start() {
  await document.l10n.ready;
  locale = document.documentElement.lang || "en-US";
  const messages = await document.l10n.formatValues(STRING_IDS.map(id => ({ id })));
  strings = Object.fromEntries(STRING_IDS.map((id, i) => [id, messages[i]]));
  gear.setAttribute("aria-label", t("sadim-home-customise"));
  gear.title = t("sadim-home-customise");
  gear.append(icon("settings"));
  panel.setAttribute("aria-labelledby", "sadim-panel-title");
  credit.hidden = true;
  cards.hidden = true;
  cards.setAttribute("aria-label", t("sadim-home-cards-label"));
  creditButton.setAttribute("aria-label", t("sadim-home-credit-label"));
  creditButton.title = t("sadim-home-credit-label");
  creditButton.append(icon("info"));
  creditButton.addEventListener("focus", () => creditButton.matches(":focus-visible") && toggleCredit(true));
  credit.addEventListener("keydown", e => e.key === "Escape" && toggleCredit(false));
  credit.addEventListener("focusout", e => !credit.contains(e.relatedTarget) && toggleCredit(false));
  topbar.append(gear);
  root.append(background, topbar, credit, panel);
  document.body.append(root);

  stringsReady = true;
  render();
  openFromAddress();

  // The row is measured again when it or the page's middle changes size: the mark and the search box can settle after
  // the first measure, and moved the search box under the row without a resize (first real build, 2026-12-17).
  const sizes = new ResizeObserver(measureCards);
  sizes.observe(cards);
  let middle = null;
  const watchMiddle = () => {
    const content = document.querySelector("#root main.content");
    if (content && content !== middle) {
      if (middle) {
        sizes.unobserve(middle);
      }
      sizes.observe(content);
      middle = content;
    }
  };
  watchMiddle();
  new MutationObserver(() => {
    watchMiddle();
    if (state.settings) {
      place();
    }
  }).observe(document.getElementById("root"), {
    childList: true,
    subtree: true,
  });
  window.addEventListener("resize", measureCards);
  // The clock moves on the minute; the dates and prayer times follow.
  const tick = () => {
    if (state.settings) {
      keepFocus(document, [cards], () => {
        renderCards();
        place();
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
  "sadim-home-cards-label",
  "sadim-home-today-title",
  "sadim-home-credit-by",
  "sadim-home-credit-separator",
  "sadim-home-credit-unknown",
  "sadim-home-credit-source",
  "sadim-home-iftar",
  "sadim-home-suhoor",
  "sadim-home-ramadan-city",
  "sadim-home-shield-title",
  "sadim-home-resume-title",
  "sadim-home-resume-later",
  "sadim-home-resume",
  "sadim-home-resume-description",
  "sadim-home-shield-blocked",
  "sadim-home-shield-blocked-total",
  "sadim-home-shield-harmful",
  "sadim-home-shield-open",
  "sadim-home-weather-title",
  "sadim-home-weather-clear",
  "sadim-home-weather-partly",
  "sadim-home-weather-cloudy",
  "sadim-home-weather-fog",
  "sadim-home-weather-rain",
  "sadim-home-weather-snow",
  "sadim-home-weather-thunder",
  "sadim-home-weather-line",
  "sadim-home-weather-line-noplace",
  "sadim-home-credit-label",
  "sadim-home-credit-sadim",
  "sadim-home-choose-city",
  "sadim-home-prayer-title",
  ...PRAYERS.map(p => `sadim-home-prayer-${p}`),
  "sadim-home-qibla",
  "sadim-home-news-title",
  "sadim-home-news-empty",
  "sadim-home-news-offer",
  "sadim-home-news-show",
  "sadim-home-news-hide",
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
  "sadim-home-mark",
  "sadim-home-shortcuts",
  "sadim-home-shortcuts-rows",
  "sadim-home-sponsored",
  "sadim-home-clock",
  "sadim-home-shield",
  "sadim-home-shield-description",
  "sadim-home-shield-period",
  "sadim-home-shield-period-week",
  "sadim-home-shield-period-all",
  "sadim-home-weather",
  "sadim-home-weather-description",
  "sadim-home-units",
  "sadim-home-units-c",
  "sadim-home-units-f",
  "sadim-home-news",
  "sadim-home-news-description",
  "sadim-home-regional",
  "sadim-home-hijri",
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
  "sadim-home-more-settings",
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
  if (action.data.seq < state.seq) {
    return;
  }
  const first = !state.settings;
  Object.assign(state, action.data);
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
