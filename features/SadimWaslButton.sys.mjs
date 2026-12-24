/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Wasl's button in the toolbar opens the add-on's sidebar panel.
//
// The button is declared in browser.xhtml by patches/0197-sadim-wasl-button.patch,
// and it was wired there with an inline oncommand attribute. browser.xhtml runs
// under a Content-Security-Policy of "script-src resource: chrome:", which
// blocks inline event handlers, so the attribute never became a handler and the
// button did nothing: a built browser reported oncommand=null on the button and
// SidebarController.show() only worked when it was called directly (browser
// checks, 2026-12-24). This module is the listener instead, which is how every
// other button in Sadim's chrome is wired.

/** The add-on's sidebar view, as patches/0041 and 0155 register it. */
export const WASL_SIDEBAR = "wasl_sadim-sidebar-action";
/** The button's id in navigator-toolbox.inc.xhtml. */
export const WASL_BUTTON_ID = "wasl-button";

export const SadimWaslButton = {
  init(win) {
    const button = win.document.getElementById(WASL_BUTTON_ID);
    if (!button || button.dataset.sadimWaslWired == "true") {
      return;
    }
    button.dataset.sadimWaslWired = "true";
    // "command" is what a toolbar button sends on a click, a key and a screen
    // reader all alike; "click" covers a synthetic one, which the checks use.
    button.addEventListener("command", () => this.open(win));
    button.addEventListener("click", () => this.open(win));
  },

  open(win) {
    const controller = win.SidebarController;
    if (!controller?.sidebars?.has(WASL_SIDEBAR)) {
      return false;
    }
    controller.show(WASL_SIDEBAR);
    return true;
  },
};
