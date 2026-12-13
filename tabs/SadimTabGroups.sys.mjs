/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * What Sadim adds to Firefox's tab groups and split view, in each browser
 * window (from SadimTabs.init). Firefox ESR 153 already has the rest: "Add tab
 * to group" with each group in its colour, the editor (name, nine colours,
 * new tab in group, move to a new window, save and close, ungroup, delete),
 * collapsing a group to its name, dragging tabs in and out, saved groups that
 * outlive the window and a restart, multiselect with Ctrl and Shift, and a
 * split view that is one item in the tab strip and moves into, out of and with
 * a group as one. What it lacks, and this file adds
 * (docs/research/tab-groups.md, "What Sadim does"):
 *
 * - keys, Alt+Shift and a letter (SadimTabsModel.sys.mjs, GROUP_KEYS): G a new
 *   group from the selected tabs, C a new tab in the group, W close the group
 *   (kept in Tab groups), X and Z the next and previous group, R the editor,
 *   U fold or unfold, D split the two selected tabs or separate a split. C, W,
 *   X and Z are Brave's. The tab menu and the group editor show them beside
 *   their items;
 * - one place for saved groups: Firefox's Tab groups button (on with
 *   browser.tabs.groups.alternateMenu, settings/prefs.js), put on the toolbar
 *   once per profile;
 * - "Group N tabs from this site" in the tab menu, when three tabs or more are
 *   from the same site. It only offers: the group exists once the user picks
 *   the item, and the editor opens on it to name or cancel it;
 * - a close button on the chosen side of a split view, where Firefox shows the
 *   other side's address.
 *
 * Styles: tabs.css. Strings: tabs.ftl, and Firefox's own strings rewritten in
 * l10n/*\/browser/browser/tabbrowser.ftl.
 */

import {
  GROUP_KEYS,
  GROUP_KEY_MODIFIERS,
  closeGroupAction,
  siteGroupSuggestion,
  splitKeyAction,
  stepGroup,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  TabStateFlusher: "resource:///modules/sessionstore/TabStateFlusher.sys.mjs",
});

/** Firefox's toolbar button that lists open and saved groups. */
export const GROUPS_BUTTON = "tab-groups-button";

/** Set once the Tab groups button has been put on the toolbar, so removing it sticks. */
export const GROUPS_BUTTON_PLACED = "sadim.tabs.groupsButtonPlaced";

const XHTML = "http://www.w3.org/1999/xhtml";

/** Each key's Firefox menu items and editor buttons, which show it as their shortcut. */
const SHOWN_ON = {
  newGroup: ["context_moveTabToNewGroup", "context_moveTabToGroupNewGroup"],
  split: ["context_moveTabToSplitView", "context_separateSplitView"],
};
const SHOWN_IN_EDITOR = {
  newTabInGroup: "tabGroupEditor_addNewTabInGroup",
  closeGroup: "tabGroupEditor_saveAndCloseGroup",
  // Editing is the editor itself, and folding is a click on the group's name.
};

export const SadimTabGroups = {
  initWindow(win) {
    const doc = win.document;
    if (doc.getElementById("sadimTabGroupsKeyset")) {
      return;
    }
    this.addKeys(win);
    this.addSiteGroupItem(win);
    this.showShortcutsInEditor(win);
    this.addSplitCloseButtons(win);
    this.placeGroupsButton(win);
  },

  /** The current tab's group, if any. */
  currentGroup(win) {
    return win.gBrowser.selectedTab?.group ?? null;
  },

  /** The tabs and split views a set of tabs makes, each once, in order: a split view moves whole. */
  units(tabs) {
    return [...new Set(tabs.filter(tab => !tab.pinned).map(tab => tab.splitview ?? tab))];
  },

  /** Each action a key runs, by the action names in GROUP_KEYS. */
  actions: {
    newGroup(win) {
      const { gBrowser } = win;
      const units = SadimTabGroups.units(gBrowser.selectedTabs);
      if (units.length) {
        gBrowser.addTabGroup(units, {
          insertBefore: units[0],
          isUserTriggered: true,
          telemetryUserCreateSource: gBrowser.TabMetrics.METRIC_SOURCE.UNKNOWN,
        });
      }
    },

    newTabInGroup(win) {
      const group = SadimTabGroups.currentGroup(win);
      if (group) {
        group.collapsed = false;
        win.gBrowser.addAdjacentNewTab(group.tabs.at(-1));
      }
    },

    async closeGroup(win) {
      const { gBrowser, PrivateBrowsingUtils, SessionStore } = win;
      const group = SadimTabGroups.currentGroup(win);
      if (!group) {
        return;
      }
      await Promise.allSettled(group.tabs.map(tab => lazy.TabStateFlusher.flush(tab.linkedBrowser)));
      const action = closeGroupAction({
        privateWindow: PrivateBrowsingUtils.isWindowPrivate(win),
        saveable: SessionStore.shouldSaveTabsToGroup(group.tabs),
      });
      if (action == "save") {
        group.saveAndClose({ isUserTriggered: true });
      } else {
        gBrowser.removeTabGroup(group, {
          isUserTriggered: true,
          telemetrySource: gBrowser.TabMetrics.METRIC_SOURCE.UNKNOWN,
        });
      }
    },

    nextGroup(win) {
      SadimTabGroups.goToGroup(win, 1);
    },

    previousGroup(win) {
      SadimTabGroups.goToGroup(win, -1);
    },

    editGroup(win) {
      const group = SadimTabGroups.currentGroup(win);
      if (group) {
        win.gBrowser.tabContainer.arrowScrollbox?.ensureElementIsVisible?.(group.labelElement);
        win.gBrowser.tabGroupMenu.openEditModal(group);
      }
    },

    foldGroup(win) {
      const group = SadimTabGroups.currentGroup(win);
      if (group) {
        group.collapsed = !group.collapsed;
      }
    },

    split(win) {
      const { gBrowser } = win;
      const current = gBrowser.selectedTab;
      const selected = [current, ...gBrowser.selectedTabs.filter(tab => tab != current)];
      const action = splitKeyAction(
        selected.map(tab => ({ pinned: tab.pinned, splitId: tab.splitview ? 1 : null }))
      );
      if (action == "separate") {
        current.splitview.unsplitTabs("keyboard_shortcut");
      } else if (action == "split") {
        gBrowser.addTabSplitView(selected, { insertBefore: current, trigger: "keyboard_shortcut" });
      } else if (action == "pick") {
        win.BrowserCommands.addTabSplitView();
      }
    },
  },

  /**
   * Selects the tab last used in the next (1) or previous (-1) group. A folded
   * group stays folded and shows that tab beside its name, as Firefox does for
   * the current tab. Groups whose tabs are all in another space are skipped.
   */
  goToGroup(win, step) {
    const { gBrowser } = win;
    const groups = gBrowser.tabGroups.filter(group => group.tabs.some(tab => !tab.hidden));
    const current = gBrowser.selectedTab;
    const id = stepGroup(
      groups.map(group => ({ id: group, index: group.tabs[0]._tPos })),
      { group: groups.includes(current.group) ? current.group : null, index: current._tPos },
      step
    );
    const tabs = id?.tabs.filter(tab => !tab.hidden) ?? [];
    if (tabs.length) {
      gBrowser.selectedTab = tabs.reduce((a, b) => (b.lastAccessed > a.lastAccessed ? b : a));
    }
  },

  addKeys(win) {
    const doc = win.document;
    const keyset = doc.createXULElement("keyset");
    keyset.id = "sadimTabGroupsKeyset";
    for (const { id, key, action } of GROUP_KEYS) {
      const el = doc.createXULElement("key");
      el.id = id;
      el.setAttribute("key", key);
      el.setAttribute("modifiers", GROUP_KEY_MODIFIERS);
      el.setAttribute("reserved", "false");
      el.addEventListener("command", () => this.actions[action](win));
      keyset.append(el);
    }
    // A <keyset> added after load counts only once inserted beside the main one (bug 832984).
    const mainKeyset = doc.getElementById("mainKeyset");
    mainKeyset.parentNode.insertBefore(keyset, mainKeyset);

    // Firefox's menu items for the same actions show the key as their shortcut.
    for (const { id, action } of GROUP_KEYS) {
      for (const itemId of SHOWN_ON[action] ?? []) {
        doc.getElementById(itemId)?.setAttribute("key", id);
      }
    }
  },

  /** The group editor shows the keys of "New tab in group" and "Close group". */
  showShortcutsInEditor(win) {
    const doc = win.document;
    doc.addEventListener("popupshowing", event => {
      if (event.target != win.gBrowser.tabGroupMenu?.panel) {
        return;
      }
      for (const { id, action } of GROUP_KEYS) {
        const button = SHOWN_IN_EDITOR[action] && doc.getElementById(SHOWN_IN_EDITOR[action]);
        if (button) {
          button.setAttribute("shortcut", win.ShortcutUtils.prettifyShortcut(doc.getElementById(id)));
        }
      }
    });
  },

  /** "Group N tabs from this site", after Firefox's group items in the tab menu. */
  addSiteGroupItem(win) {
    const doc = win.document;
    const menu = doc.getElementById("tabContextMenu");
    if (!menu) {
      return;
    }
    const item = doc.createXULElement("menuitem");
    item.id = "context_sadimGroupSite";
    item.hidden = true;
    (doc.getElementById("context_ungroupTab") ?? doc.getElementById("context_moveTabToGroup"))?.before(item);
    let suggestion = null;
    menu.addEventListener("popupshowing", event => {
      if (event.target != menu) {
        return;
      }
      const { gBrowser, TabContextMenu } = win;
      suggestion =
        gBrowser._tabGroupsEnabled && !TabContextMenu.multiselected
          ? siteGroupSuggestion(
              gBrowser.tabs.map(tab => ({
                id: tab,
                url: tab.linkedBrowser?.currentURI?.spec ?? "",
                pinned: tab.pinned,
                grouped: !!tab.group,
                hidden: tab.hidden,
                splitId: tab.splitview ?? null,
              })),
              TabContextMenu.contextTab
            )
          : null;
      item.hidden = !suggestion;
      if (suggestion) {
        doc.l10n.setAttributes(item, "sadim-tabs-context-group-site", {
          tabCount: suggestion.tabs.length,
          site: suggestion.site,
        });
      }
    });
    item.addEventListener("command", () => {
      if (!suggestion) {
        return;
      }
      const { gBrowser } = win;
      const units = this.units(suggestion.tabs.filter(tab => tab.isConnected));
      if (units.length) {
        // The editor opens on the new group, named after the site, to rename, recolour or cancel it.
        gBrowser.addTabGroup(units, {
          label: suggestion.site,
          insertBefore: units[0],
          isUserTriggered: true,
          telemetryUserCreateSource: gBrowser.TabMetrics.METRIC_SOURCE.TAB_MENU,
        });
      }
    });
  },

  /**
   * A small close button at the inline-end foot of the chosen side of a split
   * view; Firefox shows the other side's address there. It closes that side's
   * tab, and the other page fills the window again.
   */
  addSplitCloseButtons(win) {
    const doc = win.document;
    const { gBrowser } = win;
    const update = () => {
      for (const tab of gBrowser.selectedTab?.splitview?.tabs ?? []) {
        const stack = doc.getElementById(tab.linkedPanel)?.querySelector(".browserStack");
        if (!stack || stack.querySelector(".sadim-split-close")) {
          continue;
        }
        const button = doc.createElementNS(XHTML, "button");
        button.className = "sadim-split-close";
        doc.l10n.setAttributes(button, "sadim-split-close");
        const icon = doc.createElementNS(XHTML, "img");
        icon.src = "chrome://browser/content/sadim/tabs/icons/x.svg";
        icon.setAttribute("role", "presentation");
        button.append(icon);
        button.addEventListener("click", () => {
          const owner = gBrowser.getTabForBrowser(stack.querySelector("browser"));
          if (owner) {
            gBrowser.removeTab(owner, { animate: true });
          }
        });
        stack.append(button);
      }
    };
    for (const type of ["TabSelect", "SplitViewCreated", "TabSplitViewActivate"]) {
      gBrowser.tabContainer.addEventListener(type, update);
    }
    update();
  },

  /**
   * Firefox's Tab groups button lists every open group and every saved one,
   * and reopens a saved group in one click. It goes on the toolbar once per
   * profile, before downloads; a user who removes it keeps it removed.
   */
  placeGroupsButton(win) {
    const { CustomizableUI } = win;
    if (
      Services.prefs.getBoolPref(GROUPS_BUTTON_PLACED, false) ||
      CustomizableUI.getWidget(GROUPS_BUTTON)?.provider != CustomizableUI.PROVIDER_API
    ) {
      return;
    }
    if (!CustomizableUI.getPlacementOfWidget(GROUPS_BUTTON)) {
      const area = CustomizableUI.AREA_NAVBAR;
      const position = CustomizableUI.getWidgetIdsInArea(area).indexOf("downloads-button");
      CustomizableUI.addWidgetToArea(GROUPS_BUTTON, area, position < 0 ? undefined : position);
    }
    Services.prefs.setBoolPref(GROUPS_BUTTON_PLACED, true);
  },
};
