/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The address bar's list of actions (">" or F2) as a plain list: one action
 * per row, grouped under a heading (Tabs, Page, Sadim, Settings), each with
 * its keyboard shortcut at the end. Firefox's actions-mode provider
 * (UrlbarProviderActionsSearchMode.sys.mjs) asks this module for the order,
 * the heading and the shortcut of each action
 * (patches/0095-sadim-actions-list.patch); features.css lays the rows out.
 */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  ShortcutUtils: "resource://gre/modules/ShortcutUtils.sys.mjs",
});

/**
 * The groups in the order they show, and the actions in each, in order. The
 * keys are Firefox's (QuickActionsLoaderDefault.sys.mjs) and Sadim's
 * (SadimQuickActions.sys.mjs). An action not listed here goes last, under
 * Sadim.
 */
export const GROUPS = [
  [
    "tabs",
    [
      "sadim-tabs",
      "sadim-duplicates",
      "sadim-split",
      "sadim-unsplit",
      "sadim-sidebar-tabs",
      "sadim-top-tabs",
      "firefoxview",
      "mute",
      "private",
      "sadim-tor",
    ],
  ],
  [
    "page",
    [
      "sadim-reader",
      "sadim-translate-page",
      "translate",
      "sadim-wasl-summarise",
      "sadim-wasl-ask",
      "sadim-wasl-translate-selection",
      "sadim-wasl-explain",
      "print",
      "savepdf",
      "screenshot",
      "viewsource",
      "inspect",
      "colorpicker",
    ],
  ],
  [
    "sadim",
    [
      "downloads",
      "bookmarks",
      "library",
      "clear",
      "restart",
      "refresh",
      "update",
    ],
  ],
  [
    "settings",
    [
      "settings",
      "sadim-privacy",
      "sadim-search-settings",
      "sadim-languages",
      "sadim-dates",
      "sadim-home",
      "logins",
      "addons",
      "extensions",
      "themes",
    ],
  ],
];

const DEFAULT_GROUP = "sadim";

/** Where each listed action sits: its group and its place in the whole list. */
const PLACES = new Map(
  GROUPS.flatMap(([group, keys], g) =>
    keys.map((key, i) => [key, { group, rank: g * 1000 + i }])
  )
);
const DEFAULT_RANK = GROUPS.findIndex(([group]) => group == DEFAULT_GROUP) * 1000 + 999;

/**
 * The <key> elements of browser-sets.inc.xhtml that run the same command as
 * an action, by action key. The first one the window has and has not
 * disabled is shown (key_sanitize_mac replaces key_sanitize on macOS).
 * Firefox's split view keys have no key assigned yet, so they show nothing.
 */
export const SHORTCUT_KEYS = {
  "sadim-reader": ["key_toggleReaderMode"],
  "sadim-split": ["key_addTabSplitView"],
  "sadim-unsplit": ["key_separateTabSplitView"],
  bookmarks: ["manBookmarkKb"],
  clear: ["key_sanitize", "key_sanitize_mac"],
  downloads: ["key_openDownloads"],
  addons: ["key_openAddons"],
  mute: ["key_toggleMute"],
  print: ["printKb"],
  private: ["key_privatebrowsing"],
  screenshot: ["key_screenshot"],
  viewsource: ["key_viewSource"],
};

/**
 * The group an action is listed under.
 *
 * @param {string} key An action key.
 * @returns {string} "tabs", "page", "sadim" or "settings".
 */
export function actionGroup(key) {
  return PLACES.get(key)?.group ?? DEFAULT_GROUP;
}

/**
 * Actions in list order: by group, then by their place in the group; actions
 * not listed keep the order they came in, last in the Sadim group.
 *
 * @param {Iterable<string>} keys
 * @returns {string[]}
 */
export function orderActions(keys) {
  let rank = key => PLACES.get(key)?.rank ?? DEFAULT_RANK;
  // Array.prototype.sort is stable, so unlisted actions keep their order.
  return [...keys].sort((a, b) => rank(a) - rank(b));
}

/**
 * The heading over an action's group, as the address bar's row label: a
 * Fluent message with a .label attribute (features.ftl).
 *
 * @param {string} key
 * @returns {{id: string}}
 */
export function groupLabel(key) {
  return { id: `sadim-actions-group-${actionGroup(key)}` };
}

/**
 * The keyboard shortcut that does what an action does, as Firefox writes it
 * in its menus ("Ctrl+Shift+Y", "⇧⌘Y"), or "" when there is none.
 *
 * @param {string} key
 * @param {object} win A browser window.
 * @returns {string}
 */
export function actionShortcut(key, win) {
  for (let id of SHORTCUT_KEYS[key] ?? []) {
    let keyEl = win?.document.getElementById(id);
    // A key with neither attribute has no shortcut yet (split view's), and
    // prettifyShortcut would warn about it.
    if (
      !keyEl ||
      keyEl.getAttribute("disabled") == "true" ||
      !(keyEl.getAttribute("key") || keyEl.getAttribute("keycode"))
    ) {
      continue;
    }
    return lazy.ShortcutUtils.prettifyShortcut(keyEl);
  }
  return "";
}

/**
 * What the address bar's actions-mode provider calls. Its lazy module getter
 * reads the export named after the module.
 */
export const SadimActionsList = { orderActions, groupLabel, actionShortcut };
