/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sets up Sadim's features in each browser window, from the
 * browser-window-delayed-startup category (BrowserComponents.manifest,
 * patches/0090-sadim-features.patch):
 *
 * - the strings (browser/sadim/features.ftl, optional so a language pack
 *   without them keeps the window in its language), which the address bar
 *   uses to label Sadim's actions;
 * - the styles (chrome://browser/skin/sadim/features.css): action buttons,
 *   split view;
 * - F2, which opens the address bar's list of actions, the same list ">"
 *   opens. Firefox does not use F2. about:keyboard lists only the keys
 *   Firefox names in CustomKeysParent.sys.mjs, so it does not offer F2 yet.
 * - Alt+Shift+L, which copies the page's address (COPY_ADDRESS_KEY).
 *
 * - the address bar's SShield button, Enter line and engine mark
 *   (SadimUrlbar.sys.mjs);
 * - a check, when the address bar gets focus, of whether the page has selected
 *   text, so Wasl's selection actions show only then.
 * - Retype in Arabic and Retype in English in the page's context menu on a
 *   text field (SadimLayout.sys.mjs).
 * - "Save page to read later" in the page's context menu, after "Save page
 *   as" (SadimReadLater.sys.mjs).
 * - help links in the interface's language, on Saqr Tech's Community
 *   (SadimHelp.sys.mjs), once, at the first window.
 *
 * Nothing here listens to web pages: the key belongs to the window, and the
 * actions run only when the user picks one.
 */

import { FEATURES_FTL } from "./SadimDates.sys.mjs";
import { SadimHelp } from "./SadimHelp.sys.mjs";
import { SadimQrButton } from "./SadimQrButton.sys.mjs";
import { SadimSettingsDoor } from "./SadimSettingsDoor.sys.mjs";
import { SadimWaslPanel } from "./SadimWaslPanel.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  SadimActionsList:
    "moz-src:///browser/components/sadimfeatures/SadimActionsList.sys.mjs",
  SadimLayout: "moz-src:///browser/components/sadimfeatures/SadimLayout.sys.mjs",
  SadimQuickActions:
    "moz-src:///browser/components/sadimfeatures/SadimQuickActions.sys.mjs",
  SadimReadLater: "moz-src:///browser/components/sadimfeatures/SadimReadLater.sys.mjs",
  SadimUrlbar: "moz-src:///browser/components/sadimfeatures/SadimUrlbar.sys.mjs",
});

export const ACTIONS_KEY = "VK_F2";
/**
 * Alt+Shift+L copies the page's address without its trackers, as Arc's and
 * Zen's Ctrl+Shift+C does. Ctrl+Shift+C is Firefox's Inspector, and Firefox
 * 161 leaves its own copy key unassigned for that reason; L is for link and
 * is free among Sadim's Alt+Shift keys (tabs/SadimTabsModel.sys.mjs,
 * TAKEN_ALT_SHIFT_KEYS).
 */
export const COPY_ADDRESS_KEY = { id: "key_sadimCopyAddress", key: "L", modifiers: "alt,shift" };
// UrlbarShared.RESTRICT_TOKENS.ACTION: the address bar's actions mode.
const ACTIONS_TOKEN = ">";

/** Set on the address field once the selection hook is on it, so a second init adds no second listener. */
export const SELECTION_WATCH = "sadim-quick-actions";

/**
 * The address bar's selection hook, once per window (row: a second init must not duplicate chrome). Everything else
 * in SadimFeatures.init is already once-only - addKeys, the QR button, the Wasl panel and SadimUrlbar each check for
 * the element they own, SadimHelp keeps its own flag - so this and SadimSettingsDoor's observer were the two places a
 * window that initialised twice grew a second copy of something.
 */
export function watchSelection(win) {
  const field = win.gURLBar?.inputField;
  if (!field || field.hasAttribute(SELECTION_WATCH)) {
    return;
  }
  field.setAttribute(SELECTION_WATCH, "");
  field.addEventListener("focus", () => lazy.SadimQuickActions.checkSelection(win));
}

export const SadimFeatures = {
  init(win) {
    SadimHelp.init();
    win.document.l10n.addResourceIds([FEATURES_FTL]);
    // Sadim settings get their own door in the sidebar's bottom row (owner, 2026-12-20): Firefox's gear there is
    // its customiser, and our settings were one link at the foot of someone else's panel.
    SadimSettingsDoor.init(win);
    SadimQrButton.init(win);
    // Wasl's docked panel (owner, 2026-12-21): the box exists, closed, and its button opens it.
    SadimWaslPanel.initWindow(win);
    win.windowUtils.loadSheetUsingURIString(
      "chrome://browser/skin/sadim/features.css",
      Ci.nsIDOMWindowUtils.AUTHOR_SHEET
    );
    this.addKeys(win);
    watchSelection(win);
    lazy.SadimLayout.init(win);
    lazy.SadimReadLater.init(win);
    // The list of actions shows whole rows only, in either language.
    lazy.SadimActionsList.watchListHeight(win);
    // Actions offered by other features appear once their window hook exists.
    lazy.SadimQuickActions.refresh();
    // The address bar's SShield button and the line under its list.
    lazy.SadimUrlbar.init(win);
  },

  addKeys(win) {
    let doc = win.document;
    if (doc.getElementById("sadimKeyset")) {
      return;
    }
    let keyset = doc.createXULElement("keyset");
    keyset.id = "sadimKeyset";
    let key = doc.createXULElement("key");
    key.id = "key_sadimActions";
    key.setAttribute("keycode", ACTIONS_KEY);
    key.addEventListener("command", () => this.openActions(win));
    keyset.append(key);
    let copy = doc.createXULElement("key");
    copy.id = COPY_ADDRESS_KEY.id;
    copy.setAttribute("key", COPY_ADDRESS_KEY.key);
    copy.setAttribute("modifiers", COPY_ADDRESS_KEY.modifiers);
    copy.setAttribute("reserved", "false");
    copy.addEventListener("command", () =>
      lazy.SadimQuickActions.copyAddress(win)
    );
    keyset.append(copy);
    // A <keyset> added after load counts only once inserted beside the main one (bug 832984).
    let mainKeyset = doc.getElementById("mainKeyset");
    mainKeyset.parentNode.insertBefore(keyset, mainKeyset);
  },

  async openActions(win) {
    // Before the address bar takes focus, so the list knows about a selection.
    await lazy.SadimQuickActions.checkSelection(win);
    win.gURLBar.search(ACTIONS_TOKEN, { searchModeEntry: "shortcut" });
  },
};
