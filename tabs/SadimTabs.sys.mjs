/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sets up Sadim's tab layouts in each browser window, from the
 * browser-window-delayed-startup category (patches/0150-sadim-tabs.patch).
 * The look is tabs/tabs.css, loaded with Sadim's theme from the first paint;
 * this file does what CSS cannot:
 *
 * - Back, Forward and Reload left alone in the toolbar, once per profile;
 * - the sizes tabs.css lays the sidebar out with (--sadim-sidebar-width,
 *   --sadim-toolbox-height), kept up to date by a ResizeObserver;
 * - compact mode: the edge strip that shows the sidebar when the pointer
 *   reaches it, focus that shows it (F6, Tab), and hiding it again
 *   when the pointer and focus leave; the window's root gets
 *   [sadim-compact-shown] while it is out;
 * - the keys: Ctrl+Alt+C turns compact mode on and off, Ctrl+Alt+PageDown and
 *   Ctrl+Alt+PageUp go to the next and previous space;
 * - "Turn on vertical tabs" and "Turn off vertical tabs" in the tab context menu;
 * - spaces (SadimSpaces.sys.mjs);
 * - tab group and split view keys, saved groups on the toolbar, grouping by
 *   site and the split view close button (SadimTabGroups.sys.mjs).
 *
 * Nothing here listens to web pages: the keys belong to the window and the
 * pointer is read from the window's own chrome.
 */

import {
  PREFS,
  atRevealEdge,
  tidyNavbar,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";
import { SadimSpaces } from "moz-src:///browser/components/sadimtabs/SadimSpaces.sys.mjs";
import { SadimTabGroups } from "moz-src:///browser/components/sadimtabs/SadimTabGroups.sys.mjs";

export const TABS_FTL = "browser/sadim/tabs.ftl";

/** Set once the toolbar has been put in Sadim's order (tidyToolbar). */
const TOOLBAR_TIDIED = "sadim.toolbar.tidied";

/** How long the pointer may be away before the compact sidebar hides, in ms. */
export const HIDE_DELAY = 300;

export const SadimTabs = {
  init(win) {
    const doc = win.document;
    if (doc.getElementById("sadimTabsKeyset")) {
      return;
    }
    doc.l10n.addResourceIds([TABS_FTL]);
    this.tidyToolbar(win);
    this.trackSizes(win);
    this.addKeys(win);
    this.addContextMenuItem(win);
    this.initCompact(win);
    SadimSpaces.initWindow(win);
    SadimTabGroups.initWindow(win);
  },

  /** Turns vertical tabs on or off in every window, as Firefox's own switch does. */
  setVertical(on) {
    Services.prefs.setBoolPref(PREFS.verticalTabs, on);
  },

  /** Turns compact mode on or off; it applies only to the sidebar layout. */
  toggleCompact() {
    Services.prefs.setBoolPref(
      PREFS.compact,
      !Services.prefs.getBoolPref(PREFS.compact, false)
    );
  },

  /**
   * Once per profile, Back, Forward and Reload are left standing alone: any
   * other button before the address bar moves after it (tidyNavbar). A layout
   * the user makes afterwards is theirs.
   */
  tidyToolbar(win) {
    if (Services.prefs.getBoolPref(TOOLBAR_TIDIED, false)) {
      return;
    }
    Services.prefs.setBoolPref(TOOLBAR_TIDIED, true);
    const { CustomizableUI } = win;
    const area = CustomizableUI.AREA_NAVBAR;
    const placements = CustomizableUI.getWidgetIdsInArea(area);
    const tidy = tidyNavbar(placements);
    if (tidy === placements) {
      return;
    }
    CustomizableUI.beginBatchUpdate();
    try {
      tidy.forEach((id, index) => CustomizableUI.moveWidgetWithinArea(id, index));
    } finally {
      CustomizableUI.endBatchUpdate();
    }
  },

  trackSizes(win) {
    const doc = win.document;
    const root = doc.documentElement;
    const sidebar = doc.getElementById("sidebar-container");
    const toolbox = doc.getElementById("navigator-toolbox");
    if (!sidebar || !toolbox) {
      return;
    }
    const observer = new win.ResizeObserver(() => {
      // The sidebar's own width, as Firefox sizes it (the user can drag it).
      const width = sidebar.style.width || `${sidebar.getBoundingClientRect().width}px`;
      if (parseFloat(width) > 0) {
        root.style.setProperty("--sadim-sidebar-width", width);
      }
      const height = toolbox.getBoundingClientRect().height;
      if (height > 0) {
        root.style.setProperty("--sadim-toolbox-height", `${height}px`);
      }
    });
    observer.observe(sidebar);
    observer.observe(toolbox);
    win.addEventListener("unload", () => observer.disconnect(), { once: true });
  },

  addKeys(win) {
    const doc = win.document;
    const keyset = doc.createXULElement("keyset");
    keyset.id = "sadimTabsKeyset";
    const keys = [
      ["key_sadimCompact", { key: "C" }, () => this.toggleCompact()],
      ["key_sadimNextSpace", { keycode: "VK_PAGE_DOWN" }, () => SadimSpaces.step(win, 1)],
      ["key_sadimPreviousSpace", { keycode: "VK_PAGE_UP" }, () => SadimSpaces.step(win, -1)],
    ];
    for (const [id, attrs, command] of keys) {
      const key = doc.createXULElement("key");
      key.id = id;
      for (const [name, value] of Object.entries(attrs)) {
        key.setAttribute(name, value);
      }
      key.setAttribute("modifiers", "accel,alt");
      key.setAttribute("reserved", "false");
      key.addEventListener("command", command);
      keyset.append(key);
    }
    // A <keyset> added after load counts only once inserted beside the main one (bug 832984).
    const mainKeyset = doc.getElementById("mainKeyset");
    mainKeyset.parentNode.insertBefore(keyset, mainKeyset);
  },

  /**
   * "Turn on vertical tabs" («تشغيل التبويبات العمودية») in the tab context
   * menu, and "Turn off vertical tabs" when they are on. Firefox has the same
   * switch only in the toolbar's context menu.
   */
  addContextMenuItem(win) {
    const doc = win.document;
    const menu = doc.getElementById("tabContextMenu");
    if (!menu) {
      return;
    }
    const item = doc.createXULElement("menuitem");
    item.id = "context_sadimToggleVerticalTabs";
    item.addEventListener("command", () =>
      this.setVertical(!Services.prefs.getBoolPref(PREFS.verticalTabs, false))
    );
    // After "Select all tabs", before the sharing and closing items.
    const anchor = doc.getElementById("context_selectAllTabs");
    if (anchor) {
      anchor.after(item);
    } else {
      menu.append(item);
    }
    menu.addEventListener("popupshowing", event => {
      if (event.target != menu) {
        return;
      }
      doc.l10n.setAttributes(
        item,
        Services.prefs.getBoolPref(PREFS.verticalTabs, false)
          ? "sadim-tabs-context-vertical-off"
          : "sadim-tabs-context-vertical-on"
      );
    });
  },

  /** Whether the window is in the compact sidebar layout right now. */
  compactActive(win) {
    const doc = win.document;
    const root = doc.documentElement;
    const sidebar = doc.getElementById("sidebar-container");
    return (
      Services.prefs.getBoolPref(PREFS.verticalTabs, false) &&
      Services.prefs.getBoolPref(PREFS.compact, false) &&
      !!sidebar &&
      !sidebar.hidden &&
      sidebar.hasAttribute("sidebar-launcher-expanded") &&
      !root.hasAttribute("customizing") &&
      !root.hasAttribute("inFullscreen")
    );
  },

  initCompact(win) {
    const doc = win.document;
    const root = doc.documentElement;
    const sidebar = doc.getElementById("sidebar-container");
    if (!sidebar) {
      return;
    }

    // The strip at the window's edge. tabs.css shows it only in compact mode.
    const edge = doc.createXULElement("box");
    edge.id = "sadim-compact-edge";
    doc.getElementById("browser").append(edge);

    let hideTimer = null;
    const inside = node => !!node && sidebar.contains(node);
    const popupOpen = () =>
      [...doc.querySelectorAll("menupopup, panel")].some(
        popup =>
          (popup.state == "open" || popup.state == "showing") &&
          inside(popup.anchorNode ?? popup.triggerNode)
      );
    const show = () => {
      win.clearTimeout(hideTimer);
      hideTimer = null;
      if (this.compactActive(win)) {
        root.setAttribute("sadim-compact-shown", "true");
      }
    };
    const hideSoon = () => {
      win.clearTimeout(hideTimer);
      hideTimer = win.setTimeout(() => {
        hideTimer = null;
        if (
          inside(doc.activeElement) ||
          sidebar.matches(":hover") ||
          popupOpen()
        ) {
          return;
        }
        root.removeAttribute("sadim-compact-shown");
      }, HIDE_DELAY);
    };

    edge.addEventListener("mouseenter", show);
    // Back to the page without passing over the sidebar.
    edge.addEventListener("mouseleave", hideSoon);
    sidebar.addEventListener("mouseenter", show);
    sidebar.addEventListener("mouseleave", hideSoon);
    // Keyboard: F6 or Tab into the sidebar shows it; leaving hides it.
    sidebar.addEventListener("focusin", show);
    sidebar.addEventListener("focusout", event => {
      if (!inside(event.relatedTarget)) {
        hideSoon();
      }
    });
    // Escape in the sidebar puts focus back on the page, which hides it.
    sidebar.addEventListener("keydown", event => {
      if (event.key == "Escape" && this.compactActive(win) && !event.defaultPrevented) {
        win.gBrowser.selectedBrowser.focus();
      }
    });
    // Popups opened from the sidebar keep it out until they close.
    doc.addEventListener("popuphidden", () => {
      if (root.hasAttribute("sadim-compact-shown")) {
        hideSoon();
      }
    });
    // The pointer at the very edge of the window, also when a page fills it. Only below the toolbar, where the edge
    // strip starts, so moving along the toolbar leaves the sidebar hidden.
    win.addEventListener(
      "mousemove",
      event => {
        if (
          !root.hasAttribute("sadim-compact-shown") &&
          this.compactActive(win) &&
          atRevealEdge(event.clientX, win.innerWidth, {
            rtl: win.RTL_UI,
            positionEnd: sidebar.hasAttribute("sidebar-positionend"),
          }) &&
          event.clientY >= edge.getBoundingClientRect().top
        ) {
          show();
        }
      },
      { capture: true, passive: true }
    );

    const update = () => {
      edge.toggleAttribute(
        "positionend",
        sidebar.hasAttribute("sidebar-positionend")
      );
      if (!this.compactActive(win)) {
        root.removeAttribute("sadim-compact-shown");
      } else if (inside(doc.activeElement)) {
        show();
      }
    };
    const prefs = [PREFS.compact, PREFS.verticalTabs];
    for (const pref of prefs) {
      Services.prefs.addObserver(pref, update);
    }
    const attributes = new win.MutationObserver(update);
    attributes.observe(sidebar, {
      attributes: true,
      attributeFilter: ["hidden", "sidebar-launcher-expanded", "sidebar-positionend"],
    });
    win.addEventListener(
      "unload",
      () => {
        attributes.disconnect();
        for (const pref of prefs) {
          Services.prefs.removeObserver(pref, update);
        }
      },
      { once: true }
    );
    update();
  },
};
