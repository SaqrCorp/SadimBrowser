// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

/**
 * Builds synthetic StorableSidebar.json files in Arc's shape, for the tests
 * and the fixtures. The shape follows Firefox's own test
 * (browser/components/migration/tests/unit/test_Arc_spaces.js, MPL-2.0), the
 * synthetic fixture of krystianslowik/arkt
 * (Tests/ArcImportTests/Fixtures/StorableSidebar-synthetic.json, MIT) and the
 * writer in AdamEXu/arc-alive (ArcSidebar.swift, MIT): SadimBrowser-internal/docs/research/arc-import.md.
 * No real person's data: every title is made up and every address is a public
 * page or example.com.
 */

let gNextId = 1;

function nextId(prefix) {
  return `${prefix}-${String(gNextId++).padStart(4, "0")}`;
}

export function resetIds() {
  gNextId = 1;
}

/** An Arc colour: extended sRGB floats. */
export function rgb(red, green, blue) {
  return { red, green, blue, alpha: 1, colorSpace: "extendedSRGB" };
}

export function singleColorTheme(color) {
  return {
    background: {
      single: {
        _0: {
          style: {
            color: {
              _0: {
                blendedSingleColor: {
                  _0: {
                    color,
                    translucencyStyle: "light",
                    modifiers: { intensityFactor: 0.5, noiseFactor: 0, overlay: "grain" },
                  },
                },
              },
            },
          },
          isVibrant: false,
          contentOverBackgroundAppearance: "light",
        },
      },
    },
    primaryColorPalette: { midTone: color },
  };
}

export function gradientTheme(baseColors, overlayColors = []) {
  return {
    background: {
      single: {
        _0: {
          style: {
            color: {
              _0: {
                blendedGradient: {
                  _0: {
                    baseColors,
                    overlayColors,
                    translucencyStyle: "light",
                    modifiers: { intensityFactor: 0.6, noiseFactor: 0.1, overlay: "sand" },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

export const tab = (url, title, customTitle = null) => ({ kind: "tab", url, title, customTitle });
export const folder = (title, children) => ({ kind: "folder", title, children });
export const split = (...children) => ({ kind: "split", children });
export const easel = () => ({ kind: "easel" });
export const note = () => ({ kind: "note" });

const DEFAULT_PROFILE = { default: true };
export const customProfile = directoryBasename => ({ custom: { _0: { directoryBasename } } });

/**
 * @param {object} options
 * @param {object[]} options.spaces `{title, profile, icon, theme, pinned, unpinned, legacyIds, newIds}`
 * @param {object} [options.favorites] Map of profile directory name to a list of tabs.
 * @param {boolean} [options.littleArcFirst] Put a Little Arc container first, as seen on Windows.
 * @returns {object} The StorableSidebar.json contents.
 */
export function buildSidebar({ spaces, favorites = {}, littleArcFirst = true }) {
  const items = [];
  const add = item => {
    items.push(item.id, item);
    return item.id;
  };
  const base = (id, parentID, title, data) => ({
    id,
    parentID,
    childrenIds: [],
    title,
    createdAt: 780000000 + gNextId,
    isUnread: false,
    originatingDevice: "FIXTURE-DEVICE",
    data,
  });
  const addNode = (node, parentID) => {
    const id = nextId(node.kind);
    let item;
    if (node.kind === "tab") {
      item = base(id, parentID, node.customTitle, {
        tab: { savedURL: node.url, savedTitle: node.title, savedMuteStatus: "allowAudio" },
      });
    } else if (node.kind === "folder") {
      item = base(id, parentID, node.title, { list: {} });
    } else if (node.kind === "split") {
      item = base(id, parentID, null, {
        splitView: { layoutOrientation: "horizontal", itemWidthFactors: [0.5, 0.5] },
      });
    } else if (node.kind === "easel") {
      item = base(id, parentID, null, { easel: {} });
    } else {
      item = base(id, parentID, null, { arcDocument: {} });
    }
    add(item);
    for (const child of node.children ?? []) {
      item.childrenIds.push(addNode(child, id));
    }
    return id;
  };
  const addRoot = (containerType, children) => {
    const id = nextId("container");
    const item = base(id, null, null, { itemContainer: { containerType } });
    add(item);
    for (const child of children) {
      item.childrenIds.push(addNode(child, id));
    }
    return id;
  };

  const spaceEntries = [];
  for (const space of spaces) {
    const id = space.id ?? nextId("space");
    const pinnedId = addRoot({ spaceItems: { _0: id } }, space.pinned ?? []);
    const unpinnedId = addRoot({ spaceItems: { _0: id } }, space.unpinned ?? []);
    const entry = {
      id,
      title: space.title,
      profile: space.profile ?? DEFAULT_PROFILE,
      customInfo: {},
    };
    if (space.legacyIds !== false) {
      entry.containerIDs = ["pinned", pinnedId, "unpinned", unpinnedId];
    }
    if (space.newIds !== false) {
      entry.newContainerIDs = [{ pinned: {} }, pinnedId, { unpinned: { _0: { shared: {} } } }, unpinnedId];
    }
    if (space.icon) {
      entry.customInfo.iconType = space.icon;
    }
    if (space.theme) {
      entry.customInfo.windowTheme = space.theme;
    }
    spaceEntries.push(id, entry);
  }

  const topApps = [];
  for (const [profile, tabs] of Object.entries(favorites)) {
    const marker = profile === "Default" ? DEFAULT_PROFILE : customProfile(profile);
    topApps.push(marker, addRoot({ topApps: { _0: marker } }, tabs));
  }

  const containers = [];
  if (littleArcFirst) {
    containers.push({ littleBrowser: { _0: "FIXTURE-LITTLE-ARC" } }, {
      spaces: ["little-space", { id: "little-space", title: "", profile: DEFAULT_PROFILE, containerIDs: ["unpinned", "little-unpinned"] }],
      items: ["little-unpinned", { id: "little-unpinned", parentID: null, childrenIds: [], title: null, data: { itemContainer: { containerType: { spaceItems: { _0: "little-space" } } } } }],
      topAppsContainerIDs: [],
    });
  }
  containers.push({ global: {} }, { spaces: spaceEntries, items, topAppsContainerIDs: topApps });
  return { version: 1, sidebar: { containers }, sidebarSyncState: {}, firebaseSyncState: {} };
}

/** The fixture the screenshots and most tests use: English and Arabic spaces. */
export function sampleSidebar() {
  resetIds();
  return buildSidebar({
    favorites: {
      Default: [
        tab("https://www.openstreetmap.org/", "OpenStreetMap"),
        tab("https://developer.mozilla.org/", "MDN Web Docs"),
        tab("https://ar.wikipedia.org/", "ويكيبيديا"),
        tab("arc://boosts", "Boosts"),
      ],
      "Profile 1": [tab("https://example.org/", "Example")],
    },
    spaces: [
      {
        title: "Work",
        icon: { emoji_v2: "💼", emoji: 128188 },
        theme: singleColorTheme(rgb(0.29, 0.8, 0.6)),
        pinned: [
          tab("https://example.com/mail", "Inbox"),
          tab("https://example.com/calendar", "Calendar", "Team calendar"),
          folder("Projects", [
            tab("https://example.com/plan", "Plan"),
            folder("Sadim", [
              tab("https://example.com/sadim/notes", "Notes"),
              folder("Research", [
                tab("https://example.com/sadim/research", "Reading list"),
                folder("Arc", [
                  tab("https://example.com/sadim/research/arc", "Arc's sidebar"),
                ]),
              ]),
            ]),
          ]),
          folder("Docs", [tab("https://developer.mozilla.org/en-US/docs/Web", "Web docs")]),
          split(tab("https://example.com/left", "Left"), tab("https://example.com/right", "Right")),
          easel(),
          tab("arc://settings", "Settings"),
        ],
        unpinned: [tab("https://example.com/today", "Today's page")],
      },
      {
        title: "البحث",
        icon: { emoji_v2: "📚" },
        theme: gradientTheme([rgb(0.48, 0.7, 1.0), rgb(0.3, 0.4, 0.9)]),
        pinned: [
          tab("https://example.com/lectures", "Lectures", "جدول المحاضرات"),
          folder("مراجع", [
            tab("https://ar.wikipedia.org/wiki/%D8%AE%D8%B7_%D8%B9%D8%B1%D8%A8%D9%8A", "خط عربي - ويكيبيديا"),
            folder("قديم", [tab("https://example.org/old", "مقالة قديمة")]),
          ]),
        ],
      },
      {
        title: "Home",
        icon: { icon: "house" },
        theme: { primaryColorPalette: { midTone: rgb(0.96, 0.52, 0.83) } },
        pinned: [tab("https://www.openstreetmap.org/#map=12/30.04/31.24", "Map")],
      },
      { title: "Empty", icon: { icon: "star" }, pinned: [], unpinned: [tab("https://example.com/t", "Temporary")] },
      {
        title: "",
        legacyIds: false,
        theme: singleColorTheme(rgb(1.0, 0.58, 0.4)),
        pinned: [tab("https://example.net/", "Example net")],
      },
      {
        title: "Side project",
        profile: customProfile("Profile 1"),
        icon: { emoji_v2: "🚀" },
        theme: singleColorTheme(rgb(0.83, 0.56, 1.0)),
        pinned: [tab("https://example.org/side", "Side project board")],
      },
    ],
  });
}
