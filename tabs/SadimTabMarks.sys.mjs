/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * A tab's own marks: a name, an icon and a colour, given from the menu a tab opens on a right-click (Karim, dev1,
 * 2026-12-20). Firefox names a tab after its page and draws the page's favicon; nothing there lets a person say what a
 * tab is for, which is the one thing a row of ten tabs all called "Inbox" needs.
 *
 * - The name replaces the page's title on the tab, and comes back when the page changes its title, because Firefox
 *   writes the title over it on every change (TabAttrModified). The window's own title is left to Firefox.
 * - The icon stands where the favicon was, from the tab's own icon set (TAB_ICONS), so the page's icon is not lost:
 *   it comes back when the mark is cleared.
 * - The colour tints the tab's own background (tabs.css), so it reads in a light and in a dark window and never
 *   fights the space's tint.
 *
 * All three are kept in the tab's session values, so they come back with the session and go with the tab when it
 * closes. A name is one line, at most TAB_NAME_MAX characters (parseTabName); a colour or an icon the build does not
 * know is dropped rather than drawn.
 *
 * The pure half (what a name becomes, which icons exist, which colour names are real) is in SadimTabsModel.sys.mjs and
 * tested there; this file is the part that needs a window.
 */

import {
  SPACE_COLOR_VALUES,
  TAB_COLOR_KEY,
  TAB_ICON_KEY,
  TAB_ICONS,
  TAB_NAME_KEY,
  parseTabName,
  tabColorOf,
  tabIconOf,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  SessionStore: "resource:///modules/sessionstore/SessionStore.sys.mjs",
});

/** Where the tab icon set lives (tabs/jar.mn). */
const ICON_URL = name => `chrome://browser/content/sadim/tabs/icons/${name}.svg`;

/** The windows set up, so a second init does nothing. */
const gWindows = new WeakSet();

export const SadimTabMarks = {
  /** @param {Window} win */
  init(win) {
    if (gWindows.has(win)) {
      return;
    }
    gWindows.add(win);
    const gBrowser = win.gBrowser;
    this.addMenu(win);
    // A tab that comes back with the session gets its marks before it is drawn.
    gBrowser.tabContainer.addEventListener("SSTabRestoring", event => this.apply(win, event.target));
    // Firefox writes the page's title on every change; a tab named by hand keeps its name.
    gBrowser.tabContainer.addEventListener("TabAttrModified", event => {
      const tab = event.target;
      const name = this.nameOf(tab);
      if (name && tab.label !== name && event.detail?.changed?.includes("label")) {
        tab.label = name;
      }
    });
    for (const tab of gBrowser.tabs) {
      this.apply(win, tab);
    }
  },

  /**
   * The marks a tab carries now, read from its session values.
   *
   * @param {MozTabbrowserTab} tab
   * @returns {{name: string|null, icon: string|null, color: string|null}}
   */
  marksOf(tab) {
    const value = key => lazy.SessionStore.getCustomTabValue(tab, key) || null;
    return {
      name: value(TAB_NAME_KEY),
      icon: tabIconOf(value(TAB_ICON_KEY)),
      color: tabColorOf(value(TAB_COLOR_KEY)),
    };
  },

  /** @param {MozTabbrowserTab} tab @returns {string|null} */
  nameOf(tab) {
    return this.marksOf(tab).name;
  },

  /**
   * Draws a tab's marks, or takes them off when it has none. The name goes on the tab itself; the window's title is
   * Firefox's own.
   *
   * @param {Window} win
   * @param {MozTabbrowserTab} tab
   */
  apply(win, tab) {
    const { name, icon, color } = this.marksOf(tab);
    tab.toggleAttribute("sadim-tab-named", !!name);
    if (name) {
      tab.label = name;
    }
    // The icon stands where the favicon was: ESR 153 draws a tab's icon with <html:img class="tab-icon-image">, so it
    // is the image's src that changes, and the page's own favicon comes back when the mark is cleared
    tab.toggleAttribute("sadim-tab-icon", !!icon);
    const image = tab.iconImage ?? tab.querySelector(".tab-icon-image");
    if (image) {
      if (icon) {
        image.src = ICON_URL(icon);
      } else if (tab.linkedBrowser?.mIconURL) {
        image.src = tab.linkedBrowser.mIconURL;
      } else {
        // No mark and no favicon yet: a tab restored with the session, or one still loading. Blanking the src here
        // drew an empty slot for the rest of the tab's life, because nothing re-applies the page's icon when it
        // arrives - the row lost its icon and never got it back (owner, 2026-12-21: "sometimes the icons disappear").
        // Taking the attribute off leaves the element to Firefox, which sets it again when the page's icon is known.
        image.removeAttribute("src");
      }
    }
    tab.toggleAttribute("sadim-tab-color", !!color);
    if (color) {
      tab.style.setProperty("--sadim-tab-color", SPACE_COLOR_VALUES[color]);
    } else {
      tab.style.removeProperty("--sadim-tab-color");
    }
  },

  /**
   * Names a tab, or takes its name off when the name is empty.
   *
   * @param {Window} win
   * @param {MozTabbrowserTab} tab
   * @param {string} value What the person typed.
   * @returns {string|null} The name kept.
   */
  setName(win, tab, value) {
    const name = parseTabName(value);
    lazy.SessionStore.setCustomTabValue(tab, TAB_NAME_KEY, name ?? "");
    if (!name) {
      // The page's own title, not the name coming off the tab: that is where the name is, so reading it back would
      // put the name straight back on. A tab with no title yet (restored, still loading, or a page that never set
      // one) keeps the label it has rather than being given an empty one, which drew a row with no name at all
      // (owner, 2026-12-21: "sometimes the tab names disappear entirely").
      const browser = tab.linkedBrowser;
      tab.label = browser?.contentTitle || tab.label || browser?.currentURI?.displaySpec || "";
    }
    this.apply(win, tab);
    return name;
  },

  /** @param {Window} win @param {MozTabbrowserTab} tab @param {string|null} icon */
  setIcon(win, tab, icon) {
    lazy.SessionStore.setCustomTabValue(tab, TAB_ICON_KEY, tabIconOf(icon) ?? "");
    this.apply(win, tab);
  },

  /** @param {Window} win @param {MozTabbrowserTab} tab @param {string|null} color */
  setColor(win, tab, color) {
    lazy.SessionStore.setCustomTabValue(tab, TAB_COLOR_KEY, tabColorOf(color) ?? "");
    this.apply(win, tab);
  },

  /**
   * The tabs a menu command acts on: the tab the menu was opened on, or every selected tab when it was opened on one
   * of several (Firefox's own menu keeps that tab in gBrowser.contextTab; the trigger node is the fallback).
   *
   * @param {Window} win
   * @param {Element} menu
   * @returns {MozTabbrowserTab[]}
   */
  tabsFor(win, menu) {
    const tab = win.gBrowser.contextTab ?? menu.triggerNode?.closest?.("tab") ?? null;
    if (!tab) {
      return [];
    }
    const selected = win.gBrowser.selectedTabs;
    return selected.includes(tab) ? selected : [tab];
  },

  /**
   * Asks for a name in a prompt with the current one in it, and keeps what comes back. The prompt's own words are the
   * interface's (tabs.ftl), read here because a prompt takes strings, not a document.
   *
   * @param {Window} win
   * @param {MozTabbrowserTab} tab
   */
  async rename(win, tabs) {
    const [tab, ...rest] = Array.isArray(tabs) ? tabs : [tabs];
    const doc = win.document;
    const [title, text] = await Promise.all([
      doc.l10n.formatValue("sadim-tab-rename-title"),
      doc.l10n.formatValue("sadim-tab-rename-text"),
    ]);
    const current = this.nameOf(tab) ?? "";
    const answer = Services.prompt.prompt(win, title, text, current, null, {});
    if (!answer) {
      return;
    }
    // Every tab the command acts on takes the same name, as a rename in a file manager does
    this.setName(win, tab, answer.value);
    for (const other of rest) {
      this.setName(win, other, answer.value);
    }
  },

  /**
   * The tab's own menu, in the menu a tab opens on a right-click: the name, the icon and the colour, each one a
   * submenu of what a tab can be. A window with no tabs to mark still shows it, disabled.
   */
  addMenu(win) {
    const doc = win.document;
    const menu = doc.getElementById("tabContextMenu");
    if (!menu) {
      return;
    }
    const item = doc.createXULElement("menu");
    item.id = "context_sadimTabMarks";
    doc.l10n.setAttributes(item, "sadim-tab-marks");
    const popup = doc.createXULElement("menupopup");
    popup.id = "sadimTabMarksPopup";
    item.append(popup);

    const rename = doc.createXULElement("menuitem");
    rename.id = "context_sadimRenameTab";
    doc.l10n.setAttributes(rename, "sadim-tab-rename");
    rename.addEventListener("command", () => {
      const tabs = this.tabsFor(win, menu);
      if (tabs.length) {
        this.rename(win, tabs).catch(console.error);
      }
    });

    const iconMenu = doc.createXULElement("menu");
    iconMenu.id = "context_sadimTabIcon";
    doc.l10n.setAttributes(iconMenu, "sadim-tab-icon-menu");
    const iconPopup = doc.createXULElement("menupopup");
    iconMenu.append(iconPopup);
    const iconChoice = icon => {
      const choice = doc.createXULElement("menuitem");
      if (icon) {
        doc.l10n.setAttributes(choice, `sadim-tab-icon-${icon}`);
        choice.setAttribute("image", ICON_URL(icon));
        choice.classList.add("menuitem-iconic");
      } else {
        doc.l10n.setAttributes(choice, "sadim-tab-icon-none");
      }
      choice.addEventListener("command", () => {
        for (const tab of this.tabsFor(win, menu)) {
          this.setIcon(win, tab, icon);
        }
      });
      return choice;
    };
    iconPopup.append(iconChoice(null), ...TAB_ICONS.map(icon => iconChoice(icon)));

    const colorMenu = doc.createXULElement("menu");
    colorMenu.id = "context_sadimTabColor";
    doc.l10n.setAttributes(colorMenu, "sadim-tab-color-menu");
    const colorPopup = doc.createXULElement("menupopup");
    colorMenu.append(colorPopup);
    const colorChoice = color => {
      const choice = doc.createXULElement("menuitem");
      if (color) {
        doc.l10n.setAttributes(choice, `sadim-tab-color-${color}`);
        choice.style.setProperty("--sadim-tab-color", SPACE_COLOR_VALUES[color]);
        choice.classList.add("sadim-tab-color-item");
      } else {
        doc.l10n.setAttributes(choice, "sadim-tab-color-none");
      }
      choice.addEventListener("command", () => {
        for (const tab of this.tabsFor(win, menu)) {
          this.setColor(win, tab, color);
        }
      });
      return choice;
    };
    colorPopup.append(
      colorChoice(null),
      ...Object.keys(SPACE_COLOR_VALUES).map(color => colorChoice(color))
    );

    popup.append(rename, iconMenu, colorMenu);
    const after =
      doc.getElementById("context_sadimMoveToSpace") ||
      doc.getElementById("context_sadimToggleVerticalTabs") ||
      doc.getElementById("context_selectAllTabs");
    if (after) {
      after.after(item);
    } else {
      menu.append(item);
    }
    menu.addEventListener("popupshowing", event => {
      if (event.target !== menu) {
        return;
      }
      item.hidden = this.tabsFor(win, menu).length == 0;
    });
  },
};
