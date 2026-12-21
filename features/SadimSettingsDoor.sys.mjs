/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's settings, with a door of their own (owner, 2026-12-20).
 *
 * The sidebar's bottom row ends with Firefox's customiser gear, and that gear opens "Customize sidebar": a panel
 * about the sidebar's own tools, extensions, hover and side, not about Sadim. The only way from there to Sadim's
 * settings is one link at the foot of that panel, so a person who wants to change something of ours looks at a bare
 * gear that could mean anything. This module puts our own door beside it: one button in the sidebar's bottom row,
 * named in the interface's language by its tooltip ("Sadim settings"), which opens Settings at the page that holds
 * Sadim's own section.
 *
 * Firefox's gear is left exactly as it is. It is a customiser, and a label saying what it is not would be worse than
 * the gear (owner, 2026-12-20).
 *
 * The row lives in the `<sidebar-main>` element's shadow root (`browser/components/sidebar/sidebar-main.mjs`, where
 * the gear is `moz-button[view=viewCustomizeSidebar]` inside `.actions-list.bottom-actions`), so the button is added
 * at runtime rather than by a patch to Firefox's markup: no upstream file changes, and nothing to keep in step with a
 * rebase. Every lookup is guarded: in a window without that row (a browser without the sidebar, a page that is not a
 * browser window) this does nothing at all.
 *
 * The pane is "sync", where patches/0185 puts the group "sadimOverview" (one tile per Sadim feature with its state).
 * A pane name Firefox does not know would leave the reader on Settings' first page, which is the thing this door is
 * for, so the test holds the name.
 */

export const DOOR_ID = "sadim-settings-door";
export const DOOR_PANE = "sync";
export const DOOR_L10N = "sadim-settings-door";

/** The sidebar's bottom row, or null in a window that has none. */
export function doorRow(window) {
  const sidebar = window?.document?.querySelector("sidebar-main");
  return sidebar?.shadowRoot?.querySelector(".bottom-actions") ?? null;
}

/**
 * Adds the door to a window's sidebar bottom row, once. Returns true when it added the button, false when the row is
 * missing or the button is already there, so calling it on every window load and every sidebar rebuild is safe.
 */
export function addDoor(window) {
  const row = doorRow(window);
  if (!row || row.querySelector(`#${DOOR_ID}`)) {
    return false;
  }
  const button = window.document.createElement("moz-button");
  button.id = DOOR_ID;
  button.setAttribute("type", "icon ghost");
  // The row is a column of icons: the name is the tooltip, which is also the button's accessible name.
  window.document.l10n?.setAttributes(button, DOOR_L10N);
  button.addEventListener("click", () => window.openPreferences(DOOR_PANE));
  row.append(button);
  return true;
}

export const SadimSettingsDoor = {
  init(window) {
    if (!window?.document) {
      return;
    }
    const doc = window.document;
    let sidebar = null;
    let shadow = null;
    // The bottom row lives in <sidebar-main>'s shadow root, which the document observer cannot see. A Lit re-render
    // replaces the row inside that root, so the root is watched too.
    let observer = null;
    const watchSidebar = () => {
      sidebar = doc.querySelector("sidebar-main");
      const root = sidebar?.shadowRoot;
      if (root && root !== shadow) {
        shadow = root;
        observer.observe(root, { childList: true, subtree: true });
      }
    };
    observer = new window.MutationObserver(() => {
      if (!sidebar?.isConnected) {
        watchSidebar();
      }
      addDoor(window);
    });
    observer.observe(doc.documentElement, { childList: true, subtree: true });
    watchSidebar();
    addDoor(window);
    window.addEventListener?.("unload", () => observer.disconnect(), { once: true });
  },
};
