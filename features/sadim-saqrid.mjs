/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, General: Saqr ID, the first group of Settings. Sadim has no
 * toolbar account button (Mozilla accounts are off), so the browser's Saqr ID
 * shows here: the name and email it is signed in as, "Sign in with Saqr ID",
 * and "Sign out of Saqr ID", after which Saqr ID's own sign-out page is
 * offered, to end its session on the web too. The work is done by
 * SadimSaqrId.sys.mjs and the Wasl add-on; nothing here sees the token.
 *
 * In a private window the sign-in button is off and says why: Sadim never
 * opens Saqr ID from a private or Tor window.
 *
 * Imported by sadim-overview.mjs, and listed first in the General pane's
 * groups (patches/0185-sadim-settings-pages.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SadimSaqrId: "moz-src:///browser/components/sadimfeatures/SadimSaqrId.sys.mjs",
});

const ICONS = "chrome://browser/skin/sadim/icons/";

/** The browser window Settings is in. */
function browserWindow() {
  return window.browsingContext.topChromeWindow;
}

/** Re-render on every change to the account or the add-on. */
function watchAccount(emitChange) {
  let observer = { observe: () => emitChange() };
  Services.obs.addObserver(observer, lazy.SadimSaqrId.CHANGED);
  return () => Services.obs.removeObserver(observer, lazy.SadimSaqrId.CHANGED);
}

// The box that holds the account and its buttons. A control with no setting
// is not drawn, so the box needs one too.
Preferences.addSetting({ id: "sadimSaqrIdBox" });

Preferences.addSetting({
  id: "sadimSaqrIdAccount",
  setup: watchAccount,
  getControlConfig(config) {
    let account = lazy.SadimSaqrId.account;
    if (!account) {
      return { ...config, l10nId: "sadim-saqrid-signed-out" };
    }
    return {
      ...config,
      l10nId: account.name ? "sadim-saqrid-account" : "sadim-saqrid-account-email",
      l10nArgs: { name: account.name, email: account.email },
    };
  },
});

Preferences.addSetting({
  id: "sadimSaqrIdSignIn",
  setup: watchAccount,
  visible: () => !lazy.SadimSaqrId.account,
  disabled: () => !lazy.SadimSaqrId.canOpenFrom(browserWindow()),
  getControlConfig(config) {
    let inPrivate = lazy.PrivateBrowsingUtils.isWindowPrivate(browserWindow());
    return { ...config, l10nId: inPrivate ? "sadim-saqrid-sign-in-private" : "sadim-saqrid-sign-in" };
  },
  onUserClick(e) {
    e?.preventDefault();
    lazy.SadimSaqrId.signIn(browserWindow());
  },
});

Preferences.addSetting({
  id: "sadimSaqrIdSignOut",
  setup: watchAccount,
  visible: () => !!lazy.SadimSaqrId.account,
  onUserClick(e) {
    e?.preventDefault();
    lazy.SadimSaqrId.signOut();
  },
});

Preferences.addSetting({
  id: "sadimSaqrIdWebSignOut",
  setup: watchAccount,
  visible: () => lazy.SadimSaqrId.webSignOutOffered,
  disabled: () => !lazy.SadimSaqrId.canOpenFrom(browserWindow()),
  onUserClick(e) {
    e?.preventDefault();
    lazy.SadimSaqrId.openSignOutPage(browserWindow());
  },
});

SettingGroupManager.registerGroups({
  sadimSaqrId: {
    l10nId: "sadim-saqrid-group",
    headingLevel: 2,
    items: [
      {
        id: "sadimSaqrIdBox",
        control: "moz-box-group",
        items: [
          { id: "sadimSaqrIdAccount", control: "moz-box-item" },
          // The shared Saqr ID button: circle-user-round first (SaqrCorp/Wasl docs/SAQR_ID.md).
          { id: "sadimSaqrIdSignIn", control: "moz-box-button", iconSrc: ICONS + "circle-user-round.svg" },
          { id: "sadimSaqrIdSignOut", control: "moz-box-button", l10nId: "sadim-saqrid-sign-out" },
          { id: "sadimSaqrIdWebSignOut", control: "moz-box-button", l10nId: "sadim-saqrid-web-sign-out" },
        ],
      },
    ],
  },
});
