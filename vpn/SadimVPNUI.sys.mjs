/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The VPN button in the toolbar and its panel. The button shows the state of
// the connection the selected tab uses (off, connecting, connected, not
// connected); the panel says which connection that is, where the exit is, and
// lets the user choose the connection for this window, this tab's container,
// private windows or all tabs.

import { INHERIT, OFF } from "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs";
import {
  CHANGED_TOPIC,
  SadimVPN,
  Status,
} from "moz-src:///browser/components/sadimvpn/SadimVPN.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContextualIdentityService:
    "resource://gre/modules/ContextualIdentityService.sys.mjs",
  CustomizableUI:
    "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
});

const WIDGET_ID = "sadim-vpn-button";
const VIEW_ID = "PanelUI-sadim-vpn";
const FTL = "browser/sadim-vpn.ftl";
const STYLE = "chrome://browser/skin/sadimvpn/sadim-vpn.css";
// Set once Sadim has put the button in the toolbar, so a user who removes it
// keeps it removed.
const PLACED_PREF = "sadim.vpn.buttonPlaced";

function countryName(code) {
  if (!code) {
    return "";
  }
  try {
    return Services.intl.getRegionDisplayNames(undefined, [code])[0] || code;
  } catch {
    return code;
  }
}

class SadimVPNUIClass {
  #inited = false;
  #styled = new WeakSet();
  // The scope the panel edits in each window, until the panel closes.
  #panelScope = new WeakMap();

  init() {
    if (this.#inited) {
      return;
    }
    this.#inited = true;
    lazy.CustomizableUI.createWidget({
      id: WIDGET_ID,
      type: "view",
      viewId: VIEW_ID,
      l10nId: "sadim-vpn-button-off",
      onBeforeCreated: doc => this.#prepareWindow(doc),
      onCreated: node => this.#onCreated(node),
      onViewShowing: event => this.#onViewShowing(event),
      onViewHiding: event => this.#panelScope.delete(event.target.ownerDocument.defaultView),
    });
    Services.obs.addObserver(this, CHANGED_TOPIC);
    SadimVPN.ready?.then(() => this.#maybePlace()).catch(console.error);
  }

  observe(_subject, topic) {
    if (topic != CHANGED_TOPIC) {
      return;
    }
    this.#maybePlace();
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      this.#update(win);
    }
  }

  /** The first connection the user adds puts the button in the toolbar. */
  #maybePlace() {
    if (
      !SadimVPN.connections.length ||
      Services.prefs.getBoolPref(PLACED_PREF, false)
    ) {
      return;
    }
    Services.prefs.setBoolPref(PLACED_PREF, true);
    if (!lazy.CustomizableUI.getPlacementOfWidget(WIDGET_ID)) {
      lazy.CustomizableUI.addWidgetToArea(
        WIDGET_ID,
        lazy.CustomizableUI.AREA_NAVBAR
      );
    }
  }

  /** Strings, styles and the empty panelview, once per window. */
  #prepareWindow(doc) {
    let win = doc.defaultView;
    if (this.#styled.has(win)) {
      return;
    }
    this.#styled.add(win);
    win.MozXULElement.insertFTLIfNeeded(FTL);
    win.windowUtils.loadSheetUsingURIString(STYLE, win.windowUtils.AUTHOR_SHEET);

    let template = doc.getElementById("appMenu-viewCache");
    if (!doc.getElementById(VIEW_ID) && !template?.content.getElementById(VIEW_ID)) {
      let view = doc.createXULElement("panelview");
      view.id = VIEW_ID;
      view.className = "PanelUI-subView";
      view.setAttribute("mainview-with-header", "true");
      view.setAttribute("has-custom-header", "true");
      let header = doc.createXULElement("hbox");
      header.className = "panel-header";
      let h1 = doc.createElement("h1");
      let title = doc.createElement("span");
      doc.l10n.setAttributes(title, "sadim-vpn-panel-title");
      h1.append(title);
      header.append(h1);
      let body = doc.createXULElement("vbox");
      body.className = "panel-subview-body sadim-vpn-body";
      let footer = doc.createXULElement("toolbarbutton");
      footer.id = "sadim-vpn-settings";
      footer.className = "subviewbutton panel-subview-footer-button";
      doc.l10n.setAttributes(footer, "sadim-vpn-settings-button");
      footer.addEventListener("command", e =>
        this.#openSettings(e.target.ownerDocument.defaultView)
      );
      view.append(
        header,
        doc.createXULElement("toolbarseparator"),
        body,
        doc.createXULElement("toolbarseparator"),
        footer
      );
      (template ? template.content : doc.documentElement).append(view);
    }

    win.gBrowser.tabContainer.addEventListener("TabSelect", () =>
      this.#update(win)
    );
  }

  #onCreated(node) {
    // The node is not in the window yet, so forWindow() cannot find it.
    this.#update(node.ownerDocument.defaultView, node);
  }

  #openSettings(win) {
    let view = win.document.getElementById(VIEW_ID);
    if (view) {
      lazy.CustomizableUI.hidePanelForNode(view);
    }
    win.openPreferences("paneSadimVpn");
  }

  // What the selected tab uses.

  #context(win) {
    let tab = win.gBrowser?.selectedTab;
    let userContextId = tab?.userContextId || 0;
    let isPrivate = lazy.PrivateBrowsingUtils.isWindowPrivate(win);
    let { id, scope } = SadimVPN.effective(win, userContextId, isPrivate);
    let connection = id
      ? SadimVPN.connections.find(c => c.id == id) || null
      : null;
    let state = id ? SadimVPN.state(id) : { status: Status.OFF };
    return { userContextId, isPrivate, scope, connection, state };
  }

  #update(
    win,
    node = lazy.CustomizableUI.getWidget(WIDGET_ID)?.forWindow(win)?.node
  ) {
    if (win.closed) {
      return;
    }
    let ctx = this.#context(win);
    let status = ctx.connection ? ctx.state.status : Status.OFF;
    if (node) {
      node.setAttribute("sadimvpn-status", status);
      let name = ctx.connection?.name ?? "";
      let country = countryName(ctx.state.exit?.country);
      let id = {
        [Status.OFF]: "sadim-vpn-button-off",
        [Status.CONNECTING]: "sadim-vpn-button-connecting",
        [Status.ON]: country ? "sadim-vpn-button-on-country" : "sadim-vpn-button-on",
        [Status.FAILED]: "sadim-vpn-button-failed",
      }[status];
      win.document.l10n.setAttributes(node, id, { name, country });
    }
    let view = win.document.getElementById(VIEW_ID);
    if (view?.closest("panel")?.state == "open") {
      this.#render(view);
    }
  }

  // The panel.

  #onViewShowing(event) {
    let view = event.target;
    let win = view.ownerDocument.defaultView;
    this.#panelScope.set(win, this.#context(win).scope);
    this.#render(view, true);
  }

  /** The rule the panel edits for a scope, and how to change it. */
  #rule(win, scope, ctx) {
    let rules = SadimVPN.rules;
    switch (scope) {
      case "window":
        return {
          value: SadimVPN.windowRule(win) ?? INHERIT,
          set: v => SadimVPN.setWindowRule(win, v),
        };
      case "container":
        return {
          value: rules.containers[ctx.userContextId] ?? INHERIT,
          set: v => SadimVPN.setRule(ctx.userContextId, v),
        };
      case "private":
        return {
          value: rules.private ?? INHERIT,
          set: v => SadimVPN.setRule("private", v),
        };
      default:
        return {
          value: rules.profile ?? OFF,
          set: v => SadimVPN.setRule("profile", v),
        };
    }
  }

  #render(view, rebuildChoices = false) {
    let doc = view.ownerDocument;
    let win = doc.defaultView;
    let body = view.querySelector(".sadim-vpn-body");
    if (!body) {
      return;
    }
    let ctx = this.#context(win);
    let connections = SadimVPN.connections;
    let signature = JSON.stringify([
      connections.map(c => [c.id, c.name]),
      this.#panelScope.get(win),
      ctx.userContextId,
      SadimVPN.rules,
      SadimVPN.windowRule(win) ?? null,
    ]);
    let status = body.querySelector(".sadim-vpn-status") || this.#statusBlock(doc);
    this.#fillStatus(status, ctx);
    if (!rebuildChoices && body.getAttribute("signature") == signature) {
      return;
    }
    body.setAttribute("signature", signature);
    let parts = [status];
    if (!connections.length) {
      parts.push(this.#emptyBlock(doc));
    } else {
      parts.push(this.#choiceBlock(doc, win, ctx, connections));
    }
    body.replaceChildren(...parts);
  }

  #statusBlock(doc) {
    let block = doc.createElement("div");
    block.className = "sadim-vpn-status";
    block.setAttribute("role", "status");
    let icon = doc.createElement("div");
    icon.className = "sadim-vpn-status-icon";
    let text = doc.createElement("div");
    text.className = "sadim-vpn-status-text";
    let title = doc.createElement("p");
    title.className = "sadim-vpn-status-title";
    let detail = doc.createElement("p");
    detail.className = "sadim-vpn-status-detail";
    let reason = doc.createElement("p");
    reason.className = "sadim-vpn-status-reason";
    let reconnect = doc.createElement("moz-button");
    reconnect.className = "sadim-vpn-reconnect";
    reconnect.setAttribute("size", "small");
    reconnect.setAttribute(
      "iconsrc",
      "chrome://browser/skin/sadimvpn/refresh-cw.svg"
    );
    doc.l10n.setAttributes(reconnect, "sadim-vpn-reconnect-button");
    reconnect.addEventListener("click", () => {
      let { connection } = this.#context(doc.defaultView);
      if (connection) {
        SadimVPN.reconnect(connection.id).catch(e => {
          console.error(e);
          this.#update(doc.defaultView);
        });
      }
    });
    text.append(title, detail, reason, reconnect);
    block.append(icon, text);
    return block;
  }

  #fillStatus(block, ctx) {
    let doc = block.ownerDocument;
    let status = ctx.connection ? ctx.state.status : Status.OFF;
    block.setAttribute("status", status);
    let name = ctx.connection?.name ?? "";
    let title = block.querySelector(".sadim-vpn-status-title");
    let detail = block.querySelector(".sadim-vpn-status-detail");
    let reason = block.querySelector(".sadim-vpn-status-reason");
    let reconnect = block.querySelector(".sadim-vpn-reconnect");
    doc.l10n.setAttributes(title, `sadim-vpn-status-${status}`, { name });
    detail.hidden = false;
    reason.hidden = true;
    reconnect.hidden = status != Status.FAILED;
    switch (status) {
      case Status.OFF:
        doc.l10n.setAttributes(detail, "sadim-vpn-status-off-detail");
        break;
      case Status.CONNECTING:
        detail.hidden = true;
        break;
      case Status.ON:
        if (ctx.state.exit?.country) {
          doc.l10n.setAttributes(detail, "sadim-vpn-status-exit", {
            country: countryName(ctx.state.exit.country),
          });
        } else {
          doc.l10n.setAttributes(detail, "sadim-vpn-status-exit-hidden");
        }
        break;
      case Status.FAILED:
        doc.l10n.setAttributes(detail, "sadim-vpn-status-blocked");
        reason.hidden = false;
        doc.l10n.setAttributes(
          reason,
          `sadim-vpn-error-${ctx.state.error || "unknown"}`
        );
        break;
    }
  }

  #emptyBlock(doc) {
    let block = doc.createElement("div");
    block.className = "sadim-vpn-empty";
    let text = doc.createElement("p");
    doc.l10n.setAttributes(text, "sadim-vpn-empty");
    let add = doc.createElement("moz-button");
    add.setAttribute("type", "primary");
    doc.l10n.setAttributes(add, "sadim-vpn-empty-button");
    add.addEventListener("click", () => this.#openSettings(doc.defaultView));
    block.append(text, add);
    return block;
  }

  #choiceBlock(doc, win, ctx, connections) {
    let block = doc.createElement("div");
    block.className = "sadim-vpn-choices";

    let scopes = ["window"];
    if (ctx.userContextId) {
      scopes.push("container");
    }
    if (ctx.isPrivate) {
      scopes.push("private");
    }
    scopes.push("profile");
    let scope = this.#panelScope.get(win);
    if (!scopes.includes(scope)) {
      scope = ctx.scope;
      this.#panelScope.set(win, scope);
    }

    let select = doc.createElement("moz-select");
    select.className = "sadim-vpn-scope";
    doc.l10n.setAttributes(select, "sadim-vpn-scope-select");
    for (let s of scopes) {
      let option = doc.createElement("moz-option");
      option.setAttribute("value", s);
      let args = {};
      if (s == "container") {
        args.name = lazy.ContextualIdentityService.getUserContextLabel(
          ctx.userContextId
        );
      }
      doc.l10n.setAttributes(option, `sadim-vpn-scope-${s}`, args);
      select.append(option);
    }
    select.setAttribute("value", scope);
    select.addEventListener("change", () => {
      this.#panelScope.set(win, select.value);
      this.#render(select.closest("panelview"), true);
    });

    let rule = this.#rule(win, scope, ctx);
    let group = doc.createElement("moz-radio-group");
    group.className = "sadim-vpn-choice";
    group.setAttribute("name", "sadim-vpn-choice");
    doc.l10n.setAttributes(group, "sadim-vpn-choice-group");
    let addRadio = (value, l10nId, label) => {
      let radio = doc.createElement("moz-radio");
      radio.setAttribute("value", value);
      if (l10nId) {
        doc.l10n.setAttributes(radio, l10nId);
      } else {
        radio.setAttribute("label", label);
      }
      group.append(radio);
    };
    if (scope != "profile") {
      addRadio(INHERIT, "sadim-vpn-choice-inherit");
    }
    addRadio(OFF, "sadim-vpn-choice-off");
    for (let c of connections) {
      addRadio(c.id, null, c.name);
    }
    group.setAttribute("value", rule.value);
    group.addEventListener("change", () =>
      rule.set(group.value).catch(e => {
        console.error(e);
        this.#render(group.closest("panelview"), true);
      })
    );

    block.append(select, group);
    if (scope == "window") {
      let note = doc.createElement("p");
      note.className = "sadim-vpn-note";
      doc.l10n.setAttributes(note, "sadim-vpn-scope-window-note");
      block.append(note);
    }
    return block;
  }
}

export const SadimVPNUI = new SadimVPNUIClass();
