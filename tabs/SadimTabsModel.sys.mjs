/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The rules behind Sadim's tab layouts and spaces, as pure functions with no
 * Firefox dependency, so Node can test them (tabs/tests/).
 *
 * A space is a Firefox container (a contextual identity: a name, a colour, an
 * icon and its own cookies) that the user made a space, listed in order in
 * sadim.spaces.ids. The main space is every tab outside those containers; it
 * has no container and is always first. Why this model and not Zen's
 * workspaces or Firefox profiles: internal tab-layouts notes, section 5.
 *
 * Which space a tab is in:
 * 1. the space whose container the tab is in: every tab opened in a space
 *    takes its container, and so do the tabs the Arc importer opens
 *    (arcimport/SadimArcWorkspaces.sys.mjs);
 * 2. else the space recorded on the tab when it opened (the "sadim-space"
 *    session value), while that space still exists: a link opened in a space
 *    from one of the main space's pinned tabs has no container but stays there;
 * 3. else the main space.
 *
 * Pinned tabs of the main space show in every space, like Arc's Favorites and
 * Zen's Essentials. A space's own pinned tabs show only in that space.
 */

export const PREFS = Object.freeze({
  verticalTabs: "sidebar.verticalTabs",
  visibility: "sidebar.visibility",
  // Focus mode (tabs/SadimFocus.sys.mjs, the internal focus-mode decision).
  focus: "sadim.focus.enabled",
  focusRevealDelay: "sadim.focus.revealDelay",
  focusHideDelay: "sadim.focus.hideDelay",
  focusRevealOnLine: "sadim.focus.revealOnLine",
  focusRevealOnEdge: "sadim.focus.revealOnEdge",
  focusHintShown: "sadim.focus.hintShown",
  spacesEnabled: "sadim.spaces.enabled",
  spaceIds: "sadim.spaces.ids",
  spacesMotion: "sadim.spaces.motion",
  // The new tab's background and its saved picture of the day, for the glass option's frame picture.
  homeBackground: "sadim.home.background",
  dailyImage: "sadim.home.daily.image",
});

/**
 * Sadim's own pictures, the new tab's fallback until the day's picture is saved: the same three SadimHome.mjs draws
 * (homepage/lib/backgrounds, packaged at chrome://newtab/content/sadim/backgrounds/), taking the same turn by the day
 * so the frame and the page are never two different grounds. The list and the turn are repeated rather than imported
 * because this module stays free of Firefox and of the page's modules for Node's tests; the two must move together
 * with SADIM_BACKGROUNDS and sadimBackgroundFor in homepage/lib/SadimHomeRules.mjs, and docs/SHIELD.md section 7 is
 * where the picture is described.
 */
export const BUILT_IN_PICTURES = [
  "chrome://newtab/content/sadim/backgrounds/sadim-bg-1-windows",
  "chrome://newtab/content/sadim/backgrounds/sadim-bg-2-orbits",
  "chrome://newtab/content/sadim/backgrounds/sadim-bg-3-network",
];

/** The one the new tab is showing at `now`: the reader's own calendar day, as the page picks it. */
export function builtInPicture(now) {
  const local = new Date(now);
  const day = Math.floor(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / 86400000);
  const turn = ((day % BUILT_IN_PICTURES.length) + BUILT_IN_PICTURES.length) % BUILT_IN_PICTURES.length;
  return `${BUILT_IN_PICTURES[turn]}.svg`;
}

/**
 * The picture the glass option puts behind the frame, the same one the new tab shows: the saved picture of the day,
 * Sadim's own picture until it is saved, or none when the new tab is plain. Only a picture the feed saved in the
 * profile (moz-newtab-wallpaper://) or the built-in one is ever returned, so the frame loads nothing from the network.
 *
 * @param {{background: string, image: string}} prefs sadim.home.background and sadim.home.daily.image (JSON).
 * @returns {string} A URL, or "" for no picture.
 */
export function framePictureOf({ background, image, now = Date.now() }) {
  if (background === "sadim") {
    return builtInPicture(now);
  }
  if (background !== "daily") {
    return "";
  }
  let url = null;
  try {
    url = JSON.parse(image || "null")?.url;
  } catch {}
  return typeof url === "string" && /^moz-newtab-wallpaper:\/\/[A-Za-z0-9._-]+$/.test(url) ? url : builtInPicture(now);
}

/** The main space: tabs in no space's container. */
export const MAIN_SPACE = 0;

/** The source name Sadim passes to gBrowser.hideTab, so it only shows again what it hid. */
export const HIDDEN_BY = "sadim-spaces";

/** The session value that records a tab's space. */
export const TAB_SPACE_KEY = "sadim-space";

/** The window value that records the window's space. */
export const WINDOW_SPACE_KEY = "sadim-space";

/**
 * Firefox's container icons (CONTAINER_ICONS in ContextualIdentityService) to
 * the Saqr Icons the switcher draws for them (scripts/sync-icons.mjs, TABS_ICONS).
 */
export const SPACE_ICONS = Object.freeze({
  fingerprint: "fingerprint-pattern",
  briefcase: "briefcase",
  dollar: "circle-dollar-sign",
  cart: "shopping-cart",
  vacation: "plane",
  gift: "gift",
  food: "utensils",
  fruit: "apple",
  pet: "paw-print",
  tree: "trees",
  chill: "sofa",
  circle: "circle",
  fence: "fence",
});

/** The main space's icon. */
export const MAIN_SPACE_ICON = "house";

/**
 * The colours that are both container colours and tab group colours in
 * Firefox ESR 153, with the container colour Firefox draws for each
 * (`codeNova`, toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs,
 * CONTAINER_COLORS; tab groups: browser/components/tabbrowser/content/tabgroup-menu.js,
 * MozTabbrowserTabGroupMenu.COLORS). Sadim's theme keeps Firefox's values for
 * both. "violet" is a container colour only and is left out so one name fits
 * both. In the order a new space takes them; the Arc importer
 * (arcimport/SadimArcMapping.sys.mjs) maps Arc's spaces to the same nine.
 */
export const SPACE_COLOR_VALUES = Object.freeze({
  blue: "#7bb2ff",
  green: "#4acca6",
  orange: "#ff9565",
  purple: "#d490ff",
  red: "#ff8998",
  cyan: "#4cc4e1",
  yellow: "#f3a81e",
  pink: "#f585d3",
  gray: "#b7b6ba",
});

/** Colours a new space takes in turn. */
export const SPACE_COLORS = Object.freeze(Object.keys(SPACE_COLOR_VALUES));

/**
 * The Firefox container icon a new space starts with: a drawn glyph, not the bare outline circle it used to be, which
 * read as a placeholder that had not loaded (visual audit of dev2, 2026-12-20). "tree" maps to the Saqr Icon "trees"
 * through SPACE_ICONS, so a space created and not yet named already has a picture of its own.
 */
export const NEW_SPACE_ICON = "tree";

/**
 * @param {string} containerIcon A Firefox container icon name.
 * @returns {string} The Saqr Icon to draw; "circle" for a name Firefox may add later.
 */
export function iconFor(containerIcon) {
  return SPACE_ICONS[containerIcon] ?? SPACE_ICONS.circle;
}

/**
 * @param {string} value The sadim.spaces.ids preference: container ids, comma separated.
 * @returns {number[]} Positive whole ids, in order, each once. Anything else is dropped.
 */
export function parseSpaceIds(value) {
  const ids = [];
  for (const part of String(value ?? "").split(",")) {
    const text = part.trim();
    if (!/^[1-9][0-9]*$/.test(text)) {
      continue;
    }
    const id = Number(text);
    if (Number.isSafeInteger(id) && !ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}

/** @param {number[]} ids @returns {string} */
export function serializeSpaceIds(ids) {
  return parseSpaceIds(ids.join(",")).join(",");
}

/**
 * The space a tab is in.
 *
 * @param {{userContextId: number, recordedSpace?: number|string|null}} tab
 * @param {number[]} spaceIds The spaces, from parseSpaceIds; containers that no longer exist already removed.
 * @returns {number} A container id from spaceIds, or MAIN_SPACE.
 */
export function spaceOf(tab, spaceIds) {
  if (spaceIds.includes(tab.userContextId)) {
    return tab.userContextId;
  }
  const recorded =
    tab.recordedSpace === null || tab.recordedSpace === undefined || tab.recordedSpace === ""
      ? NaN
      : Number(tab.recordedSpace);
  return spaceIds.includes(recorded) ? recorded : MAIN_SPACE;
}

/**
 * Whether a tab shows while a space is active.
 *
 * @param {{userContextId: number, recordedSpace?: number|string|null, pinned: boolean}} tab
 * @param {number} active The window's space.
 * @param {number[]} spaceIds
 */
export function showsIn(tab, active, spaceIds) {
  const space = spaceOf(tab, spaceIds);
  return space === active || (tab.pinned && space === MAIN_SPACE);
}

/**
 * What switching a window to a space does to its tabs. Tabs hidden by
 * something else (an extension's tabs.hide) are left alone.
 *
 * @param {Array<{id: any, userContextId: number, recordedSpace?: any, pinned: boolean,
 *   selected: boolean, hidden: boolean, hiddenBy?: string|null, lastAccessed?: number}>} tabs
 * @param {number} target The space to show.
 * @param {number[]} spaceIds
 * @returns {{show: any[], hide: any[], select: any|null, needsNewTab: boolean}} Tab ids
 *   to show and to hide, the tab to select first when the selected one leaves
 *   (its space's most recent tab), and whether the space has no tab to select,
 *   so a new tab opens in it.
 */
export function planSwitch(tabs, target, spaceIds) {
  const show = [];
  const hide = [];
  let selectedStays = false;
  let best = null;
  for (const tab of tabs) {
    if (!showsIn(tab, target, spaceIds)) {
      if (!tab.hidden) {
        hide.push(tab.id);
      }
      continue;
    }
    if (tab.hidden && tab.hiddenBy !== HIDDEN_BY) {
      continue;
    }
    if (tab.hidden) {
      show.push(tab.id);
    }
    if (tab.selected) {
      selectedStays = true;
    }
    // The main space's pinned tabs that every space borrows are not where a space starts.
    const own = spaceOf(tab, spaceIds) === target;
    if (own && (!best || (tab.lastAccessed ?? 0) > (best.lastAccessed ?? 0))) {
      best = tab;
    }
  }
  if (selectedStays) {
    return { show, hide, select: null, needsNewTab: false };
  }
  return { show, hide, select: best?.id ?? null, needsNewTab: !best };
}

/**
 * The space after (delta 1) or before (delta -1) the current one, wrapping around.
 *
 * @param {number[]} spaceIds
 * @param {number} current
 * @param {number} delta
 */
export function stepSpace(spaceIds, current, delta) {
  const order = [MAIN_SPACE, ...spaceIds];
  const index = Math.max(0, order.indexOf(current));
  return order[(((index + delta) % order.length) + order.length) % order.length];
}

/**
 * The colour for a new space: the first of SPACE_COLORS no space uses yet, else
 * the colours again in turn.
 *
 * @param {string[]} used The colours of the current spaces.
 */
export function nextColor(used) {
  const free = SPACE_COLORS.find(color => !used.includes(color));
  return free ?? SPACE_COLORS[used.length % SPACE_COLORS.length];
}

/**
 * The layout a window shows for a set of preferences, for Settings and tests.
 * Firefox's own "expand on hover" and "hide tabs and sidebar" keep Firefox's
 * own sidebar. The toolbar and its address field are at the top in every
 * layout (owner, 2026-12-16).
 *
 * Focus mode works over any of them (focusActive).
 *
 * @param {{verticalTabs: boolean, visibility?: string}} prefs
 * @returns {"horizontal"|"vertical"|"sidebar"}
 */
export function layoutOf({ verticalTabs, visibility = "always-show" }) {
  if (!verticalTabs) {
    return "horizontal";
  }
  return visibility === "always-show" ? "sidebar" : "vertical";
}

/** The tab layouts' and focus mode's strings, tabs/locales/<locale>/tabs.ftl in the build. */
export const TABS_FTL = "browser/sadim/tabs.ftl";

/**
 * Focus mode's two delays (docs/research/2026-12-18-focus-mode-motion.md): how long the pointer stays at the top of
 * the window or at its edge before that part of the frame comes in, and how long after it leaves before the frame
 * goes. 50 ms is under what reads as a wait and over the time a pointer takes to cross the 24 px line on its way
 * elsewhere; 150 ms is the keep that forgives a pointer overshooting the frame by a few pixels. Each pref is clamped
 * to its range; a value that is not a number takes the default.
 */
export const FOCUS_DELAYS = Object.freeze({
  reveal: Object.freeze({ fallback: 50, min: 0, max: 500 }),
  hide: Object.freeze({ fallback: 150, min: 150, max: 1000 }),
});

/**
 * Focus mode's motion, in ms, and its two curves; tabs/tabs.css writes the same values. Things coming in decelerate
 * from a speed under twice their average (CSS's ease-out), so no frame jumps; things leaving accelerate out.
 * - IN: the full line, the tab strip under it;
 * - SIDE_IN: the sidebar's longer way in from the window's edge;
 * - OUT: anything leaving;
 * - MOVE: the page, the line and the sidebar moving to their new places as focus mode turns on or off, instead of
 *   jumping there in one frame.
 */
export const FOCUS_MOTION = Object.freeze({
  IN: 200,
  SIDE_IN: 250,
  OUT: 150,
  MOVE: 250,
  ENTER: "cubic-bezier(0, 0, 0.58, 1)",
  EXIT: "cubic-bezier(0.3, 0, 1, 1)",
});

/**
 * The side panels' motion (SadimPanels.sys.mjs; Karim, 2026-12-19: "the animation of closing the chats panel is
 * horrible and not as organic"): critically damped springs, so nothing bounces or overshoots, named by their
 * perceptual duration in seconds as Apple names its springs. A panel and the page beside it move on one curve; a
 * panel comes in on the smooth spring and goes on the micro one, so exits are faster than entrances.
 */
export const PANEL_SPRINGS = Object.freeze({ SMOOTH: 0.5, MICRO: 0.25 });

/** How close to the end a spring's CSS length runs: the first time it is within 0.1% of its rest. */
export const SPRING_REST = 0.001;

/**
 * Where a critically damped spring from rest stands after t seconds: x(t) = 1 - (1 + wt) e^(-wt), w = 2 pi / d.
 *
 * @param {number} perceptual d, the spring's perceptual duration in seconds.
 * @param {number} t Seconds since it started.
 * @returns {number} From 0 towards 1, never past it.
 */
export function springAt(perceptual, t) {
  const wt = ((2 * Math.PI) / perceptual) * Math.max(0, t);
  return 1 - (1 + wt) * Math.exp(-wt);
}

/**
 * The first time, in seconds, a spring is within `within` of its rest.
 *
 * @param {number} perceptual
 * @param {number} within A fraction, as SPRING_REST.
 * @returns {number}
 */
export function springSettles(perceptual, within) {
  // (1 + u) e^(-u) = within, solved for u by Newton's method from a point past the root
  let u = 1 - Math.log(within) + 2;
  for (let i = 0; i < 40; i++) {
    const f = (1 + u) * Math.exp(-u) - within;
    const slope = -u * Math.exp(-u);
    u -= f / slope;
  }
  return (u * perceptual) / (2 * Math.PI);
}

/**
 * A spring as Web Animations take it: its CSS length in whole ms, where it is within SPRING_REST of its rest, and a
 * linear() easing sampled at even steps of that length, scaled so it ends at exactly 1.
 *
 * @param {number} perceptual
 * @param {number} [steps]
 * @returns {{duration: number, easing: string}}
 */
export function springCurve(perceptual, steps = 50) {
  const length = springSettles(perceptual, SPRING_REST);
  const duration = Math.ceil(length * 1000);
  const end = springAt(perceptual, duration / 1000);
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const value = i == steps ? 1 : Math.min(1, springAt(perceptual, (duration / 1000) * (i / steps)) / end);
    points.push(+value.toFixed(4));
  }
  return { duration, easing: `linear(${points.join(", ")})` };
}

/** The session values a tab's own name, icon and colour are kept in (tabs/SadimTabMarks.sys.mjs). */
export const TAB_NAME_KEY = "sadim-tab-name";
export const TAB_ICON_KEY = "sadim-tab-icon";
export const TAB_COLOR_KEY = "sadim-tab-color";

/** How long a name given to a tab may be, in characters: a tab shows about this much before it fades out. */
export const TAB_NAME_MAX = 40;

/**
 * The icons a tab can be given, all of them Saqr Icons already in the tab's own icon set
 * (tabs/jar.mn, theme/browser/themes/shared/sadim/tabs/), so nothing new is drawn and the build carries no extra file.
 */
export const TAB_ICONS = Object.freeze([
  "briefcase",
  "circle",
  "folder",
  "gift",
  "house",
  "layers",
  "paw-print",
  "plane",
  "shopping-cart",
  "trees",
  "utensils",
]);

/**
 * The name to put on a tab, as the person typed it: one line, no run of spaces, and no longer than TAB_NAME_MAX.
 * Counted in characters as they are drawn, so a name of emoji is not cut in the middle of one.
 *
 * @param {string} value
 * @returns {string|null} The name, or null when the person left it empty, which means the page's own title again.
 */
export function parseTabName(value) {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  return name ? [...name].slice(0, TAB_NAME_MAX).join("") : null;
}

/**
 * The name a tab shows: the one given to it, else the page's title.
 *
 * @param {{name?: string|null, title?: string|null}} tab
 * @returns {string}
 */
export function tabNameShown({ name, title }) {
  return name || title || "";
}

/**
 * @param {string} value
 * @returns {string|null} The colour, when it is one of SPACE_COLOR_VALUES; null for none or an unknown name, so a
 *   value from an older profile cannot paint a tab with nothing.
 */
export function tabColorOf(value) {
  return Object.hasOwn(SPACE_COLOR_VALUES, value) ? value : null;
}

/**
 * @param {string} value
 * @returns {string|null} The icon, when it is one of TAB_ICONS; null otherwise.
 */
export function tabIconOf(value) {
  return TAB_ICONS.includes(value) ? value : null;
}

/** How far a space's page travels as the window changes space: enough to read as a move, not as a jump. */
export const SPACE_SLIDE = 24;

/**
 * The two halves of a space switch: where the page that leaves is drawn when the swap happens, and where the page
 * that arrives comes from. The window's spaces are a row, so the page travels the way the row runs: towards the next
 * space in a left-to-right window the page goes left and the next one comes from the right, and the other way round
 * in a right-to-left one. A jump that skips spaces travels the same distance as one step, because the row is not a
 * place the eye follows.
 *
 * @param {{from: number, to: number, ids: number[], rtl?: boolean}} move
 *   from and to are userContextIds, MAIN_SPACE (0) for the main space; ids is the list readIds() returns.
 * @returns {{out: number, in: number}|null} Translate in px for the page that leaves and the one that arrives, or
 *   null when the two are the same space.
 */
export function spaceSlide({ from, to, ids, rtl = false }) {
  const known = id => id == MAIN_SPACE || ids.includes(id);
  if (!known(from) || !known(to)) {
    return null;
  }
  const at = id => (id == MAIN_SPACE ? 0 : ids.indexOf(id) + 1);
  const delta = at(to) - at(from);
  if (!delta) {
    return null;
  }
  // Which way the row runs: to the next space, the leaving page goes towards the start of the line
  const way = (delta > 0 ? -1 : 1) * (rtl ? -1 : 1);
  return { out: way * SPACE_SLIDE, in: -way * SPACE_SLIDE };
}

/**
 * @param {number} value The pref's value.
 * @param {{fallback: number, min: number, max: number}} range
 * @returns {number}
 */
export function clampDelay(value, { fallback, min, max }) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

/**
 * Whether a window shows focus mode now: the pref is on, the window has a toolbar (not a popup), and it is not being
 * customized or in full screen, which hide the frame their own way. Normal and private windows alike.
 *
 * @param {{enabled: boolean, toolbar: boolean, customizing: boolean, fullscreen: boolean}} state
 * @returns {boolean}
 */
export function focusActive({ enabled, toolbar, customizing, fullscreen }) {
  return !!enabled && !!toolbar && !customizing && !fullscreen;
}

/**
 * Whether the sidebar sits on the window's left: the inline start in a left-to-right window, the inline end in a
 * right-to-left one, unless Firefox's sidebar settings moved it to the other side.
 *
 * @param {{rtl: boolean, positionEnd: boolean}} options
 */
export function sidebarAtLeft({ rtl, positionEnd }) {
  return rtl === positionEnd;
}

/**
 * Whether a pointer at clientX is at the edge that brings the sidebar in, in
 * focus mode (sadim.focus.revealOnEdge): within `edge` px of the window's side
 * where the sidebar is, over the page too. 8 px is about where a pointer
 * thrown at the side of a window that is not maximised comes to rest; over a
 * maximised window the screen's edge stops it there.
 *
 * @param {number} clientX
 * @param {number} width The window's inner width.
 * @param {{rtl: boolean, positionEnd: boolean, edge?: number}} options
 */
export function atRevealEdge(clientX, width, { rtl, positionEnd, edge = 8 }) {
  return sidebarAtLeft({ rtl, positionEnd }) ? clientX <= edge : clientX >= width - 1 - edge;
}

/**
 * Whether a pointer at clientX is in the floating sidebar's column, from the window's edge to the panel's far side:
 * over the panel or in the gap between it and the edge, where the sidebar stays out.
 *
 * @param {number} clientX
 * @param {{left: number, right: number}} box The panel's box.
 * @param {{rtl: boolean, positionEnd: boolean}} options
 */
export function inSidebarColumn(clientX, { left, right }, options) {
  return sidebarAtLeft(options) ? clientX <= right : clientX >= left;
}

/**
 * Focus mode's compact line (owner, 2026-12-17, second round; the internal focus-mode decision): 24 px high; back and
 * reload come in when the pointer is within REACH px of the line's start; the field unfolds from the host in UNFOLD ms;
 * the page's title shows for TITLE ms after a load, then gives way to the host.
 */
export const FOCUS_LINE = Object.freeze({ HEIGHT: 24, REACH: 120, UNFOLD: 150, TITLE: 2000 });

/** Pages the resting line names by nothing: the new tab and blank pages, where it shows the field's placeholder. */
const QUIET_PAGES = new Set(["about:blank", "about:home", "about:newtab", "about:privatebrowsing"]);

/**
 * What the resting line shows for a page: a web page's host without "www.", a file's name, an about: page without
 * its query, or "" for the new tab and blank pages. The host is the display form Firefox already chose (IDN rules
 * applied), passed in, so nothing here decodes a hostname.
 *
 * @param {{spec: string, scheme: string, host?: string}} uri
 * @returns {string}
 */
export function focusHost({ spec, scheme, host = "" }) {
  if (scheme == "http" || scheme == "https") {
    return host.replace(/^www\./i, "");
  }
  const plain = spec.split(/[?#]/)[0];
  if (scheme == "about") {
    return QUIET_PAGES.has(plain.toLowerCase()) ? "" : plain;
  }
  if (scheme == "file") {
    const name = plain.replace(/\/+$/, "").split("/").pop();
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  }
  return host || plain;
}

/**
 * Whether the pointer is within reach of the line's start, where back and reload come in: its distance to the box
 * (the chip and the place they take) is at most reach px.
 *
 * @param {{x: number, y: number}} point
 * @param {{left: number, right: number, top: number, bottom: number}} box
 */
export function nearLineStart({ x, y }, { left, right, top, bottom }, reach = FOCUS_LINE.REACH) {
  const dx = Math.max(left - x, 0, x - right);
  const dy = Math.max(top - y, 0, y - bottom);
  return Math.hypot(dx, dy) <= reach;
}

/* ---------------------------------------------------------------------------
 * The toolbar's order (owner, 2026-12-13, and 2026-12-20 for the sidebar
 * button): Back, Forward and Reload stand alone. Before the address bar only
 * those three and Firefox's spacers may stand; every other button goes after
 * the address bar, in the order it had, and the sidebar button first in that
 * row, before the main menu, because the sidebar it opens is at the window's
 * end too ("the button is on the left and the sidebar opens on the right,
 * which is an interface disaster", 2026-12-20).
 *
 * The sidebar button is placed only while vertical tabs are on (2026-12-30).
 * It opens the container that hosts the vertical tab strip; with the tabs back
 * in the toolbar's row it opens a sidebar the window no longer uses, and the
 * owner asked why it exists at all. It is also a widget with no implementation
 * in this build: CustomizableUI.getWidget("sidebar-button") answers with no
 * provider and no implementation, so the button draws with nothing behind it
 * and a click does nothing at all (measured in the draft build, 2026-12-30:
 * clicking it leaves the sidebar hidden, while SidebarController.show on the
 * same window opens it at 360 px). No module in the tree registers it. Do not
 * place it without the thing behind it, and do not answer this by registering a
 * second door to the same room: the tab context menu's "Turn on vertical tabs"
 * and the sidebar's own launcher both switch the layout.
 * ------------------------------------------------------------------------ */

/** The only widgets the toolbar may hold before the address bar. */
export const NAVBAR_START = Object.freeze(["back-button", "forward-button", "stop-reload-button"]);

/** Wasl's button, ours since 2026-12-30 (features/SadimWaslPanel.sys.mjs, initButton). */
export const WASL_BUTTON = "sadim-wasl-button";
/**
 * The add-on's own toolbar action, which this build no longer has: Wasl's button is Sadim's, so the manifest carries no
 * browser_action (extensions/wasl/extension/manifest.json). A profile that still lists the action in
 * browser.uiCustomization.state drops it here rather than carrying a widget with nothing behind it.
 */
export const WASL_ACTION = "wasl_sadim-browser-action";

const isSpacer = id => /^customizableui-special-(spring|spacer|separator)\d*$/.test(id) || id == "vertical-spacer";

/**
 * The nav-bar's placements with every widget that stands before the address
 * bar and is not the sidebar button, Back, Forward, Reload or a spacer moved
 * to just after the address bar and the spring that follows it. Returns the
 * same array when nothing moves, or when the address bar is not in the bar.
 *
 * @param {string[]} placements
 * @returns {string[]}
 */
export function tidyNavbar(placements, { vertical = false } = {}) {
  // The sidebar button leaves the row while vertical tabs are off: see the note
  // above on the widget that is not there. Filtering only when it is present
  // keeps the identity of the array, which is how tidyToolbar knows that
  // nothing moved.
  const drop = id => id == WASL_ACTION || (!vertical && id == "sidebar-button");
  const kept = placements.some(drop) ? placements.filter(id => !drop(id)) : placements;
  const urlbar = kept.indexOf("urlbar-container");
  if (urlbar < 0) {
    return kept;
  }
  // While vertical tabs are on it is not an ordinary widget: it opens the
  // container that hosts the vertical tab strip, and it stays at the nav-bar's
  // start, where browser.uiCustomization.state puts it and where the owner wants
  // the vertical tabs toggle (2026-12-21). It was moved to the row's end on
  // 2026-12-20 and that is withdrawn with the panel.
  const hasSidebar = vertical && kept.includes("sidebar-button");
  const without = hasSidebar ? kept.filter(id => id != "sidebar-button") : kept;
  const at = without.indexOf("urlbar-container");
  const before = without.slice(0, at);
  const moved = before.filter(id => !NAVBAR_START.includes(id) && !isSpacer(id));
  const after = without.slice(at + 1);
  const spring = after.length && isSpacer(after[0]) ? 1 : 0;
  const tidy = [
    // Back at the row's start, ahead of Back, as browser.uiCustomization.state
    // lists it (owner, 2026-12-21: the vertical tabs toggle returns to where it
    // was; the panel it used to sit beside is gone).
    ...(hasSidebar ? ["sidebar-button"] : []),
    ...before.filter(id => !moved.includes(id)),
    "urlbar-container",
    ...after.slice(0, spring),
    ...moved,
    ...after.slice(spring),
  ];
  // Wasl's button ends the row, beside Sadim's menu: the menu is outside the customizable area and stands at the row's
  // end, so the last widget in the area is the one that reads as "beside the menu". Placed by this rule rather than by
  // where an extension widget landed (owner, 2026-12-30: the add-on's action came after the strip's buttons in vertical
  // tabs instead of at the row's edge).
  const wasl = tidy.indexOf(WASL_BUTTON);
  if (wasl >= 0 && wasl != tidy.length - 1) {
    tidy.splice(wasl, 1);
    tidy.push(WASL_BUTTON);
  }
  // Same row, same array: tidyToolbar moves widgets only when this is a new one.
  const same = tidy.length === kept.length && tidy.every((id, index) => id === kept[index]);
  return same ? kept : tidy;
}

/* ---------------------------------------------------------------------------
 * Tab groups and split view (SadimTabGroups.sys.mjs). Firefox's own groups,
 * editor, saved groups and split view do the work; these are the rules for
 * what Sadim adds: the keys, "Group tabs from this site" and the split key.
 * Why each: internal tab-groups notes, "What Sadim does".
 * ------------------------------------------------------------------------ */

/** The modifiers of every tab group key: Alt+Shift, as Brave's group keys. */
export const GROUP_KEY_MODIFIERS = "alt,shift";

/**
 * Sadim's tab group keys, each Alt+Shift and a letter. C, W, X and Z are
 * Brave's (new tab in group, close group, next and previous group). Brave's
 * new group key, P, is Firefox's Profiles menu, so a new group is G. The rest
 * are Sadim's: R rename and recolour (the editor), U fold or unfold, D split.
 */
export const GROUP_KEYS = Object.freeze([
  { id: "key_sadimGroupNew", key: "G", action: "newGroup" },
  { id: "key_sadimGroupNewTab", key: "C", action: "newTabInGroup" },
  { id: "key_sadimGroupClose", key: "W", action: "closeGroup" },
  { id: "key_sadimGroupNext", key: "X", action: "nextGroup" },
  { id: "key_sadimGroupPrevious", key: "Z", action: "previousGroup" },
  { id: "key_sadimGroupEdit", key: "R", action: "editGroup" },
  { id: "key_sadimGroupFold", key: "U", action: "foldGroup" },
  { id: "key_sadimSplit", key: "D", action: "split" },
]);

/**
 * Alt+Shift letters already taken in a browser window. N opens a private
 * window with Tor (patches/0061-sadim-tor-menu.patch) and L copies the page's
 * address (features/SadimFeatures.sys.mjs, COPY_ADDRESS_KEY). The rest open
 * Firefox's menu bar menus, even with Shift and even while the menu bar is
 * hidden: File, Edit, View, History (S), Bookmarks, Profiles (P), Tools and
 * Help.
 */
export const TAKEN_ALT_SHIFT_KEYS = Object.freeze(["N", "L", "F", "E", "V", "S", "B", "P", "T", "H"]);

/**
 * The group a "next group" or "previous group" key goes to: the one after (or
 * before) the current tab's group in the window, or the first one after (or
 * before) the current tab when it is in no group. It wraps around the ends.
 *
 * @param {Array<{id: any, index: number}>} groups The window's groups, in tab strip order, each with its first tab's index.
 * @param {{group: any, index: number}} current The current tab's group (or null) and index.
 * @param {1|-1} step
 * @returns {any} A group id, or null when the window has no group to go to.
 */
export function stepGroup(groups, current, step) {
  const others = groups.filter(group => group.id !== current.group);
  if (!others.length) {
    return null;
  }
  const at = current.group === null ? -1 : groups.findIndex(group => group.id === current.group);
  if (at >= 0) {
    return groups[(at + step + groups.length) % groups.length].id;
  }
  const ahead = step > 0 ? groups.find(group => group.index > current.index) : groups.findLast(group => group.index < current.index);
  return (ahead ?? (step > 0 ? groups[0] : groups.at(-1))).id;
}

/** The fewest tabs from one site that "Group tabs from this site" offers to group. */
export const SITE_GROUP_MIN = 3;

/**
 * The site a tab is on, for grouping by site: the host of a web address
 * without a leading "www.", or null for anything else (new tab, about:,
 * file:, add-on pages), which no site group takes.
 *
 * @param {string} url
 * @returns {string|null}
 */
export function siteOf(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
    return null;
  }
  return parsed.hostname.replace(/^www\./, "");
}

/**
 * Whether a tab can join a group Sadim suggests: not pinned (Firefox never
 * groups pinned tabs), not in a group already, not hidden (another space's).
 */
function suggestible(tab) {
  return !tab.pinned && !tab.grouped && !tab.hidden;
}

/**
 * What "Group tabs from this site" offers for the tab the menu opened on:
 * every tab of the window from the same site that is not pinned, grouped or
 * hidden, when there are at least `min`. A split view moves as one: it joins
 * only when both its tabs are from the site. Nothing is ever grouped without
 * the user choosing the item.
 *
 * @param {Array<{id: any, url: string, pinned?: boolean, grouped?: boolean,
 *   hidden?: boolean, splitId?: any}>} tabs The window's tabs, in order.
 * @param {any} contextId The tab the menu opened on.
 * @param {number} [min]
 * @returns {{site: string, tabs: any[]}|null} The site and the tab ids, in order.
 */
export function siteGroupSuggestion(tabs, contextId, min = SITE_GROUP_MIN) {
  const context = tabs.find(tab => tab.id === contextId);
  const site = context && suggestible(context) ? siteOf(context.url) : null;
  if (!site) {
    return null;
  }
  const fromSite = tab => suggestible(tab) && siteOf(tab.url) === site;
  const splits = new Map();
  for (const tab of tabs) {
    if (tab.splitId !== null && tab.splitId !== undefined) {
      splits.set(tab.splitId, [...(splits.get(tab.splitId) ?? []), tab]);
    }
  }
  const members = tabs.filter(
    tab =>
      fromSite(tab) &&
      (tab.splitId === null || tab.splitId === undefined || splits.get(tab.splitId).every(fromSite))
  );
  if (members.length < min || !members.includes(context)) {
    return null;
  }
  return { site, tabs: members.map(tab => tab.id) };
}

/**
 * What the split key (Alt+Shift+D) does for the selected tabs:
 * - "separate": the current tab is in a split view, which goes back to two tabs;
 * - "split": exactly two tabs are selected, neither pinned nor in a split view,
 *   and they open side by side, as Firefox's "Open in split view" does;
 * - "pick": one tab is selected, so Firefox's "Add split view" opens a new tab
 *   beside it to pick the other side;
 * - null: nothing to do (pinned tabs, or three tabs and more).
 *
 * @param {Array<{pinned?: boolean, splitId?: any}>} selected The selected tabs; the current tab first.
 * @returns {"separate"|"split"|"pick"|null}
 */
export function splitKeyAction(selected) {
  const [current] = selected;
  if (!current) {
    return null;
  }
  const inSplit = tab => tab.splitId !== null && tab.splitId !== undefined;
  if (inSplit(current)) {
    return "separate";
  }
  if (selected.some(tab => tab.pinned || inSplit(tab))) {
    return null;
  }
  if (selected.length === 2) {
    return "split";
  }
  return selected.length === 1 ? "pick" : null;
}

/**
 * What closing a group (Alt+Shift+W) does. A group that can be saved closes
 * and stays in Tab groups, to reopen later, as Firefox's "Save and close
 * group" does: a key never loses a group. A group that cannot be saved (a
 * private window, or only new tabs) closes as one closed group, which
 * Ctrl+Shift+T and History bring back.
 *
 * @param {{privateWindow: boolean, saveable: boolean}} group
 * @returns {"save"|"close"}
 */
export function closeGroupAction({ privateWindow, saveable }) {
  return !privateWindow && saveable ? "save" : "close";
}

/**
 * Where a key moves the focus in the space rail, or null for a key the rail does not use.
 *
 * @param {string} key - the KeyboardEvent key
 * @param {number} index - the focused card
 * @param {number} count - how many cards the rail holds
 * @param {boolean} rtl - whether the rail runs from the right
 * @returns {number|null}
 */
export function railTarget(key, index, count, rtl) {
  if (count < 1) {
    return null;
  }
  const back = rtl ? 1 : -1;
  const forward = rtl ? -1 : 1;
  switch (key) {
    case "ArrowRight":
      return (index + forward + count) % count;
    case "ArrowLeft":
      return (index + back + count) % count;
    case "Home":
      return rtl ? count - 1 : 0;
    case "End":
      return rtl ? 0 : count - 1;
    default:
      return null;
  }
}
