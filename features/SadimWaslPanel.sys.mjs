/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Wasl's docked panel (owner, 2026-12-21, his item 5): a box of our own in #browser, between the tabs sidebar and the
 * page card, opened by Wasl's button beside Sadim's menu button.
 *
 * Not Firefox's sidebar panel. On main Wasl was a `sidebar_action`, which docks it in #sidebar-box but also puts it in
 * the launcher's row of tools and gives it Firefox's header; with vertical tabs that row is a second bar beside the
 * tabs strip, which the owner called a catastrophe (2026-12-20). At 00:34 on 2026-12-21 he asked for Firefox's sidebar
 * to go and Wasl's button to sit beside the menu, and commit 6b2e715 read that as "the panel becomes a popup", which
 * he did not ask for: his words the same morning are that something like this opens in a sidebar, the way Brave's Leo
 * docks. So: the popup goes, and the panel is this box - ours to style, size, animate and close, with no launcher row
 * and no Firefox header.
 *
 * The parts are the ones SadimPanels already moves (tabs/SadimPanels.sys.mjs): the box and its splitter are in its
 * PARTS and its splitter list, so a click on the button, the keyboard and the spring motion behave as the tabs
 * sidebar's do, and the width is remembered the same way.
 *
 * The pref `sadim.wasl.panel` is on by default (owner, 2026-12-21): it exists so the panel can be turned off with a
 * config change if a build shows something wrong, not so it ships invisible.
 *
 * Private windows refuse it: the add-on is not allowed in them, so the box must never be the place its page fails.
 */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SadimPanels: "moz-src:///browser/components/sadimtabs/SadimPanels.sys.mjs",
  CustomizableUI: "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs",
});

const PANEL_ID = "sadim-wasl-panel";
/** Wasl's toolbar button, ours since 2026-12-30 (initButton). */
export const BUTTON_ID = "sadim-wasl-button";
/** The strings the button takes its name from: the tabs strings, where the toolbar's other buttons are named. */
const FTL = "browser/sadim/tabs.ftl";
const SPLITTER_ID = "sadim-wasl-splitter";
const BROWSER_ID = "sadim-wasl-browser";
/** The stand-in: shown only when the add-on is not in the build, never in place of its page. */
const STAND_IN = "chrome://browser/content/sadimfeatures/wasl-panel.html";
/** The add-on's own panel page (extensions/wasl/extension/panel/panel.html). */
const ADDON = "wasl@sadim";
const STYLE = "chrome://browser/content/sadimfeatures/wasl-panel.css";
const PREF = "sadim.wasl.panel";
const WIDTH_PREF = "sadim.wasl.panel.width";
/**
 * Our own number, from our own design file: "Every side panel, Wasl's and Firefox's own, is a card 10 px from the page,
 * with 14 px corners and no shadow, 360 px ..." (docs/DESIGN.md, Rooms, line 247). It also sits on Chromium's floor -
 * kSidePanelDefaultContentWidth is 360, the minimum below which the platform's own side panel is not meant to be used -
 * which is a constraint we inherit and not the reason for the value. Brave raises the same constant for their own
 * product, and that number is their proportion, not ours to take (owner, 2026-12-21: mechanisms, not appearances).
 */
const MIN_WIDTH = 360;
const DEFAULT_WIDTH = 360;
/**
 * Two modes, as Floorp's panel sidebar has (browser-features/chrome/common/panel-sidebar, components/floating and
 * overlay-hover; https://docs.floorp.app/docs/features/panel-sidebar/): docked beside the page while the window has
 * room for both, and floating over the page card when it does not. A floating panel is not the docked one at a
 * smaller width - it has its own width, its own limits and no splitter, because a splitter that resizes a column the
 * page is not sharing is a control that lies (Floorp needed a fix of its own for floating resize geometry,
 * https://github.com/Floorp-Projects/Floorp/pull/3237). Under this width a 320 px panel and a readable page cannot
 * both have their room.
 */
/** OUR JUDGEMENT, not a source: no browser publishes the window width at which its panel stops docking. Floorp ships a
 * floating mode (browser-features/chrome/common/panel-sidebar/components/floating.ts) but its trigger is not something I
 * could read from here. The number is the panel's 360 px plus the 480 px a page card needs to stay readable. */
const NARROW_AT = 840;
/** OUR JUDGEMENT: a floating panel never covers the page card whole. A floating one may take more than the docked card
 * and never covers the page card whole. */
const FLOAT_MAX = 480;
const FLOAT_WIDTH_PREF = "sadim.wasl.panel.floatWidth";

/** The other half of NARROW_AT: what a page card needs beside the panel to stay readable. The panel floats when the
 * room left beside the page is under this, and the docked width never grows past the room minus it. */
const PAGE_MIN = NARROW_AT - MIN_WIDTH;

/** Set once the button is registered; CustomizableUI builds it in every window from then on. */
let buttonMade = false;

export const SadimWaslPanel = {
  /** Builds the box in a window, closed. Nothing is loaded until the first open. */
  initWindow(win) {
    const doc = win.document;
    this.initButton();
    if (doc.getElementById(PANEL_ID) || !Services.prefs.getBoolPref(PREF, true)) {
      return;
    }
    const page = doc.getElementById("tabbrowser-tabbox");
    if (!page?.parentNode) {
      return;
    }
    win.windowUtils.loadSheetUsingURIString(STYLE, Ci.nsIDOMWindowUtils.AUTHOR_SHEET);
    // Through the window, not the bare name: MozXULElement is a window global, and a module has no window globals, so
    // `MozXULElement` here threw ReferenceError and took the rest of SadimFeatures.init with it - the shield button,
    // F2, read later, Retype and the context menus all sat after this call in that function (2026-12-21, the audit of
    // 89c2fe3). CustomizeMode.sys.mjs reaches it the same way (this.#window.MozXULElement.parseXULToFragment), as
    // does SadimUrlbar.sys.mjs in this tree (win.MozXULElement.insertFTLIfNeeded).
    // The box and its splitter, before the page in the row. Which physical edge they take is decided in
    // wasl-panel.css and nowhere else (owner, 2026-12-22: the right, in Arabic too, where the inline end is the left).
    page.before(
      win.MozXULElement.parseXULToFragment(`
        <splitter id="${SPLITTER_ID}" hidden="true"/>
        <vbox id="${PANEL_ID}" hidden="true">
          <hbox id="sadim-wasl-header" align="center">
            <image id="sadim-wasl-mark" role="presentation" src="chrome://browser/skin/sadim/wasl.svg"/>
            <label id="sadim-wasl-title" data-l10n-id="sadim-wasl-panel-title" flex="1" crop="end"/>
            <toolbarbutton id="sadim-wasl-close" class="close-icon" data-l10n-id="sadim-wasl-panel-close"/>
          </hbox>
          <!-- remote="true": the add-on's page is web content, and a content browser that is not remote never loads
               it - the box then sits on about:blank with no error to see (build 153.9.0.1a0, 2026-12-22).
               message and the message manager group are what put the add-on's browser object in the page: without
               them the page runs with no API at all (same build, same day). -->
          <browser id="${BROWSER_ID}" type="content" remote="true" message="true" messagemanagergroup="browsers" flex="1" nodefaultsrc="true"/>
        </vbox>`)
    );
    // The physical edge, set here as inline styles because they beat the sheets the window already loads: the right in
    // both directions (owner, 2026-12-22). The row lays out along the inline direction, so the same edge needs opposite
    // orders - page, splitter, box in a left-to-right window; box, splitter, page in a right-to-left one.
    const rightToLeft = win.getComputedStyle(doc.documentElement).direction === "rtl";
    doc.getElementById("tabbrowser-tabbox").style.order = "0";
    doc.getElementById(SPLITTER_ID).style.order = rightToLeft ? "-1" : "1";
    doc.getElementById(PANEL_ID).style.order = rightToLeft ? "-2" : "2";
    doc.getElementById("sadim-wasl-close").addEventListener("command", () => this.close(win));
    const splitter = doc.getElementById(SPLITTER_ID);
    for (const type of ["command", "mouseup", "keyup"]) {
      splitter.addEventListener(type, () => this.remember(win));
    }
    // Crossing the threshold changes the mode, and Escape closes a floating panel: it has no splitter to grab and it
    // covers the page, so the keyboard is the way out that does not need a pointer.
    win.addEventListener("resize", () => this.layout(win));
    // A sidebar that opens, closes or is dragged changes the room the panel has without resizing the window, so the
    // panel measures again on the sidebar's own state and not only on the window's (owner, 2026-12-30: a panel opened
    // beside the sidebar was cut at the edge, and the fix held only until the sidebar was toggled). One observer for
    // both boxes, because the launcher strip and the sidebar each take width in the row the panel shares.
    const sidebarObserver = new win.MutationObserver(() => this.layout(win));
    for (const id of ["sidebar-box", "sidebar-container"]) {
      const box = doc.getElementById(id);
      if (box) {
        sidebarObserver.observe(box, {
          attributes: true,
          attributeFilter: ["hidden", "style", "width", "sidebar-launcher-expanded"],
        });
      }
    }
    win.addEventListener("unload", () => sidebarObserver.disconnect(), { once: true });
    win.addEventListener("keydown", event => {
      // Escape closes the panel, docked or floating (owner, 2026-12-22: it left the docked one open, so a keyboard had
      // no way out). Same routine as the close icon and the toolbar button - there is one way to close, not two.
      if (event.key == "Escape" && this.isOpen(win)) {
        event.preventDefault();
        this.close(win);
      }
    });
    // The bridge (the add-on's button, in the next step) and the console use these.
    win.gSadimWaslPanel = {
      open: () => this.open(win),
      close: () => this.close(win),
      toggle: () => this.toggle(win),
    };
  },

  /** The add-on's page in the docked box, or the stand-in when the add-on is not installed. */
  pageURL(win) {
    try {
      const policy = WebExtensionPolicy.getByID(ADDON);
      if (policy?.mozExtensionHostname) {
        // The page is told which window it belongs to: it is a content browser's page, so it has the content-script
        // API and no browser.windows to ask (build 153.9.0.1a0, 2026-12-22).
        const id = win?.docShell?.outerWindowID;
        const query = Number.isSafeInteger(id) && id > 0 ? `?windowId=${id}` : "";
        return `moz-extension://${policy.mozExtensionHostname}/panel/panel.html${query}`;
      }
    } catch (e) {
      console.error("Sadim Wasl panel: the add-on's page", e);
    }
    return STAND_IN;
  },

  enabled() {
    return Services.prefs.getBoolPref(PREF, true);
  },

  /**
   * Wasl's button, our own (owner, 2026-12-30). Until now the door was the add-on's browser_action, and CustomizableUI
   * places an add-on's action in its extension area: it carried the add-on's own padding and hover, in vertical tabs it
   * landed after the strip's buttons instead of at the row's edge, and its click was the add-on's to route. This is a
   * toolbarbutton like the toolbar's others, placed by the toolbar's own ordering rule beside Sadim's menu
   * (tidyNavbar) and drawn by tabs.css, and it calls toggle() exactly as the keyboard does - so the panel still has one
   * owner and the button is one more door to the same room, not a second panel.
   */
  initButton() {
    if (buttonMade || !this.enabled()) {
      return;
    }
    buttonMade = true;
    lazy.CustomizableUI.createWidget({
      id: BUTTON_ID,
      type: "button",
      defaultArea: lazy.CustomizableUI.AREA_NAVBAR,
      l10nId: "sadim-wasl-button",
      removable: true,
      // A window opened later builds its toolbar before SadimTabs links these strings there.
      onBeforeCreated: doc => doc.defaultView.MozXULElement.insertFTLIfNeeded(FTL),
      onCreated: node => this.updateButton(node.ownerDocument.defaultView),
      onCommand: event => this.toggle(event.target.ownerDocument.defaultView),
    });
  },

  /**
   * The button says whether the panel is open: pressed while it is, at rest while it is not (a toolbarbutton's
   * [checked] is the toolbar's own pressed state, so the button looks like the window's other toggles). The owner could
   * not tell from the button whether the panel was open and could not always close it from there (2026-12-30), so the
   * state is drawn rather than left to the panel behind it.
   */
  updateButton(win) {
    const button = win?.document.getElementById(BUTTON_ID);
    if (!button) {
      return;
    }
    const open = this.isOpen(win);
    button.toggleAttribute("checked", open);
    button.setAttribute("aria-pressed", open ? "true" : "false");
  },

  isOpen(win) {
    const panel = win.document.getElementById(PANEL_ID);
    return !!panel && !panel.hidden;
  },

  toggle(win) {
    return this.isOpen(win) ? this.close(win) : this.open(win);
  },

  open(win) {
    const doc = win.document;
    const panel = doc.getElementById(PANEL_ID);
    const splitter = doc.getElementById(SPLITTER_ID);
    if (!panel || !splitter || !this.enabled()) {
      return false;
    }
    if (!panel.hidden) {
      this.focus(win);
      this.updateButton(win);
      return true;
    }
    // The add-on is not allowed in a private window: the box stays closed rather than showing its error page.
    if (lazy.PrivateBrowsingUtils.isWindowPrivate(win)) {
      return false;
    }
    // Measured before the change, as patches/0195 does for Firefox's own panels: the move is from where the parts are
    // drawn now to where they land once the box is in the flow.
    lazy.SadimPanels.animate(win);
    panel.style.width = `${this.widthFor(win, this.roomFor(win) < NARROW_AT)}px`;
    panel.hidden = false;
    splitter.hidden = false;
    this.layout(win);
    // The page last: the box is in the flow by now, so the browser element has a frame to load into.
    this.load(win);
    this.focus(win);
    this.updateButton(win);
    return true;
  },

  /**
   * The add-on's page in the box, set once the box is shown (open). The browser element is remote (see the element
   * itself): a content browser that is not remote never loads the add-on's moz-extension page, and the box stays an
   * empty about:blank without an error anywhere - measured on build 153.9.0.1a0, 2026-12-22. A window that opened
   * before the add-on was installed has a browser still at about:blank, so the page is set again on the next open.
   */
  load(win) {
    const browser = win.document.getElementById(BROWSER_ID);
    if (!browser) {
      return false;
    }
    const url = this.pageURL(win);
    if (!browser.getAttribute("src") || browser.currentURI?.spec !== url) {
      browser.setAttribute("src", url);
    }
    return true;
  },

  close(win) {
    const doc = win.document;
    const panel = doc.getElementById(PANEL_ID);
    const splitter = doc.getElementById(SPLITTER_ID);
    if (!panel || panel.hidden) {
      return false;
    }
    lazy.SadimPanels.animate(win);
    this.remember(win);
    panel.hidden = true;
    splitter.hidden = true;
    win.gBrowser?.selectedBrowser?.focus();
    this.updateButton(win);
    return true;
  },

  isFloating(win) {
    return !!win.document.getElementById(PANEL_ID)?.hasAttribute("sadim-wasl-floating");
  },

  /**
   * Docked or floating, and the width that belongs to that mode. Called when the panel opens and when the window
   * changes size; it does nothing while the panel is closed, and nothing when the mode is already right.
   */
  layout(win) {
    const doc = win.document;
    const panel = doc.getElementById(PANEL_ID);
    const splitter = doc.getElementById(SPLITTER_ID);
    if (!panel || panel.hidden) {
      return;
    }
    // The room the panel shares with the page, not the window's own width: with the tabs strip and the sidebar
    // open the two are far apart, and a panel that fits the window can still be cut at its edge (owner, 2026-12-30).
    const floating = this.roomFor(win) < NARROW_AT;
    panel.style.width = `${this.widthFor(win, floating)}px`;
    if (floating == panel.hasAttribute("sadim-wasl-floating")) {
      return;
    }
    panel.toggleAttribute("sadim-wasl-floating", floating);
    // The box positions against #browser while it floats over the page card, and takes no room in its row.
    doc.getElementById("browser")?.toggleAttribute("sadim-wasl-floating", floating);
    // The splitter drags the docked column only: a floating panel has its own width and no column to share.
    splitter.hidden = floating;
  },

  /**
   * The width the panel takes in the mode it is in, capped by the room it has: docked, it may take what the page card
   * does not need and never less than its floor; floating, its own width up to FLOAT_MAX.
   */
  widthFor(win, floating) {
    const pref = floating
      ? Services.prefs.getIntPref(FLOAT_WIDTH_PREF, DEFAULT_WIDTH)
      : Services.prefs.getIntPref(WIDTH_PREF, DEFAULT_WIDTH);
    if (floating) {
      return Math.min(FLOAT_MAX, pref);
    }
    return Math.min(Math.max(MIN_WIDTH, this.roomFor(win) - PAGE_MIN), Math.max(MIN_WIDTH, pref));
  },

  /**
   * The room the panel and the page share: the window less the tabs strip and the sidebar beside it, measured on the
   * row they are all in rather than guessed from the window. A child that is hidden or drawn at no width takes
   * nothing, and the page is the one child that takes what is left rather than a width of its own.
   */
  roomFor(win) {
    const doc = win.document;
    const row = doc.getElementById("browser");
    if (!row) {
      return win.innerWidth;
    }
    let room = row.clientWidth;
    for (const child of row.children) {
      if (child.id === PANEL_ID || child.id === SPLITTER_ID || child.id === "tabbrowser-tabbox") {
        continue;
      }
      if (child.hidden || !child.getBoundingClientRect) {
        continue;
      }
      room -= child.getBoundingClientRect().width;
    }
    return Math.max(0, room);
  },

  /** The panel takes the keyboard when it opens, and gives it back to the page when it closes. */
  focus(win) {
    win.document.getElementById(BROWSER_ID)?.focus();
  },

  /** A width the person dragged or keyed stays for the next window. */
  remember(win) {
    const width = Math.round(win.document.getElementById(PANEL_ID)?.getBoundingClientRect().width ?? 0);
    if (width >= MIN_WIDTH) {
      Services.prefs.setIntPref(this.isFloating(win) ? FLOAT_WIDTH_PREF : WIDTH_PREF, width);
    }
  },
};
