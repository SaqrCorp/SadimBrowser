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

import { LAYOUTS, PRAYER_METHODS, keepFocus, layoutOf, methodFor, resumeRows, resumeWhen, searchQuery, toFahrenheit } from "./SadimHomeRules.mjs";
import { SPONSOR_LABEL, sponsorsToDraw } from "./SadimHomeSponsors.mjs";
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
// The ground: the picture of the day when there is one, and this file when there is not - offline, in the seconds
// before the day's picture arrives, after a failed fetch, or with the picture switched off. It is content, not
// decoration: one file at one path (homepage/lib/ground.avif, packaged as chrome://newtab/content/sadim/ground.avif),
// and replacing that file replaces the ground with no code change. What is in it now is a flat #191929, a placeholder
// standing where the owner's own artwork goes (owner, 2026-12-20: he will draw it).
const GROUND = "chrome://newtab/content/sadim/ground.avif";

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
const cards = el("div", { class: "sadim-cards" });
// The sponsors strip (owner, dev2, 2026-12-20): drawn only from a document whose signature checks out, and hidden
// entirely when there is none, when it is stale, or when it does not check out. Never a placeholder.
const sponsorStrip = el("div", { class: "sadim-sponsors", hidden: true });
// The card is the row of blocks, as in b3 (owner, 2026-12-20: "the whole bottom card is bad, not like the old build b3"):
// the blocks first, one quiet Customise control on the row above them, and the picture's credit as the last small line.
// The wordmark, the name and the sentence about the picture stood here as a letterhead and made the card read as a
// dashboard; he crossed all three out of his own screenshot.
const sheet = el(
  "section",
  { class: "sadim-sheet" },
  el("header", { class: "sadim-sheet-head" }, el("span", { class: "sadim-sheet-spring" }), customise),
  sponsorStrip,
  cards,
  credit
);
const panel = el("dialog", { class: "sadim-panel" });

// The background: the picture of the day, Sadim's own picture, or the page's plain surface.

function renderBackground() {
  const s = state.settings;
  let url = null;
  if (s.background === "daily") {
    url = state.image?.url ?? GROUND;
  } else if (s.background === "sadim") {
    url = GROUND;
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
  } else if (url === GROUND) {
    // Sadim's own picture carries no credit line: it is ours, and a sentence explaining that the picture of the day
    // replaces it was a note to ourselves standing where the product copy goes (owner, 2026-12-20).
  }
  credit.hidden = !credit.childNodes.length;
  // The sheet's line cuts a long credit short; the tooltip has all of it
  credit.title = credit.textContent;
}

// The sheet's columns, each with its heading.

function card(kind, title, ...body) {
  return el("article", { class: `sadim-card sadim-card-${kind}`, "aria-label": title }, el("h2", { text: title }), ...body);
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
  return parts.length ? card("today", t("sadim-home-today-title"), ...parts) : null;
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

/**
 * Headlines from Nour. On: its first two stories, each on at most two lines with its site. Off: one short line and
 * its own switch (owner, 2026-12-17), with a button that hides the offer; never in a private or Tor window or the
 * Focused layout. On with nothing to show, the card is not drawn at all: a card reading "No headlines from Nour yet"
 * announced its own failure in the middle of a new tab (owner, 2026-12-20), and the switch in Customize still turns it off.
 */
function newsCard() {
  const s = state.settings;
  const title = t("sadim-home-news-title");
  if (s.news) {
    const stories = (state.news ?? []).slice(0, 2);
    if (!stories.length) {
      return null;
    }
    return card(
      "news",
      title,
      el(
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
    );
  }
  if (!s.newsOffer || state.private || layoutOf(s) === "focused") {
    return null;
  }
  const offer = card(
    "news",
    title,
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

function renderCards() {
  const s = state.settings;
  // In B's order (docs/design/redesign-2026-12/mockups/mockup.js bHomeSheet): what the reader came back for first
  const list = [todayCard(), s.resume && resumeCard(), s.shield && shieldCard(), s.prayer && prayerCard(), newsCard()].filter(
    Boolean
  );
  cards.replaceChildren(...list);
  cards.hidden = !list.length;
  // A fixed sheet can keep its box when a column comes or goes, so its observer does not fire; measure it here
  measureSheet();
}

/**
 * Keep the sheet after the shortcuts inside Firefox's content column, whatever React re-renders. In a window with room
 * home.css puts it at the page's bottom; the page then keeps its height free at its end (--sadim-sheet-block), so the
 * shortcuts scroll clear of it.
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
  // The search box stands in the middle, above the shortcuts, where Firefox's own hidden box sits.
  if (search.parentNode !== content) {
    if (anchor) {
      anchor.before(search);
    } else {
      content.prepend(search);
    }
  }
  const after = anchor ?? (box ?? content.lastElementChild);
  if (after !== sheet && after?.nextElementSibling !== sheet) {
    if (after) {
      after.after(sheet);
    } else {
      content.append(sheet);
    }
  }
}

/**
 * The lowest edge of the page's middle: the shortcuts, when they are on, as if the page were scrolled to its top.
 * Firefox wraps the shortcuts in a section with display: contents, which has no box of its own, so the walk goes
 * through such wrappers to the blocks inside (the shortcuts were missed and the row of cards covered them at 1366 by
 * 768, which the owner reported on 2026-12-18; SadimBrowser #128). The sheet, the hidden search box and mark, and
 * anything fixed or absolute over the page do not count.
 */
function middleBottom() {
  let bottom = 0;
  const walk = parent => {
    for (const child of parent.children) {
      if (child === sheet) {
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

/**
 * The sheet stays at the page's bottom only while it clears the middle by --sadim-space-6. In a shorter window (a 1366
 * by 768 screen leaves about 680 px for the page) the middle first moves up by the overlap (--sadim-middle-lift, never
 * above --sadim-space-12 from the top); if that is not enough the sheet follows the shortcuts instead of covering them.
 */
function overlap() {
  const bottom = middleBottom();
  if (!bottom) {
    return 0;
  }
  return bottom + 24 - sheet.getBoundingClientRect().top;
}

function measureSheet() {
  const html = document.documentElement;
  html.removeAttribute("sadim-sheet-flow");
  html.style.setProperty("--sadim-middle-lift", "0px");
  let fixed = !sheet.hidden && getComputedStyle(sheet).position === "fixed";
  // A sheet whose columns wrapped higher than the page leaves --sadim-space-6 above it, or it follows the page
  const tooTall = () => sheet.getBoundingClientRect().top < 24;
  if (fixed && (overlap() > 0 || tooTall())) {
    if (!tooTall()) {
      html.style.setProperty("--sadim-middle-lift", `${Math.ceil(overlap())}px`);
    }
    if (tooTall() || overlap() > 0) {
      html.style.setProperty("--sadim-middle-lift", "0px");
      html.setAttribute("sadim-sheet-flow", "");
      fixed = false;
    }
  }
  const height = fixed ? Math.ceil(sheet.getBoundingClientRect().height) : 0;
  html.style.setProperty("--sadim-sheet-block", `${height}px`);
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
  // The mark and the name follow the customise panel's "Sadim mark" switch (Firefox's hideLogo)
  sheet.hidden = false;
  renderBackground();
  renderCards();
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
    searchInput.placeholder = t("sadim-home-search-placeholder");
    searchInput.setAttribute("aria-label", t("sadim-home-search-label"));
    searchGo.textContent = t("sadim-home-search-go");
    customise.append(icon("settings"), el("span", { text: t("sadim-home-customise") }));
    panel.setAttribute("aria-labelledby", "sadim-panel-title");
    sheet.hidden = true;
    cards.hidden = true;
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

  // The sheet is measured again when it or the page's middle changes size: the shortcuts can settle after the first
  // measure, and moved under the row of cards without a resize (first real build, 2026-12-17).
  const sizes = new ResizeObserver(measureSheet);
  sizes.observe(sheet);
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
  window.addEventListener("resize", measureSheet);
  // The clock moves on the minute; the dates and prayer times follow. A hidden
  // tab draws none of it (S-H1): nobody sees it, and a minute timer in every
  // background new tab is work for nothing. Coming back draws at once, so the
  // clock is never a minute behind.
  const draw = () =>
    keepFocus(document, [cards], () => {
      renderCards();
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
  "sadim-home-search-label",
  "sadim-home-search-go",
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
  "sadim-home-choose-city",
  "sadim-home-prayer-title",
  ...PRAYERS.map(p => `sadim-home-prayer-${p}`),
  "sadim-home-qibla",
  "sadim-home-news-title",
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
