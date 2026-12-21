/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The Tor window's indicator, before the address bar, and its panel. Only in
// the Tor window's process (TorStartup.onWindow). The indicator is a toolbar
// button in the toolbar's own colours: an icon and one word, "Tor", which
// becomes "Connecting", "Not connected" or "Onion site". Its panel says the
// same in a sentence, shows the relays of the circuit the current site uses
// (TorProcess.circuitForSite) and has New circuit for this site, New
// identity and the connection page.

import { isOnionHost } from "resource:///modules/sadimtor/TorConfig.sys.mjs";
import { TorProcess, siteOf } from "resource:///modules/sadimtor/TorProcess.sys.mjs";

const ICONS = "chrome://browser/content/sadimtor/icons/";
const HTML = "http://www.w3.org/1999/xhtml";
const BRIDGE_NAMES = { obfs4: "obfs4", snowflake: "Snowflake", meek: "meek" };

function html(doc, tag, props = {}) {
  let el = doc.createElementNS(HTML, tag);
  Object.assign(el, props);
  return el;
}

function currentHost(win) {
  try {
    return win.gBrowser.currentURI.host;
  } catch (e) {
    return "";
  }
}

export const TorIndicator = {
  /** @param {Window} win */
  add(win) {
    let doc = win.document;
    let navBar = doc.getElementById("nav-bar");
    let target = doc.getElementById("nav-bar-customization-target");
    if (!navBar || !target || doc.getElementById("sadim-tor-indicator")) {
      return;
    }
    let button = doc.createXULElement("toolbarbutton");
    button.id = "sadim-tor-indicator";
    button.className = "toolbarbutton-1";
    button.setAttribute("showlabel", "true");
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("command", () => this.openPanel(win));
    navBar.insertBefore(button, target);
    this._buildPanel(win);
    this.update(win);
  },

  _buildPanel(win) {
    let doc = win.document;
    let panel = doc.createXULElement("panel");
    panel.id = "sadim-tor-panel";
    panel.setAttribute("type", "arrow");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("orient", "vertical");
    panel.setAttribute("aria-labelledby", "sadim-tor-panel-title");

    let body = html(doc, "div", { className: "sadim-tor-panel" });
    let head = html(doc, "div", { className: "sadim-tor-panel-head" });
    let mark = html(doc, "img", { id: "sadim-tor-panel-icon", alt: "" });
    let words = html(doc, "div");
    words.append(
      html(doc, "h2", { id: "sadim-tor-panel-title" }),
      html(doc, "p", { id: "sadim-tor-panel-detail" })
    );
    head.append(mark, words);

    let circuit = html(doc, "section", { id: "sadim-tor-circuit" });
    circuit.setAttribute("aria-labelledby", "sadim-tor-circuit-heading");
    circuit.append(
      html(doc, "h3", { id: "sadim-tor-circuit-heading" }),
      html(doc, "ol", { id: "sadim-tor-circuit-list" }),
      html(doc, "p", { id: "sadim-tor-circuit-note" })
    );

    let buttons = html(doc, "div", { className: "sadim-tor-panel-buttons" });
    let newCircuit = html(doc, "moz-button", { id: "sadim-tor-new-circuit" });
    let newIdentity = html(doc, "moz-button", { id: "sadim-tor-new-identity" });
    doc.l10n.setAttributes(newCircuit, "sadim-tor-new-circuit");
    doc.l10n.setAttributes(newIdentity, "sadim-tor-new-identity-button");
    buttons.append(newCircuit, newIdentity);

    let confirm = html(doc, "div", { id: "sadim-tor-identity-confirm", hidden: true });
    confirm.setAttribute("role", "group");
    let question = html(doc, "p", { id: "sadim-tor-identity-question" });
    doc.l10n.setAttributes(question, "sadim-tor-new-identity-confirm");
    confirm.setAttribute("aria-labelledby", question.id);
    let confirmButtons = html(doc, "div", { className: "sadim-tor-panel-buttons" });
    let go = html(doc, "moz-button", { id: "sadim-tor-identity-go", type: "primary" });
    let cancel = html(doc, "moz-button", { id: "sadim-tor-identity-cancel" });
    doc.l10n.setAttributes(go, "sadim-tor-new-identity-go");
    doc.l10n.setAttributes(cancel, "sadim-tor-cancel");
    confirmButtons.append(go, cancel);
    confirm.append(question, confirmButtons);

    let page = html(doc, "moz-button", { id: "sadim-tor-open-page", type: "ghost" });
    doc.l10n.setAttributes(page, "sadim-tor-open-settings");

    body.append(head, circuit, buttons, confirm, page);
    panel.append(body);
    doc.getElementById("mainPopupSet").append(panel);

    let indicator = () => doc.getElementById("sadim-tor-indicator");
    panel.addEventListener("popupshowing", () => {
      confirm.hidden = true;
      buttons.hidden = false;
      indicator()?.setAttribute("open", "true");
      indicator()?.setAttribute("aria-expanded", "true");
      this._fill(win).catch(e => console.error("Sadim Tor:", e));
    });
    panel.addEventListener("popuphiding", () => {
      indicator()?.removeAttribute("open");
      indicator()?.setAttribute("aria-expanded", "false");
    });
    newCircuit.addEventListener("click", () => {
      let site = siteOf(win.gBrowser.currentURI);
      TorProcess.newCircuitFor(site);
      win.gBrowser.reloadWithFlags(Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_CACHE);
      panel.hidePopup();
    });
    newIdentity.addEventListener("click", () => {
      buttons.hidden = true;
      confirm.hidden = false;
      go.focus();
    });
    cancel.addEventListener("click", () => {
      confirm.hidden = true;
      buttons.hidden = false;
      newIdentity.focus();
    });
    go.addEventListener("click", () => {
      panel.hidePopup();
      TorProcess.newIdentity().catch(e => console.error("Sadim Tor:", e));
    });
    page.addEventListener("click", () => {
      panel.hidePopup();
      win.switchToTabHavingURI("about:sadim-tor", true, {
        ignoreQueryString: true,
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
    });
  },

  openPanel(win) {
    let panel = win.document.getElementById("sadim-tor-panel");
    let anchor = win.document.getElementById("sadim-tor-indicator");
    panel?.openPopup(anchor, { position: "bottomleft topleft", triggerEvent: null });
  },

  /** The words and icon of the indicator, and of the panel when it is open. */
  update(win) {
    let button = win.document.getElementById("sadim-tor-indicator");
    if (!button) {
      return;
    }
    let state = TorProcess.status.state;
    let onion = state == "connected" && isOnionHost(currentHost(win));
    let id = onion
      ? "sadim-tor-indicator-onion"
      : state == "connected"
        ? "sadim-tor-indicator"
        : ["starting", "connecting"].includes(state)
          ? "sadim-tor-indicator-connecting"
          : "sadim-tor-indicator-offline";
    button.setAttribute("image", ICONS + (onion ? "onion.svg" : "tor-window.svg"));
    button.setAttribute("state", state);
    button.toggleAttribute("onion", onion);
    win.document.l10n.setAttributes(button, id);
    let panel = win.document.getElementById("sadim-tor-panel");
    if (panel?.state == "open") {
      // A failed fill is one log line, not an unhandled rejection (S-A1).
      this._fill(win).catch(e => console.error("Sadim Tor:", e));
    }
  },

  async _fill(win) {
    // One redraw at a time (S-T3). Two overlapping fills each emptied the list
    // and then appended their own hops, so the same relay showed twice; a fill
    // that is no longer the newest stops after its await.
    let token = (this._fillToken = (this._fillToken ?? 0) + 1);
    let doc = win.document;
    let s = TorProcess.status;
    let $ = id => doc.getElementById(id);
    let connected = s.state == "connected";
    let bridge = BRIDGE_NAMES[s.bridge];
    $("sadim-tor-panel-icon").src =
      ICONS + (connected ? "connected.svg" : ["blocked", "error"].includes(s.state) ? "error.svg" : "tor-window.svg");
    $("sadim-tor-panel-icon").setAttribute("state", s.state);
    doc.l10n.setAttributes(
      $("sadim-tor-panel-title"),
      connected
        ? "sadim-tor-panel-connected"
        : ["starting", "connecting"].includes(s.state)
          ? "sadim-tor-panel-connecting"
          : "sadim-tor-panel-offline"
    );
    let detail = $("sadim-tor-panel-detail");
    if (connected && s.bridge == "custom") {
      doc.l10n.setAttributes(detail, "sadim-tor-panel-via-custom");
    } else if (connected && bridge) {
      doc.l10n.setAttributes(detail, "sadim-tor-panel-via-bridge", { bridge });
    } else if (connected) {
      doc.l10n.setAttributes(detail, "sadim-tor-panel-direct");
    } else {
      doc.l10n.setAttributes(detail, "sadim-tor-panel-offline-detail");
    }

    let uri = win.gBrowser.currentURI;
    let host = "";
    try {
      host = uri.host;
    } catch (e) {}
    let site = host ? siteOf(uri) : "";
    let section = $("sadim-tor-circuit");
    let list = $("sadim-tor-circuit-list");
    let note = $("sadim-tor-circuit-note");
    section.hidden = !connected;
    $("sadim-tor-new-circuit").hidden = !connected || !site;
    $("sadim-tor-new-identity").hidden = !connected;
    if (!connected) {
      return;
    }
    list.replaceChildren();
    if (!site) {
      doc.l10n.setAttributes($("sadim-tor-circuit-heading"), "sadim-tor-circuit-heading-page");
      doc.l10n.setAttributes(note, "sadim-tor-circuit-none");
      return;
    }
    doc.l10n.setAttributes($("sadim-tor-circuit-heading"), "sadim-tor-circuit-heading", { site: host });
    let circuit = await TorProcess.circuitForSite(site).catch(() => null);
    if (token !== this._fillToken) {
      return;
    }
    // Emptied again: the list was cleared before the wait, and a newer fill may
    // have filled it since.
    list.replaceChildren();
    if (!circuit) {
      doc.l10n.setAttributes(note, "sadim-tor-circuit-wait");
      return;
    }
    let onion = isOnionHost(host);
    let hop = (l10nId, name, address, args) => {
      let li = html(doc, "li");
      let role = html(doc, "span", { className: "role" });
      doc.l10n.setAttributes(role, l10nId, args);
      li.append(role);
      if (name) {
        let relay = html(doc, "span", { className: "relay", dir: "ltr" });
        relay.textContent = address ? `${name} ${address}` : name;
        li.append(relay);
      }
      list.append(li);
    };
    hop("sadim-tor-hop-device");
    circuit.relays.forEach((relay, i) => {
      let last = i == circuit.relays.length - 1;
      if (i == 0 && circuit.bridge) {
        // A bridge's address stays off the screen: it is not public.
        hop("sadim-tor-hop-bridge", BRIDGE_NAMES[circuit.bridge] ?? "", "", {});
      } else if (i == 0) {
        hop("sadim-tor-hop-entry", relay.nickname, relay.address);
      } else if (last && !onion) {
        hop("sadim-tor-hop-exit", relay.nickname, relay.address);
      } else {
        hop(onion ? "sadim-tor-hop-relay" : "sadim-tor-hop-middle", relay.nickname, relay.address);
      }
    });
    let siteLi = html(doc, "li", { className: "site" });
    let siteName = html(doc, "span", { className: "relay", dir: "ltr" });
    siteName.textContent = host;
    siteLi.append(siteName);
    list.append(siteLi);
    doc.l10n.setAttributes(
      note,
      onion ? "sadim-tor-circuit-onion-note" : "sadim-tor-circuit-exit-note",
      { site: host }
    );
  },
};
