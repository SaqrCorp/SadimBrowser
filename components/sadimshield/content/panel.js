/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield's own panel, and one question: is the shield up for this site, and what did it stop?
 * The site panel (Firefox's trust panel) answers the other one: the connection, the cookies, the site's
 * permissions and its settings.
 *
 * The split is the owner's, 2026-12-21, with Brave's two controls as the reference: a shield on the right of the
 * address field with a panel of its own, and the site information on the left with its own panel. Two controls that
 * open one panel that mixes a block count, per-site switches, the tracker list and the site's settings is the defect
 * he photographed over egyptindependent.com (his item 6).
 *
 * What the shield panel holds, in this order: the site's name, the switch for this site (Brave's "Shields up for
 * this site"), one status line (what SShield stopped on the page, or that it stopped nothing), "Advanced options"
 * with the counts by category, the hosts, the addresses cleaned of tracking parameters and the fingerprinting
 * switch, the actions (keep it off, show the elements the person hid, SShield's settings), and the line that says
 * what to do when a site breaks.
 *
 * Firefox's own protection headline ("Sadim is protecting you") stays hidden in the site panel, which no longer
 * says anything about protection; its tracking protection row and its tracker count stay where Firefox put them, in
 * the site panel, because Firefox refreshes those two when that panel opens and cannot be asked to refresh them in
 * ours. Loaded into every browser window by browser-main.js (patches/0160-sadim-shield.patch), after
 * privacy/chrome/sitePanel.js; strings in browser/sadim/shield.ftl. docs/SHIELD.md section 7.
 *
 * Under the counts, how many addresses SShield cleaned of tracking parameters
 * on the page; cleaning is no block, so it is not in the status line's count.
 *
 * "Hide this element", in the page's context menu, hides the element under
 * the pointer on the site from then on (SadimShieldParent.pick). The panel's
 * "Show hidden elements (N)" brings the site's back and reloads.
 *
 * Turning the switch off pauses SShield on the site for an hour and reloads.
 * A bar then asks whether the site works now: "No" turns SShield back on,
 * since SShield was not the cause. While paused, the panel says until when
 * and offers to keep it off.
 *
 * While SShield counts on the page, the site panel shows SShield's own figure in
 * the place of Firefox's "trackers blocked" count (panel.css, the popup's
 * sadim-shield-on attribute): Firefox's counts only what its tracking protection
 * stopped, so beside SShield's number it can only contradict it. The figure is
 * the same one the shield panel and the shield button show, from the same record
 * (SadimShield.record).
 *
 * With fingerprinting protection on (Settings, SShield; off by default), a
 * second switch under SShield's turns it off for the site, or back on, and
 * reloads once Gecko has the change (SadimShieldFingerprinting.sys.mjs,
 * docs/SHIELD.md section 13). It is apart from SShield's switch: pausing
 * SShield on a site leaves fingerprinting protection on there.
 */

"use strict";

// eslint-disable-next-line no-unused-vars
var gSadimShieldPanel = {
  MODULE: "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs",
  FINGERPRINTING: "moz-src:///browser/components/sadimshield/SadimShieldFingerprinting.sys.mjs",
  STYLE: "chrome://browser/content/sadimshield/panel.css",
  PANEL_ID: "sadim-shield-popup",
  CATEGORIES: ["ads", "trackers", "harmful", "annoyances", "fixes", "dangerous"],
  HOSTS_SHOWN: 8,

  _built: false,

  init() {
    let { SadimShield } = ChromeUtils.importESModule(this.MODULE);
    this.shield = SadimShield;
    this.fingerprinting = ChromeUtils.importESModule(this.FINGERPRINTING).SadimShieldFingerprinting;
    window.windowUtils.loadSheetUsingURIString(this.STYLE, window.windowUtils.AUTHOR_SHEET);
    window.addEventListener("popupshowing", this, true);
    // Firefox fills its own tracker count when the site panel opens; SShield's row goes in after it.
    window.addEventListener("popupshown", this, true);
    for (let topic of ["sadim-shield-counted", "sadim-shield-installed"]) {
      Services.obs.addObserver(this, topic);
    }
    window.addEventListener(
      "unload",
      () => {
        for (let topic of ["sadim-shield-counted", "sadim-shield-installed"]) {
          Services.obs.removeObserver(this, topic);
        }
      },
      { once: true }
    );
    // After browser-context.js's DOMContentLoaded listener has added its own
    // popupshowing listener, which makes gContextMenu, so ours runs after it.
    window.addEventListener("load", () => this._addHideItem(), { once: true });
  },

  /** The context menu's "Hide this element", before the page source items. */
  _addHideItem() {
    let menu = this._el("contentAreaContextMenu");
    let before = this._el("inspect-separator");
    if (!menu || !before) {
      return;
    }
    MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
    let item = document.createXULElement("menuitem");
    item.id = "sadim-shield-hide-element";
    item.hidden = true;
    document.l10n.setAttributes(item, "sadim-shield-hide-element");
    before.before(item);
    menu.addEventListener("popupshowing", event => {
      if (event.target == menu) {
        // On the top page only: what is hidden belongs to the site the panel
        // shows, and Show hidden elements can bring it back.
        let context = window.gContextMenu;
        item.hidden =
          !context?.browser ||
          context.inFrame ||
          context.onTextInput ||
          context.onEditable ||
          !this._blocking(context.browser);
      }
    });
    item.addEventListener("command", () => {
      let { actor, targetIdentifier } = window.gContextMenu ?? {};
      try {
        actor.manager
          .getActor("SadimShield")
          .pick(targetIdentifier)
          .catch(e => console.error("SShield: the element was not hidden", e));
      } catch (e) {
        console.error("SShield: the element was not hidden", e);
      }
    });
  },

  observe(subject, topic, data) {
    // Keep an open panel's counts current, and its state once SShield's lists
    // are installed (that notification names no browser).
    let open = [this.PANEL_ID, "trustpanel-popup"].some(id => this._el(id)?.state == "open");
    if (
      this._built &&
      open &&
      (topic == "sadim-shield-installed" || data == String(gBrowser.selectedBrowser.browserId))
    ) {
      this.update();
    }
  },

  handleEvent(event) {
    if (event.type == "popupshowing" && event.target.id == this.PANEL_ID) {
      this._build();
      this._fillHost();
      this.update();
    } else if (event.type == "popupshowing" && event.target.id == "trustpanel-popup") {
      // The site panel no longer carries the shield's area; it has to hide Firefox's protection headline there, and
      // Firefox's own tracker count with it: that count is only what Firefox's tracking protection stopped, so on a
      // page where SShield stopped some it says "0 Trackers blocked" beside SShield's figure. Both attributes are set
      // here, not only in update(): update() runs when the shield's own panel opens, and the site panel is usually
      // the one opened first. Measured on build 153.9.0.1a0, 2026-12-22.
      let popup = this._el("trustpanel-popup");
      let browser = gBrowser.selectedBrowser;
      popup?.toggleAttribute("sadim-shield-area", this._applies(browser));
      popup?.toggleAttribute("sadim-shield-on", this._blocking(browser));
      this._fillSiteCount(browser);
    } else if (event.type == "popupshown" && event.target.id == "trustpanel-popup") {
      // Again once Firefox has filled the row: its count goes, SShield's takes its place.
      this._fillSiteCount(gBrowser.selectedBrowser);
    } else if (event.type == "command" && event.currentTarget.id == "sadim-shield-advanced") {
      this._toggleAdvanced();
    } else if (event.type == "command" && event.currentTarget.id == "sadim-shield-popup-close") {
      this._hidePanel();
    } else if (event.type == "toggle" && event.currentTarget.id == "sadim-shield-fingerprinting-site") {
      this._onFingerprintingToggle(event.currentTarget);
    } else if (event.type == "toggle") {
      this._onToggle(event.target);
    } else if (event.type == "command") {
      this._onCommand(event.currentTarget.id);
    }
  },

  _el(id) {
    return document.getElementById(id);
  },

  _build() {
    if (this._built) {
      return;
    }
    MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
    this._buildPanel();
    let rows = this.CATEGORIES.map(
      c => `<html:div class="sadim-shield-count" data-category="${c}" hidden="true">
              <html:span class="sadim-shield-count-label" data-l10n-id="sadim-shield-category-${c}"/>
              <html:span class="sadim-shield-count-value"/>
            </html:div>`
    ).join("");
    // The advanced box holds what Brave keeps behind "Advanced options": the counts by category, the addresses cleaned
    // of tracking parameters, the hosts (the only place the product says what SShield actually stopped) and the
    // fingerprinting switch. The site's switch and the one status line stay above it, which is the whole panel's
    // answer to "is the shield up here, and how much did it stop" (owner, 2026-12-21).
    this._el("sadim-shield-advanced-box").append(
      MozXULElement.parseXULToFragment(`
        <html:div id="sadim-shield-counts" role="list">${rows}</html:div>
        <html:p id="sadim-shield-cleaned" class="sadim-shield-note" hidden="true"/>
        <html:ul id="sadim-shield-hosts" data-l10n-id="sadim-shield-hosts" data-l10n-attrs="aria-label"/>
        <html:moz-toggle id="sadim-shield-fingerprinting-site" data-l10n-id="sadim-shield-fingerprinting-site"
                         data-l10n-attrs="label, description" hidden="true"/>`)
    );
    for (let row of this._el("sadim-shield-counts").children) {
      row.setAttribute("role", "listitem");
    }
    this._el("sadim-shield-site").addEventListener("toggle", this);
    this._el("sadim-shield-fingerprinting-site").addEventListener("toggle", this);
    for (let id of ["sadim-shield-keep-off", "sadim-shield-filter-anyway", "sadim-shield-show-hidden", "sadim-shield-settings"]) {
      this._el(id).addEventListener("command", this);
    }
    this._built = true;
  },

  /** The panel itself: once per window, in the popup set, closed and reused as Firefox's own panels are. */
  _buildPanel() {
    if (this._el(this.PANEL_ID)) {
      return;
    }
    let popupSet = this._el("mainPopupSet") ?? document.documentElement;
    popupSet.append(
      MozXULElement.parseXULToFragment(`
        <panel id="sadim-shield-popup" class="panel-no-padding" type="arrow" role="alertdialog"
               noautofocus="true" orient="vertical" position="bottomright topright">
          <panelmultiview id="sadim-shield-popup-multiView" mainViewId="sadim-shield-popup-mainView">
            <panelview id="sadim-shield-popup-mainView" class="PanelUI-subView" role="document">
              <vbox id="sadim-shield-popup-box">
                <hbox id="sadim-shield-popup-head" align="center">
                  <image id="sadim-shield-mark" role="presentation"
                         src="chrome://browser/content/sadimshield/sshield-icon.svg"/>
                  <label id="sadim-shield-header" data-l10n-id="sadim-shield-header"/>
                  <label id="sadim-shield-popup-host" crop="end" flex="1"/>
                  <toolbarbutton id="sadim-shield-popup-close" class="close-icon"
                                 data-l10n-id="sadim-shield-popup-close"/>
                </hbox>
                <vbox id="sadim-shield-section" role="group" aria-labelledby="sadim-shield-popup-host">
                  <html:moz-toggle id="sadim-shield-site" data-l10n-id="sadim-shield-site-on"
                                   data-l10n-attrs="label, description"/>
                  <html:p id="sadim-shield-note" class="sadim-shield-note"/>
                  <toolbarbutton id="sadim-shield-advanced" class="sadim-shield-advanced subviewbutton subviewbutton-nav"
                                 data-l10n-id="sadim-shield-advanced" aria-expanded="false"/>
                  <vbox id="sadim-shield-advanced-box" hidden="true"/>
                </vbox>
                <vbox id="sadim-shield-actions">
                  <toolbarbutton id="sadim-shield-keep-off" class="subviewbutton"
                                 data-l10n-id="sadim-shield-keep-off" hidden="true"/>
                  <toolbarbutton id="sadim-shield-filter-anyway" class="subviewbutton"
                                 data-l10n-id="sadim-shield-filter-anyway" hidden="true"/>
                  <toolbarbutton id="sadim-shield-show-hidden" class="subviewbutton"
                                 data-l10n-id="sadim-shield-show-hidden" hidden="true"/>
                  <toolbarbutton id="sadim-shield-settings" class="subviewbutton"
                                 data-l10n-id="sadim-shield-settings"/>
                </vbox>
                <html:p id="sadim-shield-popup-hint" class="sadim-shield-note"
                        data-l10n-id="sadim-shield-broken-hint"/>
              </vbox>
            </panelview>
          </panelmultiview>
        </panel>`)
    );
    for (let id of ["sadim-shield-advanced", "sadim-shield-popup-close"]) {
      this._el(id).addEventListener("command", this);
    }
  },

  /** Opens the shield panel under its button in the address field. */
  open(anchor, event) {
    this._build();
    this._fillHost();
    this.update();
    let panel = this._el(this.PANEL_ID);
    if (!panel || panel.state == "open") {
      return;
    }
    // Through PanelMultiView, not panel.openPopup: the panel's content is a <panelview>, and only PanelMultiView's
    // own openPopup shows the main view (it sets [visible] on it, and panelUI-shared.css collapses a panelview that
    // is not [visible]). Opened directly, the panel reached state=open with a 2x2 box and painted nothing while its
    // content was built and correct: build 153.9.0.1a0, measured 2026-12-22.
    // The options object, not the old positional arguments: in ESR 153 PanelMultiView.openPopup is
    // (anchor, options, ...) and hands `options` straight to the panel's own openPopup, so a position string passed in
    // that slot is dropped, the trigger event is dropped with it, and the main view is never marked visible. Measured
    // on build 153.9.0.1a0, 2026-12-30: the shipped call left the panel at state "showing", 2x2 pixels, panelview
    // [visible] false; this call on the same window left it open at 342x238 with the view visible.
    PanelMultiView.openPopup(panel, anchor, {
      position: "bottomright topright",
      x: 0,
      y: 4,
      isContextMenu: false,
      allowEvents: false,
      triggerEvent: event,
    }).catch(e => console.error("SShield: the panel did not open", e));
  },

  /** Everything SShield stopped on the page: the figure on the button, in the shield panel and in the site panel. */
  _blockedTotal(record) {
    let total = 0;
    for (let category of this.CATEGORIES) {
      total += record?.counts?.[category] ?? 0;
    }
    return total + (record?.other ?? 0);
  },

  /**
   * SShield's own count in the site panel, in the place Firefox's tracker count was: one number for the page, the
   * same one the shield panel and the shield button show, from the same record (owner, 2026-12-22). Firefox's own
   * count is hidden there by panel.css while SShield counts, since it only counts what Firefox's tracking
   * protection stopped and would contradict this one (build 153.9.0.1a0: 0 there, 2 on the button).
   */
  _fillSiteCount(browser) {
    let section = this._el("trustpanel-blocker-section");
    if (!section) {
      return;
    }
    let row = this._el("sadim-shield-blocker-count");
    if (!row) {
      MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
      row = document.createXULElement("label");
      row.id = "sadim-shield-blocker-count";
      row.className = "trustpanel-header";
      row.hidden = true;
      section.append(row);
    }
    if (!this._blocking(browser)) {
      row.hidden = true;
      return;
    }
    let record = this.shield.record(browser);
    let total = this._blockedTotal(record);
    row.hidden = false;
    if (total == 0) {
      document.l10n.setAttributes(row, "sadim-shield-nothing");
      return;
    }
    let digits = new Intl.NumberFormat(Services.locale.regionalPrefsLocales);
    document.l10n.setAttributes(row, "sadim-shield-blocked", { count: digits.format(total) });
  },

  /** The site's name at the top of the panel: what the answer below is about. */
  _fillHost() {
    let label = this._el("sadim-shield-popup-host");
    if (!label) {
      return;
    }
    let uri = gBrowser.selectedBrowser.currentURI;
    label.textContent = uri?.displayHost || uri?.spec || "";
    label.setAttribute("tooltiptext", uri?.spec || "");
  },

  /** "Advanced options": the counts, the hosts and the rest, one click down (owner, 2026-12-21). */
  _toggleAdvanced() {
    let button = this._el("sadim-shield-advanced");
    let box = this._el("sadim-shield-advanced-box");
    if (!button || !box) {
      return;
    }
    let open = box.hidden;
    box.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    this._el(this.PANEL_ID).closest("panel")?.adjustArrowPosition?.();
  },

  _applies(browser) {
    let principal = browser.contentPrincipal;
    let scheme = principal?.isContentPrincipal ? principal.URI?.scheme : "";
    return scheme == "http" || scheme == "https";
  },

  _note(l10nId, args) {
    let note = this._el("sadim-shield-note");
    if (!l10nId) {
      note.removeAttribute("data-l10n-id");
      note.textContent = "";
      note.hidden = true;
      return;
    }
    note.hidden = false;
    document.l10n.setAttributes(note, l10nId, args);
  },

  /** Whether SShield blocks on this tab's page now: on everywhere, its lists loaded, not off for the site. */
  _blocking(browser) {
    return (
      this._applies(browser) &&
      Services.prefs.getBoolPref("sadim.shield.enabled", true) &&
      this.shield.active &&
      !this.shield.siteState(browser.contentPrincipal).off
    );
  },

  update() {
    if (!this._built) {
      return;
    }
    let browser = gBrowser.selectedBrowser;
    this._el("trustpanel-popup")?.toggleAttribute("sadim-shield-on", this._blocking(browser));
    let applies = this._applies(browser);
    // Firefox's headline goes only where the area shows (panel.css).
    this._el("trustpanel-popup")?.toggleAttribute("sadim-shield-area", applies);
    for (let id of ["sadim-shield-section", "sadim-shield-actions"]) {
      this._el(id).hidden = !applies;
    }
    if (!applies) {
      return;
    }
    let toggle = this._el("sadim-shield-site");
    let keepOff = this._el("sadim-shield-keep-off");
    let filterAnyway = this._el("sadim-shield-filter-anyway");
    keepOff.hidden = true;
    filterAnyway.hidden = true;
    this._showCounts(null);
    this._showHidden(browser);
    this._showFingerprinting(browser);

    if (!Services.prefs.getBoolPref("sadim.shield.enabled", true)) {
      toggle.hidden = true;
      this._note("sadim-shield-off-everywhere");
      return;
    }
    toggle.hidden = false;
    if (!this.shield.active) {
      toggle.disabled = true;
      toggle.pressed = true;
      this._note("sadim-shield-no-lists");
      return;
    }
    toggle.disabled = false;
    let { state, off, until } = this.shield.siteState(browser.contentPrincipal);
    toggle.pressed = !off;
    // Only a site with an exception can have it refused: that is the third
    // state, and it is offered where the exception is.
    filterAnyway.hidden = state != "allow";
    if (off) {
      document.l10n.setAttributes(toggle, "sadim-shield-site-off");
      if (until) {
        this._note("sadim-shield-paused-until", { time: until });
        keepOff.hidden = false;
      } else {
        this._note("sadim-shield-off-here");
      }
      return;
    }
    document.l10n.setAttributes(
      toggle,
      this.shield.level == "strict" ? "sadim-shield-site-on-strict" : "sadim-shield-site-on"
    );
    if (state == "noop") {
      // Filtered here, and recorded: the exception was refused for this site.
      this._note("sadim-shield-filtered-here");
    }
    this._showCounts(this.shield.record(browser));
  },

  _showCounts(record) {
    let counts = this._el("sadim-shield-counts");
    let hosts = this._el("sadim-shield-hosts");
    hosts.replaceChildren();
    let total = 0;
    // In the reader's digits: Arabic-Indic in an Arabic interface unless turned off in Settings, Regional (owner,
    // 2026-12-15; patches/0132). Fluent would format with the app locale, "ar", in Western digits.
    let digits = new Intl.NumberFormat(Services.locale.regionalPrefsLocales);
    for (let row of counts.children) {
      let n = record?.counts[row.dataset.category] ?? 0;
      total += n;
      row.hidden = n == 0;
      document.l10n.setAttributes(row.lastElementChild, "sadim-shield-count", { count: digits.format(n) });
    }
    counts.hidden = !record || total == 0;
    let cleaned = this._el("sadim-shield-cleaned");
    cleaned.hidden = !record?.cleaned;
    if (record?.cleaned) {
      document.l10n.setAttributes(cleaned, "sadim-shield-cleaned", { count: digits.format(record.cleaned) });
    }
    if (!record) {
      return;
    }
    if (total + record.other == 0) {
      this._note("sadim-shield-nothing");
      hosts.hidden = true;
      return;
    }
    // The status line: everything SShield stopped, the number on its button.
    this._note("sadim-shield-blocked", { count: digits.format(this._blockedTotal(record)) });
    let top = [...record.hosts].sort((a, b) => b[1] - a[1]).slice(0, this.HOSTS_SHOWN);
    for (let [host] of top) {
      let li = document.createElementNS("http://www.w3.org/1999/xhtml", "li");
      // Host names stay left to right inside Arabic text.
      li.setAttribute("dir", "ltr");
      li.textContent = host;
      hosts.append(li);
    }
    hosts.hidden = top.length == 0;
  },

  /** "Show hidden elements (N)", when the person hid any on the site. */
  _showHidden(browser) {
    let button = this._el("sadim-shield-show-hidden");
    let principal = browser.contentPrincipal;
    // The count waits for hidden.json; by then the panel may show another page.
    this.shield
      .hiddenCount(principal)
      .then(n => {
        if (gBrowser.selectedBrowser != browser || !browser.contentPrincipal.equals(principal)) {
          return;
        }
        button.hidden = n == 0;
        if (n) {
          let digits = new Intl.NumberFormat(Services.locale.regionalPrefsLocales);
          document.l10n.setAttributes(button, "sadim-shield-show-hidden", { count: digits.format(n) });
        }
      })
      .catch(e => console.error("SShield: hidden elements not counted", e));
  },

  /** Fingerprinting protection's switch for the site, while the protection is on. */
  _showFingerprinting(browser) {
    let toggle = this._el("sadim-shield-fingerprinting-site");
    let principal = browser.contentPrincipal;
    // The Tor window resists fingerprinting itself, so the protection never
    // applies there (SadimShieldFingerprinting.sys.mjs, TOR_PREF). Say so and
    // leave the switch out: it would change nothing in this window.
    if (Services.prefs.getBoolPref("sadim.tor.window.instance", false)) {
      toggle.hidden = false;
      toggle.disabled = true;
      toggle.pressed = false;
      document.l10n.setAttributes(toggle, "sadim-shield-fingerprinting-tor");
      return;
    }
    toggle.hidden = !this.fingerprinting.canChange(principal);
    if (toggle.hidden) {
      return;
    }
    // Whether it takes a click is _onFingerprintingToggle's to say: a panel
    // opened again while a change is written takes no second one.
    let off = this.fingerprinting.siteOff(principal);
    toggle.pressed = !off;
    document.l10n.setAttributes(
      toggle,
      off ? "sadim-shield-fingerprinting-site-off" : "sadim-shield-fingerprinting-site"
    );
  },

  /** Closes whichever of the two panels is open: the shield's own, or the site panel it left (2026-12-21). */
  _hidePanel() {
    for (let id of [this.PANEL_ID, "trustpanel-popup"]) {
      let panel = this._el(id);
      if (panel?.state == "open") {
        PanelMultiView.hidePopup(panel);
      }
    }
  },

  _onToggle(toggle) {
    let browser = gBrowser.selectedBrowser;
    let principal = browser.contentPrincipal;
    try {
      if (toggle.pressed) {
        this.shield.resumeSite(principal);
      } else {
        this.shield.pauseSite(principal);
      }
    } catch (e) {
      console.error("SShield: could not change the site setting", e);
      toggle.pressed = !toggle.pressed;
      this._note("sadim-shield-save-error");
      return;
    }
    this.shield.forgetTab(browser);
    this._hidePanel();
    if (toggle.pressed) {
      this._reload(browser);
    } else {
      // The bar first, so it is there to outlive the reload.
      this._askWorking(browser, principal).finally(() => this._reload(browser));
    }
  },

  _onFingerprintingToggle(toggle) {
    let browser = gBrowser.selectedBrowser;
    let principal = browser.contentPrincipal;
    let off = !toggle.pressed;
    let written;
    // One change at a time: no second click until this one has settled, in
    // this panel or in the panel opened again.
    toggle.disabled = true;
    try {
      written = this.fingerprinting.setSiteOff(principal, off);
    } catch (e) {
      console.error("SShield: could not change the site setting", e);
      toggle.pressed = off;
      toggle.disabled = false;
      this._note("sadim-shield-save-error");
      return;
    }
    // A page gets its exceptions when it loads: reload once Gecko has them.
    written.then(
      () => {
        toggle.disabled = false;
        this._hidePanel();
        this._reload(browser);
      },
      () => {
        // Gecko does not have them, and setSiteOff put the permissions back
        // as they were: say so, and show the choice as it is stored.
        toggle.disabled = false;
        this._showFingerprinting(gBrowser.selectedBrowser);
        this._note("sadim-shield-save-error");
      }
    );
  },

  _reload(browser) {
    browser.reloadWithFlags(
      Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_CACHE | Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_PROXY
    );
  },

  /** After turning SShield off on a site: did that fix it? */
  async _askWorking(browser, principal) {
    let box = gBrowser.getNotificationBox(browser);
    box.getNotificationWithValue("sadim-shield-working")?.close();
    let bar = await box.appendNotification(
      "sadim-shield-working",
      {
        label: { "l10n-id": "sadim-shield-working" },
        priority: box.PRIORITY_INFO_LOW,
      },
      [
        { "l10n-id": "sadim-shield-working-yes", callback: () => false },
        {
          "l10n-id": "sadim-shield-working-no",
          callback: () => {
            this.shield.resumeSite(principal);
            this._reload(browser);
            return false;
          },
        },
      ]
    );
    // A bar goes away when the page changes; this one stays through the
    // reload that follows it and goes with the next page.
    bar.persistence = 1;
  },

  _onCommand(id) {
    let browser = gBrowser.selectedBrowser;
    if (id == "sadim-shield-keep-off") {
      try {
        this.shield.pauseSite(browser.contentPrincipal, { always: true });
      } catch (e) {
        console.error("SShield: could not change the site setting", e);
        this._note("sadim-shield-save-error");
        return;
      }
      this.update();
    } else if (id == "sadim-shield-filter-anyway") {
      try {
        this.shield.setSiteState(browser.contentPrincipal, "noop");
      } catch (e) {
        console.error("SShield: could not change the site setting", e);
        this._note("sadim-shield-save-error");
        return;
      }
      this.shield.forgetTab(browser);
      this._hidePanel();
      this._reload(browser);
    } else if (id == "sadim-shield-show-hidden") {
      this._hidePanel();
      this.shield
        .showHidden(browser.contentPrincipal)
        .then(() => this._reload(browser))
        .catch(e => console.error("SShield: hidden elements not shown", e));
    } else if (id == "sadim-shield-settings") {
      this._hidePanel();
      openPreferences("sadimShield");
    }
  },
};

gSadimShieldPanel.init();
