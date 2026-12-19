/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Spaces: separate sets of tabs in one window. A space is a Firefox container
 * listed in sadim.spaces.ids; the main space is every other tab. The rules are
 * in SadimTabsModel.sys.mjs; the reasons in internal tab-layouts notes,
 * section 5.
 *
 * The window's space is named before its tabs, in both layouts: a chip at the
 * start of the row of tabs, or at the top of the sidebar with vertical tabs
 * (direction B "Rooms", Karim, 2026-12-19: "the space's name opens the tab
 * row"). A click on it lists the spaces and New space. With vertical tabs a row
 * of buttons at the bottom of the sidebar switches too, from the second space on.
 * With sadim.appearance.spaceTint the room takes a little of the space's colour
 * ([sadim-space-color] on the window, appearance.css).
 *
 * A window shows only its space's tabs (and the main space's pinned tabs): the
 * others are hidden with gBrowser.hideTab, which also keeps them out of
 * Ctrl+Tab, Ctrl+1 to 8 and the tab strip, and they stay loaded or unloaded as
 * they were. Switching is instant: tabs are hidden and shown in one pass, with
 * no animation. Spaces apply in both layouts while sadim.spaces.enabled is on;
 * off, every tab shows and the chip goes.
 *
 * Other code uses the profile-wide functions; the Arc importer
 * (arcimport/SadimArcWorkspaces.sys.mjs) calls adopt:
 *   SadimSpaces.add({ name, icon, color }) -> userContextId   a new space
 *   SadimSpaces.adopt(userContextId)                          an existing container becomes a space
 *   SadimSpaces.switchTo(window, userContextId)               show a space in a window
 *   SadimSpaces.list()                                        the spaces, main first
 */

import {
  HIDDEN_BY,
  MAIN_SPACE,
  MAIN_SPACE_ICON,
  NEW_SPACE_ICON,
  PREFS,
  TAB_SPACE_KEY,
  WINDOW_SPACE_KEY,
  iconFor,
  nextColor,
  parseSpaceIds,
  planSwitch,
  serializeSpaceIds,
  showsIn,
  spaceOf,
  stepSpace,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  ContextualIdentityService:
    "resource://gre/modules/ContextualIdentityService.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SessionStore: "resource:///modules/sessionstore/SessionStore.sys.mjs",
});

const ICON_URL = name => `chrome://browser/content/sadim/tabs/icons/${name}.svg`;
/**
 * Firefox's container dialog: a space's name, colour and icon. It opens in the window, as Settings opens it; in a
 * window of its own its setup stops at the title, leaving the name, colours and icons empty.
 */
const CONTAINER_DIALOG = "chrome://browser/content/preferences/dialogs/containers.xhtml";
const CONTAINER_TOPICS = [
  "contextual-identity-created",
  "contextual-identity-updated",
  "contextual-identity-deleted",
];

/** Windows set up by initWindow, with what each needs to tear down. */
const gWindows = new Map();

function readIds() {
  const service = lazy.ContextualIdentityService;
  return parseSpaceIds(Services.prefs.getStringPref(PREFS.spaceIds, "")).filter(
    id => !!service.getPublicIdentityFromId(id)
  );
}

function writeIds(ids) {
  Services.prefs.setStringPref(PREFS.spaceIds, serializeSpaceIds(ids));
}

function enabled() {
  return Services.prefs.getBoolPref(PREFS.spacesEnabled, true);
}

function tabInfo(win, tab) {
  return {
    id: tab,
    userContextId: tab.userContextId,
    recordedSpace: lazy.SessionStore.getCustomTabValue(tab, TAB_SPACE_KEY),
    pinned: tab.pinned,
    selected: tab.selected,
    hidden: tab.hidden,
    hiddenBy: lazy.SessionStore.getCustomTabValue(tab, "hiddenBy") || null,
    lastAccessed: tab.lastAccessed,
  };
}

/** Marks a tab of the window's own space, whose container line the chip and the tint already say (tabs/tabs.css). */
function markSpaceTab(tab, active) {
  tab.toggleAttribute("sadim-space-tab", active !== MAIN_SPACE && tab.userContextId === active);
}

export const SadimSpaces = {
  /**
   * The spaces in order, the main space first.
   *
   * @returns {Array<{userContextId: number, name: string|null, color: string|null, icon: string}>}
   *   name is null for the main space, whose name is a string in the
   *   interface language (sadim-space-main); icon is a Saqr Icon name.
   */
  list() {
    const service = lazy.ContextualIdentityService;
    return [
      { userContextId: MAIN_SPACE, name: null, color: null, icon: MAIN_SPACE_ICON },
      ...readIds().map(id => {
        const identity = service.getPublicIdentityFromId(id);
        return {
          userContextId: id,
          name: service.getUserContextLabel(id),
          color: identity.color,
          icon: iconFor(identity.icon),
        };
      }),
    ];
  },

  /**
   * A new space: a new container, added at the end of the list.
   *
   * @param {{name: string, icon?: string, color?: string}} options icon and
   *   color are Firefox container names; a colour no space uses is picked when
   *   none is given.
   * @returns {number} The space's userContextId.
   */
  add({ name, icon = NEW_SPACE_ICON, color }) {
    const identity = lazy.ContextualIdentityService.create(
      name,
      icon,
      color ?? this.freeColor()
    );
    this.adopt(identity.userContextId);
    return identity.userContextId;
  },

  /** @returns {string} A container colour no space uses, so each space's button has its own. */
  freeColor() {
    return nextColor(
      this.list()
        .map(space => space.color)
        .filter(Boolean)
    );
  },

  /**
   * Makes an existing container a space, at the end of the list. Its tabs, in
   * every window, move to it. Adopting a space again changes nothing.
   *
   * @param {number} userContextId
   */
  adopt(userContextId) {
    if (!lazy.ContextualIdentityService.getPublicIdentityFromId(userContextId)) {
      throw new Error(`No container ${userContextId}`);
    }
    const ids = readIds();
    if (!ids.includes(userContextId)) {
      writeIds([...ids, userContextId]);
    }
  },

  /**
   * Stops a container being a space. Its container and tabs stay; the tabs
   * show in the main space.
   *
   * @param {number} userContextId
   */
  remove(userContextId) {
    writeIds(readIds().filter(id => id != userContextId));
  },

  /** @returns {number} The space a window shows. */
  activeSpace(win) {
    const ids = readIds();
    const value = Number(
      lazy.SessionStore.getCustomWindowValue(win, WINDOW_SPACE_KEY) || MAIN_SPACE
    );
    return ids.includes(value) ? value : MAIN_SPACE;
  },

  /**
   * Shows a space in a window: its tabs and the main space's pinned tabs. When
   * the selected tab is not in it, its most recent tab is selected, or a new
   * tab opens in it. Instant, with no animation.
   *
   * @param {Window} win
   * @param {number} userContextId MAIN_SPACE or a space's container.
   */
  switchTo(win, userContextId) {
    const ids = readIds();
    const target = ids.includes(userContextId) ? userContextId : MAIN_SPACE;
    lazy.SessionStore.setCustomWindowValue(win, WINDOW_SPACE_KEY, String(target));
    this.apply(win);
  },

  /** Moves a window to the next (delta 1) or previous (delta -1) space. */
  step(win, delta) {
    this.switchTo(win, stepSpace(readIds(), this.activeSpace(win), delta));
  },

  /**
   * Brings a window's tabs in line with its space, or shows every tab Sadim
   * hid when spaces are off.
   */
  apply(win) {
    const gBrowser = win.gBrowser;
    if (!gWindows.has(win)) {
      return;
    }
    const ids = readIds();
    if (!enabled()) {
      gBrowser.sadimSpaceUserContextId = undefined;
      for (const tab of gBrowser.tabs) {
        if (
          tab.hidden &&
          lazy.SessionStore.getCustomTabValue(tab, "hiddenBy") === HIDDEN_BY
        ) {
          gBrowser.showTab(tab);
        }
      }
      this.render(win);
      return;
    }
    const target = this.activeSpace(win);
    // New tabs opened in no other way join this space's container
    // (patches/0151-sadim-tabs-new-tab-space.patch).
    gBrowser.sadimSpaceUserContextId = target || undefined;
    const plan = planSwitch(
      gBrowser.tabs.map(tab => tabInfo(win, tab)),
      target,
      ids
    );
    const state = gWindows.get(win);
    state.switching = true;
    try {
      for (const tab of plan.show) {
        gBrowser.showTab(tab);
      }
      if (plan.select) {
        gBrowser.selectedTab = plan.select;
      } else if (plan.needsNewTab) {
        gBrowser.selectedTab = this.openTabIn(win, target);
      }
      for (const tab of plan.hide) {
        gBrowser.hideTab(tab, HIDDEN_BY);
      }
    } finally {
      state.switching = false;
    }
    this.render(win);
  },

  openTabIn(win, userContextId) {
    const tab = win.gBrowser.addTrustedTab(win.BROWSER_NEW_TAB_URL, {
      userContextId,
      inBackground: false,
      skipAnimation: true,
    });
    lazy.SessionStore.setCustomTabValue(tab, TAB_SPACE_KEY, String(userContextId));
    return tab;
  },

  /** Sets up the switcher and the tab listeners in a browser window. */
  initWindow(win) {
    if (
      gWindows.has(win) ||
      lazy.PrivateBrowsingUtils.isWindowPrivate(win) ||
      !win.toolbar.visible
    ) {
      return;
    }
    const gBrowser = win.gBrowser;
    const state = { switching: false };
    gWindows.set(win, state);

    this.buildChips(win);
    this.buildSwitcher(win);
    this.addMenuItem(win);

    const onTabOpen = event => {
      const tab = event.target;
      if (!enabled()) {
        return;
      }
      // A tab in a space's container is in that space; any other new tab is in
      // the window's space. Session restore replaces this value with the one it saved.
      const ids = readIds();
      const space = ids.includes(tab.userContextId)
        ? tab.userContextId
        : this.activeSpace(win);
      lazy.SessionStore.setCustomTabValue(tab, TAB_SPACE_KEY, String(space));
      markSpaceTab(tab, this.activeSpace(win));
      if (!showsIn(tabInfo(win, tab), this.activeSpace(win), ids) && !tab.selected) {
        gBrowser.hideTab(tab, HIDDEN_BY);
      }
    };
    const onTabSelect = event => {
      if (state.switching || !enabled()) {
        return;
      }
      // A tab chosen from elsewhere (all tabs list, tab search, another window)
      // brings its space with it.
      const tab = event.target;
      const ids = readIds();
      const active = this.activeSpace(win);
      if (!showsIn(tabInfo(win, tab), active, ids)) {
        this.switchTo(win, spaceOf(tabInfo(win, tab), ids));
      }
    };
    const onTabClose = event => {
      if (state.switching || !enabled() || event.detail?.adoptedBy) {
        return;
      }
      // Closing a space's last tab leaves the space open with a new tab, as in
      // Arc, rather than jumping to another space.
      const closing = event.target;
      const ids = readIds();
      const active = this.activeSpace(win);
      const info = tabInfo(win, closing);
      if (closing.pinned || spaceOf(info, ids) !== active) {
        return;
      }
      const left = gBrowser.tabs.some(
        tab =>
          tab != closing &&
          !tab.closing &&
          !tab.pinned &&
          spaceOf(tabInfo(win, tab), ids) === active
      );
      if (!left && gBrowser.tabs.length > 1) {
        win.setTimeout(() => {
          if (!win.closed && gWindows.has(win)) {
            gBrowser.selectedTab = this.openTabIn(win, active);
          }
        }, 0);
      }
    };
    const onRestored = () => this.apply(win);
    gBrowser.tabContainer.addEventListener("TabOpen", onTabOpen);
    gBrowser.tabContainer.addEventListener("TabSelect", onTabSelect);
    gBrowser.tabContainer.addEventListener("TabClose", onTabClose);
    win.addEventListener("SSWindowRestored", onRestored);

    const onChange = () => {
      this.buildSwitcher(win);
      this.apply(win);
    };
    const prefs = [PREFS.spaceIds, PREFS.spacesEnabled];
    for (const pref of prefs) {
      Services.prefs.addObserver(pref, onChange);
    }
    for (const topic of CONTAINER_TOPICS) {
      Services.obs.addObserver(onChange, topic);
    }

    win.addEventListener(
      "unload",
      () => {
        gWindows.delete(win);
        for (const pref of prefs) {
          Services.prefs.removeObserver(pref, onChange);
        }
        for (const topic of CONTAINER_TOPICS) {
          Services.obs.removeObserver(onChange, topic);
        }
      },
      { once: true }
    );

    this.apply(win);
  },

  /**
   * The switcher: one button per space at the bottom of the sidebar, with the
   * space's Saqr Icon in the room's text colour (direction B; a container colour
   * on the room's chosen tone fell under 3:1) and its name as the button's name.
   * It shows from the second space on: one space is no choice, and its button
   * beside the new tab button read as a second +, which the owner asked about on
   * 2026-12-18 ("why there is two '+' buttons?"); hiding it is SadimBrowser #128's
   * answer. Right-click it for New space, and a space to edit or remove it.
   */
  buildSwitcher(win) {
    const doc = win.document;
    const container = doc.getElementById("sidebar-container");
    if (!container) {
      return;
    }
    let bar = doc.getElementById("sadim-spaces");
    if (!bar) {
      bar = doc.createElement("div");
      bar.id = "sadim-spaces";
      bar.setAttribute("role", "toolbar");
      doc.l10n.setAttributes(bar, "sadim-spaces-toolbar");
      bar.addEventListener("click", event => {
        const button = event.target.closest("button[data-user-context-id]");
        if (button) {
          this.switchTo(win, Number(button.dataset.userContextId));
        }
      });
      bar.addEventListener("contextmenu", event => {
        event.preventDefault();
        this.openSpaceMenu(win, event.target.closest("button.sadim-space[data-user-context-id]"), event);
      });
      container.append(bar);
    }
    const spaces = this.list();
    bar.hidden = !Services.prefs.getBoolPref(PREFS.spacesEnabled, true) || spaces.length < 2;
    const buttons = spaces.map(space => {
      const button = doc.createElement("button");
      button.className = "sadim-space";
      button.dataset.userContextId = String(space.userContextId);
      if (space.color) {
        button.classList.add(`identity-color-${space.color}`);
      }
      if (space.name === null) {
        doc.l10n.setAttributes(button, "sadim-space-main");
      } else {
        doc.l10n.setAttributes(button, "sadim-space-button", { name: space.name });
      }
      const icon = doc.createElement("img");
      icon.className = "sadim-space-icon";
      icon.setAttribute("src", ICON_URL(space.icon));
      icon.setAttribute("alt", "");
      button.append(icon);
      return button;
    });
    bar.replaceChildren(...buttons);
    this.render(win);
  },

  /**
   * The chips: the window's space, before its tabs. One opens the row of tabs, the other tops the sidebar with
   * vertical tabs; tabs/tabs.css shows the one for the layout. Each holds the space's Saqr Icon in the text colour,
   * its name and, from the second space on, a dot per space with the window's one stronger. A click opens the list of
   * spaces (openChipMenu); a right-click the switcher's menu for the window's space (openSpaceMenu).
   */
  buildChips(win) {
    const doc = win.document;
    const places = [
      ["sadim-space-chip-row", doc.querySelector("#TabsToolbar > .toolbar-items")],
      ["sadim-space-chip-side", doc.getElementById("sidebar-container")],
    ];
    for (const [id, parent] of places) {
      if (!parent || doc.getElementById(id)) {
        continue;
      }
      const chip = doc.createElement("button");
      chip.id = id;
      chip.className = "sadim-space-chip";
      chip.setAttribute("aria-haspopup", "menu");
      chip.setAttribute("aria-expanded", "false");
      const icon = doc.createElement("img");
      icon.className = "sadim-space-chip-icon";
      icon.setAttribute("alt", "");
      // The main space's name follows the interface language; a space of the user's shows the name they chose
      const mainName = doc.createElement("span");
      mainName.className = "sadim-space-chip-name";
      mainName.dataset.space = "main";
      doc.l10n.setAttributes(mainName, "sadim-space-main-name");
      const name = doc.createElement("span");
      name.className = "sadim-space-chip-name";
      name.dataset.space = "own";
      const dots = doc.createElement("span");
      dots.className = "sadim-space-chip-dots";
      dots.setAttribute("aria-hidden", "true");
      chip.append(icon, mainName, name, dots);
      chip.addEventListener("click", () => this.openChipMenu(win, chip).catch(console.error));
      chip.addEventListener("contextmenu", event => {
        // Not the tab strip's own menu
        event.preventDefault();
        event.stopPropagation();
        this.openSpaceMenu(win, chip, event);
      });
      parent.prepend(chip);
    }
  },

  /**
   * The chip's menu: every space, the window's one checked, then New space. Its Fluent names are translated before it
   * opens, so its first frame has them all and keeps its final width.
   */
  async openChipMenu(win, chip) {
    const doc = win.document;
    let menu = doc.getElementById("sadim-space-chip-menu");
    if (!menu) {
      menu = doc.createXULElement("menupopup");
      menu.id = "sadim-space-chip-menu";
      menu.addEventListener("command", ({ target }) => {
        if (target.id == "sadim-space-chip-menu-new") {
          this.addSpace(win).catch(console.error);
        } else if (target.dataset.userContextId) {
          this.switchTo(win, Number(target.dataset.userContextId));
        }
      });
      menu.addEventListener("popuphidden", event => {
        if (event.target == menu) {
          for (const open of doc.querySelectorAll(".sadim-space-chip[open]")) {
            open.removeAttribute("open");
            open.setAttribute("aria-expanded", "false");
          }
        }
      });
      doc.getElementById("mainPopupSet").append(menu);
    }
    const active = this.activeSpace(win);
    const items = this.list().map(space => {
      const item = doc.createXULElement("menuitem");
      item.setAttribute("type", "radio");
      item.setAttribute("name", "sadim-space");
      item.dataset.userContextId = String(space.userContextId);
      if (space.name === null) {
        doc.l10n.setAttributes(item, "sadim-space-menu-main");
      } else {
        item.setAttribute("label", space.name);
      }
      if (space.userContextId === active) {
        item.setAttribute("checked", "true");
      }
      return item;
    });
    const add = doc.createXULElement("menuitem");
    add.id = "sadim-space-chip-menu-new";
    doc.l10n.setAttributes(add, "sadim-spaces-new");
    menu.replaceChildren(...items, doc.createXULElement("menuseparator"), add);
    await doc.l10n.translateElements([...menu.querySelectorAll("[data-l10n-id]")]);
    chip.setAttribute("open", "true");
    chip.setAttribute("aria-expanded", "true");
    menu.openPopup(chip, "after_start");
  },

  /**
   * "New space" in the menu the list of tabs opens on a right-click, after New
   * Tab, where it is found with one space as with many; shown while spaces apply.
   */
  addMenuItem(win) {
    const doc = win.document;
    const menu = doc.getElementById("toolbar-context-menu");
    if (!menu) {
      return;
    }
    const item = doc.createXULElement("menuitem");
    item.id = "toolbar-context-sadimNewSpace";
    doc.l10n.setAttributes(item, "sadim-spaces-new");
    item.addEventListener("command", () => this.addSpace(win).catch(console.error));
    const anchor = doc.getElementById("toolbar-context-openANewTab");
    if (anchor) {
      anchor.after(item);
    } else {
      menu.prepend(item);
    }
    menu.addEventListener("popupshowing", event => {
      if (event.target == menu) {
        item.hidden = !enabled() || !menu.triggerNode?.closest?.("#vertical-tabs, #TabsToolbar");
      }
    });
  },

  /** Shows the window's space: on the chips, in the switcher and, as a tint, in the room. */
  render(win) {
    const doc = win.document;
    const active = this.activeSpace(win);
    const bar = doc.getElementById("sadim-spaces");
    for (const button of bar?.querySelectorAll("button[data-user-context-id]") ?? []) {
      const selected = Number(button.dataset.userContextId) === active;
      button.toggleAttribute("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    const on = enabled();
    const spaces = this.list();
    const space = spaces.find(item => item.userContextId === active) ?? spaces[0];
    for (const chip of doc.querySelectorAll(".sadim-space-chip")) {
      chip.hidden = !on;
      chip.dataset.userContextId = String(space.userContextId);
      if (space.name === null) {
        doc.l10n.setAttributes(chip, "sadim-space-chip-main");
      } else {
        doc.l10n.setAttributes(chip, "sadim-space-chip", { name: space.name });
      }
      chip.querySelector(".sadim-space-chip-icon").setAttribute("src", ICON_URL(space.icon));
      chip.querySelector(".sadim-space-chip-name[data-space='main']").hidden = space.name !== null;
      const name = chip.querySelector(".sadim-space-chip-name[data-space='own']");
      name.hidden = space.name === null;
      name.textContent = space.name ?? "";
      const dots = spaces.length > 1 ? spaces.map(item => {
        const dot = doc.createElement("i");
        dot.toggleAttribute("selected", item === space);
        return dot;
      }) : [];
      chip.querySelector(".sadim-space-chip-dots").replaceChildren(...dots);
    }
    for (const tab of win.gBrowser.tabs) {
      markSpaceTab(tab, on ? active : MAIN_SPACE);
    }
    // The space tint (theme/toolkit/themes/shared/sadim/appearance.css): a space of the user's, while spaces apply
    if (on && space.color) {
      doc.documentElement.setAttribute("sadim-space-color", space.color);
    } else {
      doc.documentElement.removeAttribute("sadim-space-color");
    }
  },

  /**
   * New space: the container dialog for a new container, filled in with the next space's name and a free colour.
   * Firefox makes the container only when the dialog is saved; it then becomes a space and shows. Cancel leaves no
   * container and no space.
   */
  async addSpace(win) {
    const service = lazy.ContextualIdentityService;
    const [name] = await win.document.l10n.formatValues([
      { id: "sadim-space-new-name", args: { number: readIds().length + 1 } },
    ]);
    const ids = () => new Set(service.getPublicIdentities().map(identity => identity.userContextId));
    // The dialog does not say how it closed or what it made. Its Save makes the container synchronously inside this
    // dialog's own dialogaccept, so the container that appears between the event's capture and bubble on this
    // dialog's window is this dialog's, whatever another window saves meanwhile.
    let saved = null;
    let watching = true;
    const onLoaded = dialogWin => {
      if (
        dialogWin.location.href != CONTAINER_DIALOG ||
        dialogWin.top != win ||
        dialogWin.arguments?.[0]?.userContextId
      ) {
        return;
      }
      Services.obs.removeObserver(onLoaded, "subdialog-loaded");
      watching = false;
      let before;
      dialogWin.addEventListener("dialogaccept", () => (before = ids()), true);
      dialogWin.addEventListener("dialogaccept", () => {
        saved = service.getPublicIdentities().find(identity => !before.has(identity.userContextId)) ?? null;
      });
    };
    Services.obs.addObserver(onLoaded, "subdialog-loaded");
    try {
      await win.gDialogBox.open(CONTAINER_DIALOG, {
        identity: { name, icon: NEW_SPACE_ICON, color: this.freeColor() },
      });
    } finally {
      if (watching) {
        Services.obs.removeObserver(onLoaded, "subdialog-loaded");
      }
    }
    if (saved) {
      this.adopt(saved.userContextId);
      this.switchTo(win, saved.userContextId);
    }
  },

  /** Edit space: the container dialog on the space's own container. */
  editSpace(win, userContextId) {
    const service = lazy.ContextualIdentityService;
    const identity = service.getPublicIdentityFromId(userContextId);
    if (!identity) {
      return;
    }
    win.gDialogBox
      .open(CONTAINER_DIALOG, {
        userContextId,
        identity: { ...identity, name: service.getUserContextLabel(userContextId) },
      })
      .catch(console.error);
  },

  /** The switcher's menu: Edit space and Remove space on a space of the user's, and New space. */
  openSpaceMenu(win, button, event) {
    const doc = win.document;
    let menu = doc.getElementById("sadim-space-menu");
    if (!menu) {
      menu = doc.createXULElement("menupopup");
      menu.id = "sadim-space-menu";
      const edit = doc.createXULElement("menuitem");
      edit.id = "sadim-space-menu-edit";
      doc.l10n.setAttributes(edit, "sadim-space-menu-edit");
      const remove = doc.createXULElement("menuitem");
      remove.id = "sadim-space-menu-remove";
      doc.l10n.setAttributes(remove, "sadim-space-menu-remove");
      const separator = doc.createXULElement("menuseparator");
      separator.id = "sadim-space-menu-separator";
      const add = doc.createXULElement("menuitem");
      add.id = "sadim-space-menu-new";
      doc.l10n.setAttributes(add, "sadim-spaces-new");
      menu.append(edit, remove, separator, add);
      menu.addEventListener("command", ({ target }) => {
        const id = Number(menu.dataset.userContextId);
        if (target.id == "sadim-space-menu-edit") {
          this.editSpace(win, id);
        } else if (target.id == "sadim-space-menu-remove") {
          this.remove(id);
        } else if (target.id == "sadim-space-menu-new") {
          this.addSpace(win).catch(console.error);
        }
      });
      doc.getElementById("mainPopupSet").append(menu);
    }
    const id = button ? Number(button.dataset.userContextId) : MAIN_SPACE;
    menu.dataset.userContextId = String(id);
    for (const item of menu.querySelectorAll("#sadim-space-menu-edit, #sadim-space-menu-remove, #sadim-space-menu-separator")) {
      item.hidden = id === MAIN_SPACE;
    }
    menu.openPopupAtScreen(event.screenX, event.screenY, true, event);
  },
};
