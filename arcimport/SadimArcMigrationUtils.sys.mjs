/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { ArcMigrationUtilsClass } from "moz-src:///browser/components/migration/sadim/ArcMigrationUtils.sys.mjs";

/**
 * Sadim's reading of Arc's StorableSidebar.json, on top of Firefox's parser
 * (ArcMigrationUtils.sys.mjs, which Firefox provides for other browsers to
 * extend, as Zen does). It adds each space's icon and colour, reads the
 * newer `newContainerIDs` form when `containerIDs` has no pinned entry, names
 * untitled spaces in Sadim's strings, and reads the file with a status the
 * import screens can show.
 */

const kMaxColorDepth = 32;

/** The Fluent file with Sadim's Arc strings (arcimport/locales/). */
export const ARC_IMPORT_FTL = "browser/sadim/arc-import.ftl";

function pairs(list) {
  const result = [];
  if (Array.isArray(list)) {
    for (let i = 0; i + 1 < list.length; i += 2) {
      result.push([list[i], list[i + 1]]);
    }
  }
  return result;
}

/**
 * Arc writes a colour as `{red, green, blue, alpha, colorSpace: "extendedSRGB"}`
 * with floats that can fall outside 0 to 1.
 *
 * @param {object} color
 * @returns {number[]|null} `[r, g, b]` in 0 to 255, or null for a missing or
 *   transparent colour.
 */
export function arcColor(color) {
  if (!color || typeof color !== "object") {
    return null;
  }
  const channels = [color.red, color.green, color.blue];
  if (!channels.every(value => typeof value === "number" && isFinite(value))) {
    return null;
  }
  if (typeof color.alpha === "number" && color.alpha <= 0) {
    return null;
  }
  return channels.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255));
}

/**
 * A space's main colour: the single colour, else the first gradient colour,
 * else the theme's mid tone, else the first colour found in the theme.
 *
 * @param {object} space
 * @returns {number[]|null}
 */
export function arcSpaceColor(space) {
  const theme = space?.customInfo?.windowTheme;
  if (!theme || typeof theme !== "object") {
    return null;
  }
  const style = theme.background?.single?._0?.style?.color?._0;
  const candidates = [
    style?.blendedSingleColor?._0?.color,
    ...(style?.blendedGradient?._0?.baseColors ?? []),
    ...(style?.blendedGradient?._0?.overlayColors ?? []),
    theme.primaryColorPalette?.midTone,
  ];
  for (const candidate of candidates) {
    const color = arcColor(candidate);
    if (color) {
      return color;
    }
  }
  let found = null;
  const visit = (node, depth) => {
    if (found || !node || typeof node !== "object" || depth > kMaxColorDepth) {
      return;
    }
    if ("red" in node && "green" in node && "blue" in node) {
      found = arcColor(node);
      return;
    }
    for (const value of Array.isArray(node) ? node : Object.values(node)) {
      visit(value, depth + 1);
    }
  };
  visit(theme, 0);
  return found;
}

/**
 * A space's icon: an emoji (`emoji_v2`, or the integer `emoji` code point) or
 * one of Arc's named icons (`icon`).
 *
 * @param {object} space
 * @returns {{emoji?: string, name?: string}|null}
 */
export function arcSpaceIcon(space) {
  const iconType = space?.customInfo?.iconType;
  if (typeof iconType?.emoji_v2 === "string" && iconType.emoji_v2) {
    return { emoji: iconType.emoji_v2 };
  }
  if (Number.isInteger(iconType?.emoji)) {
    try {
      return { emoji: String.fromCodePoint(iconType.emoji) };
    } catch {}
  }
  if (typeof iconType?.icon === "string" && iconType.icon) {
    return { name: iconType.icon };
  }
  return null;
}

/**
 * Copies the sidebar with each space's pinned container taken from
 * `newContainerIDs` (`[{pinned: {}}, id, {unpinned: …}, id]`) when the older
 * `containerIDs` (`["pinned", id, …]`) has none. Firefox's parser reads only
 * the older form.
 *
 * @param {object} sidebar
 * @returns {object}
 */
export function withPinnedContainerIDs(sidebar) {
  const containers = sidebar?.sidebar?.containers;
  if (!Array.isArray(containers)) {
    return sidebar;
  }
  const fixSpace = space => {
    if (!space || typeof space !== "object") {
      return space;
    }
    if (pairs(space.containerIDs).some(([key]) => key === "pinned")) {
      return space;
    }
    const pinned = pairs(space.newContainerIDs).find(
      ([key]) => key && typeof key === "object" && "pinned" in key
    )?.[1];
    if (typeof pinned !== "string") {
      return space;
    }
    return { ...space, containerIDs: ["pinned", pinned] };
  };
  return {
    ...sidebar,
    sidebar: {
      ...sidebar.sidebar,
      containers: containers.map(container =>
        container && Array.isArray(container.spaces)
          ? { ...container, spaces: container.spaces.map(fixSpace) }
          : container
      ),
    },
  };
}

export class SadimArcMigrationUtilsClass extends ArcMigrationUtilsClass {
  #l10n = null;

  get l10n() {
    if (!this.#l10n) {
      this.#l10n = new Localization([ARC_IMPORT_FTL]);
    }
    return this.#l10n;
  }

  async parseArcSidebar(sidebar) {
    return super.parseArcSidebar(withPinnedContainerIDs(sidebar));
  }

  async parseArcSpace(space, items, options) {
    return {
      ...(await super.parseArcSpace(space, items, options)),
      icon: arcSpaceIcon(space),
      color: arcSpaceColor(space),
    };
  }

  async parseArcSpaceTitle(space, number) {
    return (
      (typeof space.title === "string" && space.title.trim()) ||
      (await this.l10n.formatValue("sadim-arc-untitled-space", { number }))
    );
  }

  /**
   * Reads and parses StorableSidebar.json.
   *
   * @param {string} path
   * @returns {Promise<{status: "ok"|"missing"|"corrupt", sidebar?: object, plan?: object}>}
   *   "missing" when there is no file, "corrupt" when it is not JSON or not an
   *   Arc sidebar; otherwise the parsed file and the plan for every profile.
   */
  async readSidebar(path) {
    let sidebar;
    try {
      sidebar = await IOUtils.readJSON(path);
    } catch (ex) {
      return { status: ex?.name === "NotFoundError" ? "missing" : "corrupt" };
    }
    if (!Array.isArray(sidebar?.sidebar?.containers)) {
      return { status: "corrupt" };
    }
    return {
      status: "ok",
      sidebar,
      plan: await this.parseArcSidebar(sidebar),
    };
  }
}

export const SadimArcMigrationUtils = new SadimArcMigrationUtilsClass();
