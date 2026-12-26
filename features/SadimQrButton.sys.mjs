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
    const button = doc.createXULElement("box");
    button.id = QR_BUTTON_ID;
    button.className = "sadim-qr-button";
    button.setAttribute("role", "button");
    button.setAttribute("tabindex", "0");
    doc.l10n.setAttributes(button, "sadim-qr-button");
    const { panel, canvas } = makePanel(doc);
    doc.documentElement.append(panel);
    let painted = "";
    const open = event => {
      const url = win.gBrowser.currentURI?.spec ?? "";
      if (!paint(canvas, url)) {
        return;
      }
      painted = url;
      panel.openPopup(button, "bottomright topright");
      event?.preventDefault();
    };
    button.addEventListener("command", open);
    button.addEventListener("click", open);
    button.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        open(event);
      }
    });
    const update = () => {
      const url = win.gBrowser.currentURI?.spec ?? "";
      const usable = !!codeFor(url);
      button.hidden = !usable;
      if (panel.state && panel.state != "closed" && (!usable || painted != url)) {
        panel.hidePopup();
      }
    };
    const listener = {
      onLocationChange(webProgress) {
        if (webProgress?.isTopLevel) {
          update();
        }
      },
    };
    win.gBrowser.addProgressListener?.(listener);
    win.gBrowser.tabContainer?.addEventListener?.("TabSelect", update);
    win.addEventListener?.(
      "unload",
      () => {
        win.gBrowser.removeProgressListener?.(listener);
        win.gBrowser.tabContainer?.removeEventListener?.("TabSelect", update);
      },
      { once: true }
    );
    actions.append(button);
    update();
  },
};
