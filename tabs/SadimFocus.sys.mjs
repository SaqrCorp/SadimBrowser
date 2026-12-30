/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Focus mode (owner, 2026-12-17; the internal focus-mode decision, the spec in
 * internal compact-focus-mode notes section 4). It replaces
 * compact mode. While sadim.focus.enabled is true, every window with a
 * toolbar gives the page the window: the tab strip or the sidebar hides and
 * the toolbar thins to one 24 px line (tabs/tabs.css, "Focus mode"). The
 * window's root gets [sadim-focus] while it is on, [sadim-focus-grown] while
 * the full line is out ("true"; "leaving" for the 150 ms it takes to fold, so
 * its buttons fade before they go) and [sadim-focus-side] while the sidebar
 * floats in over the page. Turning focus mode on or off moves the page, the
 * line and the sidebar to their new places in 250 ms instead of one frame
 * (flip).
 *
 * - The compact line (owner, 2026-12-17, second round; initLine): at rest no
 *   field, only the page's host, 12 px and centred, with the shield beside it
 *   in the accent colour when something was blocked; the tab-count chip at the
 *   line's start and the main menu at its end. Back and reload come in at the
 *   start while the pointer is within 120 px of it or keyboard focus reaches
 *   them ([sadim-focus-near]). A load tints the line's own surface, in place of
 *   reload and stop ([sadim-focus-loading]). The page's title
 *   shows for 2 s after a load, then gives way to the host
 *   ([sadim-focus-title]). A click on the host, Ctrl+L, Alt+D, F6 or typing on
 *   the new tab unfolds the field from the host to the line's width in 150 ms
 *   with the address selected ([sadim-focus-unfolded]); Escape, leaving it or
 *   going to a page folds it back.
 *
 * - Grow (docs/research/2026-12-18-focus-mode-motion.md): the pointer at the
 *   top of the window, anywhere on the line but its buttons, brings the full
 *   line (and in the horizontal layout the tab strip under it); the pointer at
 *   the window's edge on the sidebar's side, over the page too, brings the
 *   sidebar. Each after sadim.focus.revealDelay (50 ms), each with its switch
 *   (sadim.focus.revealOnLine, sadim.focus.revealOnEdge, both on), never while
 *   a button is held (a drag or a selection). Ctrl+Alt+Z (macOS Control+Z,
 *   Firefox's own sidebar key) brings both and keeps them out; focus moving
 *   into the tab strip or the sidebar (F6, Tab) brings that part.
 * - Hide: sadim.focus.hideDelay (150 ms) after the pointer moves off the
 *   frame within the window (the sidebar's column counts as the sidebar),
 *   never while focus is in it, a menu or panel opened from it is open, a tab
 *   is being dragged or a permission prompt waits; at once on Escape (the top
 *   and the edge then bring nothing until the pointer has left them), on a
 *   click in the page, or when another window takes over. A pointer that
 *   overshoots the window's edge leaves the frame out.
 * - On and off: the focus button, at the toolbar's end until the user moves
 *   it (addButton), Ctrl+Shift+F (macOS Control+Shift+F, reserved so a page
 *   cannot take it), the line's leave button in the button's place, the tab,
 *   page and toolbar context menus, View, the F2 actions list
 *   (features/SadimQuickActions) and Settings (sadim-tabs-settings.mjs). The
 *   button's and the leave button's tooltips name the key. Never turned on by
 *   Sadim itself.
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
  FOCUS_MOTION,
  PREFS,
  TABS_FTL,
  atRevealEdge,
  clampDelay,
  focusActive,
  focusHost,
  inSidebarColumn,
  nearLineStart,
} from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  CustomizableUI: "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs",
  SadimShield: "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs",
  ShortcutUtils: "resource://gre/modules/ShortcutUtils.sys.mjs",
});

const HTML = "http://www.w3.org/1999/xhtml";
const SHIELD = "chrome://browser/skin/sadim/privacy/shield-check.svg";
const SHIELD_OFF = "chrome://browser/skin/sadim/privacy/shield-off.svg";

export const FOCUS_KEY_ID = "key_sadimFocus";
export const FOCUS_BUTTON_ID = "sadim-focus-button";

/** The root's attributes: the full line out ("true", or "leaving" while it folds) and the sidebar out. */
const GROWN = "sadim-focus-grown";
/**
 * How long the line stays out after the mode is turned on (owner, 2026-12-30: "being shown nothing on entry is the part
 * that reads as broken"). It is the same 2 s the page's title keeps on the line (FOCUS_LINE.TITLE), because both are
 * the same kind of moment: something to read, then the window gets out of the way.
 */
const ENTER_REVEAL = 2000;
const SIDE = "sadim-focus-side";

/** What on the line does not bring the full line: its buttons, which the pointer goes to in order to press them. */
const LINE_BUTTONS = "toolbarbutton, toolbaritem:not(#urlbar-container), #PanelUI-button, .titlebar-buttonbox-container";

/** Set once the focus button is registered; CustomizableUI builds it in every window from then on. */
let buttonMade = false;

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

  /**
   * The focus key as menus write it (Ctrl+Shift+F, or ⌃⇧F on macOS), for tooltips and the hint. Written from the
   * key's own attributes, so a toolbar CustomizableUI builds before the window's keys are added already has it.
   */
  shortcut() {
    const attributes = this.keyAttributes();
    return lazy.ShortcutUtils.prettifyShortcut({ getAttribute: name => attributes[name] ?? null });
  },

  init(win) {
    const doc = win.document;
    const navBar = doc.getElementById("nav-bar");
    if (!navBar || doc.getElementById("sadim-focus-tabs")) {
      return;
    }
    this.addButton();
    this.addLineButtons(win);
    this.addMenuItems(win);
    this.initGrow(win);
    this.initLine(win);
  },

  /**
   * The focus button, SadimBrowser #129's answer to the owner's ask of 2026-12-18, "the focus mode must have easy
   * accessible button": Saqr Icons' focus at the toolbar's end, beside the main menu, in every window and both
   * layouts; a toolbar button like any other, so the user can move it or put it back in Customize. CustomizableUI
   * places it once per profile (its default area), and a user who removes it keeps it removed. In focus mode
   * tabs.css hides it and the line's leave button stands in its place. Both tooltips name the key.
   */
  addButton() {
    if (buttonMade) {
      return;
    }
    buttonMade = true;
    lazy.CustomizableUI.createWidget({
      id: FOCUS_BUTTON_ID,
      type: "button",
      defaultArea: lazy.CustomizableUI.AREA_NAVBAR,
      l10nId: "sadim-focus-button",
      // A window opened later builds its toolbar before SadimTabs.init links the strings there.
      onBeforeCreated: doc => doc.defaultView.MozXULElement.insertFTLIfNeeded(TABS_FTL),
      onCreated: node => node.ownerDocument.l10n.setAttributes(node, "sadim-focus-button", { shortcut: this.shortcut() }),
      onCommand: () => this.toggle(),
    });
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
      // At rest the chip is the mode's only mark and its way in: a press brings the line out, without the wait the
      // pointer's own reveal has (owner, 2026-12-30). With the line out the chip does what it always did, and opens the
      // list of tabs.
      if (!doc.documentElement.hasAttribute(GROWN)) {
        this.revealLine(win);
        return;
      }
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
    doc.l10n.setAttributes(leave, "sadim-focus-leave", { shortcut: this.shortcut() });
    // Inside the main menu's item, so it stays beside the menu when Firefox moves the line's items between layouts.
    doc.getElementById("PanelUI-button").prepend(leave);
  },

  /**
   * Brings the line out from the chip. The pointer's reveal waits for the pointer to rest at the top; a press is
   * already the answer to "where am I", so it is not made to wait for anything.
   */
  revealLine(win) {
    const root = win.document.documentElement;
    if (!root.hasAttribute("sadim-focus")) {
      return;
    }
    root.setAttribute(GROWN, "true");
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
    const page = doc.getElementById("tabbrowser-tabbox");
    const frame = [toolbox, sidebar].filter(Boolean);
    const reduced = win.matchMedia("(prefers-reduced-motion: reduce)");

    let revealTimer = null;
    // The part the waiting reveal brings in: "line" or "side".
    let revealing = null;
    let hideTimer = null;
    let leaveTimer = null;
    // The line's moment on entry (ENTER_REVEAL).
    let enterTimer = null;
    // Escape, or turning focus mode on, sends the frame away, and the top and the edge bring nothing in until the
    // pointer has left them: a pointer still on the focus button does not grow the line it just thinned.
    let held = false;
    // Ctrl+Alt+Z keeps the frame out until the same key, Escape or the page taking focus.
    let pinned = false;

    const delay = (pref, range) => clampDelay(Services.prefs.getIntPref(pref, range.fallback), range);
    const lineOut = () => root.getAttribute(GROWN) == "true";
    const sideOut = () => root.hasAttribute(SIDE);
    const out = () => lineOut() || sideOut();
    const hasSidebar = () => !!sidebar && !sidebar.hidden;
    const sidebarSide = () => ({ rtl: win.RTL_UI, positionEnd: !!sidebar?.hasAttribute("sidebar-positionend") });
    const inside = node => !!node && frame.some(part => part.contains(node));
    // A field keeps Escape for itself: the address bar puts the address back, a search empties, a comment box stops
    // editing. Anywhere else Escape is the window's, and in focus mode the window's Escape leaves the mode.
    const fieldHasKey = node =>
      !!node && (node.closest?.("input, textarea, [contenteditable], [contenteditable='true']") || win.gURLBar.focused);
    const popupOpen = () =>
      [...doc.querySelectorAll("menupopup, panel")].some(
        popup =>
          (popup.state == "open" || popup.state == "showing") &&
          inside(popup.anchorNode ?? popup.triggerNode)
      );
    // In use: focus in it, a menu or panel opened from it, a tab being dragged or a permission prompt waiting
    const inUse = () =>
      inside(doc.activeElement) ||
      popupOpen() ||
      win.gBrowser.tabContainer.hasAttribute("movingtab") ||
      !!win.PopupNotifications?.isPanelOpen;
    const busy = () => inUse() || frame.some(part => part.matches(":hover"));
    const cancelReveal = () => {
      win.clearTimeout(revealTimer);
      revealTimer = revealing = null;
    };
    const cancelHide = () => {
      win.clearTimeout(hideTimer);
      hideTimer = null;
    };

    // Brings in the parts named; the motion is tabs.css's.
    const show = ({ line = false, side = false }) => {
      cancelHide();
      if (!this.active(win)) {
        return;
      }
      if (line) {
        win.clearTimeout(leaveTimer);
        leaveTimer = null;
        root.setAttribute(GROWN, "true");
      }
      if (side && hasSidebar()) {
        root.setAttribute(SIDE, "true");
      }
    };
    // The line folds in two steps: "leaving" fades its buttons and the field where they stand, and only then do they
    // go, so nothing on the line jumps while it can still be seen.
    const fold = () => {
      win.clearTimeout(leaveTimer);
      root.setAttribute(GROWN, "leaving");
      leaveTimer = win.setTimeout(() => {
        leaveTimer = null;
        root.removeAttribute(GROWN);
      }, FOCUS_MOTION.OUT);
    };
    // Sends the frame away, the line folding unless told otherwise.
    const hide = ({ instant = false } = {}) => {
      cancelReveal();
      cancelHide();
      pinned = false;
      root.removeAttribute(SIDE);
      if (instant || reduced.matches) {
        win.clearTimeout(leaveTimer);
        leaveTimer = null;
        root.removeAttribute(GROWN);
      } else if (lineOut()) {
        fold();
      }
    };
    // A pointer that goes on moving away does not put the hide off: the first timer stands.
    const hideSoon = () => {
      if (!out() || pinned || hideTimer) {
        return;
      }
      hideTimer = win.setTimeout(() => {
        hideTimer = null;
        if (!busy()) {
          hide();
        }
      }, delay(PREFS.focusHideDelay, FOCUS_DELAYS.hide));
    };

    // Where the pointer is: at the window's edge on the sidebar's side, over the page too ("side"), on the line away
    // from its buttons ("line"), or neither. Never while a button is held, so a drag or a selection that reaches the
    // edge brings nothing in.
    const zoneOf = event => {
      if (event.buttons) {
        return null;
      }
      if (
        hasSidebar() &&
        bool(PREFS.focusRevealOnEdge, true) &&
        atRevealEdge(event.clientX, win.innerWidth, sidebarSide())
      ) {
        return "side";
      }
      const { target } = event;
      if (
        bool(PREFS.focusRevealOnLine, true) &&
        !root.hasAttribute("sadim-focus-unfolded") &&
        navBar.contains(target) &&
        !target.closest?.(LINE_BUTTONS)
      ) {
        return "line";
      }
      return null;
    };

    // One listener on the window, which hears the pointer over the page too: it brings a part in when the pointer
    // stays at the top or the edge, and sends the frame away once the pointer is off every part that is out.
    win.addEventListener(
      "mousemove",
      event => {
        if (!root.hasAttribute("sadim-focus")) {
          return;
        }
        const zone = zoneOf(event);
        // Held until the pointer is off the edge and the whole line, its buttons too
        if (!zone && !navBar.contains(event.target)) {
          held = false;
        }
        const wanted = zone && !held && !(zone == "line" ? lineOut() : sideOut()) ? zone : null;
        if (wanted != revealing) {
          cancelReveal();
          if (wanted) {
            revealing = wanted;
            revealTimer = win.setTimeout(() => {
              revealTimer = revealing = null;
              show({ [wanted]: true });
            }, delay(PREFS.focusRevealDelay, FOCUS_DELAYS.reveal));
          }
        }
        if (!out() || pinned) {
          return;
        }
        const keep =
          !!zone ||
          inside(event.target) ||
          (sideOut() && inSidebarColumn(event.clientX, win.windowUtils.getBoundsWithoutFlushing(sidebar), sidebarSide()));
        if (keep) {
          cancelHide();
        } else {
          hideSoon();
        }
      },
      { capture: true, passive: true }
    );
    // A button pressed before a reveal is due stops it, so a press held at the edge brings nothing in either.
    win.addEventListener("mousedown", cancelReveal, { capture: true, passive: true });
    // A pointer that leaves the window over the frame, past an edge it overshot, leaves the frame out: the listener
    // above sends it away once the pointer is back over the page.
    for (const part of frame) {
      part.addEventListener("focusout", event => {
        if (!inside(event.relatedTarget)) {
          hideSoon();
        }
      });
    }
    // Keyboard: F6 or Tab into the tab strip or the sidebar brings that part in first, so focus never lands on
    // something out of sight.
    tabsToolbar?.addEventListener("focusin", () => show({ line: true }));
    sidebar?.addEventListener("focusin", () => show({ side: true }));
    // A click in the page hides the frame at once. A tab chosen in the frame gives the page focus too, and the frame
    // stays while the pointer is on it; so does the window coming back, which gives focus back to the page in the
    // same task as its activate event.
    let activating = false;
    win.addEventListener("activate", () => {
      activating = true;
      win.setTimeout(() => (activating = false), 0);
    });
    doc.addEventListener("focusin", event => {
      if (
        out() &&
        !activating &&
        event.target?.localName == "browser" &&
        !frame.some(part => part.matches(":hover"))
      ) {
        hide();
      }
    });
    // A menu opened from the frame kept it out; try again once it closes.
    doc.addEventListener("popuphidden", () => hideSoon());
    // Another window taking over sends the frame away, unless the key pinned it or it is in use. The pointer resting
    // on it does not count: the user went elsewhere, and a part that slid in under a still pointer stays :hover.
    win.addEventListener("deactivate", () => {
      cancelReveal();
      if (out() && !pinned && !inUse()) {
        hide();
      }
    });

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
          // Firefox's own sidebar key, kept for the frame in focus mode: without this, Firefox would fold the sidebar
          // the user cannot see.
          event.preventDefault();
          event.stopPropagation();
          if (lineOut() && (sideOut() || !hasSidebar())) {
            hide();
          } else {
            pinned = true;
            show({ line: true, side: true });
          }
        } else if (event.key == "Escape" && !popupOpen() && !fieldHasKey(doc.activeElement)) {
          // Escape leaves the mode (owner, 2026-12-30: the line folding back left a person with no visible way out, and
          // the leave button lives inside the line that had just gone). A menu or a panel keeps its Escape, and so does
          // a text field, where Escape is the field's own: it puts the address back, or empties the search.
          event.preventDefault();
          event.stopPropagation();
          win.clearTimeout(enterTimer);
          enterTimer = null;
          hide({ instant: true });
          held = true;
          win.gBrowser.selectedBrowser.focus();
          this.toggle();
        }
      },
      { capture: true }
    );

    // Where the page, the line, the sidebar and the tab strip are drawn now, without asking for a new layout.
    const measure = () =>
      new Map(
        [page, navBar, sidebar, tabsToolbar]
          .filter(Boolean)
          .map(part => [part, win.windowUtils.getBoundsWithoutFlushing(part)])
      );
    let moving = [];
    // Ends a move: the page takes its own size again and the frame its own place in the stack.
    const settle = () => {
      for (const animation of moving) {
        animation.cancel();
      }
      moving = [];
      for (const side of ["margin-left", "margin-right", "margin-bottom"]) {
        page.style.removeProperty(side);
      }
      root.removeAttribute("sadim-focus-moving");
    };
    // Turning focus mode on or off lays the window out again in one frame. Each part then starts where it was drawn
    // and moves to its new place (flip), by transform and opacity only: the page and the line slide, the sidebar to or
    // from its edge with the page, and the tab strip of the horizontal layout leaves upward with the line, or comes
    // down ahead of it. A page that gets smaller keeps its old size until it is in place, the extra past its end edge
    // (the right one, the left in Arabic) and past its bottom, so no gap opens behind it; it takes its new size, out of
    // sight, when the move ends. The frame stays over the page while they move ([sadim-focus-moving], tabs.css).
    const flip = (before, active) => {
      root.setAttribute("sadim-focus-moving", "true");
      const was = before.get(page);
      const now = page.getBoundingClientRect();
      if (was?.width && now.width) {
        const style = win.getComputedStyle(page);
        const wider = was.width - now.width;
        const taller = was.height - now.height;
        if (wider > 0) {
          // Past its end edge whichever side the sidebar is on, so the side its lines start from never moves away and
          // back: the left in a left-to-right window, the right in Arabic. Text set to the other edge moves either way.
          const end = win.RTL_UI ? "marginLeft" : "marginRight";
          page.style[end] = `${parseFloat(style[end]) - wider}px`;
        }
        if (taller > 0) {
          page.style.marginBottom = `${parseFloat(style.marginBottom) - taller}px`;
        }
      }
      const options = { duration: FOCUS_MOTION.MOVE, easing: FOCUS_MOTION.ENTER };
      for (const [part, from] of before) {
        const to = part.getBoundingClientRect();
        if (!from.width || !to.width) {
          continue;
        }
        const dx = from.left - to.left;
        const dy = from.top - to.top;
        let keyframes = null;
        if (part == tabsToolbar) {
          if (!bool(PREFS.verticalTabs, false)) {
            keyframes = active
              ? [
                  { transform: `translateY(${dy}px)`, opacity: 1 },
                  { transform: `translateY(${dy - from.height}px)`, opacity: 0 },
                ]
              : [
                  { transform: `translateY(${-to.height}px)`, opacity: 0 },
                  { transform: "none", opacity: 1 },
                ];
          }
        } else if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
          keyframes = [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }];
        }
        if (keyframes) {
          moving.push(part.animate(keyframes, options));
        }
      }
      if (moving.length) {
        // They start and end together
        moving[0].finished.then(settle, () => {});
      } else {
        settle();
      }
    };

    let wasActive = false;
    const update = (animate = false) => {
      const active = this.active(win);
      const changed = active != wasActive;
      const before = changed && animate && !reduced.matches ? measure() : null;
      if (changed) {
        settle();
      }
      if (!active) {
        hide({ instant: true });
      }
      root.toggleAttribute("sadim-focus", active);
      if (changed) {
        held = active;
        // The address bar measures its own height once and keeps it (UrlbarInput's layout breakout); Firefox's
        // density change asks it to measure again, and so does the line thinning or coming back. Before the move is
        // measured: the field leaves its kept height at once, so the page's new place counts the line's new height.
        win.dispatchEvent(new win.CustomEvent("uidensitychanged"));
        if (before) {
          if (active) {
            // The buttons that leave the line fade out where they stand while it thins, as when it folds
            fold();
          }
          flip(before, active);
        }
        if (active) {
          // Entering, the line is out for a moment and then folds to the chip: a mode that shows nothing on entry can
          // only be remembered, and the chip is what is left to recognise it by (owner, 2026-12-30).
          win.clearTimeout(enterTimer);
          root.setAttribute(GROWN, "true");
          enterTimer = win.setTimeout(() => {
            enterTimer = null;
            if (!busy()) {
              hide();
            }
          }, ENTER_REVEAL);
        }
        if (active && !bool(PREFS.focusHintShown, false) && win == Services.wm.getMostRecentBrowserWindow()) {
          this.showHint(win, before ? FOCUS_MOTION.MOVE : 0);
        }
      }
      wasActive = active;
    };
    // Only the switch itself moves the window: a layout change, full screen or Customize lay it out their own way.
    const onFocusPref = () => update(true);
    const onLayoutPref = () => update();
    Services.prefs.addObserver(PREFS.focus, onFocusPref);
    Services.prefs.addObserver(PREFS.verticalTabs, onLayoutPref);
    // The tab strip's height, so the sidebar launcher of the horizontal layout comes in under it (tabs.css).
    const strip = new win.ResizeObserver(() => {
      root.style.setProperty("--sadim-focus-strip-height", `${tabsToolbar.getBoundingClientRect().height}px`);
    });
    strip.observe(tabsToolbar);
    const attributes = new win.MutationObserver(() => update());
    attributes.observe(root, {
      attributes: true,
      attributeFilter: ["customizing", "inFullscreen", "inDOMFullscreen", "chromehidden"],
    });
    win.addEventListener(
      "unload",
      () => {
        cancelReveal();
        cancelHide();
        win.clearTimeout(leaveTimer);
        win.clearTimeout(enterTimer);
        strip.disconnect();
        attributes.disconnect();
        Services.prefs.removeObserver(PREFS.focus, onFocusPref);
        Services.prefs.removeObserver(PREFS.verticalTabs, onLayoutPref);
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
    navBar.append(host);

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

    // A load tints the line's own surface (tabs.css) while the selected tab is busy; the tab carries the state
    const startLoad = () => {
      root.setAttribute("sadim-focus-loading", "true");
    };
    const stopLoad = () => {
      root.removeAttribute("sadim-focus-loading");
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
          stopLoad();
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
      if (!this.active(win) || unfolded()) {
        return;
      }
      // A line still fading out folds now, so the field it would leave hidden can unfold
      if (root.getAttribute("sadim-focus-grown") == "leaving") {
        root.removeAttribute("sadim-focus-grown");
      }
      if (grown()) {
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
          { duration: FOCUS_LINE.UNFOLD, easing: FOCUS_MOTION.ENTER }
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
   * The first-use hint under the line's start: where the tabs and the tools went and how to leave, with "Leave focus
   * mode" and a close button. No timer; it stays until a click or a key, then never shows again in this profile.
   * Opened once the window has moved into focus mode (wait, in ms).
   */
  showHint(win, wait = 0) {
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
    // On every show: the layout may have changed since the panel was made
    doc.l10n.setAttributes(panel.querySelector(".sadim-focus-hint-text"), "sadim-focus-hint", {
      shortcut: this.shortcut(),
      layout: bool(PREFS.verticalTabs, false) ? "sidebar" : "horizontal",
    });
    const anchor = doc.getElementById("sadim-focus-tabs");
    // After the line has thinned and moved into place, so the panel points at the chip where it stays.
    win.setTimeout(() => {
      if (this.active(win)) {
        win.requestAnimationFrame(() => panel.openPopup(anchor, "after_start"));
      }
    }, wait);
  },
};
