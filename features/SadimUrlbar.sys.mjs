/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's address bar, the parts the theme cannot draw alone (round 3,
 * internal redesign notes; research: internal urlbar notes). Set up for
 * every browser window by SadimFeatures.init:
 *
 * - The SShield button at the inline end of the field: SShield's shield and,
 *   beside it, how many requests SShield stopped on this page, as plain
 *   figures. Nothing for a page with nothing stopped, "Off" when SShield is
 *   off for the site or everywhere, and a menu (right click) to hide the
 *   number, since some people find a rising count distracting (Brave added the
 *   same switch, brave-browser#3121). A click opens the site panel, where
 *   SShield's switch and its counts live, under the button
 *   (patches/0165-sadim-urlbar-shield-anchor.patch). Counts come from
 *   SadimShield.record() and its "sadim-shield-counted" notice; nothing here
 *   reads a page.
 * - The line under the list: what Enter will do with the row that is chosen
 *   ("Search with Nour", "Open example.com", "Go to the open tab"), Alt+Enter
 *   for a new tab, and where the actions are (">" or F2). People press Enter
 *   on a completion they did not mean (internal urlbar notes, findings 4
 *   and 8); the line says it before they press.
 * - The default engine's mark on the list's first row when that row searches
 *   (Nour's mark by default), as the CSS variable --sadim-engine-icon.
 *
 * Styles: chrome://browser/skin/sadim/urlbar.css. Strings: features.ftl.
 */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SadimShield: "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  UrlbarUtils: "moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs",
});

/** Shows the number beside the shield; the user turns it off from the button's menu. */
export const COUNT_PREF = "sadim.urlbar.shieldCount";
const SHIELD_ENABLED_PREF = "sadim.shield.enabled";
// Arabic-Indic or Western digits for the tally (patches/0132).
const DIGITS_PREF = "sadim.regional.arabicIndicDigits";
/** More than this many shows as "99+", as Brave's badge does. */
export const COUNT_CAP = 99;

/**
 * The figures beside the shield: nothing for none, the number up to the cap,
 * then the cap and a plus, in the reader's digits: Arabic-Indic in an Arabic
 * interface unless turned off in Settings, Regional (owner, 2026-12-15), as
 * Services.locale.regionalPrefsLocales gives them (patches/0132).
 *
 * @param {number} count
 * @param {string|string[]} locale
 * @returns {string}
 */
export function tallyText(count, locale) {
  if (!(count > 0)) {
    return "";
  }
  const format = new Intl.NumberFormat(locale);
  return count > COUNT_CAP ? `${format.format(COUNT_CAP)}+` : format.format(count);
}

/** Everything SShield stopped on a page: every category and the rest. */
export function recordTotal(record) {
  if (!record) {
    return 0;
  }
  let total = record.other ?? 0;
  for (const value of Object.values(record.counts ?? {})) {
    total += value;
  }
  return total;
}

/**
 * The SShield button's state for a page.
 *
 * @param {object} options
 * @param {boolean} options.web Whether the page is a web page (http or https).
 * @param {boolean} options.enabled Whether SShield works (its switch is on and it has lists).
 * @param {boolean} options.siteOff Whether SShield is off for this site.
 * @returns {"hidden"|"off"|"on"}
 */
export function shieldState({ web, enabled, siteOff }) {
  if (!web) {
    return "hidden";
  }
  return enabled && !siteOff ? "on" : "off";
}

/**
 * What Enter does with a result, as a Fluent id and its arguments.
 *
 * @param {object|null} result A UrlbarResult (type, payload, source).
 * @param {object} types UrlbarUtils.RESULT_TYPE.
 * @param {string} defaultEngine The engine a search goes to when the result names none.
 * @returns {{id: string, args?: object}|null} null when Enter does nothing to describe.
 */
export function enterIntent(result, types, defaultEngine) {
  if (!result) {
    return null;
  }
  const payload = result.payload ?? {};
  switch (result.type) {
    case types.SEARCH:
      if (payload.providesSearchMode || payload.keywordOffer) {
        return { id: "sadim-urlbar-enter-search-mode", args: { engine: payload.engine || defaultEngine } };
      }
      return { id: "sadim-urlbar-enter-search", args: { engine: payload.engine || defaultEngine } };
    case types.TAB_SWITCH:
      return { id: "sadim-urlbar-enter-switch" };
    case types.REMOTE_TAB:
    case types.URL:
    case types.KEYWORD: {
      const host = hostOf(payload.url);
      return host ? { id: "sadim-urlbar-enter-visit", args: { host } } : { id: "sadim-urlbar-enter-open" };
    }
    case types.DYNAMIC:
      return { id: "sadim-urlbar-enter-action" };
    default:
      return null;
  }
}

/** The host a URL opens, without "www.", or "" for one with no host. */
export function hostOf(url) {
  try {
    const host = new URL(url).hostname;
    return host.startsWith("www.") ? host.slice(4) : host;
  } catch {
    return "";
  }
}

export const SadimUrlbar = {
  init(win) {
    if (!win.gURLBar || win.document.getElementById("sadim-shield-button")) {
      return;
    }
    // The SShield button's strings use the term -sshield-brand from SShield's own file.
    win.MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
    const shield = new ShieldButton(win);
    const footer = new EnterLine(win);
    const engine = new EngineMark(win);
    const band = new LoadingBand(win);
    if (Services.locale.isAppLocaleRTL) {
      dropAccessKeys(win, win.gURLBar?.querySelector(".searchmode-switcher-panel-list"));
    }
    win.addEventListener(
      "unload",
      () => {
        shield.uninit();
        footer.uninit();
        engine.uninit();
        band.uninit();
      },
      { once: true }
    );
  },
};

/**
 * The band under the field while a page loads (row أ7; owner, 2026-12-21: "في مشكلة ال loading مش باين في
 * الadress bar وخلي لونه رمادي احسن من لون المتصفح نفسه عشان شكله زبالة اوي"). The field's own wash
 * (urlbar.css, the ::after) says that a load is happening; it cannot say where to. This is the rest of the
 * treatment the 20 December comparison measured: the destination's host, an information glyph, a striped block
 * that creeps for as long as the load lasts, and Firefox's own reload-as-stop beside it (#reload-button[displaystop]
 * is the state, not the treatment - it was already true while nothing was drawn).
 *
 * The block never arrives: it creeps to 90% of the band and waits there, because a load has no total to be a share
 * of (owner, 2026-12-20: a determinate bar for a load with no fixed goal "makes no sense"). It never decreases, so it
 * reads as progress rather than as a spinner, and it is grey - the room's muted text - not the brand tone.
 *
 * It hangs from the field's bottom edge, out of the layout, so a load never moves the page by a pixel; and it is
 * hidden while the results panel is open, where the reader is looking at the list.
 */
class LoadingBand {
  constructor(win) {
    this.win = win;
    const doc = win.document;
    const urlbar = doc.getElementById("urlbar");
    if (!urlbar || doc.getElementById("urlbar-loading-band")) {
      return;
    }
    const html = (tag, className) => {
      const el = doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
      if (className) {
        el.className = className;
      }
      return el;
    };
    const band = html("div");
    band.id = "urlbar-loading-band";
    // The reload button's own label already says the page is loading; the band would say it twice to a screen
    // reader, and its host is the address the reader is on, which the field itself reads out.
    band.setAttribute("aria-hidden", "true");
    const info = html("span", "info");
    const destination = html("span", "destination");
    // A host is Latin, left to right in both languages, as #sadim-urlbar-host is (SadimTabs.sys.mjs).
    destination.dir = "ltr";
    const progress = html("span", "progress");
    band.append(info, destination, progress);
    urlbar.append(band);
    this.band = band;
    this.destination = destination;
    win.gBrowser.addProgressListener(this);
    this.listening = true;
  }

  uninit() {
    if (this.listening) {
      this.win.gBrowser.removeProgressListener(this);
      this.listening = false;
    }
  }

  onLocationChange(webProgress) {
    if (webProgress?.isTopLevel) {
      this.name();
    }
  }

  onStateChange(webProgress) {
    if (!webProgress?.isTopLevel) {
      return;
    }
    // isLoadingDocument is the same state #reload-button[displaystop] shows, read from the object that owns it, so
    // the band and the stop cannot disagree about whether a load is running.
    if (webProgress.isLoadingDocument) {
      this.name();
      this.band.toggleAttribute("loading", true);
    } else {
      this.band.toggleAttribute("loading", false);
    }
  }

  /** The host the load is going to, with its port: displayHost drops the port and a local page needs it. */
  name() {
    let host = "";
    try {
      host = this.win.gBrowser.currentURI.host;
    } catch {}
    this.destination.textContent = host;
  }
}

/**
 * Arabic: no access keys in the address bar's engine menu. Firefox underlines
 * a letter of each item, a Latin one in an engine's name or an Arabic one that
 * the line cuts through where letters join (owner, 2026-12-13). The menu still
 * works with the arrow keys and Enter. The items are rebuilt each time it
 * opens, so the observer takes the keys off as they come.
 *
 * @param {Window} win
 * @param {?Element} list The menu's panel-list.
 */
function dropAccessKeys(win, list) {
  if (!list) {
    return;
  }
  const strip = () => {
    for (const item of list.querySelectorAll("[accesskey]")) {
      item.removeAttribute("accesskey");
    }
  };
  new win.MutationObserver(strip).observe(list, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["accesskey"],
  });
  strip();
}

/** The SShield button in the address bar, with the page's count. */
class ShieldButton {
  constructor(win) {
    this.win = win;
    const doc = win.document;
    this.pending = false;

    const box = doc.createXULElement("hbox");
    box.id = "sadim-shield-button";
    box.className = "urlbar-page-action";
    box.setAttribute("role", "button");
    box.setAttribute("align", "center");
    box.setAttribute("context", "sadim-shield-button-menu");
    box.hidden = true;
    const icon = doc.createXULElement("image");
    icon.className = "urlbar-icon";
    const tally = doc.createXULElement("label");
    tally.id = "sadim-shield-tally";
    // The figures are read out with the button's label, which says what they count.
    tally.setAttribute("aria-hidden", "true");
    const offLabel = doc.createXULElement("label");
    offLabel.id = "sadim-shield-off-label";
    offLabel.setAttribute("aria-hidden", "true");
    doc.l10n.setAttributes(offLabel, "sadim-urlbar-shield-off-label");
    box.append(icon, tally, offLabel);
    // At the very end of the field, after the bookmark star (Brave puts Shields there too).
    doc.getElementById("page-action-buttons").append(box);
    this.box = box;
    this.tally = tally;
    this.offLabel = offLabel;

    const menu = doc.createXULElement("menupopup");
    menu.id = "sadim-shield-button-menu";
    const showCount = doc.createXULElement("menuitem");
    showCount.id = "sadim-shield-button-show-count";
    showCount.setAttribute("type", "checkbox");
    doc.l10n.setAttributes(showCount, "sadim-urlbar-shield-show-count");
    showCount.addEventListener("command", () =>
      Services.prefs.setBoolPref(COUNT_PREF, showCount.hasAttribute("checked"))
    );
    const settings = doc.createXULElement("menuitem");
    settings.id = "sadim-shield-button-settings";
    // Saqr Icons' gear before the words (urlbar.css), as Sadim's other menus.
    settings.className = "menuitem-iconic";
    doc.l10n.setAttributes(settings, "sadim-urlbar-shield-settings");
    settings.addEventListener("command", () => win.openPreferences("sadimShield"));
    menu.append(showCount, settings);
    menu.addEventListener("popupshowing", () =>
      showCount.toggleAttribute("checked", Services.prefs.getBoolPref(COUNT_PREF, true))
    );
    doc.getElementById("mainPopupSet").append(menu);
    this.menu = menu;

    box.addEventListener("click", this);
    box.addEventListener("keypress", this);
    win.gBrowser.tabContainer.addEventListener("TabSelect", this);
    win.gBrowser.addProgressListener(this);
    for (const topic of ["sadim-shield-counted", "sadim-shield-checked", "sadim-shield-installed", "perm-changed"]) {
      Services.obs.addObserver(this, topic);
    }
    Services.prefs.addObserver(COUNT_PREF, this);
    Services.prefs.addObserver(SHIELD_ENABLED_PREF, this);
    Services.prefs.addObserver(DIGITS_PREF, this);
    this.update();
  }

  uninit() {
    this.win.gBrowser.removeProgressListener(this);
    for (const topic of ["sadim-shield-counted", "sadim-shield-checked", "sadim-shield-installed", "perm-changed"]) {
      Services.obs.removeObserver(this, topic);
    }
    Services.prefs.removeObserver(COUNT_PREF, this);
    Services.prefs.removeObserver(SHIELD_ENABLED_PREF, this);
    Services.prefs.removeObserver(DIGITS_PREF, this);
  }

  // nsIWebProgressListener, for the selected tab only (addProgressListener).
  onLocationChange(webProgress) {
    if (webProgress.isTopLevel) {
      this.update();
    }
  }

  QueryInterface = ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]);

  observe(subject, topic, data) {
    if (topic == "sadim-shield-counted" && data != String(this.win.gBrowser.selectedBrowser.browserId)) {
      return;
    }
    if (topic == "perm-changed") {
      const perm = subject?.QueryInterface?.(Ci.nsIPermission);
      if (perm && perm.type != "sadim-shield") {
        return;
      }
    }
    this.schedule();
  }

  handleEvent(event) {
    switch (event.type) {
      case "TabSelect":
        this.update();
        break;
      case "click":
      case "keypress":
        if (
          (event.type == "click" && event.button != 0) ||
          (event.type == "keypress" && event.key != "Enter" && event.key != " ")
        ) {
          return;
        }
        event.stopPropagation();
        // The shield's own panel (owner, 2026-12-21): the site panel keeps the connection, the cookies and the
        // site's settings, and the shield answers what it stopped. The site panel is the fallback only if SShield's
        // panel is not loaded, so the button always opens something.
        if (this.win.gSadimShieldPanel) {
          this.win.gSadimShieldPanel.open(this.box, event);
        } else {
          this.win.gTrustPanelHandler.showPopup({ event, reason: "sadimShieldButton", anchor: this.box });
        }
        break;
    }
  }

  /** Counting can come in bursts while a page loads: one update per frame. */
  schedule() {
    if (this.pending) {
      return;
    }
    this.pending = true;
    this.win.requestAnimationFrame(() => {
      this.pending = false;
      this.update();
    });
  }

  update() {
    const browser = this.win.gBrowser.selectedBrowser;
    const uri = browser.currentURI;
    const web = uri?.schemeIs("https") || uri?.schemeIs("http");
    let siteOff = false;
    let total = 0;
    // Off when switched off or when it has no lists yet: it stops nothing then.
    let enabled = false;
    if (web) {
      try {
        enabled = lazy.SadimShield.active;
        siteOff = lazy.SadimShield.siteState(browser.contentPrincipal).off;
        total = recordTotal(lazy.SadimShield.record(browser));
      } catch (e) {
        console.error(e);
      }
    }
    const state = shieldState({ web, enabled, siteOff });
    const box = this.box;
    box.hidden = state == "hidden";
    if (box.hidden) {
      return;
    }
    box.setAttribute("state", state);
    const doc = this.win.document;
    this.offLabel.hidden = state != "off";
    if (state == "off") {
      box.removeAttribute("counted");
      this.tally.value = "";
      doc.l10n.setAttributes(box, siteOff ? "sadim-urlbar-shield-site-off" : "sadim-urlbar-shield-off");
      return;
    }
    // The figures are set here, not by Fluent, so they change without a round trip.
    const showCount = Services.prefs.getBoolPref(COUNT_PREF, true);
    const text = showCount ? tallyText(total, Services.locale.regionalPrefsLocales) : "";
    this.tally.value = text;
    box.toggleAttribute("counted", !!text);
    doc.l10n.setAttributes(box, "sadim-urlbar-shield", { count: total });
  }
}

/** The line under the address bar's list: what Enter does now. */
class EnterLine {
  constructor(win) {
    this.win = win;
    const doc = win.document;
    const view = win.gURLBar.view;
    this.view = view;
    this.pending = false;

    const html = (tag, attrs = {}, ...children) => {
      const el = doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
      for (const [name, value] of Object.entries(attrs)) {
        el.setAttribute(name, value);
      }
      el.append(...children);
      return el;
    };
    const key = (text, l10nId) =>
      html("kbd", l10nId ? { class: "sadim-urlbar-key", "data-l10n-id": l10nId } : { class: "sadim-urlbar-key" }, text);
    this.what = html("span", { class: "sadim-urlbar-enter-what" });
    this.now = html("span", { class: "sadim-urlbar-enter-now" }, key("", "sadim-urlbar-key-enter"), this.what);
    this.newTab = html(
      "span",
      { class: "sadim-urlbar-enter-newtab" },
      key("", "sadim-urlbar-key-alt-enter"),
      html("span", { "data-l10n-id": "sadim-urlbar-enter-newtab" })
    );
    const actions = html(
      "span",
      { class: "sadim-urlbar-enter-actions" },
      key(">"),
      key("F2"),
      html("span", { "data-l10n-id": "sadim-urlbar-enter-actions" })
    );
    // Read out by nothing: a screen reader already hears each row and its action.
    const line = html(
      "div",
      { class: "sadim-urlbar-enter", "aria-hidden": "true" },
      this.now,
      html("span", { class: "sadim-urlbar-enter-more" }, this.newTab, actions)
    );
    view.panel.append(line);
    this.line = line;

    // The list redraws its rows in place and marks the chosen one "selected".
    this.observer = new win.MutationObserver(() => this.schedule());
    this.rows = view.panel.querySelector(".urlbarView-results");
    this.observer.observe(this.rows, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["selected", "type", "hidden"],
    });
    this.update();
  }

  uninit() {
    this.observer.disconnect();
  }

  schedule() {
    if (this.pending) {
      return;
    }
    this.pending = true;
    this.win.requestAnimationFrame(() => {
      this.pending = false;
      this.update();
    });
  }

  defaultEngineName() {
    const search = lazy.SearchService;
    // Asked before the search service is ready, it logs an error; the row's own engine fills in until then.
    if (!search.hasSuccessfullyInitialized) {
      return "";
    }
    const engine = lazy.PrivateBrowsingUtils.isWindowPrivate(this.win)
      ? search.defaultPrivateEngine
      : search.defaultEngine;
    return engine?.name ?? "";
  }

  update() {
    const doc = this.win.document;
    // Mark the first row when it is the result Enter takes with nothing chosen (the "heuristic" row), so
    // urlbar.css can show the engine's mark on it.
    for (const row of this.rows.children) {
      row.toggleAttribute("sadim-heuristic", !!row.result?.heuristic && !row.hidden);
    }
    let intent = null;
    try {
      intent = enterIntent(this.view.selectedResult, lazy.UrlbarUtils.RESULT_TYPE, this.defaultEngineName());
    } catch (e) {
      console.error(e);
    }
    this.now.hidden = !intent;
    this.newTab.hidden = !intent || intent.id == "sadim-urlbar-enter-action" || intent.id == "sadim-urlbar-enter-switch";
    if (intent) {
      doc.l10n.setAttributes(this.what, intent.id, intent.args);
    }
  }
}

/** The default engine's icon, for the list's first row when it searches. */
class EngineMark {
  constructor(win) {
    this.win = win;
    Services.obs.addObserver(this, "browser-search-engine-modified");
    this.update();
  }

  uninit() {
    Services.obs.removeObserver(this, "browser-search-engine-modified");
  }

  observe(subject, topic, data) {
    if (data == "engine-default" || data == "engine-default-private" || data == "engine-icon-changed") {
      this.update();
    }
  }

  async update() {
    try {
      await lazy.SearchService.promiseInitialized;
      const engine = lazy.PrivateBrowsingUtils.isWindowPrivate(this.win)
        ? lazy.SearchService.defaultPrivateEngine
        : lazy.SearchService.defaultEngine;
      const icon = await engine?.getIconURL(16);
      const urlbar = this.win.gURLBar;
      if (icon) {
        urlbar.style.setProperty("--sadim-engine-icon", `url("${icon.replace(/"/g, "%22")}")`);
      } else {
        urlbar.style.removeProperty("--sadim-engine-icon");
      }
    } catch (e) {
      console.error(e);
    }
  }
}
