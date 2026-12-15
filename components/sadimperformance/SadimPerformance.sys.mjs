/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Starts Sadim's memory saver, energy saver and data saver and dresses each browser
 * window for them. Called through the category manager
 * (sadimperformance.manifest), the way Firefox starts its own components
 * (browser/components/BrowserComponents.manifest), so no Firefox file calls
 * Sadim's code.
 */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  SadimDataSaver: "moz-src:///browser/components/sadimperformance/SadimDataSaver.sys.mjs",
  SadimEnergySaver: "moz-src:///browser/components/sadimperformance/SadimEnergySaver.sys.mjs",
  SadimMemorySaver: "moz-src:///browser/components/sadimperformance/SadimMemorySaver.sys.mjs",
});

const STYLESHEET = "chrome://browser/content/sadimperformance/performance.css";
const STRINGS = "browser/sadim/performance.ftl";

export const SadimPerformance = {
  _started: false,

  /** browser-idle-startup: after the first window has settled. */
  startupIdle() {
    if (this._started) {
      return;
    }
    this._started = true;
    lazy.SadimMemorySaver.init();
    lazy.SadimEnergySaver.init();
    for (const win of lazy.BrowserWindowTracker.orderedWindows) {
      lazy.SadimEnergySaver.applyToWindow(win);
    }
  },

  /** browser-window-delayed-startup: every browser window. */
  windowDelayedStartup(win) {
    // The data saver starts with the first window, before startup goes idle,
    // so the pages a session restores already load under it.
    lazy.SadimDataSaver.init();
    win.windowUtils.loadSheetUsingURIString(STYLESHEET, win.windowUtils.AUTHOR_SHEET);
    win.document.l10n.addResourceIds([STRINGS]);
    win.gBrowser.tabContainer.addEventListener("TabBrowserDiscarded", this);
    win.gBrowser.tabContainer.addEventListener("SSTabRestoring", this);
    if (this._started) {
      lazy.SadimEnergySaver.applyToWindow(win);
    }
  },

  /** browser-window-unload */
  windowUnload(win) {
    win.gBrowser?.tabContainer.removeEventListener("TabBrowserDiscarded", this);
    win.gBrowser?.tabContainer.removeEventListener("SSTabRestoring", this);
  },

  /** browser-quit-application-granted: put back every default the energy and data savers changed. */
  quit() {
    lazy.SadimDataSaver.uninit();
    if (this._started) {
      lazy.SadimMemorySaver.uninit();
      lazy.SadimEnergySaver.uninit();
    }
  },

  /**
   * An unloaded tab says so to screen readers as well as by its faded look
   * (performance.css), whether the memory saver or the user unloaded it.
   */
  async handleEvent(event) {
    const tab = event.target;
    if (event.type == "SSTabRestoring") {
      tab.removeAttribute("aria-description");
      return;
    }
    const text = await tab.ownerDocument.l10n.formatValue("sadim-tab-unloaded");
    if (tab.hasAttribute("pending")) {
      tab.setAttribute("aria-description", text);
    }
  },
};
