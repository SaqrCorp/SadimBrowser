/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Sadim's controls for one site, added to Firefox's site panel (the trust
 * panel the shield in the address bar opens) below its protection area
 * (components/sadimshield/content/panel.js, which moves Firefox's tracking
 * protection switch into that area): scripts, HTTPS, forgetting the site on
 * close, the site's permissions and a reset. Loaded into every browser window by browser-main.js
 * (patches/0080-sadim-privacy-panel.patch); strings in
 * browser/sadim/privacy.ftl; styles in chrome://browser/skin/sadim/privacy-panel.css.
 *
 * Firefox builds the panel from a template the first time it opens, so the
 * section is added on the first popupshowing and refreshed on every one.
 */

"use strict";

// eslint-disable-next-line no-unused-vars
var gSadimSitePanel = {
  MODULE: "chrome://browser/content/sadim/privacy/SadimPrivacy.sys.mjs",
  STYLE: "chrome://browser/skin/sadim/privacy-panel.css",

  _built: false,

  init() {
    let { SadimPrivacy } = ChromeUtils.importESModule(this.MODULE);
    this.privacy = SadimPrivacy;
    this.privacy.init();
    window.windowUtils.loadSheetUsingURIString(
      this.STYLE,
      window.windowUtils.AUTHOR_SHEET
    );
    window.addEventListener("popupshowing", this, true);
  },

  handleEvent(event) {
    if (event.type == "popupshowing") {
      if (event.target.id == "trustpanel-popup") {
        this._build();
        this.update();
      }
    } else if (event.type == "toggle") {
      this._onToggle(event.target);
    } else if (event.type == "command") {
      this._onClick(event);
    }
  },

  _el(id) {
    return document.getElementById(id);
  },

  _build() {
    if (this._built) {
      return;
    }
    let anchor = this._el("trustpanel-toggle-section");
    if (!anchor) {
      return;
    }
    MozXULElement.insertFTLIfNeeded("browser/sadim/privacy.ftl");
    anchor.after(
      MozXULElement.parseXULToFragment(`
        <toolbarseparator id="sadim-site-separator"/>
        <vbox id="sadim-site-section" role="group" aria-labelledby="sadim-site-header">
          <label id="sadim-site-header" class="trustpanel-header" role="heading" aria-level="2"
                 data-l10n-id="sadim-privacy-site-header"/>
          <html:moz-toggle id="sadim-site-scripts" data-l10n-id="sadim-privacy-scripts"
                           data-l10n-attrs="label, description"/>
          <html:moz-toggle id="sadim-site-https" data-l10n-id="sadim-privacy-https"
                           data-l10n-attrs="label, description"/>
          <html:moz-toggle id="sadim-site-forget" data-l10n-id="sadim-privacy-forget"
                           data-l10n-attrs="label, description"/>
        </vbox>
        <vbox id="sadim-site-actions">
          <toolbarbutton id="sadim-site-permissions" class="subviewbutton"/>
          <toolbarbutton id="sadim-site-reset" class="subviewbutton"
                         data-l10n-id="sadim-privacy-reset"/>
          <label id="sadim-site-status" role="status" aria-live="polite"/>
        </vbox>`)
    );
    // The header ends with a line, as the protections panel's does, instead
    // of a filled card (theme/browser/themes/shared/sadim/privacy-panel.css).
    this._el("trustpanel-graphic-section")?.after(
      MozXULElement.parseXULToFragment(`<toolbarseparator id="sadim-header-separator"/>`)
    );
    // Firefox's filled primary button becomes a plain text button, like the
    // rows below it.
    this._el("trustpanel-blocker-see-all")?.setAttribute("type", "ghost");
    for (let id of ["sadim-site-scripts", "sadim-site-https", "sadim-site-forget"]) {
      this._el(id).addEventListener("toggle", this);
    }
    for (let id of ["sadim-site-permissions", "sadim-site-reset"]) {
      this._el(id).addEventListener("command", this);
    }
    this._built = true;
  },

  /** Whether the controls apply to the page in the selected tab. */
  _applies(browser) {
    let principal = browser.contentPrincipal;
    if (!principal?.isContentPrincipal || !principal.URI) {
      return false;
    }
    let scheme = principal.URI.scheme;
    // Error pages (no connection, certificate, HTTPS-Only) have Firefox's own
    // actions; the rules for the site wait until it loads.
    let doc = browser.documentURI;
    let errorPage = doc?.schemeIs("about") && doc.filePath.endsWith("error");
    return (scheme == "http" || scheme == "https") && !errorPage;
  },

  _httpsOnlyActive() {
    return (
      Services.prefs.getBoolPref("dom.security.https_only_mode", false) ||
      (PrivateBrowsingUtils.isWindowPrivate(window) &&
        Services.prefs.getBoolPref("dom.security.https_only_mode_pbm", false))
    );
  },

  update() {
    if (!this._built) {
      return;
    }
    let browser = gBrowser.selectedBrowser;
    let applies = this._applies(browser);
    this._el("sadim-site-separator").hidden = !applies;
    this._el("sadim-site-section").hidden = !applies;
    this._el("sadim-site-actions").hidden = !applies;
    this._say(null);
    if (!applies) {
      return;
    }
    let principal = browser.contentPrincipal;
    let isPrivate = PrivateBrowsingUtils.isWindowPrivate(window);

    let scripts = this._el("sadim-site-scripts");
    scripts.hidden = !this.privacy.scriptRulesAvailable;
    scripts.pressed = this.privacy.scriptsAllowed(principal);

    let https = this._el("sadim-site-https");
    https.hidden = !this._httpsOnlyActive();
    https.pressed = this.privacy.httpsUpgraded(principal);

    // A private window forgets every site when it closes.
    let forget = this._el("sadim-site-forget");
    forget.hidden = isPrivate;
    forget.pressed = !isPrivate && this.privacy.forgetOnClose(principal);

    // With permissions, the row opens Firefox's permission panel, which lists
    // each one with its own remove button; without, it only says so.
    let count = this.privacy.sitePermissions(browser).length;
    let permissions = this._el("sadim-site-permissions");
    // $count picks the plural form; $shown is the figure in the reader's digits, Arabic-Indic in Arabic (patches/0132),
    // which Fluent would write in Western digits.
    let shown = new Intl.NumberFormat(Services.locale.regionalPrefsLocales).format(count);
    document.l10n.setAttributes(permissions, "sadim-privacy-permissions", { count, shown });
    permissions.disabled = count == 0;
    permissions.classList.toggle("subviewbutton-nav", count > 0);
  },

  /** Announce a result in the status line, or clear it. */
  _say(l10nId) {
    let status = this._el("sadim-site-status");
    if (!l10nId) {
      status.removeAttribute("data-l10n-id");
      status.textContent = "";
      return;
    }
    document.l10n.setAttributes(status, l10nId);
  },

  _hidePanel() {
    PanelMultiView.hidePopup(this._el("trustpanel-popup"));
  },

  _onToggle(toggle) {
    let principal = gBrowser.selectedBrowser.contentPrincipal;
    try {
      if (toggle.id == "sadim-site-scripts") {
        this.privacy.setScriptsAllowed(principal, toggle.pressed);
      } else if (toggle.id == "sadim-site-https") {
        this.privacy.setHttpsUpgraded(principal, toggle.pressed);
      } else if (toggle.id == "sadim-site-forget") {
        this.privacy.setForgetOnClose(principal, toggle.pressed);
        // Takes effect when Sadim closes: nothing to reload.
        this._say(
          toggle.pressed ? "sadim-privacy-forget-on" : "sadim-privacy-forget-off"
        );
        return;
      }
    } catch (e) {
      console.error("Sadim: could not save the site rule", e);
      toggle.pressed = !toggle.pressed;
      this._say("sadim-privacy-save-error");
      return;
    }
    // Scripts and HTTPS apply to the next load, as Firefox's own switch does.
    this._hidePanel();
    BrowserCommands.reloadSkipCache();
  },

  _onClick(event) {
    let id = event.currentTarget.id;
    let browser = gBrowser.selectedBrowser;
    if (id == "sadim-site-permissions") {
      this._hidePanel();
      gPermissionPanel.openPopup(event);
    } else if (id == "sadim-site-reset") {
      try {
        this.privacy.resetSite(browser);
      } catch (e) {
        console.error("Sadim: could not reset the site", e);
        this._say("sadim-privacy-save-error");
        return;
      }
      this.update();
      this._say("sadim-privacy-reset-done");
      BrowserCommands.reloadSkipCache();
    }
  },
};

gSadimSitePanel.init();
