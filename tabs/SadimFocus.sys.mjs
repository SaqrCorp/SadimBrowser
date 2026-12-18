/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Focus mode (owner, 2026-12-17; the internal focus-mode decision, the spec in
 * internal compact-focus-mode notes section 4). It replaces
 * compact mode. While sadim.focus.enabled is true, every window with a
 * toolbar gives the page the window: the tab strip or the sidebar hides and
 * the toolbar thins to one 24 px line (tabs/tabs.css, "Focus mode"). The
 * window's root gets [sadim-focus] while it is on and [sadim-focus-grown]
 * while the full frame is out over the page.
 *
 * - The compact line (owner, 2026-12-17, second round; initLine): at rest no
 *   field, only the page's host, 12 px and centred, with the shield beside it
 *   in the accent colour when something was blocked; the tab-count chip at the
 *   line's start and the main menu at its end. Back and reload come in at the
 *   start while the pointer is within 120 px of it or keyboard focus reaches
 *   them ([sadim-focus-near]). A load draws a 1 px line along the bottom edge
 *   in place of reload and stop ([sadim-focus-loading]). The page's title
 *   shows for 2 s after a load, then gives way to the host
 *   ([sadim-focus-title]). A click on the host, Ctrl+L, Alt+D, F6 or typing on
 *   the new tab unfolds the field from the host to the line's width in 150 ms
 *   with the address selected ([sadim-focus-unfolded]); Escape, leaving it or
 *   going to a page folds it back.
 *
 * - Grow: the pointer resting on the line's empty space or address
 *   (sadim.focus.revealDelay, 200 ms; off with sadim.focus.revealOnLine),
 *   Ctrl+Alt+Z (macOS Control+Z, Firefox's sidebar key) which keeps it out,
 *   focus moving into the tab strip or the sidebar (F6, Tab), and, opt-in in
 *   the sidebar layout, the pointer resting at the sidebar's edge
 *   (sadim.focus.revealOnEdge).
 * - Hide: sadim.focus.hideDelay (300 ms) after the pointer leaves the frame,
 *   never while focus is in it, a menu or panel opened from it is open, a tab
 *   is being dragged or a permission prompt waits; at once on Escape (resting
 *   on the line then grows nothing until the pointer has left it) or when the
 *   page takes focus.
 * - On and off: Ctrl+Shift+F (macOS Control+Shift+F, reserved so a page
 *   cannot take it), the line's leave button, the tab, page and toolbar
 *   context menus, View, the F2 actions list (features/SadimQuickActions)
 *   and Settings (sadim-tabs-settings.mjs). Never turned on by Sadim itself.
 * - The chip opens Firefox's list of all tabs under it, the tab shelf.
 * - A hint under the line the first time, once per profile
 *   (sadim.focus.hintShown), with no timer.
 *
 * Nothing here listens to web pages: the keys and the pointer are read from
 * the window's own chrome.
 */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import {
  FOCUS_DELAYS,
  FOCUS_LINE,
  PREFS,
  atRevealEdge,
  clampDelay,
  focusActive,
  focusHost,
  loadFraction,
  nearLineStart,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  SadimShield: "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs",
  ShortcutUtils: "resource://gre/modules/ShortcutUtils.sys.mjs",
});

const HTML = "http://www.w3.org/1999/xhtml";
const SHIELD = "chrome://browser/skin/sadim/privacy/shield-check.svg";
const SHIELD_OFF = "chrome://browser/skin/sadim/privacy/shield-off.svg";

export const FOCUS_KEY_ID = "key_sadimFocus";

/** The menus that carry the "Focus mode" checkbox, each after the item named, or at the end. */
const MENUS = [
  ["tabContextMenu", "context_sadimToggleVerticalTabs", "after"],
  ["contentAreaContextMenu", "context-take-screenshot", "after"],
  ["toolbar-context-menu", "toolbar-context-toggle-vertical-tabs", "after"],
  ["menu_viewPopup", "fullScreenItem", "before"],
];

const bool = (pref, fallback) => Services.prefs.getBoolPref(pref, fallback);

export const SadimFocus = {
  /** The <key> that turns focus mode on and off, for SadimTabs.addKeys. */
  keyAttributes() {
    return {
      key: "F",
      modifiers: AppConstants.platform == "macosx" ? "control,shift" : "accel,shift",
      reserved: "true",
    };
  },

  enabled() {
    return bool(PREFS.focus, false);
  },

  toggle() {
    Services.prefs.setBoolPref(PREFS.focus, !this.enabled());
  },

  /** Whether a window shows focus mode now. */
  active(win) {
    const root = win.document.documentElement;
    return focusActive({
      enabled: this.enabled(),
      toolbar: win.toolbar.visible && !(root.getAttribute("chromehidden") ?? "").includes("toolbar"),
      customizing: root.hasAttribute("customizing"),
      fullscreen: root.hasAttribute("inFullscreen") || root.hasAttribute("inDOMFullscreen"),
    });
  },

  /** The focus key as menus write it, for tooltips and the hint. */
  shortcut(win) {
    const key = win.document.getElementById(FOCUS_KEY_ID);
    return key ? lazy.ShortcutUtils.prettifyShortcut(key) : "";
  },

  init(win) {
    const doc = win.document;
    const navBar = doc.getElementById("nav-bar");
    if (!navBar || doc.getElementById("sadim-focus-tabs")) {
      return;
    }
    this.addLineButtons(win);
    this.addMenuItems(win);
    this.initGrow(win);
    this.initLine(win);
  },

  /** The chip at the line's start and the leave button beside the main menu; tabs.css shows them only in focus mode. */
  addLineButtons(win) {
    const doc = win.document;
    const { gBrowser } = win;

    const chip = doc.createXULElement("toolbarbutton");
    chip.id = "sadim-focus-tabs";
    chip.className = "toolbarbutton-1 chromeclass-toolbar-additional";
    chip.setAttribute("aria-haspopup", "menu");
    chip.setAttribute("removable", "false");
    chip.addEventListener("command", event => {
      win.gTabsPanel.init();
      win.PanelUI.showSubView(win.gTabsPanel.kElements.allTabsView, chip, event);
    });
    doc.getElementById("nav-bar-customization-target").before(chip);

    const update = () => {
      const count = gBrowser.visibleTabs.length;
      chip.setAttribute("image", gBrowser.selectedTab.getAttribute("image") || "chrome://global/skin/icons/defaultFavicon.svg");
      // The label comes from Fluent with the tooltip (Fluent owns a toolbarbutton's label), as a string so the
      // digits stay Western (the internal international-defaults decision).
      doc.l10n.setAttributes(chip, "sadim-focus-tabs", { count, label: String(count) });
    };
    for (const type of ["TabOpen", "TabClose", "TabSelect", "TabShow", "TabHide", "TabAttrModified"]) {
      gBrowser.tabContainer.addEventListener(type, update);
    }
    update();

    const leave = doc.createXULElement("toolbarbutton");
    leave.id = "sadim-focus-leave";
    leave.className = "toolbarbutton-1 chromeclass-toolbar-additional";
    leave.setAttribute("removable", "false");
    leave.addEventListener("command", () => this.toggle());
    doc.l10n.setAttributes(leave, "sadim-focus-leave", { shortcut: this.shortcut(win) });
    // Inside the main menu's item, so it stays beside the menu when Firefox moves the line's items between layouts.
    doc.getElementById("PanelUI-button").prepend(leave);
  },

  /** "Focus mode", a checkbox showing its key, in the tab, page and toolbar context menus and in View. */
  addMenuItems(win) {
    const doc = win.document;
    for (const [menuId, anchorId, where] of MENUS) {
      const menu = doc.getElementById(menuId);
      if (!menu) {
        continue;
      }
      const item = doc.createXULElement("menuitem");
      item.id = `${menuId}-sadimFocus`;
      item.setAttribute("type", "checkbox");
      item.setAttribute("key", FOCUS_KEY_ID);
      doc.l10n.setAttributes(item, "sadim-focus-menu");
      item.addEventListener("command", () => this.toggle());
      const anchor = doc.getElementById(anchorId);
      if (anchor) {
        anchor[where](item);
      } else {
        menu.append(item);
      }
      menu.addEventListener("popupshowing", event => {
        if (event.target == menu) {
          if (this.enabled()) {
            item.setAttribute("checked", "true");
          } else {
            item.removeAttribute("checked");
          }
        }
      });
    }
  },

  initGrow(win) {
    const doc = win.document;
    const root = doc.documentElement;
    const toolbox = doc.getElementById("navigator-toolbox");
    const navBar = doc.getElementById("nav-bar");
    const sidebar = doc.getElementById("sidebar-container");
    const tabsToolbar = doc.getElementById("TabsToolbar");
    const frame = [toolbox, sidebar].filter(Boolean);

    let revealTimer = null;
    let hideTimer = null;
    let edgeTimer = null;
    // Escape hides the frame and resting on the line grows nothing until the pointer has left the line.
    let held = false;
    // Ctrl+Alt+Z keeps the frame out until the same key, Escape or the page taking focus.
    let pinned = false;

    const delay = (pref, range) => clampDelay(Services.prefs.getIntPref(pref, range.fallback), range);
    const grown = () => root.hasAttribute("sadim-focus-grown");
    const inside = node => !!node && frame.some(part => part.contains(node));
    const vertical = () => bool(PREFS.verticalTabs, false) && !!sidebar && !sidebar.hidden;
    const popupOpen = () =>
      [...doc.querySelectorAll("menupopup, panel")].some(
        popup =>
          (popup.state == "open" || popup.state == "showing") &&
          inside(popup.anchorNode ?? popup.triggerNode)
      );
    const busy = () =>
      inside(doc.activeElement) ||
      frame.some(part => part.matches(":hover")) ||
      popupOpen() ||
      win.gBrowser.tabContainer.hasAttribute("movingtab") ||
      !!win.PopupNotifications?.isPanelOpen;
    const clear = () => {
      for (const timer of [revealTimer, hideTimer, edgeTimer]) {
        win.clearTimeout(timer);
      }
      revealTimer = hideTimer = edgeTimer = null;
    };

    const grow = () => {
      win.clearTimeout(hideTimer);
      hideTimer = null;
      if (this.active(win)) {
        root.setAttribute("sadim-focus-grown", "true");
      }
    };
    const hide = () => {
      clear();
      pinned = false;
      root.removeAttribute("sadim-focus-grown");
    };
    const hideSoon = () => {
      if (!grown() || pinned) {
        return;
      }
      win.clearTimeout(hideTimer);
      hideTimer = win.setTimeout(() => {
        hideTimer = null;
        if (!busy()) {
          root.removeAttribute("sadim-focus-grown");
        }
      }, delay(PREFS.focusHideDelay, FOCUS_DELAYS.hide));
    };

    // Resting on the line: its empty space and the address count, its buttons do not.
    navBar.addEventListener("mousemove", event => {
      if (
        !this.active(win) ||
        grown() ||
        held ||
        root.hasAttribute("sadim-focus-unfolded") ||
        !bool(PREFS.focusRevealOnLine, true)
      ) {
        return;
      }
      if (event.target.closest?.("toolbarbutton, #stop-reload-button, #PanelUI-button, #sadim-focus-host")) {
        win.clearTimeout(revealTimer);
        revealTimer = null;
      } else if (!revealTimer) {
        revealTimer = win.setTimeout(() => {
          revealTimer = null;
          grow();
        }, delay(PREFS.focusRevealDelay, FOCUS_DELAYS.reveal));
      }
    });
    navBar.addEventListener("mouseleave", () => {
      win.clearTimeout(revealTimer);
      revealTimer = null;
      held = false;
    });
    for (const part of frame) {
      part.addEventListener("mouseenter", () => {
        if (grown()) {
          win.clearTimeout(hideTimer);
          hideTimer = null;
        }
      });
      part.addEventListener("mouseleave", hideSoon);
      part.addEventListener("focusout", event => {
        if (!inside(event.relatedTarget)) {
          hideSoon();
        }
      });
    }
    // Keyboard: F6 or Tab into the tab strip or the sidebar grows the frame first, so focus never lands on something
    // hidden.
    for (const part of [tabsToolbar, sidebar]) {
      part?.addEventListener("focusin", () => {
        if (this.active(win)) {
          grow();
        }
      });
    }
    // The page taking focus (a click in it) hides the frame at once.
    doc.addEventListener("focusin", event => {
      if (grown() && event.target?.localName == "browser") {
        hide();
      }
    });
    // A menu opened from the frame kept it out; try again once it closes.
    doc.addEventListener("popuphidden", () => hideSoon());

    win.addEventListener(
      "keydown",
      event => {
        if (!this.active(win)) {
          return;
        }
        const growKey =
          event.code == "KeyZ" &&
          event.ctrlKey &&
          !event.shiftKey &&
          !event.metaKey &&
          (AppConstants.platform == "macosx" ? !event.altKey : event.altKey);
        if (growKey) {
          event.preventDefault();
          event.stopPropagation();
          if (grown()) {
            hide();
          } else {
            pinned = true;
            grow();
          }
        } else if (event.key == "Escape" && grown() && !popupOpen()) {
          hide();
          held = true;
        }
      },
      { capture: true }
    );

    // The opt-in edge, sidebar layout only: the same rest as the line.
    win.addEventListener(
      "mousemove",
      event => {
        if (!this.active(win) || grown() || !vertical() || !bool(PREFS.focusRevealOnEdge, false)) {
          return;
        }
        const atEdge = atRevealEdge(event.clientX, win.innerWidth, {
          rtl: win.RTL_UI,
          positionEnd: sidebar.hasAttribute("sidebar-positionend"),
        });
        if (!atEdge) {
          win.clearTimeout(edgeTimer);
          edgeTimer = null;
        } else if (!edgeTimer) {
          edgeTimer = win.setTimeout(() => {
            edgeTimer = null;
            grow();
          }, delay(PREFS.focusRevealDelay, FOCUS_DELAYS.reveal));
        }
      },
      { capture: true, passive: true }
    );

    let wasActive = false;
    const update = () => {
      const active = this.active(win);
      root.toggleAttribute("sadim-focus", active);
      if (active != wasActive) {
        // The address bar measures its own height once and keeps it (UrlbarInput's layout breakout); Firefox's
        // density change asks it to measure again, and so does the line thinning or coming back.
        win.dispatchEvent(new win.CustomEvent("uidensitychanged"));
      }
      if (!active) {
        hide();
      } else if (!wasActive && !bool(PREFS.focusHintShown, false) && win == Services.wm.getMostRecentBrowserWindow()) {
        this.showHint(win);
      }
      wasActive = active;
    };
    const prefs = [PREFS.focus, PREFS.verticalTabs];
    for (const pref of prefs) {
      Services.prefs.addObserver(pref, update);
    }
    // The tab strip's height, so the sidebar launcher of the horizontal layout grows in under it (tabs.css).
    const strip = new win.ResizeObserver(() => {
      root.style.setProperty("--sadim-focus-strip-height", `${tabsToolbar.getBoundingClientRect().height}px`);
    });
    strip.observe(tabsToolbar);
    const attributes = new win.MutationObserver(update);
    attributes.observe(root, {
      attributes: true,
      attributeFilter: ["customizing", "inFullscreen", "inDOMFullscreen", "chromehidden"],
    });
    win.addEventListener(
      "unload",
      () => {
        clear();
        strip.disconnect();
        attributes.disconnect();
        for (const pref of prefs) {
          Services.prefs.removeObserver(pref, update);
        }
      },
      { once: true }
    );
    update();
  },

  /**
   * The compact line: the host and its shield, the load line, the title after a load, back and reload within reach,
   * and the field unfolding from the host (see the top of this file). Nothing here reads a page: the address, title
   * and load progress are the ones Firefox's own toolbar shows.
   */
  initLine(win) {
    const doc = win.document;
    const root = doc.documentElement;
    const { gBrowser, gURLBar } = win;
    const navBar = doc.getElementById("nav-bar");
    const chip = doc.getElementById("sadim-focus-tabs");
    const protections = doc.getElementById("tracking-protection-icon-box");
    const reduced = win.matchMedia("(prefers-reduced-motion: reduce)");

    const host = doc.createElementNS(HTML, "button");
    host.id = "sadim-focus-host";
    host.type = "button";
    doc.l10n.setAttributes(host, "sadim-focus-host");
    const shield = doc.createElementNS(HTML, "img");
    shield.className = "sadim-focus-shield";
    shield.alt = "";
    // The shield goes with the host, so it sits beside it whatever the title's width and gives way with it.
    const words = doc.createElementNS(HTML, "span");
    words.className = "sadim-focus-words";
    const site = doc.createElementNS(HTML, "span");
    site.className = "sadim-focus-site";
    const name = doc.createElementNS(HTML, "span");
    name.className = "sadim-focus-name";
    site.append(shield, name);
    const title = doc.createElementNS(HTML, "span");
    title.className = "sadim-focus-title";
    title.dir = "auto";
    words.append(site, title);
    host.append(words);
    const load = doc.createElementNS(HTML, "div");
    load.id = "sadim-focus-load";
    navBar.append(host, load);

    const grown = () => root.hasAttribute("sadim-focus-grown");
    const unfolded = () => root.hasAttribute("sadim-focus-unfolded");
    const quiet = () => host.hasAttribute("quiet");

    // The host, or the field's own placeholder on the new tab, and the tab's title
    const paint = () => {
      const uri = gBrowser.currentURI;
      let display = "";
      try {
        display = uri.displayHost;
      } catch {}
      const text = focusHost({ spec: uri.spec, scheme: uri.scheme, host: display });
      host.toggleAttribute("quiet", !text);
      name.textContent = text || gURLBar.inputField.placeholder || "";
      // A host is Latin left to right in both languages, centred, so it never jumps; the placeholder follows its words.
      name.dir = text ? "ltr" : "auto";
      title.textContent = text ? gBrowser.selectedTab.label : "";
      paintShield();
    };

    // The shield: SShield's count for this page, or Firefox's tracking protection on it, in the accent colour when
    // either blocked something; the crossed shield when the user turned them off on this site.
    const paintShield = () => {
      const uri = gBrowser.currentURI;
      const web = uri.schemeIs("http") || uri.schemeIs("https");
      host.toggleAttribute("shield", web);
      if (!web) {
        host.removeAttribute("blocked");
        return;
      }
      let blocked = !!protections?.hasAttribute("active");
      let off = !!protections?.hasAttribute("hasException");
      try {
        if (lazy.SadimShield.active) {
          const { counts } = lazy.SadimShield.record(gBrowser.selectedBrowser);
          blocked ||= Object.values(counts).some(count => count > 0);
          off ||= lazy.SadimShield.siteState(gBrowser.contentPrincipal).off;
        }
      } catch {}
      host.toggleAttribute("blocked", blocked && !off);
      shield.src = off ? SHIELD_OFF : SHIELD;
    };

    // The title for a while after a load, then the host
    let titleTimer = null;
    const showTitle = () => {
      win.clearTimeout(titleTimer);
      if (quiet() || !title.textContent) {
        root.removeAttribute("sadim-focus-title");
        return;
      }
      root.setAttribute("sadim-focus-title", "true");
      titleTimer = win.setTimeout(() => root.removeAttribute("sadim-focus-title"), FOCUS_LINE.TITLE);
    };

    // The load line: drawn as far as the load has come, full at its end, then gone
    let fraction = 0;
    let loadTimer = null;
    const drawLoad = () => root.style.setProperty("--sadim-focus-load", String(fraction));
    const startLoad = () => {
      win.clearTimeout(loadTimer);
      fraction = loadFraction(0, 0, -1);
      root.setAttribute("sadim-focus-loading", "true");
      drawLoad();
    };
    const stopLoad = (instant = false) => {
      win.clearTimeout(loadTimer);
      const end = () => {
        root.removeAttribute("sadim-focus-loading");
        fraction = 0;
        drawLoad();
      };
      if (instant || !root.hasAttribute("sadim-focus-loading")) {
        end();
        return;
      }
      fraction = 1;
      drawLoad();
      loadTimer = win.setTimeout(end, 200);
    };

    const { STATE_START, STATE_STOP, STATE_IS_NETWORK, LOCATION_CHANGE_SAME_DOCUMENT } = Ci.nsIWebProgressListener;
    const listener = {
      QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]),
      onStateChange(webProgress, request, flags) {
        if (!webProgress?.isTopLevel || !(flags & STATE_IS_NETWORK)) {
          return;
        }
        if (flags & STATE_START) {
          root.removeAttribute("sadim-focus-title");
          startLoad();
        } else if (flags & STATE_STOP) {
          stopLoad();
          paint();
          showTitle();
        }
      },
      // The selected tab's whole page: for a remote tab Firefox passes no webProgress here (real build, 2026-12-17).
      onProgressChange(webProgress, request, curSelf, maxSelf, curTotal, maxTotal) {
        if (root.hasAttribute("sadim-focus-loading")) {
          fraction = loadFraction(fraction, curTotal, maxTotal);
          drawLoad();
        }
      },
      onLocationChange(webProgress, request, location, flags) {
        if (!webProgress?.isTopLevel) {
          return;
        }
        paint();
        if (!(flags & LOCATION_CHANGE_SAME_DOCUMENT) && !gURLBar.focused) {
          fold();
        }
      },
      onContentBlockingEvent() {
        paintShield();
      },
    };
    gBrowser.addProgressListener(listener);

    const onTab = event => {
      if (event.type == "TabSelect") {
        win.clearTimeout(titleTimer);
        root.removeAttribute("sadim-focus-title");
        if (gBrowser.selectedTab.hasAttribute("busy")) {
          startLoad();
        } else {
          stopLoad(true);
        }
        paint();
      } else if (event.target == gBrowser.selectedTab) {
        title.textContent = quiet() ? "" : gBrowser.selectedTab.label;
      }
    };
    gBrowser.tabContainer.addEventListener("TabSelect", onTab);
    gBrowser.tabContainer.addEventListener("TabAttrModified", onTab);

    const shieldCounted = (subject, topic, browserId) => {
      if (browserId == String(gBrowser.selectedBrowser.browserId)) {
        paintShield();
      }
    };
    Services.obs.addObserver(shieldCounted, "sadim-shield-counted");
    const protectionsChanged = new win.MutationObserver(paintShield);
    if (protections) {
      protectionsChanged.observe(protections, { attributes: true, attributeFilter: ["active", "hasException"] });
    }

    // Unfold: the field grows from where the host sits to the line's width, the address selected by whoever focused
    // it. Clip only, so the field is laid out once at its full width (internal design-system notes section 5.7).
    const unfold = () => {
      if (!this.active(win) || grown() || unfolded()) {
        return;
      }
      const from = host.getBoundingClientRect();
      root.setAttribute("sadim-focus-unfolded", "opening");
      win.requestAnimationFrame(() => {
        if (!unfolded()) {
          return;
        }
        root.setAttribute("sadim-focus-unfolded", "true");
        if (reduced.matches || !from.width) {
          return;
        }
        const to = doc.getElementById("urlbar-container").getBoundingClientRect();
        const left = Math.max(0, from.left - to.left);
        const right = Math.max(0, to.right - from.right);
        gURLBar.animate(
          [
            { clipPath: `inset(0 ${right}px 0 ${left}px round 4px)` },
            { clipPath: "inset(0 0 0 0 round 4px)" },
          ],
          { duration: FOCUS_LINE.UNFOLD, easing: "cubic-bezier(0, 0, 0, 1)" }
        );
      });
    };
    const fold = () => {
      root.removeAttribute("sadim-focus-unfolded");
    };

    host.addEventListener("click", () => {
      unfold();
      gURLBar.focus();
      gURLBar.select();
    });
    const input = gURLBar.inputField;
    // Focus from a click or a key unfolds; the focus Firefox gives the field on a new tab waits for the first key.
    input.addEventListener("focus", () => {
      if (!quiet()) {
        unfold();
      }
    });
    input.addEventListener("input", unfold);
    input.addEventListener("blur", fold);

    win.addEventListener(
      "keydown",
      event => {
        if (!this.active(win)) {
          return;
        }
        const mac = AppConstants.platform == "macosx";
        const accel = mac ? event.metaKey : event.ctrlKey;
        const focusKey =
          event.key == "F6" ||
          (accel && !event.altKey && !event.shiftKey && event.code == "KeyL") ||
          (!mac && event.altKey && !event.ctrlKey && !event.shiftKey && event.code == "KeyD");
        if (focusKey) {
          // After Firefox has focused and selected the field
          win.setTimeout(() => gURLBar.focused && unfold(), 0);
        } else if (event.key == "Escape" && unfolded()) {
          win.setTimeout(() => {
            if (unfolded()) {
              gURLBar.handleRevert();
              fold();
              gBrowser.selectedBrowser.focus();
            }
          }, 0);
        }
      },
      { capture: true }
    );

    // Back and reload within reach of the line's start
    const near = value => root.toggleAttribute("sadim-focus-near", value);
    win.addEventListener(
      "mousemove",
      event => {
        if (!this.active(win) || grown()) {
          return;
        }
        const box = win.windowUtils.getBoundsWithoutFlushing(chip);
        near(nearLineStart({ x: event.clientX, y: event.clientY }, box));
      },
      { capture: true, passive: true }
    );
    doc.addEventListener("mouseout", event => {
      if (!event.relatedTarget) {
        near(false);
      }
    });

    win.addEventListener(
      "unload",
      () => {
        win.clearTimeout(titleTimer);
        win.clearTimeout(loadTimer);
        gBrowser.removeProgressListener(listener);
        Services.obs.removeObserver(shieldCounted, "sadim-shield-counted");
        protectionsChanged.disconnect();
      },
      { once: true }
    );
    paint();
  },

  /**
   * The first-use hint under the line's start: what focus mode keeps and how to leave, with "Leave focus mode" and a
   * close button. No timer; it stays until a click or a key, then never shows again in this profile.
   */
  showHint(win) {
    const doc = win.document;
    let panel = doc.getElementById("sadim-focus-hint");
    if (!panel) {
      panel = doc.createXULElement("panel");
      panel.id = "sadim-focus-hint";
      panel.setAttribute("type", "arrow");
      panel.setAttribute("role", "alert");
      panel.setAttribute("noautofocus", "true");
      const box = doc.createXULElement("vbox");
      box.className = "sadim-focus-hint-box";
      const text = doc.createXULElement("description");
      text.className = "sadim-focus-hint-text";
      doc.l10n.setAttributes(text, "sadim-focus-hint", { shortcut: this.shortcut(win) });
      const buttons = doc.createXULElement("hbox");
      buttons.className = "sadim-focus-hint-buttons";
      const leave = doc.createXULElement("button");
      doc.l10n.setAttributes(leave, "sadim-focus-hint-leave");
      leave.addEventListener("command", () => {
        panel.hidePopup();
        this.toggle();
      });
      const close = doc.createXULElement("button");
      doc.l10n.setAttributes(close, "sadim-focus-hint-close");
      close.addEventListener("command", () => panel.hidePopup());
      buttons.append(leave, close);
      box.append(text, buttons);
      panel.append(box);
      panel.addEventListener("popuphidden", () => Services.prefs.setBoolPref(PREFS.focusHintShown, true));
      doc.getElementById("mainPopupSet").append(panel);
    }
    const anchor = doc.getElementById("sadim-focus-tabs");
    // After the line has thinned, so the panel points at the chip where it stays.
    win.requestAnimationFrame(() => panel.openPopup(anchor, "after_start"));
  },
};
