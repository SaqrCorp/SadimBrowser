// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

import { stubs, modules, prefs, observers, l10nState, readFtl } from "./shim.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { buildSidebar, sampleSidebar, tab, folder, rgb, singleColorTheme, customProfile, resetIds } from "./sidebar-builder.mjs";
import { FIXTURES, WINDOWS_ARC, fixtureFiles } from "./make-fixtures.mjs";

const { MigrationUtils } = await import("resource:///modules/MigrationUtils.sys.mjs");
const { chromeStub } = await import("resource:///modules/ChromeProfileMigrator.sys.mjs");
const kSadim = "moz-src:///browser/components/migration/sadim/";
for (const file of ["SadimArcMapping", "SadimArcMigrationUtils", "SadimArcWorkspaces"]) {
  modules.set(`${kSadim}${file}.sys.mjs`, await import(`${kSadim}${file}.sys.mjs`));
}
const Mapping = modules.get(`${kSadim}SadimArcMapping.sys.mjs`);
const Sadim = modules.get(`${kSadim}SadimArcMigrationUtils.sys.mjs`);
const { ArcProfileMigrator } = await import("moz-src:///browser/components/migration/sadim/ArcProfileMigrator.sys.mjs");

const { SadimArcMigrationUtils } = Sadim;
const T = MigrationUtils.resourceTypes;

stubs.PlacesUtils = { bookmarks: { TYPE_FOLDER: 2, toolbarGuid: "toolbar_____" } };
stubs.PrivateBrowsingUtils = { isWindowPrivate: win => !!win.isPrivate };
const tabValues = new WeakMap();
stubs.SessionStore = {
  getCustomTabValue: (t, key) => tabValues.get(t)?.[key] ?? "",
  setCustomTabValue(t, key, value) {
    tabValues.set(t, { ...tabValues.get(t), [key]: value });
  },
};

/**
 * A browser window with just the parts openWorkspaces uses. As in ESR 153, a
 * lazy tab ignores addTab's `pinned` option, and pinTab moves a tab to the end
 * of the pinned tabs.
 */
function fakeWindow() {
  const tabs = [];
  const groups = [];
  return {
    tabs,
    groups,
    gBrowser: {
      tabs,
      addTab(url, options) {
        const t = { url, ...options, pinned: options.createLazyBrowser ? false : !!options.pinned };
        tabs.push(t);
        return t;
      },
      pinTab(t) {
        tabs.splice(tabs.indexOf(t), 1);
        t.pinned = true;
        tabs.splice(tabs.filter(other => other.pinned).length, 0, t);
      },
      addTabGroup(groupTabs, { label, color }) {
        const group = { label, color, tabs: groupTabs, collapsed: false };
        groups.push(group);
        return group;
      },
    },
  };
}

/** Firefox's four default containers, named by l10nId as in ESR 153. */
const kDefaultContainers = [
  { l10nId: "user-context-personal", label: "Personal", color: "blue", icon: "fingerprint" },
  { l10nId: "user-context-work", label: "Work", color: "orange", icon: "briefcase" },
  { l10nId: "user-context-banking", label: "Banking", color: "green", icon: "dollar" },
  { l10nId: "user-context-shopping", label: "Shopping", color: "pink", icon: "cart" },
];

function fakeContainers(defaults = []) {
  const identities = defaults.map(({ label, ...identity }, i) => ({ userContextId: i + 1, public: true, ...identity }));
  const labels = new Map(defaults.map(({ label }, i) => [i + 1, label]));
  return {
    identities,
    getPublicIdentities: () => identities.map(identity => ({ ...identity })),
    getUserContextLabel: id => identities.find(identity => identity.userContextId === id)?.name ?? labels.get(id) ?? "",
    create(name, icon, color) {
      const identity = { userContextId: identities.length + 1, public: true, name, icon, color };
      identities.push(identity);
      return { ...identity };
    },
  };
}

/** SadimSpaces' profile-wide list of spaces, as adopt() keeps it: each container once, in order. */
function fakeSpaces() {
  const ids = [];
  return {
    ids,
    adopt(userContextId) {
      if (!stubs.ContextualIdentityService.identities.some(identity => identity.userContextId === userContextId)) {
        throw new Error(`No container ${userContextId}`);
      }
      if (!ids.includes(userContextId)) {
        ids.push(userContextId);
      }
    },
  };
}

const parse = sidebar => SadimArcMigrationUtils.parseArcSidebar(sidebar);
const titles = items => items.map(item => item.title);

beforeEach(() => {
  prefs.clear();
  observers.clear();
  l10nState.locale = "en-US";
  MigrationUtils.inserted.length = 0;
  chromeStub.resources = [];
  chromeStub.realDataPath = null;
  stubs.ContextualIdentityService = fakeContainers();
  stubs.SadimSpaces = fakeSpaces();
  stubs.BrowserWindowTracker = { getTopWindow: () => null };
});

test("the committed fixtures match make-fixtures.mjs", async () => {
  for (const [file, contents] of Object.entries(fixtureFiles())) {
    assert.equal(await fs.readFile(path.join(FIXTURES, file), "utf8"), contents, file);
  }
});

test("reads the global sidebar even when a Little Arc container comes first", async () => {
  const plan = await parse(sampleSidebar());
  assert.deepEqual(
    plan.spaces.map(space => [space.title, space.profile]),
    [
      ["Work", "Default"],
      ["البحث", "Default"],
      ["Home", "Default"],
      ["Empty", "Default"],
      ["Space 5", "Default"],
      ["Side project", "Profile 1"],
    ]
  );
  const work = plan.spaces[0];
  // Custom titles win, folders keep their place, the split view is flattened,
  // and the Easel, the arc:// page and the unpinned tab are left out.
  assert.deepEqual(titles(work.items), ["Inbox", "Team calendar", "Projects", "Docs", "Left", "Right"]);
  assert.deepEqual(
    plan.favorites.map(f => [f.title, f.profile]),
    [["OpenStreetMap", "Default"], ["MDN Web Docs", "Default"], ["ويكيبيديا", "Default"], ["Example", "Profile 1"]]
  );
});

test("keeps folders nested four deep, as bookmarks and in the counts", async () => {
  const plan = await parse(sampleSidebar());
  const projects = plan.spaces[0].items[2];
  const chain = [];
  for (let node = projects; node; node = node.items.find(item => item.type === "folder")) {
    chain.push(node.title);
  }
  assert.deepEqual(chain, ["Projects", "Sadim", "Research", "Arc"]);
  assert.deepEqual(Mapping.countSpace(plan.spaces[0]), { tabs: 9, pinnedTabs: 4, folders: 5, depth: 4 });

  const bookmarks = await SadimArcMigrationUtils.convertSidebarToBookmarks(sampleSidebar(), "Default");
  const work = bookmarks.find(b => b.title === "Work");
  let node = work.children.find(b => b.title === "Projects");
  for (const name of ["Sadim", "Research", "Arc"]) {
    node = node.children.find(b => b.title === name);
    assert.ok(node, name);
  }
  assert.deepEqual(node.children, [{ url: "https://example.com/sadim/research/arc", title: "Arc's sidebar" }]);
});

test("keeps Arabic titles of spaces, folders and tabs as written", async () => {
  const plan = await parse(sampleSidebar());
  const research = plan.spaces[1];
  assert.equal(research.title, "البحث");
  assert.deepEqual(titles(research.items), ["جدول المحاضرات", "مراجع"]);
  assert.deepEqual(titles(research.items[1].items), ["خط عربي - ويكيبيديا", "قديم"]);
  assert.equal(
    research.items[1].items[0].url,
    "https://ar.wikipedia.org/wiki/%D8%AE%D8%B7_%D8%B9%D8%B1%D8%A8%D9%8A"
  );
});

test("names untitled spaces in the interface language", async () => {
  l10nState.locale = "ar";
  const plan = await parse(sampleSidebar());
  assert.equal(plan.spaces[4].title, "المساحة 5");
});

test("finds the pinned section in newContainerIDs when containerIDs is missing", async () => {
  const plan = await parse(sampleSidebar());
  assert.deepEqual(titles(plan.spaces[4].items), ["Example net"]);
});

test("imports an empty space as a workspace with no tabs and no bookmark folder", async () => {
  const plan = SadimArcMigrationUtils.filterArcPlan(await parse(sampleSidebar()), "Default");
  const summary = Mapping.summarise(plan);
  assert.equal(summary.emptySpaces, 1);
  assert.deepEqual(summary.spaces[3], {
    id: plan.spaces[3].id, title: "Empty", color: "gray", icon: "circle", tabs: 0, pinnedTabs: 0, folders: 0, depth: 0,
  });
  const bookmarks = await SadimArcMigrationUtils.convertSidebarToBookmarks(sampleSidebar(), "Default");
  assert.ok(!bookmarks.some(b => b.title === "Empty"));
  const { workspaces } = Mapping.planWorkspaces(plan);
  assert.deepEqual(workspaces[3], { id: plan.spaces[3].id, name: "Empty", color: "gray", icon: "circle", pinned: [], groups: [] });
});

test("handles 30 spaces across two profiles in sidebar order", async () => {
  resetIds();
  const spaces = Array.from({ length: 30 }, (_, i) => ({
    title: i % 3 ? `Space title ${i + 1}` : `مساحة ${i + 1}`,
    profile: i % 2 ? customProfile("Profile 1") : undefined,
    theme: singleColorTheme(rgb(((i * 37) % 100) / 100, 0.5, 0.3)),
    pinned: [
      tab(`https://example.com/${i}/a`, `A ${i}`),
      folder(`Folder ${i}`, [tab(`https://example.com/${i}/b`, `B ${i}`), folder("inner", [tab(`https://example.com/${i}/c`, `C ${i}`)])]),
    ],
  }));
  const plan = await parse(buildSidebar({ spaces }));
  assert.equal(plan.spaces.length, 30);
  assert.deepEqual(titles(plan.spaces), spaces.map(s => s.title));
  const byProfile = SadimArcMigrationUtils.filterArcPlan(plan, "Profile 1");
  assert.equal(byProfile.spaces.length, 15);

  const all = Mapping.summarise(plan);
  assert.equal(all.spaces.length, 30);
  assert.equal(all.tabs, 90);
  assert.equal(all.folders, 60);
  for (const space of all.spaces) {
    assert.ok(Object.keys(Mapping.WORKSPACE_COLORS).includes(space.color));
  }

  // 30 spaces of 3 tabs each, capped at 50: the first 50 in sidebar order.
  const capped = Mapping.planWorkspaces(plan, { maxTabs: 50 });
  assert.equal(capped.workspaces.length, 30);
  assert.equal(capped.opened, 50);
  assert.equal(capped.skipped, 40);
  const open = capped.workspaces.reduce((n, w) => n + w.pinned.length + w.groups.reduce((m, g) => m + g.tabs.length, 0), 0);
  assert.equal(open, 50);
  // Each top-level folder becomes one group with its nested tabs flattened.
  assert.deepEqual(capped.workspaces[0].groups, [
    { label: "Folder 0", tabs: [{ url: "https://example.com/0/b", title: "B 0" }, { url: "https://example.com/0/c", title: "C 0" }] },
  ]);
});

test("maps space colours to the nearest shared container and tab group colour", async () => {
  const plan = await parse(sampleSidebar());
  assert.deepEqual(
    plan.spaces.map(space => Mapping.closestColor(space.color)),
    ["green", "blue", "pink", "gray", "orange", "purple"]
  );
  assert.equal(Mapping.closestColor([20, 20, 20]), "gray");
  assert.equal(Mapping.closestColor([200, 200, 205]), "gray");
  assert.equal(Mapping.closestColor(null), "gray");
  assert.equal(Mapping.closestColor([218, 168, 66]), "yellow", "a deep yellow (218, 168, 66) lands on yellow");
  assert.deepEqual(Sadim.arcColor({ red: 1.2, green: -0.1, blue: 0.5 }), [255, 0, 128]);
  assert.equal(Sadim.arcColor({ red: 1, green: 1, blue: 1, alpha: 0 }), null);
});

test("maps space icons to container icons", async () => {
  const plan = await parse(sampleSidebar());
  assert.deepEqual(
    plan.spaces.map(space => Mapping.containerIcon(space.icon)),
    ["briefcase", "briefcase", "fingerprint", "circle", "circle", "vacation"]
  );
  assert.equal(Mapping.containerIcon({ emoji: "✈️" }), "vacation");
  assert.equal(Mapping.containerIcon({ name: "cart" }), "cart");
  assert.deepEqual(Sadim.arcSpaceIcon({ customInfo: { iconType: { emoji: 128188 } } }), { emoji: "💼" });
});

test("reads a missing, a corrupt and a non-Arc sidebar without throwing", async () => {
  const read = dir => SadimArcMigrationUtils.readSidebar(path.join(FIXTURES, dir, "StorableSidebar.json"));
  assert.equal((await read("no-sidebar")).status, "missing");
  assert.equal((await read("corrupt")).status, "corrupt");
  assert.equal((await read("not-arc")).status, "corrupt");
  assert.equal((await read(path.relative(FIXTURES, WINDOWS_ARC))).status, "ok");
});

test("the migrator reads Arc's Windows folder through sadim.arcImport.dataDir", async () => {
  prefs.set("sadim.arcImport.dataDir", WINDOWS_ARC);
  const chromiumBookmarks = { type: T.BOOKMARKS, chromium: true };
  const history = { type: T.HISTORY };
  chromeStub.resources = [chromiumBookmarks, history];
  const migrator = new ArcProfileMigrator();

  const resources = await migrator.getResources({ id: "Default" });
  assert.deepEqual(resources.map(r => r.type), [T.HISTORY, T.BOOKMARKS, T.SESSION]);
  assert.ok(!resources.includes(chromiumBookmarks), "Arc's Chromium Bookmarks file is not imported");

  const bookmarks = resources[1];
  let done;
  await bookmarks.migrate(ok => (done = ok));
  assert.equal(done, true);
  const [{ bookmarks: tree, parent }] = MigrationUtils.inserted;
  assert.equal(parent, "toolbar_____");
  assert.deepEqual(titles(tree), ["OpenStreetMap", "MDN Web Docs", "ويكيبيديا", "Work", "البحث", "Home", "Space 5"]);

  const summary = await migrator.getArcSummary({ id: "Profile 1" });
  assert.equal(summary.status, "ok");
  assert.equal(summary.favorites, 1);
  assert.deepEqual(summary.spaces.map(s => [s.title, s.color, s.icon, s.tabs]), [["Side project", "purple", "vacation", 1]]);
});

test("the migrator imports nothing from Arc's sidebar when it is missing or corrupt", async () => {
  chromeStub.resources = [{ type: T.HISTORY }];
  for (const [dir, status] of [["no-sidebar", "missing"], ["corrupt", "corrupt"], ["not-arc", "corrupt"]]) {
    prefs.set("sadim.arcImport.dataDir", path.join(FIXTURES, dir));
    const migrator = new ArcProfileMigrator();
    const errors = [];
    const original = console.error;
    console.error = (...args) => errors.push(args);
    try {
      assert.deepEqual((await migrator.getResources({ id: "Default" })).map(r => r.type), [T.HISTORY], dir);
      assert.deepEqual(await migrator.getArcSummary({ id: "Default" }), { status }, dir);
    } finally {
      console.error = original;
    }
  }
  prefs.set("sadim.arcImport.dataDir", path.join(FIXTURES, "does-not-exist"));
  assert.equal(await new ArcProfileMigrator()._getSidebarPath(), null);
});

test("opens each space as a container with pinned tabs and collapsed tab groups", async () => {
  prefs.set("sadim.arcImport.dataDir", WINDOWS_ARC);
  const win = fakeWindow();
  win.tabs.push({ url: "about:newtab", pinned: false });
  stubs.BrowserWindowTracker = { getTopWindow: () => win };
  stubs.ContextualIdentityService = fakeContainers(kDefaultContainers);
  const migrator = new ArcProfileMigrator();
  const session = (await migrator.getResources({ id: "Default" })).find(r => r.type === T.SESSION);
  let result;
  await session.migrate((ok, details) => (result = { ok, details }));

  assert.equal(result.ok, true);
  assert.deepEqual(result.details.created, { containers: 4, reusedContainers: 1, pinnedTabs: 7, groups: 3, tabs: 7, alreadyOpen: 0, refused: 0, sidebarLayout: true });
  // Spaces switch only from the tab sidebar, so the import turns it on.
  assert.equal(prefs.get("sidebar.verticalTabs"), true);
  // Work reuses Firefox's own Work container (id 2, orange) instead of a
  // second one, and its groups take that colour.
  const containers = stubs.ContextualIdentityService.identities.slice(4);
  assert.deepEqual(
    containers.map(c => [c.userContextId, c.name, c.color, c.icon]),
    [[5, "البحث", "blue", "briefcase"], [6, "Home", "pink", "fingerprint"], [7, "Empty", "gray", "circle"], [8, "Space 5", "orange", "circle"]]
  );
  // Every space's container, the reused Work container too, becomes a Sadim space, in sidebar order.
  assert.deepEqual(stubs.SadimSpaces.ids, [2, 5, 6, 7, 8]);
  // Pinned, lazy, in sidebar order, before the window's own tab.
  const pinned = win.tabs.filter(t => t.pinned);
  assert.deepEqual(
    pinned.map(t => [t.lazyTabTitle, t.userContextId]),
    [["Inbox", 2], ["Team calendar", 2], ["Left", 2], ["Right", 2], ["جدول المحاضرات", 5], ["Map", 6], ["Example net", 8]]
  );
  assert.deepEqual(win.tabs.slice(0, 7), pinned);
  assert.ok(win.tabs.filter(t => t.url !== "about:newtab").every(t => t.createLazyBrowser && t.inBackground && t.triggeringPrincipal));
  assert.deepEqual(
    win.groups.map(g => [g.label, g.color, g.collapsed, g.tabs.length, g.tabs[0].userContextId]),
    [["Projects", "orange", true, 4, 2], ["Docs", "orange", true, 1, 2], ["مراجع", "blue", true, 2, 5]]
  );

  // A second import reuses the containers by name and skips what is still
  // open; a tab closed in between comes back, in a new group.
  win.tabs.splice(win.tabs.findIndex(t => t.lazyTabTitle === "Web docs"), 1);
  let again;
  await session.migrate((ok, details) => (again = details));
  assert.equal(stubs.ContextualIdentityService.identities.length, 8);
  assert.deepEqual(stubs.SadimSpaces.ids, [2, 5, 6, 7, 8], "a second import adds no space twice");
  assert.deepEqual(again.created, { containers: 0, reusedContainers: 5, pinnedTabs: 0, groups: 1, tabs: 1, alreadyOpen: 13, refused: 0, sidebarLayout: false });
  assert.equal(win.tabs.length, 15);
});

test("the sidebar layout stays as it is when spaces are off or no space is imported", async () => {
  const { SadimArcWorkspaces } = modules.get(`${kSadim}SadimArcWorkspaces.sys.mjs`);
  const win = fakeWindow();
  stubs.ContextualIdentityService = fakeContainers(kDefaultContainers);
  assert.equal(SadimArcWorkspaces.openWorkspaces(win, []).sidebarLayout, false);
  assert.equal(prefs.has("sidebar.verticalTabs"), false);
  prefs.set("sadim.spaces.enabled", false);
  const plan = await parse(sampleSidebar());
  const { workspaces } = Mapping.planWorkspaces(plan);
  assert.equal(SadimArcWorkspaces.openWorkspaces(win, workspaces).sidebarLayout, false);
  assert.equal(prefs.has("sidebar.verticalTabs"), false);
});

test("a startup import with no window opens the workspaces in the first window", async () => {
  prefs.set("sadim.arcImport.dataDir", WINDOWS_ARC);
  const migrator = new ArcProfileMigrator();
  const session = (await migrator.getResources({ id: "Profile 1" })).find(r => r.type === T.SESSION);
  let ok;
  await session.migrate(success => (ok = success));
  assert.equal(ok, true, "reports at once instead of waiting for a window");
  const notify = observers.get("browser-delayed-startup-finished");
  assert.ok(notify);
  notify({ ...fakeWindow(), isPrivate: true });
  assert.ok(observers.has("browser-delayed-startup-finished"), "a private window is skipped");
  const win = fakeWindow();
  notify(win);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(win.tabs.map(t => [t.lazyTabTitle, t.pinned]), [["Side project board", true]]);
  assert.ok(!observers.has("browser-delayed-startup-finished"));
});

test("the wizard's preview counts each profile's spaces, pinned tabs and folders", async () => {
  prefs.set("sadim.arcImport.dataDir", WINDOWS_ARC);
  const migrator = new ArcProfileMigrator();
  assert.deepEqual(await migrator.getArcPreview({ id: "Default" }), { spaces: 5, tabs: 14, folders: 7 });
  assert.deepEqual(await migrator.getArcPreview({ id: "Profile 1" }), { spaces: 1, tabs: 1, folders: 0 });
  for (const broken of ["corrupt", "no-sidebar", "not-arc"]) {
    prefs.set("sadim.arcImport.dataDir", path.join(FIXTURES, broken));
    const original = console.error;
    console.error = () => {};
    try {
      assert.equal(await migrator.getArcPreview({ id: "Default" }), null, broken);
    } finally {
      console.error = original;
    }
  }
});

test("the wizard's result line says what opened, what was already open and the tab limit", async () => {
  prefs.set("sadim.arcImport.dataDir", WINDOWS_ARC);
  const win = fakeWindow();
  stubs.BrowserWindowTracker = { getTopWindow: () => win };
  const migrator = new ArcProfileMigrator();
  const session = async () => {
    const resource = (await migrator.getResources({ id: "Default" })).find(r => r.type === T.SESSION);
    let result;
    await resource.migrate((ok, details) => (result = { ok, message: details?.message }));
    return result;
  };
  assert.deepEqual(await session(), { ok: true, message: 'sadim-arc-progress-success-spaces-groups {"spaces":5,"pinnedTabs":7,"groupedTabs":7,"groups":3}' });
  assert.deepEqual(await session(), { ok: true, message: "Already open from an earlier import" });

  prefs.set("sadim.arcImport.maxTabs", 3);
  win.tabs.length = 0;
  assert.deepEqual(await session(), { ok: true, message: 'sadim-arc-progress-success-spaces-limit {"spaces":5,"opened":3,"skipped":11}' });

  stubs.BrowserWindowTracker = { getTopWindow: () => ({ gBrowser: null }) };
  const original = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(await session(), { ok: false, message: "Could not open the spaces" });
  } finally {
    console.error = original;
  }
});

test("every Arc import string exists in English and Arabic", async () => {
  const en = await readFtl("en-US");
  const ar = await readFtl("ar");
  assert.deepEqual([...ar.keys()].sort(), [...en.keys()].sort());
  const used = new Set();
  for (const file of await fs.readdir(path.join(import.meta.dirname, ".."))) {
    if (file.endsWith(".sys.mjs")) {
      const text = await fs.readFile(path.join(import.meta.dirname, "..", file), "utf8");
      for (const match of text.matchAll(/"(sadim-arc-(?!import")[a-z-]+|migration-wizard-migrator-display-name-arc)"/g)) {
        used.add(match[1]);
      }
    }
  }
  for (const id of used) {
    assert.ok(en.has(id), id);
  }
});

test("no Arc import message selects on one variable twice", async () => {
  // Firefox's build merges a translation's selectors into one tree
  // (moz.l10n, toolkit/locales/l10n.mk), which drops text around a variable
  // selected on twice in one message.
  for (const locale of ["en-US", "ar"]) {
    const text = await fs.readFile(path.join(import.meta.dirname, "..", "locales", locale, "arc-import.ftl"), "utf8");
    for (const message of text.split(/\n(?=[a-z])/)) {
      const selectors = [...message.matchAll(/\{ \$(\w+) ->/g)].map(match => match[1]);
      assert.equal(new Set(selectors).size, selectors.length, `${locale}: ${message.split(" =")[0]}`);
    }
  }
});

test("a saved URL opens under its own principal, and only http and https open", () => {
  // S15: the importer used the system principal, so every restored page was
  // vouched for by the browser itself, and it opened file: and ftp: too.
  const { SadimArcWorkspaces } = modules.get(`${kSadim}SadimArcWorkspaces.sys.mjs`);
  const win = fakeWindow();
  stubs.ContextualIdentityService = fakeContainers(kDefaultContainers);
  const workspace = {
    id: "space-1",
    name: "Work",
    color: "orange",
    icon: "briefcase",
    pinned: [
      { url: "https://example.org/a", title: "A" },
      { url: "file:///etc/passwd", title: "local file" },
      { url: "ftp://example.org/b", title: "ftp" },
      { url: "javascript:alert(1)", title: "script" },
    ],
    groups: [
      {
        label: "Docs",
        tabs: [
          { url: "http://example.net/c", title: "C" },
          { url: "file:///tmp/x", title: "x" },
        ],
      },
    ],
  };
  const result = SadimArcWorkspaces.openWorkspaces(win, [workspace]);
  assert.deepEqual(win.tabs.map(t => t.url), ["https://example.org/a", "http://example.net/c"]);
  for (const opened of win.tabs) {
    assert.equal(opened.triggeringPrincipal.isContentPrincipal, true, opened.url);
    assert.equal(opened.triggeringPrincipal.isSystemPrincipal, undefined, opened.url);
    assert.equal(opened.triggeringPrincipal.userContextId, opened.userContextId, opened.url);
  }
  assert.equal(result.pinnedTabs, 1);
  assert.equal(result.tabs, 1);
  assert.equal(result.refused, 4);
  assert.deepEqual(win.groups.map(g => g.tabs.length), [1]);
});

test("a saved URL that is not http or https never reaches the plan", () => {
  assert.equal(SadimArcMigrationUtils.normalizeArcUrl("file:///etc/passwd"), null);
  assert.equal(SadimArcMigrationUtils.normalizeArcUrl("ftp://example.org/file"), null);
  assert.equal(SadimArcMigrationUtils.normalizeArcUrl("arc://boosts"), null);
  assert.equal(SadimArcMigrationUtils.normalizeArcUrl(" https://example.org/x "), "https://example.org/x");
});
