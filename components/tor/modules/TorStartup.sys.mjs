/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Entry points, called from the categories in SadimTor.manifest:
//   browser-before-ui-startup       TorStartup.init
//   browser-window-delayed-startup  TorStartup.onWindow(window)
//
// In every Sadim process: the "New private window with Tor" command (menus and
// Alt+Shift+N, added by patches/0061), the Onion-Location button and the
// Settings group. In the Tor window's process only: tor itself, the Tor
// toolbar badge, and holding page loads until tor is ready.

import { TorWindow } from "resource:///modules/sadimtor/TorWindow.sys.mjs";
import { onionLocation, isOnionHost } from "resource:///modules/sadimtor/TorConfig.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  TorPaths: "resource:///modules/sadimtor/TorPaths.sys.mjs",
  TorPreferences: "resource:///modules/sadimtor/TorPreferences.sys.mjs",
  TorProcess: "resource:///modules/sadimtor/TorProcess.sys.mjs",
});

const ONION_PREF = "sadim.tor.onionLocation.enabled";
const ICONS = "chrome://browser/content/sadimtor/icons/";

// <browser> -> { page, onion }: the Onion-Location of the page it shows.
const onionFor = new WeakMap();

export const TorStartup = {
  init() {
    // Opening comes before the name lookup that Firefox starts early;
    // modify-request catches loads that skip it (internal redirects).
    Services.obs.addObserver(this, "http-on-opening-request");
    Services.obs.addObserver(this, "http-on-modify-request");
    // A page from the cache sends its headers through the other two topics.
    for (let topic of [
      "http-on-examine-response",
      "http-on-examine-cached-response",
      "http-on-examine-merged-response",
    ]) {
      Services.obs.addObserver(this, topic);
    }
    Services.obs.addObserver(this, "privacy-pane-loaded");
    if (TorWindow.isTorInstance) {
      lazy.TorProcess.start();
      Services.obs.addObserver(this, "sadim-tor-status");
      Services.obs.addObserver(this, "quit-application");
    }
  },

  observe(subject, topic) {
    switch (topic) {
      case "http-on-opening-request":
      case "http-on-modify-request":
        this._onRequest(subject);
        break;
      case "http-on-examine-response":
      case "http-on-examine-cached-response":
      case "http-on-examine-merged-response":
        this._readOnionLocation(subject);
        break;
      case "privacy-pane-loaded":
        lazy.TorPreferences.register(subject);
        break;
      case "sadim-tor-status":
        for (let win of Services.wm.getEnumerator("navigator:browser")) {
          this._updateBadge(win);
        }
        break;
      case "quit-application":
        lazy.TorProcess.stop();
        break;
    }
  },

  /** @param {Window} win a browser window */
  async onWindow(win) {
    let doc = win.document;
    let command = doc.getElementById("Tools:SadimTorWindow");
    command?.addEventListener("command", () =>
      TorWindow.open().catch(e => console.error("Sadim Tor:", e))
    );
    if (!(await lazy.TorPaths.bundled())) {
      command?.setAttribute("disabled", "true");
      for (let id of ["menu_newSadimTorWindow", "appMenu-new-sadim-tor-window-button"]) {
        doc.getElementById(id)?.setAttribute("hidden", "true");
      }
    }

    this._addOnionButton(win);
    let listener = {
      onLocationChange: (browser, webProgress, request, location) => {
        if (!webProgress.isTopLevel) {
          return;
        }
        let entry = onionFor.get(browser);
        if (entry && entry.page != stripHash(location.spec)) {
          onionFor.delete(browser);
        }
        if (browser == win.gBrowser.selectedBrowser) {
          this._updateOnionButton(win);
          this._updateBadge(win);
        }
      },
    };
    win.gBrowser.addTabsProgressListener(listener);
    win.gBrowser.tabContainer.addEventListener("TabSelect", () => {
      this._updateOnionButton(win);
      this._updateBadge(win);
    });

    if (TorWindow.isTorInstance) {
      doc.documentElement.setAttribute("sadimtor", "true");
      win.windowUtils.loadSheetUsingURIString(
        "chrome://browser/content/sadimtor/tor-window.css",
        win.windowUtils.AUTHOR_SHEET
      );
      this._addBadge(win);
    }
  },

  // A tab's top-level HTTP load is opening. This runs in the parent process
  // on the real channel, before any name lookup or connection.
  _onRequest(channel) {
    let browser, win;
    try {
      channel.QueryInterface(Ci.nsIHttpChannel);
      let info = channel.loadInfo;
      if (
        channel.canceled ||
        info.externalContentPolicyType != Ci.nsIContentPolicy.TYPE_DOCUMENT
      ) {
        return;
      }
      browser = info.browsingContext?.top?.embedderElement;
      win = info.browsingContext?.top?.topChromeWindow;
    } catch (e) {
      return;
    }
    if (!browser || !win?.gBrowser) {
      return;
    }
    let uri = channel.URI;
    if (!TorWindow.isTorInstance) {
      // A normal window has no route to an onion site. Stop the load and
      // offer the Tor window instead of a DNS error.
      if (isOnionHost(uri.host)) {
        channel.cancel(Cr.NS_BINDING_ABORTED);
        Services.tm.dispatchToMainThread(() =>
          this._offerTorWindow(win, browser, uri.spec)
        );
      }
      return;
    }
    // In the Tor window, hold the load on about:sadim-tor until tor is ready.
    if (lazy.TorProcess.status.state != "connected") {
      channel.cancel(Cr.NS_BINDING_ABORTED);
      let target = "about:sadim-tor?url=" + encodeURIComponent(uri.spec);
      Services.tm.dispatchToMainThread(() =>
        browser.loadURI(Services.io.newURI(target), {
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        })
      );
    }
  },

  _offerTorWindow(win, browser, url) {
    let box = win.gBrowser.getNotificationBox(browser);
    let id = "sadim-tor-onion-blocked";
    box.getNotificationWithValue(id)?.close();
    box.appendNotification(
      id,
      {
        label: { "l10n-id": "sadim-tor-onion-blocked" },
        image: ICONS + "onion.svg",
        priority: box.PRIORITY_INFO_HIGH,
      },
      [
        {
          "l10n-id": "sadim-tor-onion-open",
          callback: () => {
            TorWindow.open(url).catch(e => console.error("Sadim Tor:", e));
          },
        },
      ]
    );
  },

  // Onion-Location (https://community.torproject.org/onion-services/advanced/onion-location/):
  // read the header on top-level page responses and remember it for the tab.
  // The page's <meta http-equiv> form is not read: that needs code in the
  // content process, which Sadim does not add (docs/SECURITY.md R2.1).
  _readOnionLocation(channel) {
    try {
      channel.QueryInterface(Ci.nsIHttpChannel);
      let info = channel.loadInfo;
      if (
        info.externalContentPolicyType != Ci.nsIContentPolicy.TYPE_DOCUMENT ||
        !Services.prefs.getBoolPref(ONION_PREF, true)
      ) {
        return;
      }
      let header;
      try {
        header = channel.getResponseHeader("Onion-Location");
      } catch (e) {
        return;
      }
      let onion = onionLocation(header, channel.URI.spec);
      let browser = info.browsingContext?.top?.embedderElement;
      if (onion && browser) {
        onionFor.set(browser, { page: stripHash(channel.URI.spec), onion });
      }
    } catch (e) {}
  },

  _addOnionButton(win) {
    let doc = win.document;
    let actions = doc.getElementById("page-action-buttons");
    if (!actions || doc.getElementById("sadim-onion-button")) {
      return;
    }
    let button = doc.createXULElement("hbox");
    button.id = "sadim-onion-button";
    button.className = "urlbar-page-action";
    button.setAttribute("role", "button");
    button.setAttribute("hidden", "true");
    let icon = doc.createXULElement("image");
    icon.className = "urlbar-icon";
    icon.setAttribute("src", ICONS + "onion.svg");
    let label = doc.createXULElement("label");
    label.id = "sadim-onion-button-label";
    let l10nId = TorWindow.isTorInstance
      ? "sadim-tor-onion-available-here"
      : "sadim-tor-onion-available";
    // The label takes the text; the button takes the same message for its
    // tooltip.
    doc.l10n.setAttributes(label, l10nId);
    doc.l10n.setAttributes(button, l10nId);
    button.append(icon, label);
    button.addEventListener("click", event => {
      if (event.button != 0) {
        return;
      }
      let entry = onionFor.get(win.gBrowser.selectedBrowser);
      if (!entry) {
        return;
      }
      if (TorWindow.isTorInstance) {
        win.gBrowser.selectedBrowser.loadURI(Services.io.newURI(entry.onion), {
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        });
      } else {
        TorWindow.open(entry.onion).catch(e => console.error("Sadim Tor:", e));
      }
    });
    actions.prepend(button);
    win.MozXULElement.insertFTLIfNeeded("browser/sadimTor.ftl");
    win.windowUtils.loadSheetUsingURIString(
      "chrome://browser/content/sadimtor/onion-button.css",
      win.windowUtils.AUTHOR_SHEET
    );
  },

  _updateOnionButton(win) {
    let button = win.document.getElementById("sadim-onion-button");
    if (!button) {
      return;
    }
    let entry = onionFor.get(win.gBrowser.selectedBrowser);
    button.hidden = !entry;
  },

  // The Tor window's toolbar badge, before the address bar. It opens the
  // connection page and turns into "Onion site" on onion addresses.
  _addBadge(win) {
    let doc = win.document;
    let navBar = doc.getElementById("nav-bar");
    let target = doc.getElementById("nav-bar-customization-target");
    if (!navBar || !target || doc.getElementById("sadim-tor-badge")) {
      return;
    }
    let badge = doc.createXULElement("toolbarbutton");
    badge.id = "sadim-tor-badge";
    badge.className = "toolbarbutton-1";
    badge.setAttribute("image", ICONS + "tor-window.svg");
    badge.setAttribute("showlabel", "true");
    badge.addEventListener("command", () => {
      win.openTrustedLinkIn("about:sadim-tor", "tab");
    });
    navBar.insertBefore(badge, target);
    this._updateBadge(win);
  },

  _updateBadge(win) {
    let badge = win.document.getElementById("sadim-tor-badge");
    if (!badge) {
      return;
    }
    let host = "";
    try {
      host = win.gBrowser.currentURI.host;
    } catch (e) {}
    let onion = isOnionHost(host);
    badge.setAttribute("image", ICONS + (onion ? "onion.svg" : "tor-window.svg"));
    badge.setAttribute("state", lazy.TorProcess.status.state);
    badge.toggleAttribute("onion", onion);
    win.document.l10n.setAttributes(
      badge,
      onion ? "sadim-tor-indicator-onion" : "sadim-tor-indicator"
    );
  },
};

function stripHash(spec) {
  let i = spec.indexOf("#");
  return i == -1 ? spec : spec.slice(0, i);
}
