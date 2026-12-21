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
});

const PANEL_ID = "sadim-wasl-panel";
const SPLITTER_ID = "sadim-wasl-splitter";
const BROWSER_ID = "sadim-wasl-browser";
/** The stand-in: shown only when the add-on is not in the build, never in place of its page. */
const STAND_IN = "chrome://browser/content/sadimfeatures/wasl-panel.html";
/** The add-on's own panel page (extensions/wasl/extension/panel/panel.html). */
const ADDON = "wasl@sadim";
const STYLE = "chrome://browser/content/sadimfeatures/wasl-panel.css";
const PREF = "sadim.wasl.panel";
const WIDTH_PREF = "sadim.wasl.panel.width";
/** Narrow enough for the composer and a message at the reading size; the wide limit is SadimPanels' 75vw. */
const MIN_WIDTH = 320;
const DEFAULT_WIDTH = 380;

export const SadimWaslPanel = {
  /** Builds the box in a window, closed. Nothing is loaded until the first open. */
  initWindow(win) {
    const doc = win.document;
    if (doc.getElementById(PANEL_ID) || !Services.prefs.getBoolPref(PREF, true)) {
      return;
    }
    const page = doc.getElementById("tabbrowser-tabbox");
    if (!page?.parentNode) {
      return;
    }
    win.windowUtils.loadSheetUsingURIString(STYLE, Ci.nsIDOMWindowUtils.AUTHOR_SHEET);
    page.before(
      MozXULElement.parseXULToFragment(`
        <splitter id="${SPLITTER_ID}" hidden="true"/>
        <vbox id="${PANEL_ID}" hidden="true">
          <hbox id="sadim-wasl-header" align="center">
            <image id="sadim-wasl-mark" role="presentation" src="chrome://browser/skin/sadim/wasl.svg"/>
            <label id="sadim-wasl-title" data-l10n-id="sadim-wasl-panel-title" flex="1" crop="end"/>
            <toolbarbutton id="sadim-wasl-close" class="close-icon" data-l10n-id="sadim-wasl-panel-close"/>
          </hbox>
          <browser id="${BROWSER_ID}" type="content" flex="1" nodefaultsrc="true"/>
        </vbox>`)
    );
    doc.getElementById("sadim-wasl-close").addEventListener("command", () => this.close(win));
    const splitter = doc.getElementById(SPLITTER_ID);
    for (const type of ["command", "mouseup", "keyup"]) {
      splitter.addEventListener(type, () => this.remember(win));
    }
    // The bridge (the add-on's button, in the next step) and the console use these.
    win.gSadimWaslPanel = {
      open: () => this.open(win),
      close: () => this.close(win),
      toggle: () => this.toggle(win),
    };
  },

  /** The add-on's page in the docked box, or the stand-in when the add-on is not installed. */
  pageURL() {
    try {
      const policy = WebExtensionPolicy.getByID(ADDON);
      if (policy?.mozExtensionHostname) {
        return `moz-extension://${policy.mozExtensionHostname}/panel/panel.html`;
      }
    } catch (e) {
      console.error("Sadim Wasl panel: the add-on's page", e);
    }
    return STAND_IN;
  },

  enabled() {
    return Services.prefs.getBoolPref(PREF, true);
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
      return true;
    }
    // The add-on is not allowed in a private window: the box stays closed rather than showing its error page.
    if (lazy.PrivateBrowsingUtils.isWindowPrivate(win)) {
      return false;
    }
    const browser = doc.getElementById(BROWSER_ID);
    if (browser && !browser.getAttribute("src")) {
      browser.setAttribute("src", this.pageURL());
    }
    // Measured before the change, as patches/0195 does for Firefox's own panels: the move is from where the parts are
    // drawn now to where they land once the box is in the flow.
    lazy.SadimPanels.animate(win);
    const width = Math.max(MIN_WIDTH, Services.prefs.getIntPref(WIDTH_PREF, DEFAULT_WIDTH));
    panel.style.width = `${width}px`;
    panel.hidden = false;
    splitter.hidden = false;
    this.focus(win);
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
    return true;
  },

  /** The panel takes the keyboard when it opens, and gives it back to the page when it closes. */
  focus(win) {
    win.document.getElementById(BROWSER_ID)?.focus();
  },

  /** A width the person dragged or keyed stays for the next window. */
  remember(win) {
    const width = Math.round(win.document.getElementById(PANEL_ID)?.getBoundingClientRect().width ?? 0);
    if (width >= MIN_WIDTH) {
      Services.prefs.setIntPref(WIDTH_PREF, width);
    }
  },
};
