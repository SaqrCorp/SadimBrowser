/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The QR code, where a person can reach it (owner, dev2, 2026-12-20).
 *
 * A button at the end of the address bar, beside SShield's, draws the page's address as a QR code so it can leave the
 * screen: to a phone's camera, to someone across a table, to a printout. The code itself is features/SadimQr.sys.mjs,
 * which was proved by decoding; this file is the button, the panel and the one call that draws.
 *
 * What it never does: it sends nothing, stores nothing and reads nothing but the current tab's address. A private or
 * Tor window draws the same code as any other window, because the address is already on the screen in front of the
 * reader; nothing about the window is written into it.
 *
 * The code is always dark on white, in both themes: a QR code read off a dark background fails on most cameras, and a
 * code that cannot be scanned is worse than no button.
 */

import { draw, encode } from "./SadimQr.sys.mjs";

export const QR_BUTTON_ID = "sadim-qr-button";
export const QR_PANEL_ID = "sadim-qr-panel";
export const QR_CANVAS_ID = "sadim-qr-canvas";
/** The drawn square, in device pixels: 240 leaves 8 device pixels a module at version 1 and 4 at version 6. */
export const QR_PIXELS = 240;
export const QR_DARK = "#14151b";
export const QR_LIGHT = "#ffffff";

/**
 * The address a code should be drawn for, or null when there is nothing worth drawing: no address, an internal page,
 * or an address too long for this encoder. Callers hide the button rather than offering a code that cannot be read.
 */
export function codeFor(url) {
  const text = String(url ?? "").trim();
  if (!text || text.startsWith("about:") || text.startsWith("chrome:") || text.startsWith("resource:")) {
    return null;
  }
  try {
    encode(text);
  } catch {
    return null;
  }
  return text;
}

/** Draws a code for `url` onto a canvas, or returns false when there is nothing to draw. */
export function paint(canvas, url, pixels = QR_PIXELS) {
  const text = codeFor(url);
  if (!text || !canvas) {
    return false;
  }
  canvas.width = pixels;
  canvas.height = pixels;
  const context = canvas.getContext("2d");
  if (!context) {
    return false;
  }
  draw(context, encode(text), pixels, QR_DARK, QR_LIGHT);
  return true;
}

/** The panel: one canvas on white, and the line that says what to do with it. */
function makePanel(doc) {
  const panel = doc.createXULElement("panel");
  panel.id = QR_PANEL_ID;
  panel.setAttribute("type", "arrow");
  // Flip to the other side of the button when the panel would leave the window: the button sits at the address bar's
  // inline end, so a panel drawn to its outer side is cut by the window edge (owner's screenshot, 2026-12-30).
  panel.setAttribute("flip", "both");
  panel.setAttribute("role", "dialog");
  doc.l10n.setAttributes(panel, "sadim-qr-panel-title");
  const box = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
  box.className = "sadim-qr-box";
  const canvas = doc.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
  canvas.id = QR_CANVAS_ID;
  canvas.className = "sadim-qr-canvas";
  const hint = doc.createElementNS("http://www.w3.org/1999/xhtml", "p");
  hint.className = "sadim-qr-hint";
  doc.l10n.setAttributes(hint, "sadim-qr-panel-hint");
  box.append(canvas, hint);
  panel.append(box);
  return { panel, canvas };
}

/**
 * The element the panel hangs from. The button, once it has a box to measure; before that (a window still laying out,
 * or an action bar that is hidden) the row it sits in, which is always drawn: an anchor with no box makes Firefox open
 * the popup at the pointer instead, which is how it ends up outside the window.
 */
export function anchorFor(button, actions) {
  const rect = button?.getBoundingClientRect?.();
  const measured = rect && rect.width > 0 && rect.height > 0;
  return measured ? button : (actions ?? button);
}

export const SadimQrButton = {
  init(win) {
    const doc = win?.document;
    if (!doc || !win.gBrowser || doc.getElementById(QR_BUTTON_ID)) {
      return;
    }
    const actions = doc.getElementById("page-action-buttons");
    if (!actions) {
      return;
    }
    // A real button, not a plain box: a box is not an anchor Firefox measures, so a panel opened on one can fall back
    // to the pointer and run off the window edge (owner's screenshot, 2026-12-30). A toolbarbutton is what the other
    // page actions beside it are, it carries the tooltip, and `openPopup` gets a box it can place against.
    const button = doc.createXULElement("toolbarbutton");
    button.id = QR_BUTTON_ID;
    button.className = "sadim-qr-button";
    button.setAttribute("tabindex", "0");
    doc.l10n.setAttributes(button, "sadim-qr-button");
    const { panel, canvas } = makePanel(doc);
    doc.documentElement.append(panel);
    const open = event => {
      const url = win.gBrowser.currentURI?.spec ?? "";
      if (!paint(canvas, url)) {
        return;
      }
      panel.openPopup(anchorFor(button, actions), "bottomright topright");
      event?.preventDefault();
    };
    button.addEventListener("command", open);
    button.addEventListener("click", open);
    button.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        open(event);
      }
    });
    actions.append(button);
  },
};
