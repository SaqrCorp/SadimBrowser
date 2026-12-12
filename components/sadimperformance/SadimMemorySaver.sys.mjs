/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Sadim's memory saver: tabs the user has not selected for a set time are
 * unloaded, as Firefox's "Unload tab" does by hand. An unloaded tab keeps its
 * place, title and icon; selecting it loads the page again and session restore
 * puts back its scroll position and form text.
 *
 * Firefox only unloads a tab when the system runs short of memory
 * (TabUnloader.sys.mjs). This module reuses that module's ordering and its
 * rules (never the selected tab, media, picture in picture, camera,
 * microphone, screen sharing or a private window), adds Sadim's own
 * (SadimPerformanceRules.sys.mjs) and asks the page before unloading it, so a
 * page with unsaved input or an open dialog keeps running.
 *
 * Prefs: sadim.memorysaver.enabled, sadim.memorysaver.timeoutMinutes
 * (settings/prefs.js). Sites the user keeps active are permissions of type
 * "sadim-unload" with DENY, managed in Settings with Firefox's exceptions
 * dialog.
 */

import {
  KEEP_ACTIVE_PERMISSION,
  MEMORY_SAVER_CHECK_MS,
  mayUnloadTab,
} from "moz-src:///browser/components/sadimperformance/SadimPerformanceRules.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  TabUnloader: "moz-src:///browser/components/tabbrowser/TabUnloader.sys.mjs",
  setInterval: "resource://gre/modules/Timer.sys.mjs",
  clearInterval: "resource://gre/modules/Timer.sys.mjs",
});

const ENABLED_PREF = "sadim.memorysaver.enabled";
const TIMEOUT_PREF = "sadim.memorysaver.timeoutMinutes";

/** Tabs whose page refused to unload, mapped to the lastAccessed it had then. */
const refused = new WeakMap();

function permission(browser, type) {
  const principal = browser?.contentPrincipal;
  if (!principal?.isContentPrincipal) {
    return Services.perms.UNKNOWN_ACTION;
  }
  return Services.perms.testPermissionFromPrincipal(principal, type);
}

function snapshot(tab) {
  const browser = tab.linkedBrowser;
  return {
    loaded: !!tab.linkedPanel && !tab.hasAttribute("pending"),
    remote: !!browser?.isRemoteBrowser,
    selected: tab.selected,
    pinned: tab.pinned,
    busy: tab.hasAttribute("busy"),
    soundPlaying: tab.soundPlaying,
    splitViewVisible: !!tab.splitview?.hasActiveTab,
    keepActive: permission(browser, KEEP_ACTIVE_PERMISSION) == Services.perms.DENY_ACTION,
    notificationsAllowed: permission(browser, "desktop-notification") == Services.perms.ALLOW_ACTION,
    refusedSinceAccess: refused.has(tab) && refused.get(tab) == tab.lastAccessed,
    lastAccessed: tab.lastAccessed,
  };
}

export const SadimMemorySaver = {
  _timer: null,

  get enabled() {
    return Services.prefs.getBoolPref(ENABLED_PREF, false);
  },

  get timeoutMinutes() {
    return Services.prefs.getIntPref(TIMEOUT_PREF, 120);
  },

  init() {
    Services.prefs.addObserver(ENABLED_PREF, this);
    this._update();
  },

  uninit() {
    Services.prefs.removeObserver(ENABLED_PREF, this);
    this._stop();
  },

  observe() {
    this._update();
  },

  _update() {
    if (this.enabled) {
      this._timer ??= lazy.setInterval(
        () => this.check().catch(console.error),
        MEMORY_SAVER_CHECK_MS
      );
    } else {
      this._stop();
    }
  },

  _stop() {
    if (this._timer) {
      lazy.clearInterval(this._timer);
      this._timer = null;
    }
  },

  _candidate(tab, now) {
    return mayUnloadTab(snapshot(tab), now, this.timeoutMinutes);
  },

  /**
   * Unload every tab that has been unused for longer than the timeout.
   * Returns the number of tabs unloaded.
   */
  async check(now = Date.now()) {
    if (!this.enabled || this._checking) {
      return 0;
    }
    // A cheap pass first: most minutes there is nothing to do, and then
    // Firefox's ordering, which reads every process's memory, is skipped.
    const any = lazy.BrowserWindowTracker.orderedWindows.some(win =>
      win.gBrowser.tabs.some(tab => this._candidate(tab, now))
    );
    if (!any) {
      return 0;
    }
    this._checking = true;
    let count = 0;
    try {
      const sorted = await lazy.TabUnloader.getSortedTabs(this.timeoutMinutes * 60 * 1000);
      for (const info of sorted) {
        const { tab, gBrowser } = info;
        if (!lazy.TabUnloader.isDiscardable(info) || !this._candidate(tab, Date.now())) {
          continue;
        }
        await gBrowser.prepareDiscardBrowser(tab);
        // The user may have selected the tab while its state was saved.
        if (!this._candidate(tab, Date.now())) {
          continue;
        }
        // Not forced: a page with a beforeunload handler or an open dialog
        // says no, and keeps running.
        if (gBrowser.discardBrowser(tab, false)) {
          // Firefox marks only tabs unloaded by hand; marking these too gives
          // them the same faded icon (browser.tabs.fadeOutExplicitlyUnloadedTabs).
          tab.toggleAttribute("discarded", true);
          tab.updateLastUnloadedByTabUnloader();
          count++;
        } else {
          refused.set(tab, tab.lastAccessed);
        }
      }
    } finally {
      this._checking = false;
    }
    return count;
  },

  QueryInterface: ChromeUtils.generateQI(["nsIObserver", "nsISupportsWeakReference"]),
};
