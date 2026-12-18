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
 * - focus mode (SadimFocus.sys.mjs), which replaced compact mode;
 * - the keys: Ctrl+Shift+F turns focus mode on and off, Ctrl+Alt+PageDown and
 *   Ctrl+Alt+PageUp go to the next and previous space;
 * - "Turn on vertical tabs" and "Turn off vertical tabs" in the tab context menu;
 * - spaces (SadimSpaces.sys.mjs);
 * - the glass frame's picture: the new tab's picture of the day behind the
 *   frame, blurred, in a box at the back of the window
 *   (#sadim-frame-picture); the root gets [sadim-frame-picture] while it has
 *   one. Never in a private window.
 * - tab group and split view keys, saved groups on the toolbar, grouping by
 *   site and the split view close button (SadimTabGroups.sys.mjs).
 *
 * Nothing here listens to web pages: the keys belong to the window and the
 * pointer is read from the window's own chrome.
 */

import {
  PREFS,
  framePictureOf,
  tidyNavbar,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";
import { FOCUS_KEY_ID, SadimFocus } from "moz-src:///browser/components/sadimtabs/SadimFocus.sys.mjs";
import { SadimSpaces } from "moz-src:///browser/components/sadimtabs/SadimSpaces.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { SadimTabGroups } from "moz-src:///browser/components/sadimtabs/SadimTabGroups.sys.mjs";

export const TABS_FTL = "browser/sadim/tabs.ftl";

/** Set once the toolbar has been put in Sadim's order (tidyToolbar). */
const TOOLBAR_TIDIED = "sadim.toolbar.tidied";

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
    SadimFocus.init(win);
    this.initFramePicture(win);
    SadimSpaces.initWindow(win);
    SadimTabGroups.initWindow(win);
  },

  /**
   * The picture behind the glass frame (tabs/tabs.css, "Glass"): a box at the back of the window's body, under the
   * toolbar, the sidebar and the page, showing the new tab's picture. tabs.css draws it only in the sidebar layout,
   * blurred, under the glass tone. It follows the new tab's Background setting and the day's picture as they change.
   */
  initFramePicture(win) {
    const doc = win.document;
    if (PrivateBrowsingUtils.isWindowPrivate(win) || !doc.body) {
      return;
    }
    const root = doc.documentElement;
    const layer = doc.createXULElement("box");
    layer.id = "sadim-frame-picture";
    doc.body.prepend(layer);
    const update = () => {
      const url = framePictureOf({
        background: Services.prefs.getCharPref(PREFS.homeBackground, "daily"),
        image: Services.prefs.getStringPref(PREFS.dailyImage, ""),
      });
      layer.style.setProperty("--sadim-frame-picture", url ? `url("${url}")` : "none");
      root.toggleAttribute("sadim-frame-picture", !!url);
    };
    const prefs = [PREFS.homeBackground, PREFS.dailyImage];
    for (const pref of prefs) {
      Services.prefs.addObserver(pref, update);
    }
    win.addEventListener(
      "unload",
      () => {
        for (const pref of prefs) {
          Services.prefs.removeObserver(pref, update);
        }
      },
      { once: true }
    );
    update();
  },

  /** Turns vertical tabs on or off in every window, as Firefox's own switch does. */
  setVertical(on) {
    Services.prefs.setBoolPref(PREFS.verticalTabs, on);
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
    const spaceKey = attrs => ({ ...attrs, modifiers: "accel,alt", reserved: "false" });
    const keys = [
      [FOCUS_KEY_ID, SadimFocus.keyAttributes(), () => SadimFocus.toggle()],
      ["key_sadimNextSpace", spaceKey({ keycode: "VK_PAGE_DOWN" }), () => SadimSpaces.step(win, 1)],
      ["key_sadimPreviousSpace", spaceKey({ keycode: "VK_PAGE_UP" }), () => SadimSpaces.step(win, -1)],
    ];
    for (const [id, attrs, command] of keys) {
      const key = doc.createXULElement("key");
      key.id = id;
      for (const [name, value] of Object.entries(attrs)) {
        key.setAttribute(name, value);
      }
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
};
