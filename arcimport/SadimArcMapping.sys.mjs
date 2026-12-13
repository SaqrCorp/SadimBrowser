/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * How an Arc space becomes a Sadim workspace. Pure functions with no Firefox
 * dependency, so Node can test them (arcimport/tests/).
 *
 * An Arc space becomes a Sadim space (tabs/SadimSpaces.sys.mjs): a container
 * (a separate cookie jar, named, coloured and with an icon, like an Arc space
 * with its own profile), its top-level pinned tabs become pinned tabs in that
 * container, and each top-level pinned folder becomes a collapsed tab group of
 * the space's colour. The full folder tree, at any depth, is also imported as
 * bookmarks by ArcMigrationUtils.convertSidebarToBookmarks.
 * Reasons: SadimBrowser-internal/docs/research/arc-import.md, section 6.
 */

import {
  SPACE_COLOR_VALUES,
  SPACE_ICONS,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

/** The colours a space's colour can land on, with their values: the spaces' own. */
export const WORKSPACE_COLORS = SPACE_COLOR_VALUES;

/** A colour with less saturation or value than this is gray. */
const kGraySaturation = 0.18;
const kGrayValue = 0.15;

/** Firefox's container icons (CONTAINER_ICONS in ContextualIdentityService), as the spaces draw them. */
export const CONTAINER_ICONS = Object.freeze(Object.keys(SPACE_ICONS));

/**
 * Arc space icons to Firefox container icons. An emoji matches by its code
 * points, an Arc icon name by a word in it. Arc's list of icon names is not
 * published (UNVERIFIED), so names match loosely and anything else is "circle".
 */
const kIconRules = [
  ["briefcase", "💼👔🏢💻🖥📊📈📁🗂📝✏📚🎓🏫", ["briefcase", "work", "laptop", "desktop", "building", "chart", "folder", "book", "doc", "pencil", "graduation", "school"]],
  ["dollar", "💰💵💸💳🏦🪙💲", ["dollar", "money", "bank", "creditcard", "banknote", "coin"]],
  ["cart", "🛒🛍", ["cart", "bag", "shopping", "basket", "store"]],
  ["vacation", "✈🏖🏝🧳🗺🌍🌎🌏⛱🚀🌐", ["airplane", "plane", "suitcase", "map", "globe", "travel", "beach", "rocket", "planet"]],
  ["gift", "🎁🎉🎂🎈🎊", ["gift", "party", "balloon", "birthday"]],
  ["food", "🍔🍕🍜🍳☕🍽🍰🍩🥐🍱", ["food", "fork", "cup", "coffee", "cooking", "cake", "takeout"]],
  ["fruit", "🍎🍏🍓🍌🍇🍊🍋🍉🍒🥝🍑🍍", ["apple", "fruit", "carrot", "cherry"]],
  ["pet", "🐶🐱🐾🐕🐈🐟🦊🐻🐰🐢🐦", ["paw", "pet", "dog", "cat", "hare", "tortoise", "bird", "fish", "pawprint"]],
  ["tree", "🌲🌳🌴🌱🌿🍀🌵🌻🌸", ["tree", "leaf", "plant", "flower", "camera.macro", "sun"]],
  ["chill", "😎🎮🎵🎶🎧🎬📺🛋🎨🎸⚽🏀", ["gamecontroller", "game", "music", "headphones", "film", "tv", "sofa", "paintbrush", "palette", "guitar", "sport", "ball"]],
  ["fence", "🔒🛡🔐🚧🔑", ["lock", "shield", "key", "fence"]],
  ["fingerprint", "👤🙂🧑🆔👩👨😀😊🏠🏡", ["person", "fingerprint", "id", "face", "house", "home"]],
];

/**
 * @param {number[]} rgb `[r, g, b]` in 0 to 255.
 * @returns {{h: number, s: number, v: number}} Hue in degrees, saturation and
 *   value in 0 to 1.
 */
export function toHsv([r, g, b]) {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === rn) {
      h = ((gn - bn) / d) % 6;
    } else if (max === gn) {
      h = (bn - rn) / d + 2;
    } else {
      h = (rn - gn) / d + 4;
    }
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * The workspace colour closest in hue to an Arc colour; gray when the colour
 * has too little colour in it, and "gray" when there is none.
 *
 * @param {number[]|null} rgb `[r, g, b]` in 0 to 255, or null.
 * @returns {string} A key of WORKSPACE_COLORS.
 */
export function closestColor(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return "gray";
  }
  const { h, s, v } = toHsv(rgb);
  if (s < kGraySaturation || v < kGrayValue) {
    return "gray";
  }
  let best = "gray";
  let bestDistance = Infinity;
  for (const [name, hex] of Object.entries(WORKSPACE_COLORS)) {
    if (name === "gray") {
      continue;
    }
    const diff = Math.abs(toHsv(hexToRgb(hex)).h - h);
    const distance = Math.min(diff, 360 - diff);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = name;
    }
  }
  return best;
}

/**
 * The container icon for an Arc space icon.
 *
 * @param {{emoji?: string, name?: string}|null} icon
 * @returns {string} One of CONTAINER_ICONS.
 */
export function containerIcon(icon) {
  if (icon?.emoji) {
    const emoji = icon.emoji.replace(/[\uFE0E\uFE0F\u200D]/g, "");
    for (const [result, emojis] of kIconRules) {
      if ([...emoji].some(ch => emojis.includes(ch))) {
        return result;
      }
    }
  }
  if (icon?.name) {
    const name = icon.name.toLowerCase();
    for (const [result, , words] of kIconRules) {
      if (words.some(word => name.includes(word))) {
        return result;
      }
    }
  }
  return "circle";
}

function flattenTabs(items) {
  return items.flatMap(item =>
    item.type === "folder" ? flattenTabs(item.items) : [item]
  );
}

function countFolders(items) {
  return items.reduce(
    (n, item) => (item.type === "folder" ? n + 1 + countFolders(item.items) : n),
    0
  );
}

function folderDepth(items) {
  return items.reduce(
    (d, item) =>
      item.type === "folder" ? Math.max(d, 1 + folderDepth(item.items)) : d,
    0
  );
}

/**
 * Counts for one space, for the preview and the result summary.
 *
 * @param {object} space A space from SadimArcMigrationUtils.parseArcSidebar.
 * @returns {{tabs: number, pinnedTabs: number, folders: number, depth: number}}
 *   Every tab at any depth, the top-level tabs, every folder, and the deepest
 *   folder nesting.
 */
export function countSpace(space) {
  return {
    tabs: flattenTabs(space.items).length,
    pinnedTabs: space.items.filter(item => item.type === "tab").length,
    folders: countFolders(space.items),
    depth: folderDepth(space.items),
  };
}

/**
 * What an import will bring in, for the preview: each space with its counts,
 * the Favorites, and the totals.
 *
 * @param {{favorites: object[], spaces: object[]}} plan A plan for one profile.
 * @returns {object}
 */
export function summarise(plan) {
  const spaces = plan.spaces.map(space => ({
    id: space.id,
    title: space.title,
    color: closestColor(space.color),
    icon: containerIcon(space.icon),
    ...countSpace(space),
  }));
  return {
    favorites: plan.favorites.length,
    spaces,
    emptySpaces: spaces.filter(space => !space.tabs).length,
    tabs: spaces.reduce((n, space) => n + space.tabs, 0),
    folders: spaces.reduce((n, space) => n + space.folders, 0),
  };
}

/**
 * Plans the workspaces for one profile: a container per space, its top-level
 * tabs as pinned tabs, and its top-level folders as tab groups holding every
 * tab inside them, nested folders flattened in order. Spaces with nothing
 * pinned still get a container, so the space and its name survive.
 *
 * Opening tabs costs memory even when they are not loaded, so at most
 * `maxTabs` tabs are opened, in sidebar order; the bookmarks hold the rest.
 *
 * @param {{spaces: object[]}} plan A plan for one profile.
 * @param {object} [options]
 * @param {number} [options.maxTabs=500]
 * @returns {{workspaces: object[], opened: number, skipped: number}}
 */
export function planWorkspaces(plan, { maxTabs = 500 } = {}) {
  let opened = 0;
  let skipped = 0;
  const take = tabs => {
    const room = Math.max(0, maxTabs - opened);
    const kept = tabs.slice(0, room);
    opened += kept.length;
    skipped += tabs.length - kept.length;
    return kept.map(({ url, title }) => ({ url, title }));
  };
  const workspaces = plan.spaces.map(space => {
    const pinned = take(space.items.filter(item => item.type === "tab"));
    const groups = [];
    for (const folder of space.items.filter(item => item.type === "folder")) {
      const tabs = take(flattenTabs(folder.items));
      if (tabs.length) {
        groups.push({ label: folder.title, tabs });
      }
    }
    return {
      id: space.id,
      name: space.title,
      color: closestColor(space.color),
      icon: containerIcon(space.icon),
      pinned,
      groups,
    };
  });
  return { workspaces, opened, skipped };
}

/**
 * The module's exports under one name, for ChromeUtils.defineESModuleGetters,
 * which reads a named export.
 */
export const SadimArcMapping = Object.freeze({
  WORKSPACE_COLORS,
  CONTAINER_ICONS,
  toHsv,
  closestColor,
  containerIcon,
  countSpace,
  summarise,
  planWorkspaces,
});
