# Research: focus mode's gestures and motion, measured against Zen and Brave

Written 2026-12-18 for the pull request that rebuilds how focus mode reveals the frame and moves
(`tabs/SadimFocus.sys.mjs`, the "Glass" and "Focus mode" parts of `tabs/tabs.css`, `FOCUS_DELAYS` and
`FOCUS_MOTION` in `tabs/SadimTabsModel.sys.mjs`). The owner's words that day, after using beta 153.9.0.1b3:

> the animations are not that smooth

> gestures in focus mode are not working properly and motions are not good and smooth make easy gestures like in zen
> on compact mode

> on compact/focus mode why u removed the curved edges glassy?

> the focus mode must have easy accessible button

> please do real research on the web and record and use browsers like zen and brave

Every claim about another browser names its source or the run it comes from; every claim about Sadim names the file
that ships it. Ideas are taken and improved on, never copied: no Zen or Brave code is in Sadim, and Sadim's interface
names no other browser.

## 1. How this was done

- **Runs.** One Linux sandbox with no GPU, Xvfb at 96 dpi, each window 1440 × 900. Every browser was driven with real
  pointer moves (xdotool) and recorded at 60 fps:
  - Zen 1.27b (build 20261217071957, commit c4d1886, on Firefox 162.0.1): compact mode, English light and Arabic dark;
  - Brave 1.101.67 (Chromium 159): vertical tabs with expand on hover, and its focus mode;
  - Sadim beta 153.9.0.1b3 (build 20261218033745), focus mode in both tab layouts: **before**;
  - the same package with this pull request's files repacked into its `omni.ja`: **after**. The change is
    JavaScript, CSS and Fluent only, so nothing had to be compiled.
- **Numbers.** In Sadim and Zen a script in the browser's own chrome read, every frame (`requestAnimationFrame`), the
  boxes of the page, the toolbar and the sidebar and the root's attributes. Brave's numbers come from its recordings,
  frame by frame. A delay runs from the pointer's arrival or the click to the first frame that changed. Sadim's frame
  times in section 4 are from three runs with nothing recording.
- **Code**, read on 2026-12-18: Zen at the tag 1.27b (d946fe5; the package's commit c4d1886 is 17 commits away from
  it, none of them in a file with "compact" in its path) [Z1-Z9]; Brave at v1.101.67, the version that was run
  [B1-B5]; Chromium's animation defaults at Chromium 160 (c63758e) [B6]; Firefox ESR 153.9.0 at
  `FIREFOX_153_9_0esr_RELEASE` (ddb95fa) [F1-F8].
- **Zen's documentation** at docs.zen-browser.app, read on 2026-12-18; its pages carry no dates [Z10, Z11].
- The recordings and captures of other browsers show other companies' products and their reuse rights are UNVERIFIED,
  so they are private research and stay out of this public repository; this note says in words what each one showed.

## 2. What the user meets in each

### 2.1 Zen 1.27b, compact mode

From the code:

- **Reveal.** The hidden sidebar is translated by `calc(100% - var(--zen-compact-float) - 1px)` and keeps a
  transparent padding, which by the CSS's arithmetic leaves about 5 px inside the window that still takes the pointer
  [Z2]. The hidden top toolbar is an 8 px strip [Z3]. `mouseover` or `dragover` on either brings it in, with no delay
  (`zen.view.compact.hover-hack-delay`, fallback 0) [Z1].
- **Hide.** The sidebar stays 150 ms after the pointer leaves (`zen.view.compact.sidebar-keep-hover.duration`); the
  toolbar goes on the next frame [Z1, Z4]. A pointer that leaves the window past an edge is followed outside it by a
  native mouse tracker on Windows and macOS; Linux has none, so there the bar goes 1000 ms after the pointer has left
  [Z1, Z13].
- **Kept out** while a popup or menu opened from it is open, while the address bar has focus and while a tab is
  dragged [Z1, Z2].
- **Motion.** The sidebar comes in with `translate 0.25s linear(...)`, a spring that overshoots to 1.0109 at 72%, and
  goes with `translate 0.15s ease` [Z2]. The top strip's height and the toolbar's opacity change over 0.15 s
  ease-in-out both ways, while a negative margin keeps the page still [Z3]. Turning compact mode on or off animates
  the sidebar's margin with the Motion library: a spring with no bounce over 0.1 s [Z1].
- **Look.** The floating sidebar is a card 4 px from the window's edge with `box-shadow: rgba(0,0,0,0.24) 0 3px 8px`,
  opaque, or translucent with `backdrop-filter: blur(42px)` [Z6, Z7].
- **Keys.** Ctrl+S (Cmd+S) turns compact mode on and off and Ctrl+Alt+S keeps the floating sidebar out; Zen moves
  Firefox's Save Page to Ctrl+Alt+Shift+S to make room [Z5, Z9]. Its shortcuts page lists Alt+Ctrl+C for compact
  mode, which the code does not bind [Z11]. A "Compact Mode" button at the top of the sidebar is placed by default
  [Z8].

Measured (recordings zen-1, zen-2, zen-3):

- Turning compact mode on, the sidebar is gone in 136 ms.
- At the left edge the sidebar starts moving 0 to 20 ms after the pointer arrives, comes in over 255 ms, and goes in
  153 ms once the pointer has left.
- At the top, the strip grows from 8 to 38 px in 153 ms.
- In Arabic the sidebar sits at the right, but compact mode moves it to the left in one frame, and it then comes in
  from the left edge.

### 2.2 Brave 1.101.67, vertical tabs and focus mode

From the code:

- A window-wide event monitor watches every mouse move; when the strip is hidden, a 7 px band at its edge counts
  (`kHotCornerWidth = 7`) [B1].
- Expanding and collapsing wait 0 ms unless a command-line switch says otherwise [B2]. The width moves with Chromium's
  `gfx::SlideAnimation` defaults: 120 ms, `Tween::EASE_OUT`, that is 1 - (1 - t)² [B6].
- Expand on hover is on by default; the expanded strip is 220 px [B4]. The window losing focus collapses a strip that
  was expanded on hover [B3].
- No default key for vertical tabs or focus mode. Ctrl+Alt+T opens a new split tab [B5].

Measured (recordings brave-1, brave-2):

- Expand on hover: the collapsed strip, 45 px wide in this run, starts widening about 33 ms after the pointer enters
  and reaches 224 px in about 133 ms. It starts collapsing about 90 ms after the pointer leaves and takes about
  117 ms.
- Focus mode: the pointer at the top edge slides the toolbar down in 100 to 117 ms, and it goes about 0.5 s after the
  pointer leaves. The pointer at the left edge brought nothing in this run.

### 2.3 Firefox ESR 153, Sadim's base

- Expand on hover in Firefox's sidebar: a 200 ms delay, then 400 ms ease-in-out [F1, F2].
- Full screen: a 1 px strip at the top brings the toolbars in on `mouseover` [F3].
- Collapsing or expanding the sidebar (`_animateSidebarContainer`) animates each part by `translate` from its old box
  to its new one; a part that gets narrower keeps its old width, with a negative margin on its far side, until the
  move ends; ease-in-out over `sidebar.animation.duration-ms`, 200 ms [F1]. Sadim's move as focus mode turns on or off
  is the same technique (section 4.2).
- Ctrl+Alt+Z (Ctrl+Z on macOS) is Firefox's own sidebar key, live when `sidebar.revamp` is true: under "always-show"
  it expands or collapses the launcher, under "hide-sidebar" it shows or hides it [F1, F4, F5].
- The chrome window hears `mousemove` while the pointer is over a page drawn by a content process; Firefox's status
  panel relies on it [F8]. So an edge needs no element laid over the page.
- Gecko 153 does not blur a page drawn by a content process under `backdrop-filter` [M1, M3]. Mozilla fixed it in
  Firefox 161 [M2], with no uplift to ESR 153 recorded.

### 2.4 Sadim beta 153.9.0.1b3, before this change

Measured (recordings sadim-b3-1, sadim-b3-2, sadim-b3-3):

- **Tabs on top.** Turning focus mode on, the page's top jumps from 81 to 25 px in one frame, the address field snaps
  to its new height and the toolbar's buttons pop out. The line grows about 270 ms after the pointer reaches it, the
  tab strip fading in over 152 ms, and the frame goes about 300 ms after the pointer leaves. No edge.
- **Sidebar layout.** Turning focus mode on, the page's left side jumps from 254.5 to 6 px in one frame. The full frame
  grows about 350 ms after the pointer reaches the line, and about 220 ms after it reaches the window's edge once the
  opt-in edge is turned on. Grown, the sidebar is an opaque, square slab over the page card's corner. Choosing a tab
  in it gives the page focus, which hides the frame before the pointer has left it.

## 3. What was wrong

1. **Gestures.** The delays were long: 200 ms before the frame came, against 0 ms in Zen and Brave, and 300 ms before
   it went. The edge was off by default and limited to the sidebar layout. The page's host, the middle of the line at
   rest, did not count: only the empty space beside it grew the line. Choosing a tab in the grown frame hid the frame.
2. **Not smooth.** Turning focus mode on or off moved the page in one frame. Every move used
   `cubic-bezier(0, 0, 0, 1)`, which starts infinitely fast: it covers about 40% of a 200 ms move in the first 17 ms
   frame, so each move began with a jump. When the line grew or folded, its buttons appeared and disappeared at once.
3. **Glass and corners.** Focus mode turned the frame's glass off, and the sidebar came in as a square, opaque slab.
4. **No visible way in.** The only paths were the key, the context menus, View, the F2 actions and Settings.

## 4. What Sadim does now

### 4.1 Gestures (`initGrow` in `tabs/SadimFocus.sys.mjs`)

- One `mousemove` listener on the window, which hears the pointer over the page too (section 2.3). `zoneOf` says
  where the pointer is: within 8 px of the window's edge on the sidebar's side (`atRevealEdge`; right in Arabic,
  wherever Firefox's settings put the sidebar), or on the line away from its buttons. Never while a mouse button is
  held, so a drag or a text selection that reaches the edge brings nothing in.
- The top brings the full line (and, with tabs on top, the tab strip under it); the edge brings the sidebar, in either
  layout when there is one. Each after 50 ms (`sadim.focus.revealDelay`, 0 to 500): under what reads as a wait, over
  the time a pointer takes to cross the 24 px line on its way somewhere else.
- The frame goes 150 ms (`sadim.focus.hideDelay`, 150 to 1000) after the pointer moves off every part that is out;
  the gap between the floating sidebar and the window's edge counts as the sidebar (`inSidebarColumn`). The first
  timer stands, so a pointer that keeps moving does not put the hide off.
- A pointer that leaves the window past an edge it overshot leaves the frame out; it goes once the pointer is back over
  the page. Sadim does not hide on `mouseleave`. Zen follows a pointer outside the window only on Windows and macOS;
  on Linux it hides the bar 1000 ms after the pointer has left, wherever the pointer is [Z1, Z13].
- Kept out while focus is in it, a menu or panel opened from it is open, a tab is dragged or a permission prompt
  waits (`inUse`). Choosing a tab gives the page focus, but the frame stays while the pointer is on it, then goes
  150 ms after it leaves.
- Another window taking over hides the frame unless the key pinned it or it is in use. Hover is ignored here: a part
  that slid in under a still pointer stays `:hover`, because Gecko sends no new `mousemove` after a transform
  animation. When the window comes back, Gecko gives the page focus in the same task as the `activate` event; that
  focus is not taken for a click in the page, so a pinned frame stays.
- Turning focus mode on holds the top and the edge until the pointer has left both: a pointer still on the button does
  not grow the line it just thinned. Escape does the same and sends the frame away at once, except while the address
  field has focus, where Escape is the field's own.

### 4.2 Motion (`FOCUS_MOTION`, `flip` and `update` in `tabs/SadimFocus.sys.mjs`, `tabs/tabs.css`)

- **Curves.** Coming in: CSS's ease-out, `cubic-bezier(0, 0, 0.58, 1)`, which starts at 1.72 times its average speed
  and covers 11% of a 250 ms move in its first frame. Going: `cubic-bezier(0.3, 0, 1, 1)`, which starts from rest.
  A unit test computes each curve's starting speed from its control points and fails one over twice the average.
- **Durations.** The line and the tab strip come in over 200 ms, the sidebar over 250 ms for its longer way; anything
  leaving takes 150 ms. Opacity and transform only. Zen's numbers are close (250 ms in, 150 ms out); its spring and
  overshoot are not taken (section 6).
- **Turning on or off (flip).** The window is laid out once in its new state; then the page, the line and the sidebar
  each start where they were drawn and move to their new places in 250 ms by `transform`. A page that gets smaller
  keeps its old size past its end edge until the move ends (`margin-right`, or `margin-left` in Arabic, whichever side
  the sidebar is on), so no gap opens behind it and the side its lines start from never moves away and back. With tabs
  on top the tab strip leaves upward with the line, fading, or comes down ahead of it. The frame stays over the page
  while they move (`[sadim-focus-moving]`). This is Firefox's own technique for its sidebar [F1], with focus mode's
  curve.
- **The address field's height.** The field measures its height once and keeps it as a `min-height` (the layout
  breakout); Firefox's density change makes it let go at once and measure again a frame later [F6, F7]. Sadim sends
  that change before the move is measured. Sent after, the move missed 8 px of the line's height when focus mode
  turned off, and the page jumped 8 px in its first frame (`translate(-248.5px, -8px)` where -16px was due).
  `tabs/tests/check_browser.py` now checks that the move starts where the page was drawn.
- **Nothing pops.** As the line grows, its buttons fade in where they stand; as it folds, `[sadim-focus-grown]` is
  "leaving" for 150 ms while they fade out, and only then do they go. The field and the host cross-fade over 150 ms,
  also as focus mode turns on (the host starts from `opacity: 0` with `@starting-style`). Turning focus mode off,
  the toolbar's buttons and the field fade in as the line widens.
- **Reduced motion.** Every change happens in one frame: no move, no transition (checked with
  `ui.prefersReducedMotion` set to 1).

Measured after (recordings sadim-after-1, -2 and -3; frame times from three runs with nothing recording):

- **Sidebar layout, turning on.** The page's left side moves from 254.5 to 6 px and its top from 40 to 24 px over
  250 ms, the sidebar leaving with it. In this sandbox the move ran at about 30 fps (7 frames, median 33 ms): the page
  is laid out at its new width in the move's first frame and has to be drawn again at that size.
- **Turning off.** 6 → 254.5 px and 24 → 40 px over 250 ms at 60 fps (10 to 12 frames, median 17 ms, longest 34 ms).
- **The edge.** The sidebar starts 50 to 100 ms after the pointer arrives (the delay, then the next frames) and comes in
  over 250 ms at 60 fps (12 or 13 frames, median 17 ms). It goes 150 ms after the pointer leaves its column, in
  150 ms (7 or 8 frames, median 17 ms).
- **The top.** The line grows about 50 to 100 ms after the pointer reaches it and folds 150 ms after it leaves,
  after its buttons have faded.
- **Tabs on top.** Turning on and off at 60 fps: the page's top 81 ↔ 25 px; the tab strip leaves upward, fading, in
  about 220 ms, or comes down fading in. Growing, the strip slides 4 px and fades in over about 200 ms.
- **Arabic, dark.** The sidebar leaves to the right; the right edge brings it in at x 1187.5, 246.5 × 870 px, at
  60 fps; turning off, the page keeps its left margin until the move ends and slides left.

### 4.3 Glass and corners (`tabs/tabs.css`, "Glass" and "Focus mode")

- The line stays on the frame's glass in focus mode.
- The floating sidebar is laid on the page card's own edges: `inset-block: 0 var(--sadim-inset)`,
  `inset-inline-start: var(--sadim-inset)`, with the card's radius (`--sadim-panel-radius`), so their corners meet.
  It hides at `translate: calc(-100% - var(--sadim-inset) - 1px)`, just past the window's edge.
- Under Gecko 153 a translucent panel over the page cannot blur it [M1], so the panel keeps an opaque fill and draws
  a copy of the window's glass picture over it in a `::before`, laid where the window's picture lies. At rest the two
  meet without a seam (panel 171, 171, 184 against the frame's 170, 170, 183 in light; both 20, 20, 36 in dark), and
  the page's text never shows through the tabs.
- No shadow: a 1 px glass line, as everywhere in Sadim's glass.

### 4.4 The button and the keys

- **The focus button** (`addButton`), Saqr Icons' `focus`, at the toolbar's end beside the main menu in every window
  and both layouts. CustomizableUI places it once per profile, and a user who removes it keeps it removed. Its tooltip
  is "Turn on focus mode (Ctrl+Shift+F)", «شغّل وضع التركيز (Ctrl+Shift+F)». In focus mode it gives way to the line's
  leave button, "Leave focus mode (Ctrl+Shift+F)".
- **Ctrl+Shift+F** stays (owner, 2026-12-17). It is free in Firefox ESR 153 on Windows and Linux; on macOS Sadim binds
  Control+Shift+F, because Cmd+Shift+F is full screen there [F4]. Zen's Ctrl+S is not taken: it pushes Save Page aside
  [Z9].
- **Ctrl+Alt+Z** stays in focus mode, bringing the whole frame and keeping it out until pressed again. It is Firefox's
  own sidebar key [F4, F5]; without Sadim's handler, pressing it in focus mode would fold the launcher the user cannot
  see. Microsoft advises against Ctrl+Alt keys because Ctrl+Alt is AltGr on some keyboard layouts [W1], and Zen has an
  open report about its Ctrl+Alt keys [Z12]. Firefox ships Ctrl+Alt+Z already, so Sadim keeps it rather than add a
  second key; the button and the pointer are the easy paths.
- **The first-use hint** opens after the move has ended (`showHint`), anchored to the tab chip, and names what moved
  where: in the sidebar layout "Move the pointer to the top of the window for your tools, or to its edge for your
  tabs."

## 5. Ideas taken, and what Sadim does better

| Idea | Seen in (read or measured 2026-12-18) | What Sadim does |
| --- | --- | --- |
| Reveal at the window's edge, over the page | Brave's 7 px band [B1]; Zen's 5 px strip of the hidden sidebar [Z2]; Firefox's 1 px strip in full screen [F3] | 8 px, from a window-wide listener with no element over the page; follows the sidebar's side in Arabic, where Zen moves the sidebar to the left; never while a button is held |
| Reveal at once | Zen 0 ms [Z1]; Brave 0 ms [B2]; Firefox 200 ms [F2] | 50 ms, so crossing the line on the way to a button does not grow it |
| Linger before hiding | Zen's sidebar stays 150 ms [Z4]; Brave's collapse started after about 90 ms (measured) | 150 ms for both parts; overshooting the window leaves the frame out instead of hiding it |
| A floating card | Zen's card 4 px from the edge, with a shadow [Z6] | The panel lies on the page card's own edges and corners, glass, no shadow |
| Kept out while in use | Zen keeps the bar out for open menus and a focused address bar [Z1] | Focus inside, menus and panels from it, a dragged tab, a permission prompt, and a tab just chosen |
| Hide when the window loses focus | Brave collapses the strip [B3] | The same, unless pinned or in use; the pointer's stale hover does not count |
| Animate a layout change from the old boxes | Firefox's `_animateSidebarContainer` [F1] | The same technique for the page, the line, the sidebar and the tab strip, with a curve that starts under twice its average speed |
| A visible button | Zen's sidebar button placed by default [Z8]; Brave's Minimize Tabs button [B7] | A toolbar button whose tooltip names the key, replaced by the leave button in focus mode |

## 6. Not taken, and why

- **Springs and overshoot** (Zen's `linear()` spring to 1.0109, Motion's springs): `docs/DESIGN.md` allows no
  overshoot or bounce. CSS's ease-out gives a quick start and stops at the target without passing it.
- **Ctrl+S for focus mode** (Zen): it moves Save Page.
- **Shadows** (Zen's card): Sadim's glass uses a 1 px line, never a shadow.
- **`backdrop-filter` over the page** (Zen's acrylic): it does not blur a remote page in Gecko 153 [M1].
- **Following the pointer outside the window** (Zen's native tracker): it needs platform code and does nothing on
  Linux [Z13]. Leaving the frame out when the pointer overshoots gives the same forgiveness.
- **Expand on hover with a 400 ms move** (Firefox) and **collapse at 0 ms** (Brave): one is slow, the other hides the
  frame when the pointer slips a few pixels off it.

## 7. Left as it is

- At turn-on the line thins from 40 to 24 px in one frame. The buttons leaving it and the address field shrink in that
  frame while they fade out over 150 ms.
- At turn-off the tab chip, the leave button and the host vanish in one frame (they are not drawn outside focus mode)
  while the toolbar's buttons fade in over 200 ms.
- A page that gets wider (turn-on) is laid out at its new size in the first frame: its far side starts past the
  window's edge and slides in, and centred content shifts. A page that gets narrower (turn-off) keeps its far part
  past its end edge, under the sidebar or past the window's edge, and is laid out again at the end, when centred text
  and text set to its end edge move. Firefox's sidebar animation does the same [F1].
- Dragging something to the edge brings nothing in (Zen reveals on `dragover` [Z1]).
- After a menu opened from the frame closes, the gap between the window's edge and the panel does not count as the
  panel until the pointer moves.
- While the first-use hint is open (it is anchored in the frame), parts that came in do not go.
- Frame rate: in this GPU-less sandbox, turning on in the sidebar layout runs at about 30 fps; everything else runs at
  60 fps. Re-measure on a machine with a GPU before quoting it.

## 8. What this changes in the 2026-12-17 spec

The owner's words above name the problems. Each change below is this pull request's answer to one of them, and
replaces a rule of the internal focus-mode decision of 2026-12-17:

- "Edge reveal is an opt-in setting, sidebar layout only (`sadim.focus.revealOnEdge`, false): a 4 px strip": now on
  by default, in any layout with a sidebar, 8 px. Its Settings row shows whenever focus mode is on. The answer to
  "make easy gestures like in zen on compact mode".
- "No address peek, no floating mini bar, no top-edge strip": the pointer at the top of the window now grows the line.
  The same answer.
- Delays: 50 ms to reveal and 150 ms to hide, from 200 ms and 300 ms. The same answer.
- Motion: turning focus mode on or off moves the page, the line and the sidebar over 250 ms by `transform` instead of
  in one frame; the frame comes in on CSS's ease-out and goes on `cubic-bezier(0.3, 0, 1, 1)`, in place of
  `cubic-bezier(0, 0, 0, 1)` on every move. The answer to "the animations are not that smooth".
- "a toolbar button in the Customize palette (not placed by default)": now placed at the toolbar's end. The answer to
  "the focus mode must have easy accessible button".
- "the page loses its inset": the page keeps its card and inset (it already did in b3), and the floating sidebar
  takes the card's edges. The answer to "on compact/focus mode why u removed the curved edges glassy?".
- Glass in focus mode: the frame's glass and the panel's rounded corners stay. The same answer.

## 9. Sources

Zen, tag 1.27b, commit d946fe53355e2d5fd570d954915106dda37899e5:

- [Z1] `src/zen/compact-mode/ZenCompactMode.mjs`: hover targets
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/zen/compact-mode/ZenCompactMode.mjs#L615-L632,
  delay L74-78 and L747-776, listeners L855-859, hiding L836-851, outside the window L862-973, kept out L206-239,
  turning on and off L468-535.
- [Z2] `src/zen/compact-mode/sidebar.inc.css`, the hidden sidebar
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/zen/compact-mode/sidebar.inc.css#L44-L110
  and its reveal L159-280.
- [Z3] `src/zen/compact-mode/toolbar.inc.css`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/zen/compact-mode/toolbar.inc.css#L28-L58
- [Z4] `prefs/zen/compact-mode.yaml`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/prefs/zen/compact-mode.yaml#L5-L46
- [Z5] `src/browser/base/content/zen-keysets.inc.xhtml`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/browser/base/content/zen-keysets.inc.xhtml#L7-L38
- [Z6] `src/zen/compact-mode/zen-compact-mode.css`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/zen/compact-mode/zen-compact-mode.css#L8-L40
- [Z7] `src/zen/common/styles/zen-tokens.css`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/zen/common/styles/zen-tokens.css#L254-L259
- [Z8] `src/zen/common/sys/ZenCustomizableUI.sys.mjs`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/zen/common/sys/ZenCustomizableUI.sys.mjs#L30-L97
- [Z9] `src/browser/base/content/browser-sets-inc-xhtml.patch`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/browser/base/content/browser-sets-inc-xhtml.patch#L9-L12
- [Z10] Compact Mode, https://docs.zen-browser.app/user-manual/compact-mode
- [Z11] Keyboard Shortcuts, https://docs.zen-browser.app/user-manual/shortcuts
- [Z12] Issue 9127, https://github.com/zen-browser/desktop/issues/9127
- [Z13] `src/zen/compact-mode/ZenMouseTrackerInternal.h`
  https://github.com/zen-browser/desktop/blob/d946fe53355e2d5fd570d954915106dda37899e5/src/zen/compact-mode/ZenMouseTrackerInternal.h#L10-L41

Brave, v1.101.67:

- [B1] `vertical_tab_strip_region_view.cc`, the 7 px band
  https://github.com/brave/brave-core/blob/v1.101.67/browser/ui/views/frame/vertical_tabs/vertical_tab_strip_region_view.cc#L837-L838
- [B2] The same file, the expand and collapse delays, L1219-1288.
- [B3] The same file, collapsing when the window loses focus, L457-472.
- [B4] `brave_tab_prefs.cc`
  https://github.com/brave/brave-core/blob/v1.101.67/browser/ui/tabs/brave_tab_prefs.cc#L42-L44
- [B5] `accelerator_table.cc`
  https://github.com/brave/brave-core/blob/v1.101.67/chromium_src/chrome/browser/ui/accelerator_table.cc#L24-L25
- [B6] Chromium 160, `slide_animation.h`
  https://github.com/chromium/chromium/blob/c63758ea9983d2ff472db32bdb71892d3cae06c5/ui/gfx/animation/slide_animation.h#L108-L121
  and `tween.cc`
  https://github.com/chromium/chromium/blob/c63758ea9983d2ff472db32bdb71892d3cae06c5/ui/gfx/animation/tween.cc#L71-L72
- [B7] Brave's blog, https://brave.com/blog/vertical-tabs/, and https://brave.com/whats-new/hide-vertical-tabs/

Firefox ESR 153.9.0, commit ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1:

- [F1] `browser/components/sidebar/browser-sidebar.js`: `_animateSidebarContainer`
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/components/sidebar/browser-sidebar.js#L1209-L1426
  (options L1259-1264, the width held L1363-1364), `handleToolbarButtonClick` L1431-1470, expand on hover L2462-2487.
- [F2] `browser/app/profile/firefox.js`
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/app/profile/firefox.js#L2203-L2207
- [F3] `browser/themes/shared/tabbrowser/fullscreen-and-pointerlock.css`
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/themes/shared/tabbrowser/fullscreen-and-pointerlock.css#L23-L30
- [F4] `browser/base/content/browser-sets.inc.xhtml`: the keys
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/base/content/browser-sets.inc.xhtml#L133-L434
  (full screen on macOS L240, the sidebar key L315-322).
- [F5] `browser/base/content/browser-sets.js`
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/base/content/browser-sets.js#L346-L354
- [F6] `browser/components/urlbar/content/UrlbarInput.mjs`: `_on_uidensitychanged`
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/components/urlbar/content/UrlbarInput.mjs#L6155,
  `#updateLayoutBreakout` L2964, `#stopBreakout` L3377, `#updateLayoutBreakoutDimensions` L3405-3440.
- [F7] `browser/themes/shared/urlbar-searchbar.css`
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/themes/shared/urlbar-searchbar.css#L141-L143
- [F8] `browser/themes/shared/tabbrowser/content-area.css`, the status panel and the mouse tracker
  https://github.com/mozilla-firefox/firefox/blob/ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1/browser/themes/shared/tabbrowser/content-area.css#L412-L424

Mozilla bugs, read 2026-12-18:

- [M1] Bug 1799334, "backdrop-filter doesn't blur remote `<browser>` element",
  https://bugzilla.mozilla.org/show_bug.cgi?id=1799334
- [M2] Bug 2079476, the fix, shipped in Firefox 161, https://bugzilla.mozilla.org/show_bug.cgi?id=2079476
- [M3] Bug 1773402, a duplicate of bug 1799334, https://bugzilla.mozilla.org/show_bug.cgi?id=1773402

Other:

- [W1] Microsoft, Guidelines for Keyboard User Interface Design,
  https://learn.microsoft.com/en-us/previous-versions/windows/desktop/dnacc/guidelines-for-keyboard-user-interface-design
- CSS Easing Functions Level 1 (the `ease-out` keyword is `cubic-bezier(0, 0, 0.58, 1)`),
  https://www.w3.org/TR/css-easing-1/
