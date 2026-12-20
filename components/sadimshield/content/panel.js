/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The site panel's one protection area (Firefox's trust panel), led by
 * SShield: one status line (what SShield blocked on this page, or that it
 * blocked nothing), the counts by category and the hosts, the switch for this
 * site, Firefox's tracking protection as a quiet row under it, Firefox's hint
 * for a broken site said once, and SShield's settings. Loaded into every
 * browser window by browser-main.js (patches/0160-sadim-shield.patch), after
 * privacy/chrome/sitePanel.js; strings in browser/sadim/shield.ftl.
 * docs/SHIELD.md section 7.
 *
 * The panel shows the area whichever button opens it. Firefox's own
 * protection headline ("Sadim is protecting you") is hidden and its tracking
 * protection section and tracker count are moved into the area, so the panel
 * states protection once (owner, 2026-12-15). Firefox still fills those
 * elements by id (browser-trustPanel.js), so moving them keeps them working.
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
 * While SShield blocks on the page, Firefox's own "trackers blocked" count is
 * hidden (panel.css, the popup's sadim-shield-on attribute): it counts only
 * what Firefox's tracking protection stopped, so it would contradict
 * SShield's count on its button.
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
  CATEGORIES: ["ads", "trackers", "harmful", "annoyances", "fixes", "dangerous"],
  HOSTS_SHOWN: 8,

  _built: false,

  init() {
    let { SadimShield } = ChromeUtils.importESModule(this.MODULE);
    this.shield = SadimShield;
    this.fingerprinting = ChromeUtils.importESModule(this.FINGERPRINTING).SadimShieldFingerprinting;
    window.windowUtils.loadSheetUsingURIString(this.STYLE, window.windowUtils.AUTHOR_SHEET);
    window.addEventListener("popupshowing", this, true);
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
    let panel = this._el("trustpanel-popup");
    if (
      this._built &&
      panel?.state == "open" &&
      (topic == "sadim-shield-installed" || data == String(gBrowser.selectedBrowser.browserId))
    ) {
      this.update();
    }
  },

  handleEvent(event) {
    if (event.type == "popupshowing" && event.target.id == "trustpanel-popup") {
      this._build();
      this.update();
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
    let anchor = this._el("trustpanel-toggle-section");
    if (!anchor) {
      return;
    }
    MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
    let rows = this.CATEGORIES.map(
      c => `<html:div class="sadim-shield-count" data-category="${c}" hidden="true">
              <html:span class="sadim-shield-count-label" data-l10n-id="sadim-shield-category-${c}"/>
              <html:span class="sadim-shield-count-value"/>
            </html:div>`
    ).join("");
    // In the tracking protection section's place, after the header's line
    // (privacy/chrome/sitePanel.js) and before the "This site" section.
    anchor.before(
      MozXULElement.parseXULToFragment(`
        <vbox id="sadim-shield-section" role="group" aria-labelledby="sadim-shield-header">
          <hbox id="sadim-shield-heading" align="center">
            <image id="sadim-shield-mark" role="presentation"
                   src="chrome://browser/content/sadimshield/sshield-icon.svg"/>
            <label id="sadim-shield-header" class="trustpanel-header" role="heading" aria-level="2"
                   data-l10n-id="sadim-shield-header"/>
          </hbox>
          <html:p id="sadim-shield-note" class="sadim-shield-note"/>
          <html:div id="sadim-shield-counts" role="list">${rows}</html:div>
          <html:p id="sadim-shield-cleaned" class="sadim-shield-note" hidden="true"/>
          <html:ul id="sadim-shield-hosts" data-l10n-id="sadim-shield-hosts" data-l10n-attrs="aria-label"/>
          <html:moz-toggle id="sadim-shield-site" data-l10n-id="sadim-shield-site-on"
                           data-l10n-attrs="label, description"/>
          <html:moz-toggle id="sadim-shield-fingerprinting-site" data-l10n-id="sadim-shield-fingerprinting-site"
                           data-l10n-attrs="label, description" hidden="true"/>
        </vbox>
        <vbox id="sadim-shield-actions">
          <toolbarbutton id="sadim-shield-keep-off" class="subviewbutton"
                         data-l10n-id="sadim-shield-keep-off" hidden="true"/>
          <toolbarbutton id="sadim-shield-show-hidden" class="subviewbutton"
                         data-l10n-id="sadim-shield-show-hidden" hidden="true"/>
          <toolbarbutton id="sadim-shield-settings" class="subviewbutton"
                         data-l10n-id="sadim-shield-settings"/>
        </vbox>`)
    );
    // Firefox's tracker count goes under SShield's counts, and its tracking
    // protection section (switch, then the hint for a broken site) under
    // SShield's switch: one area, one hint.
    let section = this._el("sadim-shield-section");
    let blocker = this._el("trustpanel-blocker-section");
    if (blocker) {
      this._el("sadim-shield-hosts").after(blocker);
    }
    section.append(anchor);
    for (let row of this._el("sadim-shield-counts").children) {
      row.setAttribute("role", "listitem");
    }
    this._el("sadim-shield-site").addEventListener("toggle", this);
    this._el("sadim-shield-fingerprinting-site").addEventListener("toggle", this);
    for (let id of ["sadim-shield-keep-off", "sadim-shield-show-hidden", "sadim-shield-settings"]) {
      this._el(id).addEventListener("command", this);
    }
    this._built = true;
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
    keepOff.hidden = true;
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
    let { off, until } = this.shield.siteState(browser.contentPrincipal);
    toggle.pressed = !off;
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
    this._note("sadim-shield-blocked", { count: digits.format(total + record.other) });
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

  _hidePanel() {
    PanelMultiView.hidePopup(this._el("trustpanel-popup"));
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
