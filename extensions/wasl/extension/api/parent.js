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
 * Saqr ID for the whole browser: Sadim's Settings and first run ask features/SadimSaqrId.sys.mjs to sign in or out;
 * that module hands the request here, and the background acts on it (onAccountRequest). The background tells the
 * module who is signed in (setAccount): a name and an email, never the session token.
 *
 * Only chrome code sees either hook: the run hook lives on the browser window object and SadimSaqrId is a chrome
 * module, which no web page, add-on page or content script can reach, and neither answers anything back.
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
/** Saqr ID for the whole browser (features/SadimSaqrId.sys.mjs), when the build has it. */
const SAQR_ID = 'moz-src:///browser/components/sadimfeatures/SadimSaqrId.sys.mjs';
/** Wasl's docked panel, the box the frame owns (features/SadimWaslPanel.sys.mjs). */
const PANEL = 'moz-src:///browser/components/sadimfeatures/SadimWaslPanel.sys.mjs';
const ACCOUNT_REQUESTS = new Set(['signIn', 'signOut', 'openSignOutPage']);

/** The background's onAction listeners: one per running add-on. */
const listeners = new Set();
/** The background's onAccountRequest listeners. */
const accountListeners = new Set();
let sidebarId = null;

/** The frame's docked panel module, imported once (features/SadimWaslPanel.sys.mjs). */
let panelModule = null;
function panel() {
  panelModule ??= ChromeUtils.importESModule(PANEL).SadimWaslPanel;
  return panelModule;
}

function install(win) {
  // The add-on does not run in private windows (manifest.json, "incognito": "not_allowed"), so the Tor window
  // and private windows get no hook and the address bar offers no Wasl action there; it would open an empty
  // sidebar (docs/AUDIT-STABILITY-2026-12.md S-W3).
  if (win.SadimWasl || lazy.PrivateBrowsingUtils.isWindowPrivate(win)) return;
  win.SadimWasl = Object.freeze({
    run(action, target = win) {
      if (target !== win || !ACTIONS.has(action) || !listeners.size) return false;
      // The panel is Sadim's own box now (owner, 2026-12-21): an action opens it rather than Firefox's sidebar.
      panel().open(win);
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

function saqrId() {
  try {
    return ChromeUtils.importESModule(SAQR_ID).SadimSaqrId;
  } catch {
    // This build has no browser-level Saqr ID; the panel signs in on its own.
    return null;
  }
}

/**
 * A request from SadimSaqrId, for the background. A window is named only to open a Saqr ID tab in it, and only a
 * normal one: nothing signs in from a private or Tor window. Resolves to false when the background could not act.
 */
function accountRequest(request, win) {
  if (!ACCOUNT_REQUESTS.has(request) || !accountListeners.size) return false;
  if (win && lazy.PrivateBrowsingUtils.isWindowPrivate(win)) return false;
  const windowId = win ? lazy.windowTracker.getId(win) : undefined;
  const done = [...accountListeners].map((fire) => fire.async({ request, windowId }));
  return Promise.all(done).then((results) => !results.includes(false), () => false);
}

this.sadimWasl = class extends ExtensionAPI {
  onStartup() {
    sidebarId = `${ExtensionCommon.makeWidgetId(this.extension.id)}-sidebar-action`;
    for (const win of lazy.windowTracker.browserWindows()) install(win);
    lazy.windowTracker.addOpenListener(onOpen);
    refreshQuickActions();
    saqrId()?.attach(accountRequest);
  }

  onShutdown(isAppShutdown) {
    lazy.windowTracker.removeOpenListener(onOpen);
    saqrId()?.detach(accountRequest);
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
        onAccountRequest: new ExtensionCommon.EventManager({
          context,
          name: 'sadimWasl.onAccountRequest',
          register: (fire) => {
            accountListeners.add(fire);
            return () => accountListeners.delete(fire);
          },
        }).api(),
        // The schema lets through a name and an email and nothing else.
        setAccount(account) {
          saqrId()?.setAccount(account ?? null);
        },
        // Wasl's button: the frame opens or closes the docked panel in that window. It answers with a promise on
        // every path, because the add-on's click handler chains .catch() on what this returns
        // (background.js: browserAction.onClicked). Returning undefined there was a TypeError, and the panel never
        // opened: build 153.9.0.1a0, 2026-12-22. The schema's "async": true is what turns this promise into the one
        // the add-on sees.
        async togglePanel(details) {
          const id = details?.windowId;
          let win = null;
          try {
            win = id ? lazy.windowTracker.getWindow(id, context) : lazy.windowTracker.activeWindow;
          } catch (e) {
            win = null;
          }
          const target = win ?? Services.wm.getMostRecentBrowserWindow();
          if (!target) {
            return false;
          }
          return panel().toggle(target);
        },
      },
    };
  }
};
