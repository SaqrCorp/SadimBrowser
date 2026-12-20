# Sadim source audit: all areas, Tor column, Tor engineering notes, index

**A record, not current instructions.** Written 2026-12-20 against Sadim at `bb4803e` (a note that says otherwise
names its own commit), brave-core `732a95308`, zen-browser/desktop `74e8945911ee` and Tor Browser 16.0.4's source
release. It says what was measured that day. Where the tree has moved since, the numbers below are the ones at that
commit, and the current ones live in `docs/MAP.md` and `docs/PATCHES.md`.

## Corrections, recorded in place

Two counts were wrong when this audit was written. Both were found by reconciling it against the tree at `9a871e8`
the same day, and the notes say so themselves, where they are:

- Area 1: "This note said 101 patches. There are 100 patch files: `git ls-tree bb4803e patches/ | grep -c '\.patch$'`
  returns 100, and the 101st entry was README.md in a directory listing."
- Area 4: "This note said '12 patches are installer, uninstaller, update or crash-reporter work' beside a list of
  ranges that add up to 14. The 12 came from grepping file names for installer/uninstaller/crash/update, which misses
  0024-firstrun-locale-pref and 0025-firstrun-strings; by the rule as written, the answer is 14."

The same note records the two numbers that differ between commits (1,806 added lines and a 744-line `settings/prefs.js`
at `bb4803e`; 1,821 and 748 at `9a871e8`). Those are the same measurement at two commits, not a disagreement. One more,
ours: `wc -l` on `settings/prefs.js` at `bb4803e` is 743, not 744, and the file ends with a newline; nothing depends on
the difference.

The body below is otherwise unchanged.

Read against brave-core 732a95308, zen-browser/desktop 74e8945911ee and Tor Browser 16.0.4's source release; Sadim at bb4803e unless a note says otherwise. Every claim carries file and line. Corrections from the documentation agent's reconciliation are recorded in place at 2026-12-20 13:34 (area 1: 100 patches, not 101; area 4: 14 installer/update/crash patches, not 12).



---

# Source audit, area 1: tabs, the vertical strip, and the tab model
Sources read: brave-core 732a95308 (2026-12-19), zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave: what they do and how

The vertical strip is Chromium's own, extended rather than rewritten. Their patches touch the upstream files
(patches/chrome-browser-ui-tabs-vertical_tab_strip_state_controller_impl.cc.patch,
patches/chrome-browser-ui-views-tabs-vertical-vertical_tab_strip_expand_on_hover_lock.cc.patch,
patches/chrome-browser-ui-views-frame-vertical_tab_strip_region_view.cc.patch), and the real work is a Brave
subclass in browser/ui/views/frame/vertical_tabs/vertical_tab_strip_region_view.cc (1,343 lines, plus a 81-line
_mac.mm for the platform difference).

Mechanism, from that file and its header:
- a State enum (collapsed / uncollapsed / hovered / pressed button, header lines 51-58) drives everything;
- the width change is gfx::SlideAnimation (header line 256), with AnimationProgressed/AnimationEnded as the hooks,
  so motion comes from the platform's animation framework rather than hand-rolled timers;
- state persists per window through pref members (expanded_state_per_window_pref_, expanded_width_pref_, default
  expanded width 220, header lines 245-251);
- hover expansion is gated by a lock object (VerticalTabStripExpandOnHoverLock) that the patch rewires to the
  Brave subclass, so a popup or a drag can hold the strip open.
- Tree tabs are a second, larger system: browser/ui/tabs/tree_tab_model.cc and .h, tree_tab_session_manager.h,
  brave_tree_tab_strip_collection_delegate.cc, tree_tab_view_utils.cc (12 files). That is a parent/child tab model
  with its own session restore, not a visual grouping.

What it costs them: they subclass a Chromium class and keep it in sync through a patch that renames the base to
ChromiumImpl, which is a maintenance contract with upstream on a file Chromium actively changes. Their own test
weight shows it: vertical_tab_strip_browsertest.cc is 3,179 lines and upstream_tree_tabs_browsertest.cc another 675.

## Zen: what they do and how

Vertical tabs are a CSS re-layout of Firefox's strip (src/zen/tabs/zen-tabs/vertical-tabs.css turns #tabbrowser-tabs,
#TabsToolbar and #titlebar into a column), backed by 25 patches into the tab model itself (Tabbrowser-sys-mjs.patch,
content/tabs-mjs.patch, content/tab-mjs.patch, content/drag-and-drop-mjs.patch, TabsList-sys-mjs.patch,
AsyncTabSwitcher-sys-mjs.patch, TabUnloader-sys-mjs.patch, content/browser-ctrlTab-js.patch,
browser/components/sidebar/browser-sidebar-js.patch). Compact mode needs native pointer tracking:
src/zen/compact-mode/ZenMouseTracker.cpp with Cocoa and Win backends.

What it costs them: the deepest rebase surface of the three, and three platform implementations of one behaviour.

## Sadim: what we do

- The layout rule is a pure function: layoutOf({verticalTabs, visibility}) in tabs/SadimTabsModel.sys.mjs, tested
  without a browser.
- Vertical tabs are Firefox's own (settings/prefs.js:626, sidebar.verticalTabs false by default), styled by
  tabs/tabs.css (1,059 lines) and theme/browser/themes/shared/sadim/browser.css (854 lines).
- Spaces hide and show tabs through Firefox's hideTab/showTab (tabs/SadimSpaces.sys.mjs), so the tab model itself is
  untouched: no patch to tabs-mjs, tab-mjs or Tabbrowser.
- We add exactly one tab context menu item of our own (context_sadimToggleVerticalTabs, tabs/SadimTabs.sys.mjs:203).

## What ours costs us, honestly

- No tree tabs. Brave has a parent/child model with session restore; we have flat tabs plus groups
  (tabs/SadimTabGroups.sys.mjs). A user who wants nested tabs has to go to Brave.
- No per-window strip state of our own: the strip's expanded width is whatever Firefox remembers. Brave persists
  collapsed state and width per window, and a user notices that on the second window.
- Drag between spaces does not exist, and we do not handle drag ourselves (Firefox's own drag runs untouched), so
  moving a tab across spaces is not possible today. That is the cost of not patching the model.
- Motion: our strip has no width animation of our own; Firefox's own behaviour applies. Brave's SlideAnimation on the
  strip width is the thing a person feels when they collapse it.

## Where ours is better, with the evidence

- Rebase cost: 100 patches against Brave's ~10 upstream patches plus a 1,343-line subclass against a moving Chromium
  file, and Zen's 25 tab-model patches. Our tab rules live in ordinary modules.
- Testability: SadimTabsModel is pure and tested; neither Brave's region view nor Zen's manager can be tested without
  a running browser.
- RTL: our layout function takes direction into account where theirs handle it at the edge of a gesture or not at all.

## The one thing I would take from this area

Brave's State enum plus a single width animation is the smallest correct shape for "collapse the strip": one state
value, one animation object, pref-backed width. If we ever add strip motion of our own, that is the shape to copy,
not Zen's strip translate, because ours would then be testable in the model and visible in one place.

CORRECTION, 2026-12-20 13:34. This note said 101 patches. There are 100 patch files: `git ls-tree bb4803e patches/ |
grep -c '\.patch$'` returns 100, and the 101st entry was README.md in a directory listing. Area 4 has the correct
number and the set now agrees with itself.


---

# Source audit, area 2: privacy and content blocking
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## The headline fact, and it is a good one for us

Our blocking engine is Brave's engine. components/sadimshield/rust/core/src/lib.rs, line 7: "SShield's engine set
over Brave's adblock-rust 0.12.1, the copy Firefox ESR 153 vendors." Brave vendors the same crate one minor ahead
(third_party/rust/adblock/v0_13). So the comparison in this area is not engine quality; it is what each project
built around the same crate.

## Brave: what they do and how

- Engine: adblock-rust through a cxx bridge (components/brave_shields/core/browser/ad_block_engine_wrapper.cc
  includes adblock/rs/src/lib.rs.h), wrapped by ad_block_engine.cc (376 lines) and ad_block_service.cc (528 lines).
- Sources are pluggable providers, one class each: ad_block_component_filters_provider.cc (lists shipped by the
  component updater), ad_block_custom_filters_provider.cc (rules the user typed), ad_block_default_resource_provider
  (scriptlets and redirect resources), ad_block_dat_cache_manager.cc (their DAT cache), with
  ad_block_filters_provider_manager.cc fanning them into one engine.
- Per-site control lives in a Shields panel: components/brave_shields/resources/panel (and panel_new), a full web UI
  with per-site settings.
- Fingerprinting is not left to the engine: browser/farbling/ holds per-API farbling with its own browsertests
  (brave_screen_farbling_browsertest.cc, brave_webgl_farbling_browsertest.cc, brave_navigator_languages_farbling,
  brave_navigator_plugins_farbling, brave_navigator_usb_farbling, brave_enumeratedevices_farbling).
- Metrics: ad_block_list_p3a.cc — they count usage for product decisions.

What it costs them: four providers, a panel, a farbling layer per API, and the maintenance of a cxx bridge plus a
vendored crate — all of it living inside Chromium's own content settings and network stack.

## Zen and LibreWolf: no engine

Zen has no content-blocking engine at all (prefs/privatefox only); LibreWolf is prefs plus uBlock Origin as an
extension. Neither ships a filter engine of its own.

## Sadim: what we do

- Same crate, different plumbing: components/sadimshield/rust/core (lib.rs 591 lines, danger.rs 355, urlskip.rs 649,
  tests.rs 1037) with components/sadimshield/rust/ffi/src/lib.rs (270) wrapping it for Gecko, and
  components/sadimshield/SadimShield.cpp calling into it from Necko's URL classifier. Blocking happens in the network
  path, not in a content script.
- Two layers, deliberately: the installed bundle's lists, and emergency rules published apart so a serious rule
  reaches users in minutes (lib.rs lines 9-13). Both are built off the main thread and swapped in whole, so a lookup
  never sees half an update.
- Dangerous-site lists are a separate structure, not filter rules: a DangerSet looked up only for page loads
  (danger.rs), because phishing hosts are not a filter-list problem.
- Bundles are signed and each file is named by its SHA-256 (docs/SHIELD.md), fetched with an ETag, manifest every few
  hours and emergency file every half hour, no cookies, no referrer, no identifier
  (components/sadimshield/SadimShield.sys.mjs, lines 15-22).
- Cosmetics and stand-in scripts run in a window actor (SadimShieldParent/Child.sys.mjs), with procedural rules on a
  MutationObserver (SadimShieldChild.sys.mjs:246-249).
- Look-alike sign-in pages get their own actor and need no lists (SadimShieldLoginParent/Child).
- Counts stay on the device, four numbers per ISO week, never from a private or Tor window
  (SadimShieldCount.sys.mjs), cleared with history (patches/0168).

## What ours costs us

- Engine version: Brave is on adblock-rust v0_13, we are on 0.12.1 because we take the copy Firefox ESR 153 vendors.
  That is a deliberate trade (no extra vendored crate to rebase) and it means new filter syntax lands with Firefox,
  not with us.
- No custom filters. Brave lets a user add rules (ad_block_custom_filters_provider.cc); we have no equivalent, and
  someone who knows uBlock syntax will notice within a day.
- No per-API farbling of our own. Brave rewrites screen, WebGL, languages, plugins, USB and device enumeration in
  Blink; we add targets to Gecko's Fingerprinting Protection and leave the APIs to Mozilla
  (SadimShieldFingerprinting.sys.mjs). Ours is the Arabic-first argument (no time zone or language change) and it is
  also less coverage than Brave's.
- Cosmetics through a MutationObserver in the child actor cost page-time work on heavy DOMs; Brave's cosmetic engine
  filters in the same pass as network rules.

## Where ours is better, with the evidence

- Signed bundles with a hash per file, versus Brave's reliance on the component updater's signing for the whole
  component. A single tampered list file in our model fails the bundle.
- Emergency rules as a second layer with a 30-minute cadence, so a bad rule can be fixed without shipping a bundle.
- A danger set for phishing that is not expressed as filter rules, plus a look-alike sign-in warning that needs no
  lists at all. Brave's phishing protection is component-list based.
- No usage metrics at all: their ad_block_list_p3a.cc has no counterpart in our tree.


---

# Source audit, area 3: split view and multiple panes
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave: what they do and how

Brave does not write a split view from scratch; it subclasses Chromium's. browser/ui/views/frame/split_view/ holds
BraveMultiContentsView : public MultiContentsView (brave_multi_contents_view.h:35) with 597 lines of .cc, plus
BraveContentsContainerView (210), BraveContentsContainerOutline (313, the focus ring round the active pane),
BraveMultiContentsViewMiniToolbar (141) and a 68-line delegate.

What they add on top of Chromium: a web panel that can sit on either side with its own width and resize handling
(SetWebPanelContents, SetWebPanelWidth, SetWebPanelOnLeft, OnWebPanelResize), an animated close for that panel
(StartWebPanelCloseAnimation, CancelWebPanelCloseAnimation), per-pane corner radii (UpdateContentsCornerRadii), a
mini toolbar per pane, and a handler for the active pane's domain changing (OnShowActiveContentsDomainChanged).

What it costs them: they own a subclass of a Chromium view that Chromium itself is actively changing, plus 1,437 lines
and a unit test. The payoff is a split view that behaves like the rest of their UI.

## Zen: what they do and how

Zen replaces Firefox's split view with its own layout engine: src/zen/split-view/ZenViewSplitter.mjs is 3,221 lines
with a recursive node model (nsSplitLeafNode, nsSplitNode) and two stylesheets (zen-split-group.inc.css 448,
zen-split-view.css 323). That gives nested splits (a pane split again), groups, and rearranging by keyboard and drag.

What it costs them: the largest single feature file in their tree after the workspace manager, and a full replacement
of a platform feature, which means every Firefox fix to split view has to be re-earned.

## Sadim: what we do

We keep Firefox's own split view and restyle only its picker: patches/0096-sadim-splitview-picker.patch touches
browser/components/tabbrowser/content/opentabs.css and opentabs-splitview.css. The split itself, its panes, resizing
and closing are Mozilla's code, and our only addition is the look of the picker and our sidebar splitter
(patches/0170-sadim-sidebar-splitter.patch) for the panels.

## What ours costs us

- Two panes only. Brave's is also two panes plus a web panel; Zen's nests arbitrarily. Ours is the floor of the three.
- The picker detour: creating a split is a menu item and then a second screen to choose the tab, which I filmed in
  Floorp and which our build shares because it is the same Firefox picker. That is the change I would make first in the picker, and it is a real
  friction, not a cosmetic one.
- No mini toolbar or focus ring of our own, so an active pane in a split is less clearly marked than in Brave.

## Where ours is better

- Zero maintenance on the split itself: Firefox's fixes arrive with each ESR bump, and our patch is two stylesheets.
  Brave's 1,437 lines and Zen's 3,221 are the price of the alternative.
- Our patch surface for this area is the smallest of the three by two orders of magnitude, which matters for a launch
  and for every rebase after it.

## The judgement

For the release, ours is the right shape: a platform feature with our skin on it. The one change worth making is the
picker, because that is what a person feels, and it should be done in the picker's own code (a menu submenu that
chooses the pane) rather than by replacing the split view, which is what Zen did and what cost them 3,221 lines.


---

# Source audit, area 4: the patch surface, measured against Brave's
Question asked: does an ESR bump stay routine, the way Brave takes a Chromium bump and comes out better for it.

## Our patch set, measured (sadim bb4803e; see the commit note below)

- 100 patches in patches/, numbered 0001-0195.
- 1,806 lines added, 643 removed. Median patch is 12 lines. The largest is 182
  (0190-sadim-form-controls.patch, +124/-58), and no patch reaches 300 lines.
- 152 distinct upstream files touched, across 100 patches, so about 1.5 files per patch.
- Not one patch creates or deletes a file: all our own code lives in our own directories (tabs/, features/,
  components/, theme/, shield/) and the patches only hook it into upstream files. That is the single best property of
  our layer and it is worth protecting.
- Where the risk actually sits is concentration, not volume: 23 patches touch a manifest (jar.mn, moz.build,
  package-manifest.in), 61 touch upstream JavaScript, 15 touch upstream CSS. The hot files:
  toolkit/themes/shared/desktop-jar.inc.mn is touched by 9 different patches, browser/components/moz.build by 9,
  browser/components/preferences/preferences.js by 7, browser/themes/shared/jar.inc.mn by 5, the design-system token
  files by 4 each, and both NSIS installer scripts by 4 each.
- 14 patches are installer, uninstaller, update or crash-reporter work: 0020-0027 (eight, including the two first-run
  string patches 0024 and 0025), 0030-0032 (three) and 0035-0037 (three). Nothing in a layering approach can deliver
  those; they earn their place permanently.

## Brave's layer, for shape rather than score

- 1,663 patch files under patches/, 8,744 lines added, 3,344 removed, 1,662 distinct upstream files.
- 1,341 rewrite/*.yaml files. This is their answer to rebase pain: instead of a diff with line context, a rewrite
  rule names where a change goes in terms of the surrounding code, so an upstream edit nearby does not break it.
- Tooling that assumes a rebase every cycle: script/brave_chromium_utils.py, script/override_utils.py,
  script/chromium-rebase-l10n.py, script/manage-bp-ids.py, plus a rewrite/ directory that is machine-read.
- The ChromiumImpl pattern: where they need to change a class they do not own, they patch it to expose a
  `<Name>_ChromiumImpl` base and subclass it in their own tree (vertical_tab_strip_region_view.cc is the example in
  area 1). Their patch is then a rename and a type change, not a rewrite of the file.

The comparison in one line: Brave is sixteen times our patch volume and carries the machinery to make that volume
routine; we are a thin layer with almost none of the machinery, and the little friction we do have is concentrated in
about ten files that upstream edits every release.

## What it would take to get our shape closer, in order

1. Own each manifest once. Right now 9 patches insert into desktop-jar.inc.mn and 9 into moz.build. Replace them with
   one patch per manifest that inserts a single include or a generated block, or better, one patch that points the
   build at a Sadim manifest of our own. Size: 1-2 days. Risk: low but not zero, because a build-file mistake stops
   the build rather than a feature, so it wants a green CI run and not a Friday. Payoff: the largest single conflict
   cluster on every ESR bump disappears.
2. A drift report in CI. A script that takes a new ESR tag, applies our 100 patches in order, and prints which ones
   failed and at which hunk, with the upstream commit that moved the line. Size: 1-2 days. Risk: none to the product,
   it is tooling. Payoff: an ESR bump becomes a list of twenty things to look at instead of a merge war discovered at
   build time. This is the closest thing to Brave's rewrite system that we need at our size; a full rewrite layer is
   not worth it for 1,800 lines.
3. Collapse the preferences.js patches. Seven patches edit the same upstream preferences file. One patch that loads
   one Sadim module which registers all our sections would remove six conflict points and read better. Size: about a
   day. Risk: medium-low, settings are easy to break silently, so it needs a click-through of every section.
4. Leave the rest alone. The installer, update-host, MAR, crash-reporter, langpack-branding, shield-hook, form-control
   and urlbar-engine patches are behaviour that only a patch can deliver, and their files (NSIS scripts, package
   manifest, branding) change rarely. They earn their place.

## What this means for 22 December

Nothing in the ordered list is required for the release, and two of the four moves touch build files, which is the one
category of change that can turn a launch day into a build failure. My read: ship on the 22nd with the patch surface
exactly as it is, then do items 1 and 2 in the first week after, where a broken build costs a day rather than the
launch. Items 3 and 4 are ordinary cleanup whenever the settings area is next opened.

The structural statement for the founder, in one sentence: our layer is already thin enough to take an ESR bump
without heroics (100 patches, 1,800 lines, no file creation), and the work that would make it routine is two days of
tooling and manifest consolidation, not a re-architecture.

CORRECTION AND COMMIT NOTE, 2026-12-20 13:34.
- This note said "12 patches are installer, uninstaller, update or crash-reporter work" beside a list of ranges that
  add up to 14. The 12 came from grepping file names for installer/uninstaller/crash/update, which misses
  0024-firstrun-locale-pref and 0025-firstrun-strings; by the rule as written, the answer is 14. Corrected above.
- Every number in this area was measured at bb4803e. The documentation agent measured at 9a871e8 and got 1,821 added
  lines against my 1,806, because patch 0071 grew by 15 lines between the two commits; and settings/prefs.js at 748
  lines and 230 prefs against my 744 and 229. Those are the same measurement at two commits, not a disagreement.


---

# Source audit, area 5: media, playback and picture-in-picture
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave: a media product, not a control strip

- Playlist is a keyed service that downloads media and plays it from a sidebar: components/playlist (~6,817 lines
  across the component, including a 1,424-line service unittest) with playlist_service.h pulling in a
  playlist_media_file_download_manager, a thumbnail downloader, a streaming path, a P3A metrics reporter and a mojo
  interface. The UI is browser/ui/views/playlist (~1,814 lines: add bubble, bubbles controller, action dialogs).
- On top of that they inherit Chromium's global media controls and MediaSession integration, so play/pause also
  appears in the toolbar and in the OS media widget.

What it costs them: a download pipeline, a cache to invalidate, DRM questions (they have a brave_drm component for
it), and a second place where media lives. It is a feature, not a control.

## Zen: a control surface over the platform

- src/zen/media/ZenMediaController.sys.mjs (830 lines) builds cards from Firefox's own per-browser MediaController:
  getPositionState(), isPlaying, getMetadata(), isBeingUsedInPIPModeOrFullscreen, plus its events. Up to three stacked
  cards with two peek levels, play/pause, previous, next, a progress bar, and PiP awareness through the toolkit's
  PictureInPicture module. No downloading, no cache, no second copy of the media.

What it costs them: UI state (three cards, peek levels, per-card timers), which is the cheap half of the problem.

## Sadim: the platform's own, and nothing above it

- No media module in our tree. What a person gets is Firefox's: the tab's own controls, the PiP button, and the
  platform's media handling. Our patches/0041 references picture-in-picture only in passing.

## What ours costs us

- A user playing music has only the tab to go back to. Zen gives them a card in the sidebar; Brave gives them a
  playlist that keeps playing when the tab is gone. Ours gives the least of the three, and this is the one area in the
  audit where we are simply behind both.
- No PiP affordance of our own: the platform's button is there, but nothing in our UI points at it.

## Where ours is better, or could be

- Nothing to maintain, and no second copy of media on disk, which is the privacy-respecting default and consistent
  with the rest of the browser. Brave's Playlist stores media files in the profile; that is a decision we would have to
  justify in an Arabic-first privacy browser.
- The cheapest real improvement is Zen's technique, not Brave's: read MediaController and draw one row. It is about
  four days in our tree and it adds no storage, no downloads and no DRM surface.

## The judgement

For a browser that promises to block trackers, a Playlist that caches media is a product decision we should not copy
without a reason. A single media row in the sidebar is the version of this feature that fits Sadim, and it is the one
I would put on a list after the release rather than in dev2.


---

# Source audit, area 6: settings and keyboard shortcuts
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave: one WebUI page per feature

- Settings are Chromium's WebUI, extended feature by feature: browser/resources/settings holds 136 TypeScript files,
  about 21,600 lines, with a page directory per Brave feature (brave_privacy_page, brave_tor_page, brave_sync_page,
  brave_appearance_page, brave_search_engines_page, brave_new_tab_page, brave_wallet_page, brave_web3_domains_page,
  brave_leo_assistant_page, ad_block_only_mode_page, brave_routes.ts wiring them in).
- The cost is real and paid once: a build system, TypeScript, bundling, and a Chromium settings architecture to keep
  up with. The benefit is that each feature owns its page and a new feature adds a directory rather than editing a
  shared file.
- Keyboard shortcuts: Chromium exposes no user remapping of browser shortcuts (its keyboard-shortcuts page covers
  extension commands only). Brave adds its own accelerators through the platform's accelerator table
  (browser/ui/views/accelerator_table_unittest.cc) and does not give the user a remapping surface.

## Zen: restyle, and let Firefox own the keys

- Settings: Firefox's own about:preferences with a Zen left rail and custom CSS (src/zen/settings/
  zen-settings-window.css) plus declarative pref files. Cheapest of the three, and it inherits every Firefox settings
  improvement.
- Keys: the most useful thing in this area. src/zen/kbs/ZenKeyboardShortcuts.sys.mjs says shortcuts are now plain
  `<key>` elements in zen-keysets.inc.xhtml and customisation is handled by Firefox's own CustomKeys /
  CustomKeysParent (about:keyboard); the JS file exists only to migrate users off Zen's old JSON store. They paid for
  building their own store first and then moved to the platform.

## Sadim: XUL sections inside Firefox's preferences

- Our settings are our own sections inside about:preferences: 14 sections, patches 0045, 0185 and 0188, with
  browser/components/preferences/preferences.js edited by seven different patches (the concentration noted in the
  patch-surface area).
- Keys: defined in our modules (Ctrl+Shift+F in tabs/SadimFocus.sys.mjs:117, the space keys in tabs/SadimTabs.sys.mjs,
  F2 and Alt+Shift+L in features/SadimFeatures.sys.mjs). features/SadimFeatures.sys.mjs says it plainly: about:keyboard
  lists only the keys Firefox names in CustomKeysParent.sys.mjs, so our keys do not appear there and cannot be rebound.

## What ours costs us

- Seven patches on one upstream preferences file is the single most likely place for an ESR conflict inside the UI
  layer.
- Our keys are invisible to about:keyboard. A user who wants to change Ctrl+Shift+F cannot, and Zen's user can. That is
  a visible gap in a browser that already ships a shortcut surface.
- No settings search integration for our sections beyond what Firefox gives us (patches 0185/0188 handle focus).

## Where ours is better

- No build system: our settings are XUL and CSS, so a section is a file and a patch rather than a TypeScript page with
  a bundler. For a four-day release, that is the difference between shipping a setting and not.
- We are not behind on settings content: 14 sections against Brave's ~18 pages, and ours are native to the platform.

## What I would change, in order

1. Register Sadim's keys in CustomKeysParent so about:keyboard lists and rebinds them. A day, chrome-only, and it
   turns a gap into a feature we can point at. This is the highest value-per-hour item in the area.
2. Collapse the seven preferences.js patches into one that loads a single Sadim module registering every section (the
   same move as the manifest consolidation in area 4). About a day, and it needs a click-through of every section.


---

# Source audit, area 7: performance and memory
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave: a measurement component, and Chromium's own memory work

- components/brave_perf_predictor (~1,580 lines including two unit tests) is a bandwidth model: a linear regression
  over page resources that estimates how many bytes Shields saved, with a P3A tracker on top
  (p3a_bandwidth_savings_tracker). It predicts and reports; it does not manage tabs.
- Memory: Chromium's own memory saver and tab discarding are inherited, not re-implemented. No Brave memory-saver
  module turned up in the browser tree.

What it costs them: the model has to be trained and kept honest, and its output is a marketing number as much as a
product one.

## Zen: prefs, not code

- prefs/fastfox/smoothscroll.yaml carries msdPhysics tuning and wheel deltas with per-platform conditions, and
  prefs/firefox/performance.yaml carries Firefox's own performance dials. There is no Zen memory management of its own.

## Sadim: our own unloader, and our own harness

- components/sadimperformance is 711 lines across five modules. SadimMemorySaver.sys.mjs (165 lines) unloads tabs the
  user has not selected for a set time, reusing Firefox's TabUnloader ordering and rules (never the selected tab,
  media, PiP, camera, microphone, screen sharing, or a private window), adding our own rules
  (SadimPerformanceRules.sys.mjs, 179 lines) and asking the page before unloading it, so unsaved input or an open
  dialog keeps the tab alive. Site exceptions are a permission of type "sadim-unload".
- Energy saver (144 lines) reacts to low battery; data saver (off by default) is a pref-level set.
- We also ship the measurement: tests/bench/bench.py and docs/PERFORMANCE.md with a stated method (Xvfb, no GPU,
  taskset, median and IQR, "a difference smaller than the spread settles nothing").

## What ours costs us

- Our unloader is JavaScript over Firefox's own heuristics. Brave inherits Chromium's discarding, which is native and
  tied to memory pressure rather than a timer. Ours can unload a tab on a machine with memory to spare, which is why
  the page-ask and the exception list exist; that is a design we chose, not a bug, but it is more surprising than
  "only when memory is short".
- Our numbers are ours alone and measured on one machine, so they cannot be compared to Brave's published figures
  without saying so.

## Where ours is better, with the evidence

- We have a method in the repository and a bench harness anyone can rerun; Brave's predictor is a model, and Zen has
  no measurement at all.
- Our memory saver is the only one of the three that asks the page before unloading it. Brave and Chromium discard
  without that conversation.
- We publish caveats beside our numbers (warm-cache starts, two rounds against a ten-round budget). Neither of the
  others ships a number with a caveat.

## The judgement

No change needed for the release. The one thing worth fixing later is the default timeout (120 minutes) against a
laptop on battery: an unload that a person did not ask for is the kind of surprise that reads as a bug, and the energy
saver already exists to make that decision with better information.


---

# Source audit, area 8: Arabic and RTL
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Sadim: Arabic is a source-level concern, not a translation

- l10n/ar holds 49 files against l10n/en-US's 46, and both carry 38 .ftl files, so Arabic has three files English does
  not rather than fewer. Nothing here is a translated subset.
- Arabic-specific patches, each a deliberate behaviour: 0130 langpack branding, 0131 region-from-locale, 0132
  Arabic-Indic digits, 0133 Franco-Arabic input, 0135 Arabic dictionary, 0136 Arabic font, 0138 language offer, 0092
  Hijri dates, 0193 no accesskey underline in RTL, 0194 short weekdays when unabbreviated.
- RTL discipline in the CSS is stated as a rule: theme/browser/themes/shared/sadim/sidebar.css says "Logical
  properties only, so every page mirrors in Arabic", and six of our theme sheets carry RTL or direction handling.
- Our own modules compute direction where it matters (spaces, tabs layout).

## Zen: translated, not built for Arabic

- 912 of 966 message ids present in Arabic (1,567 of 1,931 lines), so about 94% of strings by id and 81% by line
  count. No Arabic-specific patches anywhere in the tree; RTL appears as scattered CSS in a few sheets.

## Brave: inherits Chromium

- Arabic arrives through Chromium's localization (4 Arabic .xtb files in app/resources), and RTL is handled where
  Chromium handles it (7 C++ files reference IsRTL, one CSS/TS file in Brave's own resources). Brave adds no
  Arabic-specific behaviour of its own.

## What ours costs us

- Ten Arabic-specific patches are ten things to re-check on every ESR bump, and two of them (0193, 0194) sit in
  upstream chrome CSS/JS where Firefox actively changes things.
- A 49-file Arabic catalog is a maintenance surface that no one else in this comparison carries. It is the price of the
  differentiation.

## Where ours is better, and this is the strongest single finding of the audit

- Neither competitor treats Arabic as a first-class product concern: Zen translates its own strings and stops; Brave
  inherits Chromium's. We ship digit shaping, Franco-Arabic input, an Arabic dictionary, a font decision, Hijri dates,
  region defaults and RTL details, and we state logical-properties-only as a rule for our own sheets.
- For a founder asking "what do we have that they do not", this is the answer, and it is in the code rather than in a
  deck.

## The one gap worth naming

- Arabic coverage is complete for the browser's own strings, but the numbers we publish about it are not in the repo:
  there is no equivalent of docs/PERFORMANCE.md for localization, so "49 files against 46" has to be recounted by hand.
  A small script that prints the ar/en-US file and message-id ratio on every build would make the claim auditable and
  would catch a regression the day it lands. Hours, not days, and it is the kind of thing a founder can check.


---

# Source audit, area 9: accounts, sync, updates and first run
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave

- Sync is their own: components/brave_sync, about 2,114 lines including a crypto/ directory, a prefs module and a P3A
  reporter. It syncs a Brave-specific record chain, not Chromium's.
- Updates are their own updater (updater/, 7 .cc files plus per-platform install scripts and Keystone handling on
  macOS).
- First run lives in components/brave_welcome (common/ in this tree) and the onboarding is part of their settings
  WebUI.

## Zen

- Uses Firefox Accounts and Firefox Sync, unchanged, with prefs/zen/sync.yaml and a src/zen/sync module.
- Updates through Firefox's own updater, configured in prefs/zen/updates.yaml; welcome in src/zen/welcome.

## Sadim

- Accounts and Sync are deliberately off: settings/prefs.js:284 sets identity.fxaccounts.enabled false, with the
  comment "Mozilla accounts and Sync: off (internal architecture notes section 3)".
- In their place, Saqr ID: features/SadimSaqrId.sys.mjs (180 lines) signs the browser in once to Saqr Tech's own
  account, with the token held by the built-in Wasl add-on (extensions/wasl/extension/lib/auth.js) and never exposed
  to a page; Settings and the first run call into it; private windows are refused.
- Updates are ours end to end: own update host, own MAR certificates, an update log after an update
  (patches 0030-0032).
- Crash reporting is ours: consent, summary-only reports, no comment on a tab crash (patches 0035-0037).
- First run: settings/firstrun.json plus patches 0020-0027 (locale question, import step, installer strings).

## What ours costs us

- No sync at all. A person with a laptop and a desktop cannot carry tabs, bookmarks or passwords across, and neither
  Brave nor Zen has that problem. Of everything in this audit, this is the largest functional gap for a mainstream
  consumer browser, larger than tree tabs or media, because it is the reason people stay with a browser rather than
  the reason they try one.
- Saqr ID is a sign-in, not a sync service: it gives single sign-on into Saqr Tech's own products, which is a real
  advantage for the ecosystem, and it does nothing for a user who wants their tabs on a second machine.

## Where ours is better

- No third-party account dependency and no Mozilla telemetry: Brave's sync reports usage through P3A, Firefox Sync
  requires a Mozilla account. Ours asks for neither.
- The update path is entirely ours (host, MAR certificates, update log) and the crash reporter is consent-first and
  summary-only, which is more conservative than either competitor's default.

## What I would say to the founder

Sync is the one area where the answer cannot be "we do it differently": users expect it, both competitors have it, and
we have switched it off on purpose. If Saqr ID is meant to grow into that role, the source shows the frame for it
(auth module plus add-on) but no data layer: there is no record store, no conflict resolution, no crypto for synced
items. That is a real project, not a patch, and it should be named as such rather than left as an implication of
having accounts at all.


---

# Source audit, area 10 (last): new tab, built-in add-ons, and the extension story
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave

- The new tab is a React application: components/brave_new_tab_ui holds 160 .ts/.tsx files, with a separate
  brave_private_new_tab_ui and a new_tab_takeover component.
- Brave Ads and Rewards are their own subsystems (components/brave_ads, components/brave_rewards), i.e. the new tab is
  also an inventory surface.
- A built-in extension layer exists (components/brave_extension, 4 files in this tree) for webcompat fixes and
  injected behaviour.

## Zen

- The new tab is part of the browser chrome, not an extension; the differentiating surface is the mods system
  (src/zen/mods with a backend, a style-sheet cache and marketplace actors) that lets third parties restyle the
  browser.

## Sadim

- newtab/ holds 5 files (tippytop, the sponsored image path) and sponsored/ 9 files: a deliberately small new tab.
- extensions/wasl is our built-in add-on, 46 files, and it is also where the Saqr ID session token lives
  (extensions/wasl/extension/lib/auth.js), with a parent-script bridge into features/SadimSaqrId.sys.mjs.
- No mods or theme API: theme/ (291 files) is a designed look we own, not a surface others can change.

## What ours costs us

- No way for a user or a third party to restyle the browser. Zen's mods store is a real ecosystem and a reason people
  choose Zen; ours is a fixed design. That is a product decision, but it is also a competitive gap, and it is the
  largest one in this area.
- Our new tab is thin by choice, which is right for a browser that promises no ads, and it does not give a person
  anything to come back to (no stats, no shortcuts they arranged, no widgets). Brave's is heavy; Zen's is designed;
  ours is nearly empty.

## Where ours is better

- No ad inventory in the new tab. Brave's new tab is the front door of an ads system; ours has sponsored images and
  nothing else, and that is consistent with the pitch.
- One built-in add-on with a narrow job (Wasl plus the auth bridge) against Brave's separate extension layer and ads
  stack: less surface, fewer things to keep working across an ESR bump.

## Closing: the source audit in one page

Where Sadim leads, with evidence in this set of notes:
1. Arabic as a source-level concern (area 8): 49 ar files against 46 en-US, ten Arabic-specific patches, logical
   properties stated as a rule. Neither competitor does this.
2. A genuinely thin layer over upstream (area 4): 100 patches, 1,806 added lines, median 12 lines, no patch creates a
   file. Brave carries 1,663 patches and 8,744 lines plus a rewrite system; Zen carries 288 patches into the engine.
3. Content blocking at parity and in places ahead (area 2): the same adblock-rust engine Brave uses (ours 0.12.1 from
   the Firefox ESR vendoring, theirs v0.13), plus signed per-file bundles, 30-minute emergency rules, a separate danger
   set and a look-alike sign-in warning that needs no lists.
4. Privacy defaults with a defensible position (area 2 and the earlier pref work): no RFP because it would change an
   Arabic user's language and time zone, granular FPP targets instead, and no usage metrics anywhere.

Where Sadim is behind, in order of what a person feels:
1. Sync (area 9): switched off, with no replacement. Both competitors have it.
2. A media surface (area 5): Brave has Playlist, Zen has media cards, we have only the tab.
3. Custom filters (area 2): a user who knows uBlock syntax has no place to put a rule.
4. Nested split view and tree tabs (areas 1 and 3): Zen nests panes, Brave nests tabs.
5. Theming as an ecosystem (area 10): Zen's mods store against our fixed theme.

Where we are equal and it is worth saying so: settings (area 6), updates and crash reporting (area 9), performance and
memory (area 7), and split view for the two-pane case (area 3).

The one-line answer for a founder: our foundation is better than our feature list. The layer is thin, the engine is the
same one Brave ships, and the Arabic work is unmatched; what we lack is the three or four surfaces people touch every
day, and sync is the one that decides whether they stay.


---

# Source audit, area 11: downloads and the library
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Zen: the library is a surface of its own

- src/zen/library replaces Firefox's Library window with a sidebar widget: ZenLibrary.mjs plus ZenLibraryWidget
  (804 lines), ZenLibraryDragAndDrop (365), ZenLibraryMediaPreview (581), ZenLibraryUtils (372), and seven section
  modules — Downloads (844), History (785), Spaces (1,159), SpaceRouting (596), Media (490), Search (315), Boosts
  (299). About 7,800 lines in total, Lit-based, with its own drag and drop and media previews.
- The effect a person feels: history, downloads and their spaces live in the same panel they already have open, and a
  download can be dragged out of it.

## Brave: Chromium's, with their own delegate

- Downloads are Chromium's bubble, with Brave-specific behaviour in browser/download/
  brave_download_manager_delegate.cc and a background download service factory; the bubble itself is Chromium's
  (browser/ui/views/download/bubble/).
- The library is Chromium's: history page, bookmark manager. No Brave surface of their own.

## Sadim: Firefox's, restyled

- Downloads are Firefox's panel and its Library window; our theme touches them only at the edges (an icon at
  theme/browser/themes/shared/sadim/browser.css:485, the app menu's badge states at :652). No download module of ours:
  the only mentions of downloads in our code are in the data saver and performance rules, not in a downloads surface.
- The Library is Firefox's separate window. We restyle browser chrome, not the Places window.

## What ours costs us

- The Library is a separate window in 2026. Zen made it a sidebar panel and it is the difference between "my history is
  somewhere else" and "my history is here". A person who uses history or downloads daily feels this within a day.
- Downloads have no Sadim identity: the panel is Firefox's, with our icon on it. Nothing is wrong with it; nothing is
  ours either.
- No drag from the downloads list into a page or a space, which Zen's library does have.

## Where ours is better

- Zero maintenance: Firefox keeps the Places window and the download bubble working, and our patch surface for both is
  one icon and two badge selectors.
- Our downloads carry no telemetry and no "download service" of our own, which is consistent with the rest of the
  browser. Brave runs a background download service; we run Firefox's.

## The judgement

If the visual layer shows the Library window next to Zen's sidebar library, it will look like an older browser, and
that is a fair reading. The fix is not to rebuild the Places window; it is the same move as notes: put history and
downloads in the sidebar we already style (the sheet patch 0178 introduced), reading Firefox's Places data. That is a
week, not a rebuild, and it belongs after the release rather than in dev2.


---

# Source audit, area 12: reader mode
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## Brave: their own distiller

- components/speedreader is a full implementation, about 2,207 lines of C++ plus a Rust readability crate
  (rust/lib/src/readability with its own nlp.rs and statistics.rs, exposed through rust/ffi/speedreader.rs). Around it:
  speedreader_body_distiller.cc, speedreader_distilled_page_producer.cc, speedreader_rewriter_service.cc,
  speedreader_service.cc, an extended-info handler, a pref migration, metrics, and a TTS player (tts_player.cc, 340
  lines) so an article can be read aloud.
- The payoff: they control extraction quality and can improve it without waiting for Chromium, and they can offer
  listen-aloud on the same page.

What it costs them: a Rust crate and a C++ service, plus metrics and migrations, all of it inside the renderer's
document lifecycle.

## Zen

- No reader implementation of its own: Firefox's about:reader, Firefox's styling, Firefox's Readability.js. Nothing in
  src/zen touches it.

## Sadim

- We keep Firefox's reader and make it ours in two ways, both small and both Arabic-specific:
  - patches/0091-sadim-reader.patch loads our own sheet (theme/toolkit/themes/shared/sadim/reader.css, 76 lines) into
    aboutReader.html, and calls SadimDates from AboutReader to show the reading time in words with no en dash and the
    publication date with the Hijri date.
  - features/SadimReadLater.sys.mjs is the companion feature: save the article to this device, open the list, remove it.
- Firefox's Readability.js does the extraction, and Narrate does the reading aloud.

## What ours costs us

- Extraction quality is Mozilla's. Brave's distiller is tuned on their own corpus with their own statistics; ours is
  whatever Readability.js decides. On messy Arabic pages that difference will show, and it will show as "reader mode
  didn't work on this site", which a user reads as our bug.
- No Arabic-specific extraction work at all: our Arabic advantage stops at presentation (dates, digits, fonts) and does
  not reach the part that decides which text is the article.

## Where ours is better

- Arabic reading time and Hijri dates inside reader mode is a detail no competitor has, and it is the kind of detail
  that makes a browser feel native to its audience.
- Read Later is ours: an offline article store with rules (SadimReadLaterRules), which neither Brave's SpeedReader nor
  Zen offers as a saved-reading flow.
- We carry a 76-line stylesheet instead of a distiller: for a browser shipping in two days, that is the right trade.

## The judgement

Presentation is ours; extraction is Mozilla's. If Arabic reader mode is a claim we want to make, the next step is not a
new distiller, it is a test corpus of ten Arabic news pages and a check of what Readability.js extracts from each. That
is a day of work and it would tell us whether the claim holds. It belongs after the release.


---

# Source audit, area 13: printing and PDF
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e (plus my two pref commits, which touch
neither area).

## All three inherit the platform, and none of them differentiates

- Brave: Chromium's print preview and PDF viewer. The only Brave code near this is browser/screenshot/
  print_preview_extractor.cc, which reuses the print-preview pipeline to capture full-page screenshots (with
  components/screenshot/pdf_utils) rather than to improve printing.
- Zen: Firefox's print preview and pdf.js, untouched.
- Sadim: Firefox's print preview and pdf.js, untouched. No pref of ours changes printing or PDF behaviour: there is no
  print.* or pdfjs.* pref in settings/prefs.js, which means pdfjs.enableScripting stays at Mozilla's default (on).

## What ours costs us

- Nothing relative to the others, because nobody wrote anything here.
- Two real risks that come from inheriting rather than building:
  1. Arabic printing is untested. An RTL page printed to PDF depends on Gecko's print layout and on the font we
     install (patch 0136). Nobody has verified that shaped Arabic, direction and the font survive the print path, and a
     broken Arabic print is exactly the kind of thing a reviewer finds in five minutes.
  2. pdf.js scripting. Our tree sets no pdfjs pref at all: zero matches for pdfjs in settings/prefs.js and in
     settings/locked-prefs.js, so Firefox's default applies. That default is on: pdf.js's viewer option
     enableScripting is `value: typeof PDFJSDev === "undefined" || !PDFJSDev.test("CHROME")`, i.e. true outside
     Chrome builds (mozilla/pdf.js, web/app_options.js:449-454, read 2026-12-20). Turning it off would be a
     decision, not a bug: scripted PDF forms stop working.

CORRECTION, 2026-12-20 13:02. An earlier version of this note said that turning scripting off was "dev2 list item 4".
That citation was wrong twice over: item 4 in the dev2 list the builder holds is a commit of five TLS preferences with
no pdfjs line in it, and the number I quoted came from my own first dev2 proposal (/downloads/sadim-audit/
dev2-proposal.md, line 20), which was superseded, and whose PDF scripting item Karim then rejected outright. Nothing
in the current dev2 list proposes a pdfjs change. The claim that stands is the one above, which is about our tree and
pdf.js's own default, not about any list.

## The judgement

This area is a tie, and saying so is more useful than inventing a difference. The only work it produces is one test:
print an Arabic article and an Arabic PDF form to PDF, then read the output. If the shaping or the direction breaks,
that is a bug we ship on the 22nd and should know about now. Half a day, and it belongs to whoever owns the Arabic
surface rather than to dev2.


---

# Source audit, area 14: accessibility, and what our RTL work does for keyboard-only use
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e.

## What Sadim has, in our own code

- ARIA in the surfaces we build ourselves: the spaces bar is role="toolbar" with chips carrying aria-haspopup,
  aria-expanded, aria-pressed and an aria-hidden dot (tabs/SadimSpaces.sys.mjs:407, 465-466, 480, 514, 542, 581).
- Accesskeys exist in both languages: 14 in the Arabic .ftl files against 11 in English, so an Arabic user gets Alt
  shortcuts on Arabic letters rather than only Latin ones. Patch 0193 removes the accesskey underline in RTL, which is
  cosmetic; the keys still work.
- Focus rings are designed rather than removed: every "outline: none" in our theme is paired with a replacement — the
  onboarding tiles take a 2px steel line on :focus-visible (theme/toolkit/themes/shared/sadim/content.css:286), the tab
  strip uses a border-inline focus (browser.css:246-253), the view group hands the ring to the radio icon
  (surfaces.css:317-318).
- RTL discipline holds at the property level: our own theme sheets contain no physical left/right positioning at all
  (0 matches for left:/right: outside inset/margin/padding/border), which is what makes mirroring reliable.

## What it does not do, and this is the answer to the question asked

- The spaces bar declares role="toolbar" but has no arrow-key navigation: there is not one keydown handler in
  tabs/SadimSpaces.sys.mjs. A keyboard user tabs through every space button instead of arrowing across them, and with
  six spaces that is six tab stops before the tab strip. That is the concrete "RTL a keyboard user cannot traverse"
  risk, and it applies in both directions, not only in Arabic.
- Focus mode's reveal is pointer-driven by design (the pointer at the window's line or edge). The keyboard path to the
  feature exists — Ctrl+Shift+F, the toolbar button, the F2 actions list and the menus all toggle it
  (tabs/SadimFocus.sys.mjs) — but a keyboard user cannot "reveal" without toggling, which is a different interaction.
- No accessibility test exists in the repository: tests/ has appearance, arabizi, bench, crash, defaults, identity,
  international, launch, performance and privacy, and nothing that checks roles, names or focus order. Nothing here has
  been run against a screen reader.

## How the others stand

- Brave inherits Chromium's accessibility platform, which is the most mature of the three and the only one with
  large-scale screen-reader testing behind it. Their own additions are small.
- Zen's own modules carry very few ARIA attributes (6 files, 8 attributes in src/zen), so our own surfaces are more
  annotated than theirs. Zen inherits Firefox's accessibility platform, as we do.

## The judgement

On the platform we are level with Zen and behind Brave, and neither gap is ours to close. In our own code we are ahead
of Zen and behind what a review would call finished, because of one thing: the spaces toolbar promises a toolbar and
delivers a list of buttons.

Two items, both small, both worth doing before a launch rather than after:
1. Roving tabindex and arrow keys on the spaces bar, with Home/End. Hours, in tabs/SadimSpaces.sys.mjs, and it makes
   the ARIA already written true.
2. A keyboard pass in the visual capture set: focus visible on the sidebar, a tab, a settings row, in Arabic and
   English. It is in the shot list as item 40, and it is the cheapest way to catch the next one of these.


---

# Source audit, area 15 (last of the five): the PWA question
Sources: brave-core 732a95308, zen-browser/desktop 74e8945911ee, sadim bb4803e, plus floorp cdb44139 as the Gecko
precedent.

## Where each stands

- Brave: yes, by inheritance. Chromium ships installable web apps (site-specific browsers) and Brave keeps the
  platform's support, with their own touches in browser/ui/web_applications and a PWA shields test
  (browser/ui/views/brave_actions/pwa_shields_browsertest.cc). A Brave user can install a site as an app with its own
  window.
- Zen: no. Nothing in src/zen or prefs implements web app install; a search for PWA and web-app terms turns up only
  unrelated matches.
- Sadim: no. Same search, same result: nothing in features/, components/, tabs/ or settings/prefs.js.

## Is it feasible in a Gecko tree, and what does it cost

- Firefox has no site-specific browser. The nearest precedent in our family is Floorp, which ships a pwa module
  (browser-features/modules/modules/pwa) on the same engine: it creates a window with a site pinned, its own icon and
  no address bar, rather than Chromium's full install pipeline (no service-worker scoping, no OS integration beyond a
  desktop entry).
- That is the realistic shape for us too: a window that opens a site with a stripped chrome, an icon, and a shortcut.
  Doing it properly — install prompts from manifest, OS integration, uninstall, per-app settings — is the 2-3 weeks I
  estimated earlier in this work, and most of that is the parts users notice only when they are missing.
- The honest middle: a "open this site in its own window" action, a few days, no install flow, no OS registration. It
  gives a person most of what they want from a PWA without claiming installability.

## The judgement

Two of the three have no answer here (Zen and us), and the one that does got it from its platform. For a browser
shipping in two days this is not a gap to close; it is a question to answer honestly if a reviewer asks: we do not
support installed web apps, Zen does not either, and the cheap version of it is a stripped window rather than an
install pipeline.

## Boundary update

With this area the five named gaps are covered: downloads and the library (area 11), reader mode (12), printing and PDF
(13), accessibility with the RTL/keyboard question (14), and PWA (15). The source layer of the audit now has fifteen
areas; the index at /downloads/sadim-audit/audit/README.md lists them all and no longer carries a "not covered" list.


---

# Source audit, Tor's column: the fifteen areas, with Tor in the frame
Tree: Tor Browser 16.0.4 source release, dist.torproject.org, archive src-firefox-tor-browser-153.9.0esr-16.0-1-build2
(756 MB), extracted at /downloads/src/tor/firefox-tor-browser-153.9.0esr-16.0-1-build2. Base is 153.9.0esr, the same
ESR we build on. The GitLab patch repos are behind a sign-in, so this reads the shipped merged source: what their
patches produce, not the patch files themselves. Every claim below is from that tree, with the file and line.

Read this column knowing what Tor is for: it is not competing with us for a daily-driver user, it is defending users
against an adversary with the network and the law. That changes what counts as a good decision, and it is why several
of their choices would be wrong for us and are right for them.

## 1. Tabs, sidebar, tab model

Stock Firefox chrome: no vertical tabs, no tree tabs, no compact mode, no spaces. Their tabs code is Mozilla's.
Cost: none, and it is a deliberate one, because a custom tab model is a fingerprinting surface and a rebase tax they
refuse to pay. What we should take: nothing technical, but the discipline is instructive. A privacy browser can ship
on stock chrome and still be credible; our vertical tabs and spaces are a product bet, not a requirement.
Where we are better: everything in this area, and it costs us 100 patches to say so.

## 2. Privacy and content blocking

No filter engine of their own. uBlock Origin ships as the bundled content blocker, and their Security Level drives
NoScript through extension messaging: toolkit/components/securitylevel/SecurityLevel.sys.mjs (838 lines) calls
torSendExtensionMessage/torWaitForExtensionMessage, helpers they patched into ExtensionParent (lines 56-64), with a
capability matrix per level (min_caps at line 86, the http and https sets at 91 and 98).
The blocking itself is RFP plus first-party isolation plus a locked pref wall: 001-base-profile.js:536 locks
privacy.resistFingerprinting true, and :590-596 turns letterboxing on with its variants.
Cost to them: their protection is an extension they do not control the release cadence of, and the messaging bridge is
a patch in a hot file. Where we are better: our engine is in the network path, ours to fix at any hour, with signed
bundles and emergency rules. Where they are better: they accept RFP's usability cost in exchange for a much larger
anonymity set, and we cannot, because RFP would change an Arabic user's time zone and language. That difference is
principled on both sides, and the note should say so rather than pretend one of us is wrong.

## 3. Split view

Stock Firefox. No work, no cost, no feature. Nothing to take.

## 4. The patch surface (measured against ours and Brave's)

Their layer is visible in the shipped tree as two pref files with an include edge:
browser/app/profile/000-tor-browser.js (165 lines, 68 prefs) starts with `#include 001-base-profile.js`, and
001-base-profile.js (1,180 lines, 568 prefs) is the hardening layer above upstream's firefox.js (3,632 lines).
Nearly every pref carries its issue id in a comment (tor-browser#31065, tor-browser#44155, legacy/trac 5741), and many
are `locked` so the browser cannot override them at runtime.
Cost to them: 636 prefs to keep coherent, and a 756 MB source release published every version so anyone can check
what shipped. What we should copy, tomorrow: the layer boundary (their base layer is the hardening any Firefox fork
could share; ours is a flat settings/prefs.js of 744 lines and 229 prefs mixing hardening, UI defaults and product choices) and the
issue id on every line. What we should not copy: the volume. We are not defending against a global adversary, and 568
locked prefs in a consumer browser is how you get bug reports nobody can reproduce.

## 5. Media

Nothing of their own; Firefox's media stack, and they disable more of it than we do (media.hevc.enabled false at
001-base-profile.js:561, media.devices.enumerate.legacy.enabled false at :568, WebGL2 off at :551). No playlist, no
media cards. Where we are behind both Zen and Brave and level with Tor: our gap is a product gap, not a security one.

## 6. Settings and keys

They extend the new settings architecture instead of patching it: browser/components/securitylevel/config/
security-level.mjs registers a setting group through SettingGroupManager with a supportPage of
"tor-manual:features__security-levels" (lines 15-20), and the widget reads browser.security_level.security_slider.
That is the cleanest of the four ways to add a settings surface: Brave forks the whole WebUI, Zen restyles, we patch
preferences.js seven times, Tor registers a group.
What we should take: if our settings patches are ever consolidated, do it Tor's way, as a registered group.

## 7. Performance and memory

Nothing of their own. They accept slower starts and heavier pages as the price of the security posture. No benchmark
in their source release. Where we are better: we measure ourselves and publish the method. Where they are better: they
do not pretend a number measured on one laptop is a product claim.

## 8. Arabic and RTL

Tor ships the full Firefox locale set including Arabic, and adds no Arabic-specific behaviour: no digit shaping, no
Franco-Arabic, no Hijri dates, no RTL-specific patches in the files read. Where we are better: this is our strongest
area and Tor does not compete in it at all.

## 9. Accounts, sync, updates

Accounts: telemetry is off and locked, with a fixed client id
(toolkit.telemetry.cachedClientID = "c0ffeec0-ffee-c0ff-eec0-ffeec0ffeec0", 001-base-profile.js:292) so a profile
cannot be linked across sessions. Updates: app.update.auto true, notifyDuringDownload true, badgeWaitTime 0,
promptWaitTime 3600, staging disabled (001-base-profile.js:29-45) — they want the update to arrive and the user to be
told, not to be able to postpone it forever. Their update path is their own, with signed checksums published beside
every artefact on dist.torproject.org (sha256sums-signed-build.txt and its .asc).
Where we are better: our update log after an update, and the fact that we ship a normal consumer update experience.
Where they are better: the fixed client id, which costs nothing and removes a whole class of linkability. That is a
one-line idea we could take without any of their posture.

## 10. New tab, extensions

Home page is about:blank (001-base-profile.js:10) and about:welcome is disabled (:18). No sponsored anything, no
recommendations. Extensions: they bundle uBlock Origin and NoScript as the two extensions the browser depends on.
Where we are similar: no ad inventory. Where they are stricter: a blank page as the new tab, which we would not do
because our new tab is a product surface, and because we are not defending against an adversary who reads a new tab.

## 11. Downloads and the library

Stock Firefox, no changes. No cost, no feature.

## 12. Reader mode

Stock Firefox, unmodified. No Arabic date or digit work, nothing of their own. We are ahead here by a small, real
margin.

## 13. Printing and PDF

Stock Firefox. They leave pdf.js scripting on, as we do, because their threat model is the network, not a PDF the user
chose to open. That is a useful data point for our own decision: the browser that trusts nothing still trusts this.

## 14. Accessibility

Stock Firefox accessibility platform. No custom surfaces, so nothing to get wrong. We are ahead in our own modules
(ARIA in the spaces bar) and behind in the one place it matters (no arrow-key navigation in that bar).

## 15. PWA

None, same as us and Zen.

## The one-line engineering read of this column

Tor is what our layer would look like if we optimised for a threat model instead of a user: stock chrome, a locked
pref wall, protection delegated to two extensions, and a source release published so anyone can audit the result. We
should steal their pref layering, their issue-id discipline and their fixed client id, and we should steal none of
their volume, none of their RFP trade, and none of their blank new tab.


---

# Source audit, the areas that exist because Tor exists
Tree: Tor Browser 16.0.4 source release (src-firefox-tor-browser-153.9.0esr-16.0-1-build2, 756 MB, dist.torproject.org),
extracted at /downloads/src/tor. Base 153.9.0esr, our own ESR. What I could not read: the tor-browser and base-browser
patch repositories (GitLab asks for sign-in), so the patch files themselves are out of reach; everything below is from
the shipped merged source and from the release artefacts, and I say which is which.

## A. The patch series as an engineering artefact

What is visible in the shipped tree, and it is more than I expected:
- The layer boundary survives into the build. browser/app/profile/000-tor-browser.js (165 lines, 68 prefs) begins with
  `#include 001-base-profile.js`, and 001-base-profile.js (1,180 lines, 568 prefs) is the hardening layer that sits
  above upstream's firefox.js (3,632 lines). The naming is not decorative: 000 is the layer that only makes sense for
  Tor, 001 is the layer any Firefox fork with a privacy posture could share.
- Every non-obvious pref carries its issue id and its reason in a comment: `tor-browser#31065: Force proxies also for
  localhost`, `tor-browser#44155: Block Local Network Access (LNA)`, `legacy/trac 5741 and tor-browser#33962: disable
  DNS resolution to avoid potential proxy bypasses`. A reviewer can trace a line to a decision and to the person who
  argued for it.
- Prefs that must not be overridden at runtime are `locked` at declaration: privacy.resistFingerprinting at
  001-base-profile.js:536, network.security.ports.banned at 000-tor-browser.js:20, toolkit.telemetry.enabled at 001-base-profile.js:280.
  Locking in the pref file rather than in code means the lock is visible where the value is.
- The whole source ships: a 756 MB archive per release, published beside signed checksums. That is the auditability
  that a downstream browser buys with disk space.

What a layer boundary buys them, concretely: the base layer can be reasoned about as "hardening that does not mention
Tor", so a Tor-specific decision cannot quietly leak into the general posture, and an upstream rebase can be judged
layer by layer. What it costs: two pref files to keep coherent, and the discipline of deciding which layer a change
belongs to before writing it.

What we should do differently in our tree: split settings/prefs.js (744 lines, 229 prefs) along the same seam. Ours
currently mixes three kinds of decision in one file: hardening that any privacy browser would want (telemetry off,
speculative connections off, TLS policy), product choices (vertical tabs default, new tab behaviour, accent colour) and
Sadim-specific behaviour (shield, focus mode, memory saver). Two files with an include edge, named for what they are,
would make the next ESR bump and the next security review cheaper, and it is a mechanical move of lines with no
behaviour change.

Where we are better: our pref surface is a third the size, and a consumer browser that locks 568 prefs is a browser
whose users cannot fix their own problems. Tor can afford that because its users expect it; we cannot.

## B. The network stack, and how they sit on Mozilla's

- They do not replace Necko, they fence it. 000-tor-browser.js sets network.proxy.type 1, socks 127.0.0.1:9150,
  socks_remote_dns true, network.dns.disabled true (so the browser never resolves), network.trr.mode 5 (DoH off, so no
  fixed resolver to link users by), network.http.http3.enable false (no UDP), network.proxy.no_proxies_on "" and
  network.proxy.allow_hijacking_localhost true (so even localhost goes through the proxy),
  network.proxy.fast_path_system_direct false, network.http.connection-retry-timeout 0 (let Tor rebuild streams rather
  than retrying underneath it), and network.lna.enabled/blocking/block_trackers true for local network access.
- The Tor client is a child process they own: toolkit/components/tor-launcher/TorProcess.sys.mjs spawns the daemon via
  Subprocess and watches it exit; TorControlPort.sys.mjs speaks the control protocol directly (AUTHENTICATE at :733,
  status/bootstrap-phase at :777, GETCONF/SETCONF at :865-1041, SIGNAL NEWNYM at :1162); TorStartupService.sys.mjs
  wires it from profile-after-change.
- Circuit isolation is the interesting part: TorDomainIsolator.sys.mjs gives each first-party domain plus userContextId
  its own SOCKS username and a nonce password (:217, :243, :312-314), and Tor opens a separate circuit for each pair.
  The browser is doing isolation by credential, not by asking for a new identity every time.

What it costs them: a daemon to supervise, a control protocol to parse, a bootstrap UI to build, and a proxy wall that
breaks anything that assumes direct connections. What we should take: the isolation-by-credential idea is elegant and
would be the right way to isolate our own spaces from each other if we ever want per-space network separation. What we
should not take: the wall. Our users need direct connections, DoH, and HTTP/3; our Tor window already gives them the
fenced mode when they ask for it.

## C. The fingerprinting surface

- RFP is on and locked (001-base-profile.js:536), letterboxing on with vcenter and gradient (:590-596), resize warnings
  (:598), skipEarlyBlankFirstPaint (:543), block_mozAddonManager (:562). WebGL2 off (:551), media.hevc off (:561),
  device enumeration legacy off (:568), geolocation fully off (:250-254).
- Security levels are not a pref set, they are a policy engine: toolkit/components/securitylevel/SecurityLevel.sys.mjs
  (838 lines) maps three levels to capability lists (min_caps :86, http set :91, https set :98) and pushes them into
  NoScript over an extension bridge they patched into ExtensionParent (:56-64). The settings surface is a registered
  group, not a patched file: browser/components/securitylevel/config/security-level.mjs:15-20.
- They also remove linkability that has nothing to do with the canvas: a fixed client id
  (toolkit.telemetry.cachedClientID = "c0ffeec0-ffee-c0ff-eec0-ffeec0ffeec0", :292) so a profile cannot be followed
  across sessions even by a telemetry endpoint that should never be contacted.

What it costs them: RFP changes the language, the time zone and the user agent, and they accept that because anonymity
set size is the product. For us it is disqualifying: an Arabic-first browser that reports an English, UTC, Windows
user is not an Arabic browser. What we should take: the fixed client id, today, one line, and the principle that every
identifier Mozilla ships by default is ours to replace with a constant. What we should not take: the level system as a
user-facing dial. Three levels of JavaScript capability is a support burden and a fingerprint of its own.

## D. The update path they own

- The prefs say what they want: app.update.auto true, notifyDuringDownload true, badgeWaitTime 0, promptWaitTime 3600,
  staging disabled (001-base-profile.js:29-45). The update arrives, the user is told immediately, and gets a restart
  prompt an hour later rather than a dialog they can dismiss forever.
- Their releases are published with signed checksums beside every artefact (sha256sums-signed-build.txt and .asc, with
  per-person signatures), and the MAR files are per-version increments, so a 16.0.3 user downloads 12-19 MB rather
  than 146 MB.
- What I cannot verify from this artefact: whether their updater binary is Mozilla's with a different URL or their own
  build. The prefs and the artefacts are what I can show.

Where we are level: our own update host, our own MAR certificates and an update log after an update (patches
0030-0032). Where they are better: the badge-and-prompt timing is a deliberate answer to "users postpone security
updates", and ours is Firefox's default. That is a two-line change and worth considering on its merits.

## E. Reproducible builds

Honest position: I cannot verify Tor's reproducible-build claim from what I can read. Their build system is
tor-browser-build, which is in the GitLab that asks for sign-in, and the source archive I have is the input to a build,
not evidence of reproducibility. What is verifiable from dist.torproject.org is that every release publishes
sha256sums-signed-build.txt signed by named Tor people, and that both signed and unsigned checksum files are
published, which is the shape a reproducible process needs to be checked by a third party.
What it would take for us: a deterministic build container, a documented toolchain, and two builders producing the same
hash. That is weeks, and it is not a launch-week item. What it would buy: the ability to say a binary matches the
source, which for a browser that asks people to trust its blocking engine is worth more than most features on the dev2
list.

## The engineering read, in three lines

Steal: the two-layer pref split with an issue id on every line, the fixed client id, and the habit of publishing the
source of what shipped.
Refuse: the locked-pref volume, RFP as a default, and a blank new tab; each is right for an anonymity product and wrong
for a daily browser.
Copy the shape, not the size: our layer should look like their 001 layer plus a small 000 of our own, not like their
568 prefs.


---

# Source audit, index

Read: brave-core 732a95308 (2026-12-19), zen-browser/desktop 74e8945911ee, sadim bb4803e, and Tor Browser
16.0.4's source release (src-firefox-tor-browser-153.9.0esr-16.0-1-build2, dist.torproject.org; the GitLab patch
repos are behind a sign-in, so Tor is read as shipped merged source, not as patch files).
Every claim carries the file and the line it came from; the trees are at /downloads/src/{brave,zen,sadim}.

- area-1-tabs.md: tabs, vertical strip, tab model. Brave subclasses Chromium's strip (1,343-line region view, State
  enum, SlideAnimation, per-window prefs) and ships tree tabs; Zen re-lays the strip in CSS over 25 tab-model patches
  and needs a native mouse tracker for compact mode; we keep Firefox's model and a pure layout function.
- area-2-privacy.md: content blocking. Our engine is Brave's adblock-rust (ours 0.12.1, theirs v0.13); we add signed
  per-file bundles, 30-minute emergency rules, a separate danger set and a look-alike sign-in warning. We lack custom
  filters and per-API farbling.
- area-3-split-view.md: Brave extends Chromium's MultiContentsView (1,437 lines); Zen replaces split view with a
  3,221-line recursive splitter; we restyle Firefox's picker (patches/0096) and own none of the split itself.
- area-4-patch-surface.md: measured patch surface and the ordered plan to make ESR bumps routine (manifest
  consolidation, drift report, preferences.js consolidation). Nothing in it is required for the 22nd.
- area-5-media.md: Brave Playlist (~8,600 lines, downloads media); Zen media cards over Firefox's MediaController
  (830); we have neither.
- area-6-settings-keys.md: Brave settings as WebUI (136 TS files); Zen restyles Firefox's and moved its keys onto
  Firefox's CustomKeys; our keys are invisible to about:keyboard and seven patches edit preferences.js.
- area-7-performance.md: Brave's perf predictor, Zen's prefs, our own unloader and our bench harness.
- area-8-arabic.md: our strongest area. 49 ar files against 46 en-US, ten Arabic-specific patches, logical properties
  as a rule; Zen 912/966 message ids; Brave inherits Chromium.
- area-9-accounts-sync-updates.md: accounts and sync switched off (identity.fxaccounts.enabled false), Saqr ID in its
  place, our own update host and crash reporter. Sync is the biggest functional gap in the audit.
- area-10-newtab-extensions-closing.md: new tab (Brave React, 160 files; ours 5), built-in Wasl add-on, no mods API,
  and the closing one-pager.

- area-11-downloads-library.md: Zen replaces the Library window with a 7,800-line sidebar library; Brave keeps
  Chromium's; we restyle Firefox's and own neither surface.
- area-12-reader.md: Brave ships its own Rust readability distiller (2,207 lines C++ plus a crate) and a TTS player;
  Zen uses Firefox's untouched; we keep Firefox's and add Arabic reading time and Hijri dates (patches/0091).
- area-13-printing-pdf.md: a tie. Nobody wrote anything; the risk is untested Arabic printing.
- area-14-accessibility.md: our own ARIA and 14 Arabic accesskeys are ahead of Zen's own code and behind Chromium's
  platform; the spaces toolbar declares role=toolbar with no arrow keys, which is the concrete keyboard gap.
- area-15-pwa.md: Brave has installable web apps from Chromium, Zen and we have none; the Gecko precedent is Floorp's
  stripped window, not a full install pipeline.
- shot-list-visual.md: the capture list for the visual layer, 40 states.
- tor-column.md: Tor's column across all fifteen areas, with a one-line engineering read of each.
- tor-engineering-areas.md: the areas that exist because Tor exists - the patch series as an artefact (000/001 pref
  layers, issue ids, locked prefs, source release), the network stack (proxy wall, control port, circuit isolation by
  SOCKS credential), the fingerprinting surface (RFP locked, letterboxing, security levels via NoScript, fixed client
  id), the update path, and an honest note on what I could not verify about reproducible builds.

## Not covered
Nothing from the brief is outstanding. Not read in this pass, because they were outside it: the extension/add-on store
question beyond our built-in Wasl add-on, and per-site permissions UX.