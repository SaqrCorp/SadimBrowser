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
 * - the width tabs.css lays focus mode's floating sidebar out with
 *   (--sadim-sidebar-width), kept up to date by a ResizeObserver;
 * - focus mode (SadimFocus.sys.mjs), which replaced compact mode;
 * - the keys: Ctrl+Shift+F turns focus mode on and off, Ctrl+Alt+PageDown and
 *   Ctrl+Alt+PageUp go to the next and previous space;
 * - "Turn on vertical tabs" and "Turn off vertical tabs" in the tab context menu;
 * - a tab's own name, icon and colour (SadimTabMarks.sys.mjs);
 * - spaces and the space chip (SadimSpaces.sys.mjs);
 * - the side panels: resized from the keyboard, and opened and closed with
 *   spring motion (SadimPanels.sys.mjs);
 * - the address field shows the page's host at rest and the full address on
 *   focus (initHostAtRest);
 * - tab group and split view keys, saved groups on the toolbar, grouping by
 *   site and the split view close button (SadimTabGroups.sys.mjs).
 *
 * Nothing here listens to web pages: the keys belong to the window and the
 * pointer is read from the window's own chrome.
 */

import {
  PREFS,
  TABS_FTL,
  focusHost,
  framePictureOf,
  tidyNavbar,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";
import { FOCUS_KEY_ID, SadimFocus } from "moz-src:///browser/components/sadimtabs/SadimFocus.sys.mjs";
import { SadimPanels } from "moz-src:///browser/components/sadimtabs/SadimPanels.sys.mjs";
import { SadimSpaces } from "moz-src:///browser/components/sadimtabs/SadimSpaces.sys.mjs";
import { SadimTabGroups } from "moz-src:///browser/components/sadimtabs/SadimTabGroups.sys.mjs";
import { SadimTabMarks } from "moz-src:///browser/components/sadimtabs/SadimTabMarks.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
// Wasl's docked panel (features/SadimWaslPanel.sys.mjs). Reached as a module rather than through the window: this build
// sets no window global for it (measured: window.gSadimWaslPanel is undefined in the artifact).
import { SadimWaslPanel } from "moz-src:///browser/components/sadimfeatures/SadimWaslPanel.sys.mjs";

const HTML = "http://www.w3.org/1999/xhtml";

export { TABS_FTL };

/**
 * Which tidy of the toolbar a profile has had (tidyToolbar). A number, not a
 * once-only flag: the owner's order is a moving target, and a profile that had
 * tidy 1 keeps its old row for ever under a flag (owner, 2026-12-20, third time
 * of asking for the sidebar button on the right: the model had the new order and
 * his window still showed the old one, because sadim.toolbar.tidied was already
 * true from the first tidy). Raise TIDY_VERSION whenever the order changes.
 */
const TOOLBAR_TIDY_VERSION = "sadim.toolbar.tidyVersion";
/** The current tidy: 6 is the same row as 5, run again for every profile, because 5 could stamp itself without ordering
 * the row (2027-01-02: the version was written before the button was placed and the row moved, so a throw between the
 * two left the profile stamped with an order it never got - the sidebar button at the row's end beside Wasl in his
 * window). 5 is Wasl's own button at the row's end beside Sadim's menu, with the add-on's action dropped
 * (2026-12-30: the owner asked for the button to stop being the add-on's, and an action placed by CustomizableUI's
 * extension area came after the strip's buttons in vertical tabs). 4 takes the sidebar button out of the toolbar while
 * vertical tabs are off (2026-12-30: the owner
 * asked why the button exists, and the widget behind it has no implementation in this build, so a click on it does
 * nothing - see tidyNavbar). 3 was the sidebar button at the row's start, ahead of Back, where
 * browser.uiCustomization.state lists it (owner, 2026-12-21: "رجع زرار ال sidebar مكانه القديم", "رجعه لمكانه الاصلي
 * الي علي الشمال"). 2 was the button at the row's end, ahead of the menu (owner, 2026-12-20), and the return to the
 * start changed tidyNavbar without raising this number, so a profile that had tidied at 2 - his, after the 2026-12-20
 * build - kept the row of 2 and would have shown the button in the wrong place again. */
export const TIDY_VERSION = 6;

export const SadimTabs = {
  init(win) {
    const doc = win.document;
    if (doc.getElementById("sadimTabsKeyset")) {
      return;
    }
    // Once per window: the focus button, which CustomizableUI may build first, links the same file (SadimFocus).
    win.MozXULElement.insertFTLIfNeeded(TABS_FTL);
    this.tidyToolbar(win);
    this.watchLayout(win);
    this.removeSidePanel(win);
    this.trackSizes(win);
    this.addKeys(win);
    this.addContextMenuItem(win);
    SadimTabMarks.init(win);
    SadimFocus.init(win);
    this.initFramePicture(win);
    this.initHostAtRest(win);
    SadimSpaces.initWindow(win);
    SadimPanels.initWindow(win);
    SadimTabGroups.initWindow(win);
  },

  /**
   * Firefox's side panel goes (owner, 2026-12-21: "remove it completely, remove it", and he accepts losing Ctrl+H and
   * Ctrl+Shift+B with it). The box itself stays, because the vertical tab strip lives in it (#sidebar-box carries the
   * 55vw ceiling and the 18em floor the strip is laid out in); what goes is every way into it that is not the tabs:
   * the two keys, and the menu rows that point at those views. Nothing here touches #sidebar-box, #sidebar or the
   * tabs' own entry, so the strip is unaffected.
   */
  removeSidePanel(win) {
    const doc = win.document;
    // The keys that opened Firefox's own panel, and the Library row that reaches the same views (owner, 2026-12-21:
    // "remove it completely", accepting that Ctrl+H and Ctrl+Shift+B go with it). The ids are the ones this build
    // draws: showAllHistoryKb, viewBookmarksSidebarKb and menu_bookmarksSidebar, measured in the window.
    for (const id of ["showAllHistoryKb", "viewBookmarksSidebarKb", "menu_bookmarksSidebar"]) {
      doc.getElementById(id)?.remove();
    }
    // Ctrl+Alt+W opens Wasl's panel. The owner settled the binding himself on 2026-12-21 after Ctrl+Shift+W was
    // offered: nothing loses a shortcut this way, since Ctrl+W still closes the tab and Ctrl+Shift+W still closes the
    // window. Wasl's button does not move; this only adds the keyboard way to the panel it already opens.
    if (!doc.getElementById("key_sadimWaslPanel")) {
      const key = doc.createXULElement("key");
      key.id = "key_sadimWaslPanel";
      key.setAttribute("key", "W");
      key.setAttribute("modifiers", "accel,alt");
      key.addEventListener("command", () => SadimWaslPanel.toggle(win));
      doc.getElementById("mainKeyset")?.append(key);
    }
  },

  /**
   * The address field at rest shows the page's host alone, centred (browser.css, "Rooms"; direction B, owner
   * 2026-12-19), and the full address once the field has focus. The host is a label over the field that browser.css
   * shows only while the field is at rest on the page's own address ([sadim-host] with pageproxystate "valid"), so
   * typing, selection, screen readers and every Firefox feature of the field still see the field's own value. The host
   * is focus mode's (focusHost), with www. dropped; a page that is not on the web keeps the field as Firefox draws it.
   */
  /**
   * The glass option's picture (theme/toolkit/themes/shared/sadim/glass.css, sadim.appearance.glass): the new tab's
   * picture behind the frame, blurred once, in a layer at the back of the window (#sadim-frame-picture). The root
   * carries the URL as --sadim-frame-picture and the attribute [sadim-frame-picture] while there is one, which is what
   * turns the glass on; with none, the frame falls back to the sheen. Never in a private window.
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
      // On the root, so focus mode's floating sidebar draws the same picture (glass.css)
      root.style.setProperty("--sadim-frame-picture", url ? `url("${url}")` : "none");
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

  initHostAtRest(win) {
    const doc = win.document;
    const { gBrowser } = win;
    const urlbar = doc.getElementById("urlbar");
    const container = urlbar?.querySelector(".urlbar-input-container");
    if (!container || !gBrowser) {
      return;
    }
    const label = doc.createElementNS(HTML, "span");
    label.id = "sadim-urlbar-host";
    label.setAttribute("aria-hidden", "true");
    // A host is Latin, left to right in both languages
    label.dir = "ltr";
    container.append(label);
    const paint = () => {
      const uri = gBrowser.currentURI;
      let display = "";
      try {
        display = uri.displayHost;
      } catch {}
      const web = uri.schemeIs("http") || uri.schemeIs("https");
      const text = web ? focusHost({ spec: uri.spec, scheme: uri.scheme, host: display }) : "";
      label.textContent = text;
      urlbar.toggleAttribute("sadim-host", !!text);
    };
    const listener = {
      onLocationChange(webProgress) {
        if (webProgress?.isTopLevel) {
          paint();
        }
      },
    };
    gBrowser.addProgressListener(listener);
    gBrowser.tabContainer.addEventListener("TabSelect", paint);
    win.addEventListener(
      "unload",
      () => {
        gBrowser.removeProgressListener(listener);
        gBrowser.tabContainer.removeEventListener("TabSelect", paint);
      },
      { once: true }
    );
    paint();
  },

  /** Turns vertical tabs on or off in every window, as Firefox's own switch does. */
  setVertical(on) {
    Services.prefs.setBoolPref(PREFS.verticalTabs, on);
  },

  /**
   * Once per profile and tidy version, Back, Forward and Reload are left
   * standing alone: any other button before the address bar moves after it and,
   * while vertical tabs are on, the sidebar button goes first (tidyNavbar). A
   * layout the user makes afterwards is theirs until the next tidy version,
   * which is how a change of order reaches a profile that already had an older
   * one.
   */
  tidyToolbar(win) {
    if (Services.prefs.getIntPref(TOOLBAR_TIDY_VERSION, 0) >= TIDY_VERSION) {
      return;
    }
    const { CustomizableUI } = win;
    const area = CustomizableUI.AREA_NAVBAR;
    const vertical = Services.prefs.getBoolPref(PREFS.verticalTabs, false);
    // The button has to exist before the row is ordered: a widget the area has never seen cannot be moved into it.
    // Each step stands on its own. One widget this build cannot build must not stop the row from being ordered, and
    // the version is written at the end and only there: written first, as it was until 2027-01-02, a throw between it
    // and the moves stamped the profile as tidied while the row kept the old order for good. That is how his window
    // came to show the sidebar button at the row's end beside Wasl, the order tidy 2 left (owner, 2026-12-30: "on the
    // vertical tabs mode the side bar button is behind wasl and not on the other side left").
    for (const step of [() => SadimWaslPanel.initButton(), () => this.placeSidebarButton(win, vertical)]) {
      try {
        step();
      } catch (e) {
        console.error("Sadim: a step of the toolbar's tidy did not run", e);
      }
    }
    const placements = CustomizableUI.getWidgetIdsInArea(area);
    const tidy = tidyNavbar(placements, { vertical });
    if (tidy !== placements) {
      CustomizableUI.beginBatchUpdate();
      try {
        tidy.forEach((id, index) => CustomizableUI.moveWidgetWithinArea(id, index));
      } finally {
        CustomizableUI.endBatchUpdate();
      }
    }
    // The row is ordered, so this profile is done with this version, and only now.
    Services.prefs.setIntPref(TOOLBAR_TIDY_VERSION, TIDY_VERSION);
  },

  /**
   * The sidebar button's place follows the layout, every time the layout
   * changes and not only at the next tidy version: it is in the toolbar while
   * the tabs are a column in the sidebar, and out of it while they are the
   * toolbar's own row, where there is no vertical strip for it to open. See
   * tidyNavbar for the widget that has no implementation in this build; taking
   * the button out is what the owner asked for ("why does this button exist",
   * 2026-12-30), and it is the half of the answer that needs no widget behind it.
   *
   * @param {Window} win
   * @param {boolean} [vertical] The layout, when the caller has just read it.
   */
  placeSidebarButton(win, vertical = Services.prefs.getBoolPref(PREFS.verticalTabs, false)) {
    const { CustomizableUI } = win;
    const area = CustomizableUI.AREA_NAVBAR;
    // A widget this build has not registered cannot be moved into an area: addWidgetToArea throws, and a throw here
    // used to take the row's ordering with it. It is a no-op when there is nothing to place.
    if (!CustomizableUI.getWidget("sidebar-button")) {
      return;
    }
    const there = CustomizableUI.getWidgetIdsInArea(area).includes("sidebar-button");
    if (vertical === there) {
      return;
    }
    if (vertical) {
      // At the row's start, ahead of Back, where browser.uiCustomization.state
      // lists it (owner, 2026-12-21).
      CustomizableUI.addWidgetToArea("sidebar-button", area, 0);
    } else {
      CustomizableUI.removeWidgetFromArea("sidebar-button");
    }
  },

  /**
   * The layout pref, watched for the sidebar button's place (placeSidebarButton).
   * Registered with the window's other observers and removed with them.
   */
  watchLayout(win) {
    const onLayout = () => this.placeSidebarButton(win);
    Services.prefs.addObserver(PREFS.verticalTabs, onLayout);
    win.addEventListener(
      "unload",
      () => Services.prefs.removeObserver(PREFS.verticalTabs, onLayout),
      { once: true }
    );
  },

  trackSizes(win) {
    const doc = win.document;
    const root = doc.documentElement;
    const sidebar = doc.getElementById("sidebar-container");
    if (!sidebar) {
      return;
    }
    const observer = new win.ResizeObserver(() => {
      // The sidebar's own width, as Firefox sizes it (the user can drag it).
      const width = sidebar.style.width || `${sidebar.getBoundingClientRect().width}px`;
      if (parseFloat(width) > 0) {
        root.style.setProperty("--sadim-sidebar-width", width);
      }
    });
    observer.observe(sidebar);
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
