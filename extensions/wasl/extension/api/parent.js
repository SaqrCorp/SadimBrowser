// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/* global ExtensionAPI, ExtensionCommon */

'use strict';

/**
 * The Wasl page actions for the browser frame. Every browser window gets `window.SadimWasl.run(action, window)`,
 * the hook Sadim's address bar actions call (features/SadimQuickActions.sys.mjs). A run opens the Wasl panel in
 * that window and tells the add-on's background, which reads the page or the selection because the user asked for
 * it there.
 *
 * Only chrome code sees the hook: it lives on the browser window object, which no web page, add-on page or
 * content script can reach, and it answers nothing back.
 */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ExtensionParent: 'resource://gre/modules/ExtensionParent.sys.mjs',
  PrivateBrowsingUtils: 'resource://gre/modules/PrivateBrowsingUtils.sys.mjs',
});
ChromeUtils.defineLazyGetter(lazy, 'windowTracker', () => lazy.ExtensionParent.apiManager.global.windowTracker);

const ACTIONS = new Set(['summarise', 'translate', 'explain-selection', 'ask-page']);
/** Sadim's address bar actions (features/SadimQuickActions.sys.mjs), when the build has them. */
const QUICK_ACTIONS = 'moz-src:///browser/components/sadimfeatures/SadimQuickActions.sys.mjs';

/** The background's onAction listeners: one per running add-on. */
const listeners = new Set();
let sidebarId = null;

function install(win) {
  // The add-on does not run in private windows (manifest.json, "incognito": "not_allowed"), so the Tor window
  // and private windows get no hook and the address bar offers no Wasl action there; it would open an empty
  // sidebar (docs/AUDIT-STABILITY-2026-12.md S-W3).
  if (win.SadimWasl || lazy.PrivateBrowsingUtils.isWindowPrivate(win)) return;
  win.SadimWasl = Object.freeze({
    run(action, target = win) {
      if (target !== win || !ACTIONS.has(action) || !listeners.size) return false;
      win.SidebarController?.show(sidebarId);
      const windowId = lazy.windowTracker.getId(win);
      for (const fire of listeners) fire.async({ action, windowId });
      return true;
    },
  });
}

function uninstall(win) {
  delete win.SadimWasl;
}

/** A new window gets the hook, then the address bar adds the actions it unlocks. */
function onOpen(win) {
  install(win);
  refreshQuickActions();
}

function refreshQuickActions() {
  try {
    ChromeUtils.importESModule(QUICK_ACTIONS).SadimQuickActions.refresh();
  } catch {
    // This build has no address bar actions.
  }
}

this.sadimWasl = class extends ExtensionAPI {
  onStartup() {
    sidebarId = `${ExtensionCommon.makeWidgetId(this.extension.id)}-sidebar-action`;
    for (const win of lazy.windowTracker.browserWindows()) install(win);
    lazy.windowTracker.addOpenListener(onOpen);
    refreshQuickActions();
  }

  onShutdown(isAppShutdown) {
    lazy.windowTracker.removeOpenListener(onOpen);
    if (isAppShutdown) return;
    for (const win of lazy.windowTracker.browserWindows()) uninstall(win);
  }

  getAPI(context) {
    return {
      sadimWasl: {
        onAction: new ExtensionCommon.EventManager({
          context,
          name: 'sadimWasl.onAction',
          register: (fire) => {
            listeners.add(fire);
            return () => listeners.delete(fire);
          },
        }).api(),
      },
    };
  }
};
