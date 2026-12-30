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
 * The menu a tab opens on a right-click moves that tab to another space (moveToSpace).
 * With sadim.appearance.spaceTint the room takes a little of the space's colour
 * ([sadim-space-color] on the window, appearance.css).
 *
 * A window shows only its space's tabs (and the main space's pinned tabs): the
 * others are hidden with gBrowser.hideTab, which also keeps them out of
 * Ctrl+Tab, Ctrl+1 to 8 and the tab strip, and they stay loaded or unloaded as
 * they were. The tabs are hidden and shown in one pass, at once; the page of the
 * space just shown arrives on a spring (arrive, below) while sadim.spaces.motion
 * is on, and the pass alone is what changes. Spaces apply in both layouts while
 * sadim.spaces.enabled is on; off, every tab shows and the chip goes.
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
  PANEL_SPRINGS,
  PREFS,
  TAB_SPACE_KEY,
  WINDOW_SPACE_KEY,
  iconFor,
  nextColor,
  parseSpaceIds,
  planSwitch,
  railTarget,
  serializeSpaceIds,
  showsIn,
  spaceOf,
  spaceSlide,
  springCurve,
  stepSpace,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  ContextualIdentityService:
    "resource://gre/modules/ContextualIdentityService.sys.mjs",
  E10SUtils: "resource:///modules/E10SUtils.sys.mjs",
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

/** The switch's motion, on the panels' micro spring: the one an exit takes (tabs/SadimPanels.sys.mjs). */
const MICRO = springCurve(PANEL_SPRINGS.MICRO);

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
   * tab opens in it.
   *
   * @param {Window} win
   * @param {number} userContextId MAIN_SPACE or a space's container.
   */
  switchTo(win, userContextId) {
    const ids = readIds();
    const target = ids.includes(userContextId) ? userContextId : MAIN_SPACE;
    // The space on screen, not the one the session already records: a switch that has not finished has written the
    // new one there, and a direction taken from a space that was never displayed is the wrong direction.
    const from = gWindows.get(win)?.shown ?? this.activeSpace(win);
    lazy.SessionStore.setCustomWindowValue(win, WINDOW_SPACE_KEY, String(target));
    // The tabs change now, and only the page's arrival animates. The leaving half was removed on 2026-12-20: it
    // deferred apply() to an animation's finished promise, so for the whole leave (129 ms) activeSpace already
    // reported the target while the tabs were untouched, and anything reading the window in that span saw a switch
    // that had not happened. A caller that switches and then reads gets the state on screen.
    this.apply(win);
    this.arrive(win, from, target);
  },

  /**
   * The switch's arrival motion (sadim.spaces.motion, on by default): the page of the space just shown comes in from
   * 24 px on the side it came from, on the micro spring, and the switch is over when it settles.
   *
   * There is no leaving half any more (owner's review of dev1, 2026-12-20). The outgoing page used to slide out first
   * and the tabs swapped on its finished promise, which made the switch asynchronous: the window's space was written
   * before the tabs changed, so for 129 ms the window reported a space it was not showing. The page is now replaced
   * at once and only the new one eases in; the cost, accepted, is that the old page no longer slides away.
   *
   * The element that moves is #tabbrowser-tabpanels, the tabbox's child that holds the page, not the tabbox itself:
   * the side panels move the tabbox (tabs/SadimPanels.sys.mjs), and two animations on one element replace each other,
   * which would make a switch during a panel move snap the page and undo the panel's clip. The card's own
   * overflow: clip and radius cut the page while it moves, so no clip is animated here.
   *
   * A switch asked for while the page is still arriving starts from where it is drawn, so it turns instead of jumping
   * back. With reduced motion (the system's, or the window's gReduceMotion, which the energy saver turns on) nothing
   * animates: the page is simply there.
   *
   * @param {Window} win
   * @param {number} from The space the window showed before the switch.
   * @param {number} target The space it shows now.
   * @returns {boolean} Whether this animated. False means there is nothing to animate.
   */
  arrive(win, from, target) {
    const state = gWindows.get(win);
    const panels = win.document.getElementById("tabbrowser-tabpanels");
    if (!state || from === target || !panels?.animate) {
      return false;
    }
    if (!Services.prefs.getBoolPref(PREFS.spacesMotion, true)) {
      return false;
    }
    const reduced =
      win.gReduceMotion ||
      win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      return false;
    }
    const slide = spaceSlide({
      from,
      to: target,
      ids: readIds(),
      rtl: win.getComputedStyle(panels).direction === "rtl",
    });
    // A direction is always there today; if it ever is not, the switch is simply already done rather than animated
    // from nowhere.
    if (!slide) {
      return false;
    }
    for (const animation of state.moving) {
      animation.cancel();
    }
    state.moving = [];
    // A switch asked for while the page is still arriving starts from where it is drawn, so it turns instead of
    // jumping back to the start
    const drawn = win.getComputedStyle(panels).translate;
    const startX = drawn && drawn !== "none" ? parseFloat(drawn) || 0 : 0;
    const arriving = panels.animate(
      [{ translate: `${startX || slide.in}px 0` }, { translate: "0 0" }],
      { duration: MICRO.duration, easing: MICRO.easing, fill: "both" }
    );
    state.moving = [arriving];
    arriving.finished
      .catch(() => {})
      .then(() => {
        if (!state.moving.includes(arriving)) {
          return;
        }
        for (const animation of state.moving) {
          animation.cancel();
        }
        state.moving = [];
      })
      .catch(() => {});
    return true;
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
      // With spaces off every tab shows, so the window is on the main space as far as a switch is concerned
      gWindows.get(win).shown = MAIN_SPACE;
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
    // What the window is showing now; a switch still in flight has not shown it yet
    state.shown = target;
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
    const state = { switching: false, moving: [], shown: null };
    gWindows.set(win, state);

    this.buildChips(win);
    this.buildSwitcher(win);
    this.addMenuItem(win);
    this.addTabMenuItem(win);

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
    // The layout decides which chip the window carries, so a window that switches between the tab row and the
    // sidebar is given the chip for the layout it is now in, and the other one goes.
    const onLayout = () => this.buildChips(win);
    const prefs = [PREFS.spaceIds, PREFS.spacesEnabled];
    for (const pref of prefs) {
      Services.prefs.addObserver(pref, onChange);
    }
    Services.prefs.addObserver(PREFS.verticalTabs, onLayout);
    for (const topic of CONTAINER_TOPICS) {
      Services.obs.addObserver(onChange, topic);
    }

    win.addEventListener(
      "unload",
      () => {
        for (const animation of state.moving) {
          animation.cancel();
        }
        // Nothing may run against a closing window: a cancelled chain checks this list before it animates or applies
        state.moving = [];
        gWindows.delete(win);
        for (const pref of prefs) {
          Services.prefs.removeObserver(pref, onChange);
        }
        Services.prefs.removeObserver(PREFS.verticalTabs, onLayout);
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
      bar.addEventListener("keydown", event => this.onSwitcherKey(win, event));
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
   * The arrow keys across the space buttons, which is what role="toolbar" promises and what was missing: focus moves
   * with Left and Right, Home and End go to the first and the last, and Enter or Space picks, which a button does by
   * itself. Left and Right follow the reading direction, so in an Arabic window the right arrow moves towards the
   * previous space, and the keys wrap at both ends rather than stopping dead.
   */
  onSwitcherKey(win, event) {
    const bar = win.document.getElementById("sadim-spaces");
    const buttons = [...(bar?.querySelectorAll("button[data-user-context-id]") ?? [])].filter(
      button => !button.hidden
    );
    const index = buttons.indexOf(win.document.activeElement);
    if (index < 0 || !buttons.length) {
      return;
    }
    const rtl = win.getComputedStyle(bar).direction === "rtl";
    let next;
    switch (event.key) {
      case "ArrowRight":
        next = rtl ? index - 1 : index + 1;
        break;
      case "ArrowLeft":
        next = rtl ? index + 1 : index - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = buttons.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    const target = buttons[(next + buttons.length) % buttons.length];
    for (const button of buttons) {
      button.setAttribute("tabindex", button === target ? "0" : "-1");
    }
    target.focus();
  },

  /**
   * The chips: the window's space, before its tabs. One opens the row of tabs, the other tops the sidebar with
   * vertical tabs; tabs/tabs.css shows the one for the layout. Each holds the space's Saqr Icon in the text colour,
   * its name and, from the second space on, a dot per space with the window's one stronger. A click opens the list of
   * spaces (openChipMenu); a right-click the switcher's menu for the window's space (openSpaceMenu).
   */
  buildChips(win) {
    const doc = win.document;
    // One chip, for the layout the window is in: the tab row's when the tabs are horizontal, the sidebar's when they
    // are a column. The chip the other layout built is taken away rather than left behind, so a window that switches
    // between the two never carries a chip nobody can see (2026-12-23: buildChips used to build both and skip any
    // chip that already existed, so the first one it made stayed for the window's life).
    const vertical = Services.prefs.getBoolPref(PREFS.verticalTabs, false);
    const places = [
      ["sadim-space-chip-row", doc.querySelector("#TabsToolbar > .toolbar-items"), !vertical],
      ["sadim-space-chip-side", doc.getElementById("sidebar-container"), vertical],
    ];
    for (const [id, parent, wanted] of places) {
      const existing = doc.getElementById(id);
      if (!wanted || !parent) {
        existing?.remove();
        continue;
      }
      if (existing) {
        continue;
      }
      const chip = doc.createElement("button");
      chip.id = id;
      chip.className = "sadim-space-chip";
      chip.setAttribute("aria-haspopup", "listbox");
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
      chip.addEventListener("click", () => this.run(win, "Spaces", () => this.openChipMenu(win, chip)));
      chip.addEventListener("contextmenu", event => {
        // Not the tab strip's own menu
        event.preventDefault();
        event.stopPropagation();
        this.openSpaceMenu(win, chip, event);
      });
      if (id == "sadim-space-chip-side") {
        // The sidebar's head: the button that adds a tab and, beside it, the space's chip. The row is the strip's own
        // top, above the list (owner, 2026-12-30: the tab's plus belongs at the top of the strip, in the row that
        // already holds the chip, and not at the end of a list that grows downwards). tabs/tabs.css draws the row,
        // hides it when the sidebar is collapsed to its launcher, and hides Firefox's own "+ New Tab" row while this
        // one is drawn, so the window has one new-tab button in the sidebar and it is at the top.
        //
        // Adding a space is not here and is not meant to be: it lives in the chip's panel, on the card after the rail
        // of spaces (openChipMenu, #sadim-space-panel-new), which is the design the owner chose on 2026-12-22 when
        // main's panel replaced the branch's button beside the chip.
        const head = doc.createElement("div");
        head.id = "sadim-space-head";
        head.append(this.buildNewTabButton(win), chip);
        parent.prepend(head);
      } else {
        parent.prepend(chip);
      }
    }
    // The head row goes with the chip it holds: a window that switched to the toolbar's row would otherwise keep an
    // empty row at the top of its sidebar, and the tab's plus in it with nothing to stand beside.
    const head = doc.getElementById("sadim-space-head");
    if (head && !head.querySelector("#sadim-space-chip-side")) {
      head.remove();
    }
  },

  /**
   * A tab, from the sidebar's head: the plus at the strip's top, in the row that holds the space's chip (owner,
   * 2026-12-30: "the tab plus goes at the top of the strip, in the row that already holds the chip"). It runs
   * Firefox's own new-tab command, so the tab lands in the window's space and carries the container Ctrl+T would give
   * it, and there is no second way to open a tab to keep in step. The name is on the button for a screen reader: the
   * button itself is the plus alone, at the chip's height and corner.
   */
  buildNewTabButton(win) {
    const doc = win.document;
    const button = doc.createElement("button");
    button.type = "button";
    button.id = "sadim-space-head-newtab";
    // The space's own button carries the same shape (tabs.css, .sadim-space-new), so the row has one kind of plus
    button.className = "sadim-space-new sadim-space-newtab";
    doc.l10n.setAttributes(button, "sadim-spaces-newtab-button");
    const icon = doc.createElement("img");
    icon.className = "sadim-space-new-icon";
    icon.setAttribute("src", ICON_URL("plus"));
    icon.setAttribute("alt", "");
    button.append(icon);
    button.addEventListener("click", () => this.run(win, "New tab", () => this.openNewTab(win)));
    return button;
  },

  /** A new tab, as Ctrl+T and the strip's own row make one: Firefox's command, not a copy of what it does. */
  openNewTab(win) {
    win.document.getElementById("cmd_newNavigatorTab")?.doCommand();
  },

  /**
   * The chip's panel: the spaces as a rail of cards, the window's one marked, then New space. A panel rather than a
   * menu because the owner asked for an object and not a list of rows ("مش روش", 2026-12-20): each card carries the
   * space's icon, name and colour on the panel's surface, the current one is marked, and the rail runs from the
   * window's start in both directions. The keyboard is a list's: the arrows move, Home and End go to the ends, Enter
   * or Space picks, Escape closes.
   */
  async openChipMenu(win, chip) {
    const doc = win.document;
    let panel = doc.getElementById("sadim-space-panel");
    if (!panel) {
      panel = doc.createXULElement("panel");
      panel.id = "sadim-space-panel";
      panel.setAttribute("type", "arrow");
      const rail = doc.createXULElement("hbox");
      rail.id = "sadim-space-rail";
      rail.setAttribute("role", "listbox");
      doc.l10n.setAttributes(rail, "sadim-space-panel-list");
      const content = doc.createXULElement("hbox");
      content.id = "sadim-space-panel-content";
      content.append(rail);
      panel.append(content);
      rail.addEventListener("click", ({ target }) => {
        const card = target.closest?.(".sadim-space-card");
        if (!card?.dataset.userContextId) {
          return;
        }
        panel.hidePopup();
        this.switchTo(win, Number(card.dataset.userContextId));
      });
      rail.addEventListener("keydown", event => this._onRailKey(win, panel, event));
      panel.addEventListener("popuphidden", () => {
        for (const open of doc.querySelectorAll(".sadim-space-chip[open]")) {
          open.removeAttribute("open");
          open.setAttribute("aria-expanded", "false");
        }
      });
      doc.getElementById("mainPopupSet").append(panel);
    }
    const content = panel.querySelector("#sadim-space-panel-content");
    let add = content.querySelector("#sadim-space-panel-new");
    if (!add) {
      add = doc.createXULElement("button");
      add.id = "sadim-space-panel-new";
      add.className = "sadim-space-card sadim-space-card-new";
      add.addEventListener("click", () => {
        panel.hidePopup();
        this.run(win, "New space", () => this.addSpace(win));
      });
      const addIcon = doc.createXULElement("image");
      addIcon.className = "sadim-space-card-icon";
      addIcon.setAttribute("src", ICON_URL("plus"));
      const addName = doc.createXULElement("label");
      addName.className = "sadim-space-card-name";
      doc.l10n.setAttributes(addName, "sadim-spaces-new");
      add.append(addIcon, addName);
      content.append(add);
    }
    const active = this.activeSpace(win);
    const rail = panel.querySelector("#sadim-space-rail");
    const cards = this.list().map(space => {
      const card = doc.createXULElement("button");
      card.className = "sadim-space-card";
      card.setAttribute("role", "option");
      card.dataset.userContextId = String(space.userContextId);
      const selected = space.userContextId === active;
      card.setAttribute("aria-selected", String(selected));
      card.setAttribute("tabindex", selected ? "0" : "-1");
      if (selected) {
        card.setAttribute("selected", "true");
      }
      const icon = doc.createXULElement("image");
      icon.className = "sadim-space-card-icon";
      icon.setAttribute("src", ICON_URL(space.icon));
      const name = doc.createXULElement("label");
      name.className = "sadim-space-card-name";
      if (space.name === null) {
        doc.l10n.setAttributes(name, "sadim-space-menu-main");
      } else {
        name.setAttribute("value", space.name);
      }
      card.append(icon, name);
      return card;
    });
    rail.replaceChildren(...cards);
    await doc.l10n.translateElements([...panel.querySelectorAll("[data-l10n-id]")]);
    const first = rail.querySelector(".sadim-space-card[selected]") || rail.firstElementChild;
    panel.addEventListener("popupshown", () => first?.focus(), { once: true });
    chip.setAttribute("open", "true");
    chip.setAttribute("aria-expanded", "true");
    // Below the chip in the tab row; beside the sidebar when the chip tops it, where below would cover the tab list
    // (owner, 2026-12-20).
    panel.openPopup(chip, chip.closest("#sidebar-container") ? "end_before" : "after_start");
  },

  /** The rail's keyboard: the arrows, Home, End, Enter and Space. Escape is the panel's own. */
  _onRailKey(win, panel, event) {
    const rail = panel.querySelector("#sadim-space-rail");
    const cards = [...rail.querySelectorAll(".sadim-space-card")];
    const at = cards.indexOf(win.document.activeElement);
    if (at < 0) {
      return;
    }
    if (event.key == "Enter" || event.key == " ") {
      event.preventDefault();
      cards[at].click();
      return;
    }
    const next = railTarget(event.key, at, cards.length, win.getComputedStyle(rail).direction == "rtl");
    if (next === null) {
      return;
    }
    event.preventDefault();
    for (const card of cards) {
      card.setAttribute("tabindex", card === cards[next] ? "0" : "-1");
    }
    cards[next].focus();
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
    item.addEventListener("command", () => this.run(win, "New space", () => this.addSpace(win)));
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

  /**
   * "Move to Space" in the menu a tab opens on a right-click, with the spaces the tab is not in. A pinned tab is in
   * every space already, so it is offered nothing, and neither is a window with one space.
   */
  addTabMenuItem(win) {
    const doc = win.document;
    const menu = doc.getElementById("tabContextMenu");
    if (!menu) {
      return;
    }
    const item = doc.createXULElement("menu");
    item.id = "context_sadimMoveToSpace";
    doc.l10n.setAttributes(item, "sadim-tabs-move-to-space");
    const popup = doc.createXULElement("menupopup");
    popup.id = "sadimMoveToSpacePopup";
    item.append(popup);
    // After the vertical tabs switch, before the sharing and closing items.
    const after =
      doc.getElementById("context_sadimToggleVerticalTabs") ||
      doc.getElementById("context_selectAllTabs");
    if (after) {
      after.after(item);
    } else {
      menu.append(item);
    }
    let target = null;
    menu.addEventListener("popupshowing", event => {
      if (event.target !== menu) {
        return;
      }
      const tab =
        win.gBrowser.contextTab ?? menu.triggerNode?.closest?.("tab") ?? null;
      const ids = readIds();
      const here = tab ? spaceOf(tabInfo(win, tab), ids) : null;
      const choices =
        tab && !tab.pinned
          ? this.list().filter(space => space.userContextId !== here)
          : [];
      item.hidden = !enabled() || choices.length == 0;
      target = item.hidden ? null : tab;
      popup.replaceChildren(
        ...choices.map(space => {
          const choice = doc.createXULElement("menuitem");
          if (space.name === null) {
            doc.l10n.setAttributes(choice, "sadim-space-menu-main");
          } else {
            doc.l10n.setAttributes(choice, "sadim-tabs-move-to-space-item", {
              name: space.name,
            });
          }
          choice.addEventListener("command", () => {
            if (!target) {
              return;
            }
            // A tab that is part of a selection takes the others with it
            const selected = win.gBrowser.selectedTabs;
            const moving = selected.includes(target) ? [...selected] : [target];
            for (const tab of moving) {
              this.run(win, "Move to Space", () => this.moveToSpace(win, tab, space.userContextId));
            }
          });
          return choice;
        })
      );
    });
  },

  /**
   * Moves a tab to a space. A tab's container is fixed when it opens, so it cannot change in place: the tab opens
   * again in the other space at the same place in the row, and closes here. This follows Firefox's own
   * reopen-in-container (tabbrowser.js, reopenInContainer): the new tab gets the old one's content principal, remapped
   * to the target container, so the load is the page's own and not the browser's; a tab that the session restored and
   * that has not loaded yet gives its address from the session, because currentURI is not set until it does. The cost
   * is its history, which does not come along. Muted state and tab-group membership do come along.
   *
   * What the window shows is then left to apply(), which selects a tab of the window's space before hiding the rest;
   * doing that by hand here ends with a tab of another space selected and visible, because hideTab refuses to hide a
   * selected tab.
   *
   * @param {Window} win
   * @param {MozTabbrowserTab} tab
   * @param {number} userContextId
   */
  async moveToSpace(win, tab, userContextId) {
    const gBrowser = win.gBrowser;
    if (!tab?.linkedBrowser || tab.pinned || !enabled()) {
      return;
    }
    const ids = readIds();
    if (!ids.includes(userContextId) || spaceOf(tabInfo(win, tab), ids) === userContextId) {
      return;
    }
    const browser = tab.linkedBrowser;
    const loaded = browser.isConnected && browser.currentURI;
    const url = loaded
      ? browser.currentURI.spec
      : lazy.SessionStore.getLazyTabValue(tab, "url") || win.BROWSER_NEW_TAB_URL;
    const manager = Services.scriptSecurityManager;
    let principal = null;
    if (loaded) {
      principal = browser.contentPrincipal;
    } else {
      // A restored tab has not loaded, so its principal is the one the session stored; a null principal only when
      // there is none to read, as Firefox's own reopen-in-container does
      try {
        const state = JSON.parse(lazy.SessionStore.getTabState(tab));
        if (state.triggeringPrincipal_base64) {
          principal = lazy.E10SUtils.deserializePrincipal(
            state.triggeringPrincipal_base64
          );
        }
      } catch (error) {
        console.error(error);
      }
    }
    // principalWithOA hands a null principal back unchanged, so one has to be made again in the target container
    if (!principal || principal.isNullPrincipal) {
      principal = manager.createNullPrincipal({ userContextId });
    } else {
      principal = manager.principalWithOA(principal, { userContextId });
    }
    const group = tab.group ?? null;
    const moved = gBrowser.addTab(url, {
      userContextId,
      tabIndex: tab._tPos,
      inBackground: true,
      skipAnimation: true,
      triggeringPrincipal: principal,
    });
    if (group) {
      group.addTabs([moved]);
    }
    // addTab takes no muted option in ESR 153, so the sound goes with the tab by hand
    if (tab.muted) {
      moved.toggleMuteAudio(tab.muteReason);
    }
    lazy.SessionStore.setCustomTabValue(moved, TAB_SPACE_KEY, String(userContextId));
    // removeTab selects the nearest tab, and the nearest is the tab just inserted at the same index. If that tab does
    // not show in the window's space, selecting it makes onTabSelect switch the window into the space it was moved
    // to. Hiding it first, under the same HIDDEN_BY the rest of the switch uses, keeps removeTab from choosing it;
    // apply() below then sorts out what the window shows. (Owner's review of dev1, 2026-12-20.)
    if (userContextId !== this.activeSpace(win)) {
      gBrowser.hideTab(moved, HIDDEN_BY);
    }
    gBrowser.removeTab(tab, { animate: false, skipSessionStore: true });
    this.apply(win);
  },

  /** Shows the window's space: on the chips, in the switcher and, as a tint, in the room. */
  render(win) {
    const doc = win.document;
    const active = this.activeSpace(win);
    const bar = doc.getElementById("sadim-spaces");
    const buttons = [...(bar?.querySelectorAll("button[data-user-context-id]") ?? [])];
    for (const button of buttons) {
      const selected = Number(button.dataset.userContextId) === active;
      button.toggleAttribute("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    // A toolbar is one tab stop, not one per button: whichever button has the focus keeps it, and if none has, the
    // window's space takes it. Without this, every space was a separate stop between the address bar and the tabs,
    // which with six spaces is six presses of Tab before the page (source audit, 2026-12-20).
    if (buttons.length) {
      const keeper =
        buttons.find(button => button.getAttribute("tabindex") === "0") ??
        buttons.find(button => button.hasAttribute("selected")) ??
        buttons[0];
      for (const button of buttons) {
        button.setAttribute("tabindex", button === keeper ? "0" : "-1");
      }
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
   * Run one spaces command and report it if it fails.
   *
   * Every command here is a promise chain a person triggered: a dialog that
   * will not open, a container that will not save, a tab that will not move.
   * A bare `.catch(console.error)` put that in a log nobody reads, and a night
   * of testing read an item that silently did nothing (source audit,
   * 2026-12-21). The failure is logged with the command's name and shown in a
   * notification on the page.
   */
  async run(win, what, task) {
    try {
      await task();
    } catch (error) {
      console.error(`Sadim spaces: ${what} failed`, error);
      await this.showFailure(win);
    }
  },

  /** The one notification a spaces failure shows: the page's own, warning priority, once. */
  async showFailure(win) {
    const browser = win.gBrowser?.selectedBrowser;
    const box = browser && win.gBrowser.getNotificationBox(browser);
    if (!box) {
      return;
    }
    const value = "sadim-spaces-failed";
    if (box.getNotificationWithValue(value)) {
      return;
    }
    const label = await win.document.l10n.formatValue(value);
    box.appendNotification(value, { label, priority: box.PRIORITY_WARNING_HIGH }, []);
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
    this.run(win, "Edit space", () =>
      win.gDialogBox.open(CONTAINER_DIALOG, {
        userContextId,
        identity: { ...identity, name: service.getUserContextLabel(userContextId) },
      })
    );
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
          this.run(win, "Edit space", () => this.editSpace(win, id));
        } else if (target.id == "sadim-space-menu-remove") {
          this.run(win, "Remove space", () => this.remove(id));
        } else if (target.id == "sadim-space-menu-new") {
          this.run(win, "New space", () => this.addSpace(win));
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
