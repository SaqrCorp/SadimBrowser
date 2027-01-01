/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The side panels: the tabs sidebar (Firefox's launcher, #sidebar-container) and the panel card (#sidebar-box,
 * Wasl's and Firefox's own panels), started per window by SadimTabs.init. Karim's feedback of 2026-12-19: every side
 * panel resizes, remembers its width, closes and stays closed, and its opening and closing were "horrible and not as
 * organic". Firefox already closes a panel for good (SidebarController.hide clears the panel it would reopen) and
 * keeps a dragged width in the session and in sidebar.backupState, so this file adds what it lacks:
 *
 * - the keyboard: each splitter is a focusable separator; the arrows move its edge 16 px the way they point (64 px
 *   with Shift), Home and End go to the narrowest and widest. The width is set where Firefox's own drag sets it, so it
 *   is remembered the same way, also by the next window;
 * - the motion (animate, called by patches/0195-sadim-sidebar-motion.patch whenever a panel or the launcher opens,
 *   closes or changes width): everything that moves goes on one spring curve (PANEL_SPRINGS in
 *   SadimTabsModel.sys.mjs), the smooth one when the panels take more room and the faster micro one when they give it
 *   back. Only translate and clip-path change, so nothing is laid out while it moves: the page card keeps its old
 *   width under a rounded clip until the move ends, a panel slides in from under the room's edge with the 10 px strip
 *   of room before it, and a closing panel keeps its page while it slides out. A second click while it moves starts
 *   from where things are drawn, so it turns round instead of jumping. With reduced motion (the system's, or the
 *   window's gReduceMotion, which the energy saver turns on), and with the sidebar moved to the window's end
 *   (sidebar.position_start false, where Firefox's own order lays the parts out), a panel fades in and out where it
 *   stands and nothing slides. A move puts back only the inline styles it set, so the limits Firefox
 *   keeps on the launcher and the panel stay and the launcher keeps its width beside a panel at its widest. The
 *   launcher's tools show all the way in (markMoving), where Firefox would hide them until the move ends.
 */

import { PANEL_SPRINGS, springCurve } from "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs";

const SMOOTH = springCurve(PANEL_SPRINGS.SMOOTH);
const MICRO = springCurve(PANEL_SPRINGS.MICRO);
/** Reduced motion: a panel fades in over 200 ms and out over 150 ms, in place. */
const FADE = Object.freeze({ IN: 200, OUT: 150 });

/** Keyboard steps, in px. */
const STEP = 16;
const BIG_STEP = 64;

/** What moves, in Firefox's order: the launcher and its splitter, the panel and its splitter, the page. */
const PARTS = ["sidebar-container", "sidebar-launcher-splitter", "sidebar-box", "sidebar-splitter", "tabbrowser-tabbox"];

/** Shows the launcher's tools while a move runs, from inside the launcher's own tree (markMoving). */
const TOOLS_WHILE_MOVING = ":host([sadim-panels-moving]) moz-button[view] { visibility: visible !important; }";

/** Firefox's limits (SidebarState.sys.mjs): the launcher collapses under 100 px; neither passes 75vw. */
const LAUNCHER_MIN = 100;
const MAX_SHARE = 0.75;

const windows = new WeakMap();

function stateOf(win) {
  let state = windows.get(win);
  if (!state) {
    state = { pending: null, running: [], held: new Map(), toolsTree: null };
    windows.set(win, state);
  }
  return state;
}

/** The four insets of a computed inset() clip, in px: [top, right, bottom, left]. */
function insetsOf(clip) {
  const match = /^inset\(([^)]*?)(?:\s+round\b[^)]*)?\)$/.exec(clip || "");
  if (!match) {
    return [0, 0, 0, 0];
  }
  const values = match[1].trim().split(/\s+/).map(parseFloat);
  const [top, right = top, bottom = top, left = right] = values;
  return [top, right, bottom, left];
}

/** Where an element is drawn now: its box with any running translate, less any running clip. */
function drawn(win, el) {
  const rect = el.getBoundingClientRect();
  let { left, right } = rect;
  if (rect.width > 0) {
    const [, clipRight, , clipLeft] = insetsOf(win.getComputedStyle(el).clipPath);
    left += clipLeft;
    right -= clipRight;
  }
  return { left, right, width: Math.max(0, right - left), top: rect.top, height: rect.height };
}

/** Sets inline styles for the length of a move, keeping what each one was before the move. */
function hold(state, el, values) {
  let held = state.held.get(el);
  if (!held) {
    held = new Map();
    state.held.set(el, held);
  }
  for (const [name, value] of Object.entries(values)) {
    const before = held.has(name) ? held.get(name).before : el.style[name];
    el.style[name] = value;
    held.set(name, { before, ours: el.style[name] });
  }
}

/**
 * Puts back what the moves held, and only what they still hold: the panel's own width, and the limits Firefox sets
 * while a move runs (SidebarState keeps the launcher and the panel to three quarters of the window together), stay.
 */
function releaseAll(state) {
  for (const [el, held] of state.held) {
    for (const [name, { before, ours }] of held) {
      if (el.style[name] === ours) {
        el.style[name] = before;
      }
    }
  }
  state.held.clear();
}

/**
 * Marks the window, and Firefox's launcher, while a move runs. The launcher hides a tool that is less than half in view
 * as overflowing (sidebar-main.mjs), and during a move it still sees the launcher where the move started: one that
 * slides in from past the window's edge would keep every tool hidden until it stops. A sheet in the launcher's tree
 * shows them while it is marked; the launcher checks them again as the move ends.
 */
function markMoving(win, state, moving) {
  const doc = win.document;
  doc.documentElement.toggleAttribute("sadim-panels-moving", moving);
  const launcher = doc.querySelector("sidebar-main");
  const tree = launcher?.shadowRoot;
  if (!tree) {
    return;
  }
  if (moving && state.toolsTree !== tree) {
    const sheet = new win.CSSStyleSheet();
    sheet.replaceSync(TOOLS_WHILE_MOVING);
    tree.adoptedStyleSheets = [...tree.adoptedStyleSheets, sheet];
    state.toolsTree = tree;
  }
  launcher.toggleAttribute("sadim-panels-moving", moving);
}

export const SadimPanels = {
  initWindow(win) {
    const doc = win.document;
    const splitters = [
      ["sidebar-splitter", "sidebar-box", "sadim-panel-splitter"],
      ["sidebar-launcher-splitter", "sidebar-container", "sadim-sidebar-splitter"],
    ];
    for (const [id, targetId, l10nId] of splitters) {
      const splitter = doc.getElementById(id);
      const target = doc.getElementById(targetId);
      if (!splitter || !target) {
        continue;
      }
      splitter.setAttribute("tabindex", "0");
      splitter.setAttribute("role", "separator");
      splitter.setAttribute("aria-orientation", "vertical");
      splitter.setAttribute("aria-controls", targetId);
      doc.l10n.setAttributes(splitter, l10nId);
      const describe = () => {
        const { min, max } = this.limits(win, target);
        splitter.setAttribute("aria-valuemin", String(Math.round(min)));
        splitter.setAttribute("aria-valuemax", String(Math.round(max)));
        splitter.setAttribute("aria-valuenow", String(Math.round(target.getBoundingClientRect().width)));
      };
      splitter.addEventListener("keydown", event => this.onKey(win, event, splitter, target, describe));
      splitter.addEventListener("focus", describe);
      splitter.addEventListener("command", describe);
    }
  },

  /** The narrowest and widest a panel or the launcher may be, as Firefox's drag allows. */
  limits(win, target) {
    const style = win.getComputedStyle(target);
    const launcher = target.id == "sidebar-container";
    const min = Math.max(parseFloat(style.minWidth) || 0, launcher ? LAUNCHER_MIN : 200);
    let max = parseFloat(style.maxWidth);
    if (!Number.isFinite(max)) {
      max = win.innerWidth * MAX_SHARE;
    }
    return { min, max: Math.max(min, max) };
  },

  /**
   * The arrows move the splitter's edge the way they point, so the panel grows when its edge moves away from it, in
   * both directions of text; Home and End go to the narrowest and widest.
   */
  onKey(win, event, splitter, target, describe) {
    if (event.altKey || event.ctrlKey || event.metaKey || target.hidden) {
      return;
    }
    const { min, max } = this.limits(win, target);
    const box = target.getBoundingClientRect();
    const edge = splitter.getBoundingClientRect();
    const targetOnRight = box.left + box.width / 2 > edge.left + edge.width / 2;
    const step = event.shiftKey ? BIG_STEP : STEP;
    let width = box.width;
    switch (event.key) {
      case "ArrowLeft":
        width += targetOnRight ? step : -step;
        break;
      case "ArrowRight":
        width += targetOnRight ? -step : step;
        break;
      case "Home":
        width = min;
        break;
      case "End":
        width = max;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    width = Math.round(Math.min(max, Math.max(min, width)));
    if (target.id == "sidebar-container") {
      // Where Firefox keeps a dragged launcher width (SidebarState.expandedLauncherWidth)
      const state = win.SidebarController?._state;
      if (state) {
        state.expandedLauncherWidth = width;
      } else {
        target.style.width = `${width}px`;
      }
    } else {
      // Firefox's drag writes the same inline width, which SidebarState.panelWidth saves
      target.style.width = `${width}px`;
    }
    describe();
  },

  /**
   * Moves the launcher, the panel and the page from where they are drawn now to where Firefox lays them out next.
   * Called before Firefox changes anything (patches/0195): it measures at once, then waits for the change and for
   * the sidebar's own render. Calls in the same turn share one move.
   *
   * @returns {Promise<void>} Settles when the move ends, or at once when nothing moves.
   */
  animate(win) {
    // Expand on hover moves the launcher itself (browser-sidebar.js); a second move on the same parts would fight it.
    if (win.document.documentElement.hasAttribute("sidebar-expand-on-hover")) {
      return Promise.resolve();
    }
    const state = stateOf(win);
    if (state.pending) {
      return state.pending;
    }
    const doc = win.document;
    const focus = doc.documentElement.hasAttribute("sadim-focus");
    // Focus mode moves its floating sidebar itself (tabs/tabs.css)
    const parts = PARTS.filter(id => !focus || id == "sidebar-box" || id == "sidebar-splitter" || id == "tabbrowser-tabbox")
      .map(id => doc.getElementById(id))
      .filter(Boolean);
    const from = parts.map(el => drawn(win, el));
    state.pending = (async () => {
      await new Promise(resolve => win.queueMicrotask(resolve));
      try {
        await win.SidebarController?.sidebarMain?.updateComplete;
      } catch {}
      state.pending = null;
      return this.run(win, state, parts, from);
    })();
    return state.pending;
  },

  async run(win, state, parts, from) {
    const doc = win.document;
    const root = doc.documentElement;
    const area = doc.getElementById("browser");
    const page = doc.getElementById("tabbrowser-tabbox");
    const controller = win.SidebarController;
    for (const animation of state.running) {
      animation.cancel();
    }
    state.running = [];
    if (controller?._ongoingAnimations) {
      controller._ongoingAnimations = [];
    }
    releaseAll(state);
    area.style.clipPath = "";
    markMoving(win, state, false);
    const to = parts.map(el => drawn(win, el));
    const pageAt = parts.indexOf(page);
    const areaBox = area.getBoundingClientRect();
    const pageMid = pageAt >= 0 ? to[pageAt].left + to[pageAt].width / 2 : areaBox.left + areaBox.width / 2;
    const inset = parseFloat(win.getComputedStyle(root).getPropertyValue("--sadim-inset")) || 0;
    // browser.js's gReduceMotion carries the energy saver's gReduceMotionOverride, which the media query does not see;
    // it is also on until the window's idle tasks read the system's setting, as for Firefox's own motion at startup
    const reduced = win.gReduceMotion || win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ordered = Services.prefs.getBoolPref("sidebar.position_start", true);

    const moves = parts
      .map((el, i) => {
        const was = from[i].width > 0.5;
        const is = to[i].width > 0.5;
        const near = is ? to[i] : from[i];
        return { el, from: from[i], to: to[i], was, is, right: near.left + near.width / 2 > pageMid, page: el == page };
      })
      .filter(move => move.was || move.is);
    const moved = move =>
      move.was != move.is || Math.abs(move.from.left - move.to.left) > 0.5 || Math.abs(move.from.right - move.to.right) > 0.5;
    if (!moves.some(moved)) {
      return;
    }
    // More room for the panels is an entrance, on the smooth spring; less is an exit, on the micro one
    const room = moves.filter(move => !move.page).reduce((sum, move) => sum + move.to.width - move.from.width, 0);
    const curve = room > 0 ? SMOOTH : MICRO;
    const options = { duration: curve.duration, easing: curve.easing, fill: "both" };
    const animations = [];

    // Leaving parts stay drawn where they were, out of the flow, until they have gone
    const leaving = moves.filter(move => move.was && !move.is);
    for (const move of leaving) {
      hold(state, move.el, {
        position: "absolute",
        display: "flex",
        margin: "0",
        width: `${move.from.width}px`,
        height: `${move.from.height}px`,
        left: "0px",
        top: "0px",
        zIndex: "3",
      });
    }
    for (const move of leaving) {
      const box = move.el.getBoundingClientRect();
      hold(state, move.el, { left: `${move.from.left - box.left}px`, top: `${move.from.top - box.top}px` });
    }

    if (reduced || !ordered) {
      for (const move of moves) {
        if (move.was != move.is) {
          const fade = move.is ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }];
          animations.push(move.el.animate(fade, { duration: move.is ? FADE.IN : FADE.OUT, easing: "linear", fill: "both" }));
        }
      }
    } else {
      // Parts coming or going on one side travel as far as the page's edge on that side moves, so the gap between
      // them and the page, the strip of room before a panel, stays the same all the way
      const pageMove = pageAt >= 0 ? { from: from[pageAt], to: to[pageAt] } : null;
      const travel = side => {
        if (!pageMove) {
          return 0;
        }
        return side == "right" ? pageMove.from.right - pageMove.to.right : pageMove.from.left - pageMove.to.left;
      };
      // Parts that stay and get narrower keep their old width until the end, past the edge that moves the most, so
      // nothing inside them is laid out while they move; a negative margin keeps their place in the flow
      for (const move of moves) {
        if (!(move.was && move.is)) {
          continue;
        }
        move.anchorLeft = Math.abs(move.to.left - move.from.left) <= Math.abs(move.to.right - move.from.right);
        const shrink = move.from.width - move.to.width;
        if (shrink > 0.5) {
          const { el } = move;
          const style = win.getComputedStyle(el);
          const side = move.anchorLeft ? "marginRight" : "marginLeft";
          const margin = parseFloat(style[side]) || 0;
          const width = `${move.from.width}px`;
          hold(state, el, { minWidth: width, maxWidth: width, [side]: `${margin - shrink}px` });
        }
      }
      const clipped = { left: false, right: false };
      for (const move of moves) {
        const { el } = move;
        const side = move.right ? "right" : "left";
        const panel = el.id == "sidebar-box" || el.id == "sidebar-splitter";
        if (move.was && move.is) {
          const box = el.getBoundingClientRect();
          const radius = win.getComputedStyle(el).borderStartStartRadius;
          const fromX = move.anchorLeft ? move.from.left - box.left : move.from.right - box.right;
          const toX = move.anchorLeft ? move.to.left - box.left : move.to.right - box.right;
          if (Math.abs(fromX) > 0.5 || Math.abs(toX) > 0.5) {
            animations.push(el.animate([{ translate: `${fromX}px 0` }, { translate: `${toX}px 0` }], options));
            clipped[side] ||= panel;
          }
          const cut = [box.width - move.from.width, box.width - move.to.width];
          if (Math.abs(cut[0]) > 0.5 || Math.abs(cut[1]) > 0.5) {
            const clip = c => (move.anchorLeft ? `inset(0 ${c}px 0 0 round ${radius})` : `inset(0 0 0 ${c}px round ${radius})`);
            animations.push(el.animate([{ clipPath: clip(cut[0]) }, { clipPath: clip(cut[1]) }], options));
          }
        } else {
          // Coming in from past the page's old edge, or going out past its new one
          const shift = move.is ? travel(side) : -travel(side);
          const frames = [{ translate: "0 0" }, { translate: `${shift}px 0` }];
          animations.push(el.animate(move.is ? frames.reverse() : frames, options));
          clipped[side] ||= panel;
        }
      }
      // A panel passes under the room's edge on its side, not over the room
      if (clipped.left || clipped.right) {
        area.style.clipPath = `inset(0 ${clipped.right ? inset : 0}px 0 ${clipped.left ? inset : 0}px)`;
      }
    }

    state.running = animations;
    if (controller) {
      controller._ongoingAnimations = animations;
    }
    markMoving(win, state, true);
    await Promise.allSettled(animations.map(animation => animation.finished));
    if (state.running !== animations) {
      return;
    }
    for (const animation of animations) {
      animation.cancel();
    }
    releaseAll(state);
    area.style.clipPath = "";
    markMoving(win, state, false);
    state.running = [];
    if (controller?._ongoingAnimations === animations) {
      controller._ongoingAnimations = [];
    }
  },
};
