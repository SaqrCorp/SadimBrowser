/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's home page on Firefox's new tab (internal home-page notes, section 8; internal identity notes, New tab).
 * The new tab is a card in the room (Rooms, docs/design/redesign-2026-12/README.md, Decision 2026-12-19): the picture
 * of the day fills it, and one opaque sheet at its bottom holds the page. The sheet's first line is the Sadim mark and
 * name, the picture's credit and Customise; under it the blocks stand in columns: Today (the time, the date and the
 * weather), Where you left off (Read later and closed tabs, shown once there is one), SShield's weekly count, prayer
 * times in MENA once turned on, and Headlines from Nour, which is off and offers its own switch. Each block is one
 * switch behind Customise, where the shortcuts are too. The address field, focused on a new tab, is the search, so
 * home.css hides Firefox's search box and mark; Firefox's React page keeps them and the shortcuts, and this module
 * adds its own elements beside them and never edits Firefox's.
 *
 * It runs in the new tab's content process and only talks to SadimHomeFeed in the parent, through the page's own
 * activity-stream channel. Nothing here fetches from the network.
 *
 * Motion (docs/DESIGN.md, Motion): nothing animates on load. The panel opens from its button with a 150 ms opacity
 * and 4 px move, and closes at once; instant with reduced motion.
 */

import { LAYOUTS, PRAYER_METHODS, keepFocus, layoutOf, methodFor, resumeRows, resumeWhen, sadimBackgroundFor, searchQuery, toFahrenheit } from "./SadimHomeRules.mjs";
import { SPONSOR_LABEL, sponsorsToDraw } from "./SadimHomeSponsors.mjs";
import {
  PRAYERS,
  formatGregorian,
  formatHijri,
  isolate,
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
// The ground: the picture of the day when there is one, and Sadim's own picture when there is not - offline, in the
// seconds before the day's picture arrives, after a failed fetch, or with the picture switched off. Sadim's three ship
// in the build (homepage/lib/backgrounds) and take turns by the day, the way the picture of the day does, so the
// ground is never a flat colour (owner, 2026-12-20: "خلفيات سديم نفسه الي محطوطين لوكال").
const SADIM_CONTENT = "chrome://newtab/content/sadim/";
// The drawing is the owner's, in his own colours, in either scheme: only the day decides which of the three it is.
const sadimGround = picture => SADIM_CONTENT + sadimBackgroundFor(Date.now(), picture ?? "");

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
const credit = el("span", { class: "sadim-sheet-credit" });
const customise = el("button", {
  class: "sadim-sheet-customise",
  type: "button",
  "aria-haspopup": "dialog",
  "aria-expanded": "false",
  onclick: () => openPanel(),
});
// The search box (owner, 2026-12-20: "a real search box on the new tab"). Firefox's own box on this page is a button
// that hands the query to the address field; this one takes the query and searches, so the page has a box that works
// on its own. It searches with the default engine (Nour, unless the user chose another) in this tab.
const searchInput = el("input", {
  type: "search",
  class: "sadim-search-input",
  id: "sadim-search-input",
  autocomplete: "off",
  spellcheck: "false",
  enterkeyhint: "search",
});
const searchGo = el("button", { type: "submit", class: "sadim-search-go" });
const search = el(
  "form",
  {
    class: "sadim-search",
    role: "search",
    onsubmit: event => {
      event.preventDefault();
      const query = searchQuery(searchInput.value);
      if (!query) {
        return;
      }
      send({ kind: "search", query });
      searchInput.value = "";
    },
  },
  searchInput,
  searchGo
);
// The sponsors strip (owner, dev2, 2026-12-20): drawn only from a document whose signature checks out, and hidden
// entirely when there is none, when it is stale, or when it does not check out. Never a placeholder.
const sponsorStrip = el("div", { class: "sadim-sponsors", hidden: true });
// The bar (shape 1, owner 2026-12-20): one surface at the page's bottom holding the row of slots and the credit. It
// replaces the row of tiles: no card has a fill, a border or a radius of its own any more.
const barRow = el("div", { class: "sadim-bar-row" });
const sheetFoot = el("div", { class: "sadim-sheet-foot" }, credit);
const sheet = el("section", { class: "sadim-sheet sadim-bar" }, sponsorStrip, barRow, sheetFoot);
// The bar's narrow breakpoint, the same one home.css uses (609 px): the date loses its weekday there.
const NARROW = window.matchMedia("(max-width: 609px)");

const panel = el("dialog", { class: "sadim-panel" });

// The background: the picture of the day, Sadim's own picture, or the page's plain surface.

function renderBackground() {
  const s = state.settings;
  let url = null;
  if (s.background === "daily") {
    url = state.image?.url ?? sadimGround(s.sadimPicture);
  } else if (s.background === "sadim") {
    url = sadimGround(s.sadimPicture);
  }
  document.body.classList.toggle("sadim-image", !!url);
  background.style.backgroundImage = url ? `url("${url}")` : "";
  credit.replaceChildren();
  if (s.background === "daily" && state.image) {
    const image = state.image;
    const licence = image.licenceURL
      ? el("a", { href: image.licenceURL, rel: "noreferrer", text: image.licence })
      : image.licence;
    const comma = t("sadim-home-credit-separator");
    credit.append(
      el("a", { href: image.pageURL, rel: "noreferrer", text: image.title }),
      comma,
      // Each piece isolated, so a Latin name and licence keep their place in an Arabic credit
      el("bdi", { text: t("sadim-home-credit-by", { author: `\u2068${image.author || t("sadim-home-credit-unknown")}\u2069` }) }),
      comma,
      licence,
      comma,
      t("sadim-home-credit-source")
    );
  }
  // Sadim's own picture carries no credit line: it is ours, and a sentence explaining that the picture of the day
  // replaces it was a note to ourselves standing where the product copy goes (owner, 2026-12-20).
  credit.hidden = !credit.childNodes.length;
  // The sheet's line cuts a long credit short; the tooltip has all of it
  credit.title = credit.textContent;
}

// The sheet's columns, each with its heading.

/**
 * The bar (shape 1, owner 2026-12-20): one surface across the page's bottom, four slots and no cards. A slot is a
 * label and one line, or a figure; the slots are separated by a 1 px rule and by nothing else, so the bar reads as one
 * surface rather than four tiles. The Customise control is always the last thing in the row, and the picture's credit
 * is the bar's own second line.
 */
function slot(kind, label, ...body) {
  return el(
    "div",
    { class: `sadim-slot sadim-slot-${kind}`, "aria-label": label ?? null },
    label ? el("span", { class: "k", text: label }) : null,
    ...body
  );
}

function prayerSettings() {
  return { method: state.settings.method, madhab: state.settings.madhab };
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

/** Slot 1, today: the time large and the date under it. No label, no card chrome; nothing when both are off. */
function todaySlot() {
  const s = state.settings;
  const now = new Date();
  const parts = [];
  if (s.clock) {
    const { time, period } = formatTimeParts(now, locale, digits());
    parts.push(
      el(
        "time",
        { class: "sadim-figure sadim-time", datetime: now.toISOString() },
        // The digits and the period in one line box: the small text then sits on the digits' baseline, which a flex
        // item of its own does not do (defect 2, 2026-12-21). The inner bdi keeps the digits left to right while the
        // outer one takes the page's direction, so «١١:٤٦ ص» keeps the period where Arabic puts it.
        el(
          "bdi",
          {},
          el("bdi", { dir: "ltr", text: time }),
          period ? el("span", { class: "sadim-ampm", text: period }) : null
        )
      )
    );
  }
  const day = [];
  day.push(el("bdi", { text: formatGregorian(now, locale, digits(), NARROW.matches ? "short" : "long") }));
  if (s.hijri) {
    day.push(el("bdi", { class: "sadim-hijri", text: formatHijri(now, locale, digits()) }));
  }
  if (day.length) {
    // One date to a line: joined on one line the two dates wrapped, and the join was left alone at the start of the
    // second line; cut to one line instead, the Hijri year went (owner, 2026-12-21: two lines, both readable).
    parts.push(el("p", { class: "sadim-dates" }, day));
  }
  return parts.length ? slot("today", null, ...parts) : null;
}

/** Slot 2, weather: the icon and the shipped line, or nothing at all. No skeleton, no dash: the row keeps the height. */
function weatherSlot() {
  const s = state.settings;
  const w = s.weather && !state.private ? state.weather : null;
  if (!w) {
    return null;
  }
  const place = state.here?.name ?? "";
  return slot(
    "weather",
    null,
    el(
      "p",
      { class: "sadim-weather", "aria-label": t("sadim-home-weather-title") },
      icon(CONDITION_ICON[w.condition][w.night ? 1 : 0]),
      // A span, not a bdi: the line inherits the page's direction. As a bdi it took its direction from the first
      // strong character, which is the C of "19°C", so the whole sentence laid out left to right and the place came
      // out at the start of it. The Latin pieces inside are isolated one by one instead.
      el("span", {
        class: "sadim-weather-line",
        text: t(place ? "sadim-home-weather-line" : "sadim-home-weather-line-noplace", {
          temp: isolate(temperature(w.temp)),
          condition: t(`sadim-home-weather-${w.condition}`),
          place: isolate(place),
        }),
      })
    )
  );
}

/** Ramadan's line for the content slot, while it is Ramadan and the Regional switch is on. */
function ramadanLine() {
  const s = state.settings;
  const now = new Date();
  const city = s.city || null;
  if (!s.ramadan || !isRamadan(now, city?.tz)) {
    return null;
  }
  if (!city) {
    return { label: t("sadim-home-slot-ramadan"), body: [chooseCity()] };
  }
  const today = prayerTimes(city, prayerSettings(), now);
  const tomorrow = prayerTimes(city, prayerSettings(), new Date(now.getTime() + 86400000));
  const iftar = today.maghrib > now ? today.maghrib : tomorrow.maghrib;
  const suhoor = today.fajr > now ? today.fajr : tomorrow.fajr;
  return {
    label: t("sadim-home-slot-ramadan"),
    body: [
      el(
        "p",
        { class: "sadim-ramadan" },
        el("span", { text: t("sadim-home-iftar", { time: formatTime(iftar, locale, digits(), city.tz) }) }),
        el("span", { text: t("sadim-home-suhoor", { time: formatTime(suhoor, locale, digits(), city.tz) }) })
      ),
    ],
  };
}

/** Headlines' line: the first story and its site, or the offer with its switch while the reader has not turned it on. */
function headlinesLine() {
  const s = state.settings;
  const stories = (state.news ?? []).slice(0, 1);
  if (s.news) {
    if (!stories.length) {
      // Nothing to show, because the feed has not answered or answered with nothing: one quiet line and a retry that
      // refires the request, in the card's own one-line shape, so the row does not jump when stories arrive.
      // Brave's empty feed is a line that suggests coming back or refreshing; the button is ours, asked for by the
      // owner on 2026-12-21, and this is the only part of the state that is not Brave's.
      return {
        label: t("sadim-home-news-title"),
        body: [
          el(
            "p",
            { class: "sadim-line" },
            el("span", { class: "sadim-note", text: t("sadim-home-news-empty") }),
            el("button", {
              class: "sadim-link",
              type: "button",
              text: t("sadim-home-news-retry"),
              onclick: () => send({ kind: "news-retry" }),
            })
          ),
        ],
      };
    }
    // One story to a line, the site under its title: side by side, the site was squeezed to 66 px and wrapped to
    // «al-» / «monitor...», which reads as broken text rather than as a second thing (owner's report, 2026-12-21).
    const shown = stories.slice(0, 2);
    return {
      label: t("sadim-home-news-title"),
      body: [
        el(
          "ul",
          { class: "sadim-headlines" },
          shown.map((story) =>
            el(
              "li",
              {},
              el("a", { href: story.url, rel: "noreferrer", text: story.title }),
              el("span", { class: "sadim-note", text: story.site })
            )
          )
        ),
      ],
    };
  }
  if (!s.newsOffer || state.private || layoutOf(s) === "focused") {
    return null;
  }
  const offer = slot(
    "content",
    t("sadim-home-news-title"),
    el(
      "p",
      { class: "sadim-line" },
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
      ),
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
    )
  );
  return { node: offer };
}

/** Where you left off's line: the newest item's title and its site, with the shipped click. */
function resumeLine() {
  const items = state.resume ?? [];
  if (!items.length || state.private) {
    return null;
  }
  const item = items[0];
  return {
    label: t("sadim-home-resume-title"),
    body: [
      el(
        "p",
        { class: "sadim-line" },
        el(
          "button",
          { type: "button", title: item.host, onclick: () => send({ kind: "resume", id: item.id }) },
          el("span", { class: "sadim-resume-title", dir: "auto", text: item.title })
        ),
        el("span", { class: "sadim-note", text: item.kind === "later" ? t("sadim-home-resume-later") : when(item.at) })
      ),
    ],
  };
}

/** Prayer's line: the next prayer only, or the offer of a city when Regional is on and none is set. */
function prayerLine() {
  const s = state.settings;
  if (!s.prayer) {
    return null;
  }
  if (!s.city) {
    return { label: t("sadim-home-slot-prayer"), body: [chooseCity()] };
  }
  const times = prayerTimes(s.city, prayerSettings(), new Date());
  const name = times.next;
  return {
    label: t("sadim-home-slot-prayer"),
    body: [
      el(
        "p",
        { class: "sadim-line" },
        el("span", { text: t(`sadim-home-prayer-${name}`) }),
        el("time", { class: "sadim-note", text: formatTime(times[name], locale, digits(), s.city.tz) })
      ),
    ],
  };
}

/** SShield's line: the week's count, or nothing when it counted nothing. Never in a private or Tor window. */
function shieldLine() {
  const week = state.shield;
  if (!week || state.private || !(week.blocked > 0 || week.harmful > 0)) {
    return null;
  }
  const figure = formatNumber(week.blocked, locale, digits());
  return {
    label: t("sadim-home-slot-shield"),
    body: [
      el(
        "p",
        { class: "sadim-line" },
        el("bdi", { text: figure }),
        el("span", {
          class: "sadim-note",
          text: t(week.period === "all" ? "sadim-home-shield-blocked-total" : "sadim-home-shield-blocked"),
        })
      ),
    ],
  };
}

/**
 * Slot 3, the content slot: one block at a time, in the owner's order of what is worth a glance - a fasting deadline,
 * then a headline, then where you left off, then the next prayer, then SShield's count, then the Headlines offer.
 * One line each, so the bar never grows; a block with nothing to say falls through to the next.
 */
function contentSlot() {
  for (const build of [ramadanLine, headlinesLine, resumeLine, prayerLine, shieldLine]) {
    const made = build();
    if (made?.node) {
      return made.node;
    }
    if (made) {
      return slot("content", made.label, ...made.body);
    }
  }
  return null;
}

/**
 * The sponsors strip: at most three live campaigns, each with its name and the word "Sponsored" under it in plain
 * muted text, and nothing at all when the document does not verify. The check runs here, in the page, so a document
 * that fails never becomes a row.
 */
async function renderSponsors() {
  sponsorStrip.replaceChildren();
  sponsorStrip.hidden = true;
  const document = state.sponsors;
  if (!document?.payload || !document.key) {
    return;
  }
  let campaigns = [];
  try {
    campaigns = await sponsorsToDraw(document.payload, document.signature, document.key);
  } catch {
    campaigns = [];
  }
  if (!campaigns.length) {
    return;
  }
  const label = SPONSOR_LABEL[locale.startsWith("ar") ? "ar" : "en"];
  sponsorStrip.replaceChildren(
    ...campaigns.map(campaign =>
      el(
        "div",
        { class: "sadim-sponsor" },
        el("a", { class: "sadim-sponsor-link", href: campaign.url, target: "_blank", rel: "noopener noreferrer", text: campaign.title }),
        el("span", { class: "sadim-sponsor-label", text: label })
      )
    )
  );
  sponsorStrip.hidden = false;
}

/**
 * Draw the row: each slot that has something to say is its own card, the cards stand apart on the ground with a gutter
 * between them, and the row scrolls sideways rather than wrapping (dev2.5 row ج3: the arrangement he pointed at, cards
 * in a row over the picture, not one wide card). Customise is last and is not a card of its own.
 */
function renderBar() {
  const slots = [todaySlot(), weatherSlot(), contentSlot()].filter(Boolean);
  barRow.replaceChildren();
  for (const node of slots) {
    barRow.append(el("div", { class: "sadim-card" }, node));
  }
  sheetFoot.append(customise);
  // Focused is the page with nothing on it but the search box and the shortcuts (owner, 2026-12-20): with every block
  // off the bar is not drawn at all, and Settings > Home is where the switches come back.
  sheet.hidden = !slots.length && layoutOf(state.settings) === "focused";
}

/**
 * Keep the sheet after the shortcuts inside Firefox's content column, whatever React re-renders. It is in the page's
 * flow there, under the shortcuts, and the page scrolls to it (owner, 2026-12-20: "تبقي تحت وانزل اسكرول لها متخلهاش
 * fixed"), so nothing has to be measured to keep it off the shortcuts.
 */
function place() {
  const content = document.querySelector("#root main.content");
  if (!content) {
    if (sheet.parentNode !== root) {
      root.append(sheet);
    }
    return;
  }
  const box = content.querySelector(":scope > .search-wrapper, :scope > div:has(.search-handoff-button, .search-inner-wrapper)");
  const anchor = content.querySelector(":scope > .top-sites, :scope > section.top-sites, :scope > div:has(> .top-sites)");
  // The shortcuts are the page's one centred row of tiles, and the search is a pill under them (dev2.5 row ج3, the
  // arrangement he pointed at): the order down the page is his drawing, the shortcuts, the search, the cards.
  const after = anchor ?? box ?? content.lastElementChild;
  if (search.parentNode !== content || (after && after.nextElementSibling !== search)) {
    if (after) {
      after.after(search);
    } else {
      content.append(search);
    }
  }
  if (search.nextElementSibling !== sheet) {
    search.after(sheet);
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
        ["sadim", t("sadim-home-background-sadim")],
      ],
      value => set("background", value)
    ),
    // Which of the three drawings, once the Sadim background is the one picked (row ج7): empty keeps the day's turn.
    s.background === "sadim"
      ? select(
          "sadim-picture",
          t("sadim-home-picture"),
          s.sadimPicture,
          [
            ["", t("sadim-home-picture-turn")],
            ["1", t("sadim-home-picture-1")],
            ["2", t("sadim-home-picture-2")],
            ["3", t("sadim-home-picture-3")],
          ],
          value => set("sadimPicture", value)
        )
      : null,
    // The interface language, from the page (dev2.5 row خ1): the page's own select, the same control the rest of the
    // panel uses, and the pref the first run writes (settings/firstrun.json, patches/0024). A language change shows
    // after a restart, so the line under it says so.
    select(
      "sadim-language",
      t("sadim-home-language"),
      ff.language || (locale.startsWith("ar") ? "ar" : "en-US"),
      [
        ["en-US", t("sadim-home-language-en")],
        ["ar", t("sadim-home-language-ar")],
      ],
      value => send({ kind: "language", value })
    ),
    el("p", { class: "sadim-note", text: t("sadim-home-language-note") }),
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
    customise.setAttribute("aria-expanded", "true");
    panel.classList.remove("sadim-open");
    // The opening state is drawn first, then the open one, so the 150 ms opacity and move run once.
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add("sadim-open")));
  }
  const target = section === "city" ? panel.querySelector("#sadim-city-search") : panel.querySelector("moz-radio-group");
  // Focus without letting the browser scroll the panel: at a short window height the focus's own scroll-into-view
  // pushed the panel's head, title and close button past its top edge, which is the clipped panel the owner
  // photographed (2026-12-20). The panel opens at its top; the target is still the focused control, so Tab goes from it.
  target?.focus({ preventScroll: true });
  panel.scrollTop = 0;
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
  // The mark and the name follow the customise panel's "Sadim mark" switch (Firefox's hideLogo)
  sheet.hidden = false;
  renderBackground();
  renderBar();
  renderSponsors();
  place();
}

/** The strings, loaded once; a tab that becomes visible asks again if the first load never finished. */
let stringsLoad = null;
function loadStrings() {
  stringsLoad ??= (async () => {
    await document.l10n.ready;
    locale = document.documentElement.lang || "en-US";
    const messages = await document.l10n.formatValues(STRING_IDS.map(id => ({ id })));
    strings = Object.fromEntries(STRING_IDS.map((id, i) => [id, messages[i]]));
    setPlaceholder();
    searchInput.setAttribute("aria-label", t("sadim-home-search-label"));
    searchGo.textContent = t("sadim-home-search-go");
    customise.append(icon("settings"), el("span", { text: t("sadim-home-customise") }));
    panel.setAttribute("aria-labelledby", "sadim-panel-title");
    sheet.hidden = true;
    sheet.setAttribute("aria-label", t("sadim-home-cards-label"));
    stringsReady = true;
  })().catch(e => {
    // The frame is already in the document, so a failed load leaves a slow-looking page rather than a broken one, and
    // the next tab switch tries again. Nothing is said in the interface: a failed localization is our bug, not a
    // state the person can act on, and an error in the first thing they see when they open a tab is worse than the
    // silence. One console line, naming the failure and the retry, is what a person debugging it needs.
    stringsLoad = null;
    console.error(
      "Sadim home: the strings did not load, so the page is drawn without them; the next tab switch tries again",
      e
    );
  });
  return stringsLoad;
}

/**
 * The search field says who the search goes to, the way the address bar's own placeholder does: the engine's name,
 * which the feed sends with the state, and Sadim's name only until that arrives (2026-12-21).
 */
function setPlaceholder() {
  if (state.engine) {
    document.l10n
      .formatValue("sadim-home-search-placeholder", { engine: state.engine })
      .then(text => {
        searchInput.placeholder = text;
      })
      .catch(() => {
        searchInput.placeholder = t("sadim-home-search-placeholder-brand");
      });
    return;
  }
  searchInput.placeholder = t("sadim-home-search-placeholder-brand");
}

async function start() {
  // The frame goes into the document before the first await, and the tab switch is listened for before it too. A
  // page whose strings are slow, or never arrive, then still shows its ground and its search box and still answers
  // a resize or a tab switch. What it must never be is a bare background with nothing listening (2026-12-20).
  root.append(background, panel);
  document.body.append(root);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !stringsReady) {
      loadStrings().then(() => render());
    }
  });

  await loadStrings();
  render();
  openFromAddress();

  new MutationObserver(() => {
    if (state.settings) {
      place();
    }
  }).observe(document.getElementById("root"), {
    childList: true,
    subtree: true,
  });
  // The date loses its weekday under 609 px, and the bar drops the content slot: both are drawn, not styled, so the
  // page is redrawn when the window crosses the breakpoint rather than on every resize event.
  NARROW.addEventListener("change", renderBar);
  // The clock moves on the minute; the dates and prayer times follow. A hidden
  // tab draws none of it (S-H1): nobody sees it, and a minute timer in every
  // background new tab is work for nothing. Coming back draws at once, so the
  // clock is never a minute behind.
  const draw = () =>
    keepFocus(document, [barRow], () => {
      renderBar();
      place();
    });
  const tick = () => {
    if (state.settings && document.visibilityState === "visible") {
      draw();
    }
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  };
  tick();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      hello();
      if (state.settings) {
        draw();
      }
    }
  });
}

const STRING_IDS = [
  "sadim-home-name",
  "sadim-home-customise",
  "sadim-home-search-placeholder",
  "sadim-home-search-placeholder-brand",
  "sadim-home-search-label",
  "sadim-home-search-go",
  "sadim-home-cards-label",
  "sadim-home-slot-ramadan",
  "sadim-home-slot-prayer",
  "sadim-home-slot-shield",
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
  "sadim-home-choose-city",
  "sadim-home-prayer-title",
  ...PRAYERS.map(p => `sadim-home-prayer-${p}`),
  "sadim-home-qibla",
  "sadim-home-news-title",
  "sadim-home-news-offer",
  "sadim-home-news-show",
  "sadim-home-news-hide",
  "sadim-home-news-empty",
  "sadim-home-news-retry",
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
  "sadim-home-picture",
  "sadim-home-picture-turn",
  "sadim-home-picture-1",
  "sadim-home-picture-2",
  "sadim-home-picture-3",
  "sadim-home-language",
  "sadim-home-language-en",
  "sadim-home-language-ar",
  "sadim-home-language-note",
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
  const engine = state.engine;
  Object.assign(state, action.data);
  if (state.engine !== engine) {
    setPlaceholder();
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
