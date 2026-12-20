/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Opens planned workspaces (SadimArcMapping.planWorkspaces) in a browser
 * window: a container per space, made a Sadim space (SadimSpaces.adopt), pinned
 * tabs in it, and a collapsed tab group per top-level folder. Tabs are lazy:
 * nothing loads until the user selects a tab, as with tabs restored from a
 * session.
 */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  ContextualIdentityService:
    "resource://gre/modules/ContextualIdentityService.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SadimArcMapping:
    "moz-src:///browser/components/migration/sadim/SadimArcMapping.sys.mjs",
  SadimSpaces: "moz-src:///browser/components/sadimtabs/SadimSpaces.sys.mjs",
  SessionStore: "resource:///modules/sessionstore/SessionStore.sys.mjs",
});

/**
 * The session value that marks a tab as imported from an Arc space, so a
 * second import skips what is still open: the space, the group and the URL.
 */
const kImportedKey = "sadim-arc-import";
const kSpacesPref = "sadim.spaces.enabled";
const kVerticalTabsPref = "sidebar.verticalTabs";

/**
 * The principal a saved URL opens under: its own, in the space's container, so
 * a page imported from Arc gets the same permissions as one the person typed.
 * null for anything that is not http or https, and for a URL that will not
 * parse.
 *
 * @param {string} url
 * @param {number} userContextId
 * @returns {nsIPrincipal|null}
 */
function principalFor(url, userContextId) {
  let uri;
  try {
    uri = Services.io.newURI(url);
  } catch (e) {
    return null;
  }
  if (uri.scheme !== "http" && uri.scheme !== "https") {
    return null;
  }
  return Services.scriptSecurityManager.createContentPrincipal(uri, {
    userContextId,
  });
}

/**
 * The container for a space: an existing container with the same name, else a
 * new one. A second import reuses the first one's containers, and a space
 * called Work or Personal uses Firefox's own container of that name, as it
 * is shown, rather than a second one beside it. A reused container keeps its
 * colour and icon, and the space's tab groups take that colour so tabs and
 * groups match.
 *
 * @param {object} workspace
 * @returns {{userContextId: number, color: string, created: boolean}}
 */
function containerFor(workspace) {
  const service = lazy.ContextualIdentityService;
  const existing = service
    .getPublicIdentities()
    .find(
      identity =>
        service.getUserContextLabel(identity.userContextId) === workspace.name
    );
  if (existing) {
    // Violet and the legacy names are container colours only.
    const color = { violet: "purple", turquoise: "cyan", toolbar: "gray" }[
      existing.color
    ] ?? existing.color;
    return {
      userContextId: existing.userContextId,
      color: color in lazy.SadimArcMapping.WORKSPACE_COLORS
        ? color
        : workspace.color,
      created: false,
    };
  }
  const identity = service.create(
    workspace.name,
    workspace.icon,
    workspace.color
  );
  return {
    userContextId: identity.userContextId,
    color: workspace.color,
    created: true,
  };
}

/**
 * @param {Window} win A browser window, not private.
 * @param {object[]} workspaces From SadimArcMapping.planWorkspaces.
 * @returns {{containers: number, reusedContainers: number, pinnedTabs: number,
 *   groups: number, tabs: number, alreadyOpen: number, refused: number}} What
 *   was created: new and reused containers, pinned tabs, tab groups and the
 *   tabs in them, the tabs skipped because an earlier import left them open,
 *   and the saved URLs refused because they are not http or https.
 */
export function openWorkspaces(win, workspaces) {
  const gBrowser = win.gBrowser;
  const result = {
    containers: 0,
    reusedContainers: 0,
    pinnedTabs: 0,
    groups: 0,
    tabs: 0,
    alreadyOpen: 0,
    refused: 0,
  };
  const open = new Set(
    gBrowser.tabs.map(tab =>
      lazy.SessionStore.getCustomTabValue(tab, kImportedKey)
    )
  );
  const isOpen = key => {
    if (open.has(key)) {
      result.alreadyOpen++;
      return true;
    }
    return false;
  };
  // Not addTab's `pinned` option: for a lazy tab, ESR 153's addTab restores a
  // tab state without `pinned` (tabbrowser.js, addTab, SessionStore.setTabState),
  // which unpins the tab again and moves it to the start of the tab strip.
  // pinTab after addTab keeps the tab lazy and pinned, in order.
  // A saved URL opens as a normal page load, under the page's own principal
  // (audit S15): it is a page the person visited in Arc, not something Sadim
  // vouches for, so the system principal has no business here. Anything that
  // is not http or https is refused rather than opened.
  const addTab = (tab, userContextId, key) => {
    const principal = principalFor(tab.url, userContextId);
    if (!principal) {
      result.refused++;
      return null;
    }
    const added = gBrowser.addTab(tab.url, {
      createLazyBrowser: true,
      lazyTabTitle: tab.title || tab.url,
      inBackground: true,
      skipAnimation: true,
      userContextId,
      triggeringPrincipal: principal,
    });
    lazy.SessionStore.setCustomTabValue(added, kImportedKey, key);
    return added;
  };

  for (const workspace of workspaces) {
    const { userContextId, color, created } = containerFor(workspace);
    result[created ? "containers" : "reusedContainers"]++;
    lazy.SadimSpaces.adopt(userContextId);
    for (const tab of workspace.pinned) {
      const key = JSON.stringify([workspace.id, null, tab.url]);
      if (!isOpen(key)) {
        const added = addTab(tab, userContextId, key);
        if (added) {
          gBrowser.pinTab(added);
          result.pinnedTabs++;
        }
      }
    }
    for (const group of workspace.groups) {
      const tabs = group.tabs
        .map(tab => [tab, JSON.stringify([workspace.id, group.label, tab.url])])
        .filter(([, key]) => !isOpen(key))
        .map(([tab, key]) => addTab(tab, userContextId, key))
        .filter(Boolean);
      if (!tabs.length) {
        continue;
      }
      const tabGroup = gBrowser.addTabGroup(tabs, { label: group.label, color });
      tabGroup.collapsed = true;
      result.groups++;
      result.tabs += tabs.length;
    }
  }
  result.sidebarLayout = showSpaces(workspaces);
  return result;
}

/**
 * Spaces are switched only from the tab sidebar (tabs/SadimSpaces.sys.mjs),
 * so imported spaces would sit mixed in the tab strip, with no way to switch
 * between them. The person chose to import Arc's spaces, which live in
 * Arc's sidebar: turn Sadim's sidebar layout on, the same switch as the tab
 * context menu's "Turn on vertical tabs" (feature audit, 2026-12-12).
 *
 * @param {object[]} workspaces The planned workspaces.
 * @returns {boolean} Whether the layout was switched now.
 */
function showSpaces(workspaces) {
  if (
    !workspaces.length ||
    !Services.prefs.getBoolPref(kSpacesPref, true) ||
    Services.prefs.getBoolPref(kVerticalTabsPref, false)
  ) {
    return false;
  }
  Services.prefs.setBoolPref(kVerticalTabsPref, true);
  return true;
}

/**
 * The window to open workspaces in: the top non-private browser window, or,
 * during a startup import before any window exists, the first one that
 * finishes starting.
 *
 * @returns {{window: Window|null, later: Promise<Window>|null}}
 */
export function targetWindow() {
  const win = lazy.BrowserWindowTracker.getTopWindow({ private: false });
  if (win) {
    return { window: win, later: null };
  }
  const later = new Promise(resolve => {
    const observer = subject => {
      if (
        subject?.gBrowser &&
        !subject.closed &&
        !lazy.PrivateBrowsingUtils.isWindowPrivate(subject)
      ) {
        Services.obs.removeObserver(observer, "browser-delayed-startup-finished");
        resolve(subject);
      }
    };
    Services.obs.addObserver(observer, "browser-delayed-startup-finished");
  });
  return { window: null, later };
}

/**
 * The module's functions under one name, for ChromeUtils.defineESModuleGetters,
 * which reads a named export.
 */
export const SadimArcWorkspaces = Object.freeze({ openWorkspaces, targetWindow });
