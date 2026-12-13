# DevTools: what developers praise and dislike, and Sadim's theme

Researched 2026-12-13 for docs/design/REDESIGN.md round 3.

This note collects what developers say about the developer tools in Firefox, Chrome and Edge, then records what Sadim
(a Firefox ESR 153.9.0 fork) changes in DevTools and what it chose not to change. Every claim about a tool comes from a
source in the list at the end, or from the Firefox ESR 153 source tree (`/tmp/codesmith/engine-src`) or the Chrome
DevTools source on GitHub. Sources are cited as [S1], [S2] and so on.

## How this was researched, and its limits

- Every URL in the source list was fetched on 2026-12-13 and returned the page. Publication dates are given where the
  page shows one; vendor docs give "last updated" or `ms.date` instead.
- Reddit threads (r/webdev, r/firefox, r/Frontend) came up in search but returned HTTP 403 to every fetch, so none is
  cited. Stack Overflow pages also returned 403; the one Stack Overflow question used here was read through the public
  Stack Exchange API, which loads ([S20]).
- I did not find a question about browser DevTools preference or DevTools pain points in the State of HTML, State of
  CSS, State of JS or Stack Overflow survey pages that search returned, so no survey is cited. The evidence below is
  forum threads, bug reports and vendor documentation, which shows what people raise, not how many people feel it.
- Hacker News comments are individual opinions. Where a thread has comments on both sides, both are reported.

## 1. Praise, per tool

### Firefox DevTools

- **Layout tools for CSS Grid.** Mozilla's 2017 post describes the Layout panel listing every grid container, an
  overlay with line numbers and dimensions, an interactive grid outline, "Display grid areas", and box model properties
  with an offset parent [S12]. A 2024 Hacker News comment prefers Firefox's tools partly for "overflow/layout/event
  listeners badges directly in the DOM inspector tree" [S2].
- **Inactive CSS hints.** DevTools Tips (2022) says "Firefox innovated" with a feature that greys out CSS properties
  that have no effect and explains why on hover, and that Chrome and Edge added something similar from version 106
  [S13]. The explanations are DevTools strings such as "has no effect on this element since it's neither a flex
  container nor a grid container" (`devtools/client/locales/en-US/tooltips.ftl`).
- **Fonts panel.** Firefox's docs describe a Fonts tab that lists the fonts applied to the page and lets you adjust
  variable font axes [S14a].
- **Network request blocking.** Firefox's docs have a "Blocking specific URLs" section in the Network request list
  [S14b]. Commenters praise a related Network feature, edit and resend: "I love the ability to edit and resend network
  requests" [S3]; "Firefox when I need to edit and resend a request though" [S1].
- **Multi-line console editor.** Firefox's docs describe single-line and multi-line entry in the console, with
  Shift + Enter for new lines [S14c].
- **Less clutter.** One commenter prefers Firefox's tools because they "feel way less cluttered" than Chrome's [S2].
  Smashing Magazine (2022) notes Firefox and Safari have fewer panels than Chromium's 30 or more [S15].
- **Parity.** Several 2025 comments call the two close: "Mostly on par with Chrome, at least for basic (95%) usage";
  "almost indistinguishable from Chrome dev tools", with the Performance tab as the exception [S3].

### Chrome DevTools

- **Polish and breadth.** "Chrome's dev tools feel way more polished than Firefox's" (2024) [S2]; "Chrome devtools are
  a tiny bit better, usually with more features or a bit better UX" (2025) [S3]. A Firefox user in the same 2024 thread
  grants that "in total 'feature count' Chrome most probably leads now" and wants Chrome's command palette in Firefox
  [S2].
- **Responsiveness of DevTools itself.** A 2023 comment says Chromium's DevTools come out "slightly ahead" on
  "stronger/more consistent performance"; another says Firefox's DevTools "frequently crash" [S1].
- **Performance panel, Lighthouse, Recorder.** Google documents a Performance panel for recording and analysing
  runtime performance, Lighthouse audits for performance, accessibility and SEO that run inside DevTools, and a
  Recorder panel that records, replays and measures user flows [S19]. I found no verifiable developer thread that
  praises these three by name; they are listed here as Chrome strengths on the vendor's word only.
- **Customisable order.** Panels, Elements panes, Sources panes and drawer tabs can all be dragged to reorder, and the
  order persists [S19].

### Edge DevTools

Edge shares Chromium's DevTools, so Chrome's strengths apply. The Edge-specific items below are described by Microsoft;
I found no independent developer praise for them.

- **Focus Mode and the Activity Bar.** Microsoft's explainer presents Focus Mode as "an alternative, minimal UI option"
  with "all the same functionality but with a cleaner, customizable interface", aimed at lowering the learning curve
  and reducing complexity "without compromising its feature set" [S16]. Edge 116 (2023) added a one-click "Move
  Activity Bar" button [S17]. A 2025 Microsoft Q&A post defends the vertical Activity Bar: "Users who display the
  Activity Bar vertically do so for a reason" [S18].
- **3D View.** Edge documents a 3D View tool for navigating page layers, z-index and the DOM; it replaced the old
  Layers tool in Edge 99 (2022) [S21].
- **CSS overview.** Edge documents a CSS overview tool that reports colours, fonts and media queries used on a page,
  and flags contrast issues and unused declarations [S21].

## 2. Complaints, per tool

### Firefox DevTools

- **Small type.** Firefox DevTools set both UI and code text to 11 px (`--theme-body-font-size: 11px`,
  `--theme-code-font-size: 11px`, code line-height 15/11, in `devtools/client/themes/variables.css`). Bug 1520440
  (2019) records that these variables were introduced at 11px after "roughly 80% of the UI" had depended on the browser
  default [S5]. Bug 1319367 (opened 2016, still open) asks for a code font-size setting because the code text "may be
  too small to begin with"; a Mozilla designer replied "everything in devtools could be a little larger, everything is
  very small and tight (although that seems to be what the overwhelming majority wants)" [S4]. On Mozilla Discourse
  (2019) a user wrote "web developer tools' font too small, My eyes hurt when I look at it"; the answer was to zoom
  with Ctrl and + [S6]. There is still no font-size setting in Firefox DevTools.
- **Dense toolbars.** The same designer comment calls the tools "very small and tight" [S4]. I found no other
  verifiable source that singles out toolbar density.
- **Low-contrast greys.** The DevTools UX tracker (2018) found the dark theme's base text at 4.48:1, "barely failing the
  WCAG2 minimum of 4.5:1" [S7]. Bug 1843332 (2023, fixed) measured search and filter placeholders at 3.1:1 on the light
  theme [S8]. In ESR 153 the secondary text colour (`--theme-text-color-alt`, grey-50 #737373) is 4.74:1 on white and
  4.51:1 on the light toolbar (#f9f9fa): it passes, with almost no margin.
- **Debugger slowness on big sources.** Bug 1779173 (2022, fixed): "Debugger freezes when viewing very long single-line
  JS file (3MB)" [S9]. A 2023 commenter says Firefox DevTools "frequently crashes" and that view-source search has
  "horrible performance issues" [S1].
- **Source maps.** The source-mapping meta bug 771597 has been open since 2012; on 2026-12-13 it had 102 dependent bugs,
  22 of them not resolved [S10].
- **Missing or uneven features.** No jump to a CSS variable's declaration (2023) [S1]; no automatic DevTools on popups,
  "Pause breakpoints" unchecking after rebuilds, and Ctrl+P working only in the Debugger (2025) [S3]. A Mozilla engineer
  replied that the breakpoint issue was fixed for Firefox 135 and linked bug 1409544 (Ctrl+P, open since 2017) [S3] [S11].

### Chrome DevTools

- **Clutter, too many panels.** Smashing Magazine (2022): "more than thirty (30!) individual panels in Chrome DevTools"
  [S15]. Microsoft's Focus Mode explainer says users report that the number of tools makes the experience "visually
  and conceptually overwhelming" [S16]. A Firefox-preferring commenter cites "unfamiliar (or missing) keybinding, or
  confusing layout" [S2].
- **Settings hidden or missing.** Chrome's Preferences > Appearance offers theme, panel layout, language and a few
  toggles, and no font-size control [S19]. "Increase font size in Chrome console" (Stack Overflow, 2011, 136 votes,
  about 103,000 views) has as its top answer: zoom with Ctrl + and - [S20]. This is thin evidence for "settings are
  hidden"; it shows a common request without a setting.
- **Type size, checked in source.** Chrome's DevTools UI text is 12 px (`--sys-typescale-body4-size: 12px`, line-height
  16px). Code is 11 px on macOS and Linux and 12 px on Windows (`--source-code-font-size`), in
  `front_end/design_system_tokens.css` [S22]. So "Chrome uses 12px" is true for the interface, and for code only on
  Windows.

### Edge DevTools

- **Same as Chrome.** The clutter that Focus Mode was built for is Chromium's [S16].
- **Layout churn.** The Activity Bar could be moved to the side (2023, Edge 116) [S17]; Edge 144 (January 2026) removed
  that: "Displaying the Activity Bar vertically is no longer supported" [S17]. A user asked "Why is MS doing this?" and
  called the change "a significantly degraded experience" [S18]. Earlier, Edge 99 removed the Layers tool in favour of
  3D View [S21].

## 3. What Sadim applies, and why

### 3.1 A Sadim DevTools theme, light and dark

File: `devtools/client/themes/sadim/devtools.css`, kept in the repo at `theme/devtools/client/themes/sadim/devtools.css`.
`patches/0192-sadim-devtools-theme.patch` adds it to `devtools/client/jar.mn` and imports it on the first line of
`devtools/client/themes/variables.css`, which every DevTools document loads. It imports Sadim's tokens
(`chrome://global/skin/sadim/tokens.css`) and overrides only CSS custom properties. Its rules sit on
`:root:not([forced-colors-active])` inside `@media not (prefers-contrast)`, one step more specific than Firefox's
`:root`, so they win while loading first, and Firefox's own forced-colours and high-contrast values stay in charge
when those modes are on.

| Area | Firefox ESR 153 | Sadim (light / dark) | Complaint it answers |
| --- | --- | --- | --- |
| UI and code type | 11px / 11px, code line-height 15/11 | 12px / 12px, code line-height 16/12 | Small type [S4] [S5] [S6] |
| Page surface | white / #232327 | #ffffff / #18191c | Sadim identity |
| Toolbars (deck) | #f9f9fa / #18181a | #f4f3f8 / #1e1e2a | Sadim identity |
| Tab strip (frame) | #f9f9fa / #0c0c0d | #e3e2ec / #0d0d16 | Separates the tab strip from tool toolbars |
| Selection | blue #0074e8 (4.5:1 with white) / #204e8a | violet #6c4f98 with white (6.54:1) / #a795c1 with ink #14151b (6.69:1) | Sadim accent |
| Focus ring | `--blue-50` (Photon blue) | steel #3a5a7a / #899caf | Sadim focus colour |
| Photon blues (`--blue-30` to `--blue-80`) | blues | violets | Panels that use the blues directly |
| Code token "blue" | #0074e8 / #75bfff | steel #3a5a7a (7.18:1) / #a9bdd0 (9.1:1) | Sadim palette |
| Code token "purple" | #003eaa / #b98eff | violet #6c4f98 / #c4b9d6 (9.42:1) | Sadim palette |
| Muted text | #737373 (4.74:1) / #939395 (5.11:1) | #535b68 (6.85:1) / #a8adb6 (7.8:1) | Low-contrast greys [S7] [S8] |
| Lines and splitters | greys | #e2e2e8 / #2e2f35 | Sadim identity |

Contrast ratios above were computed on 2026-12-13 against the page tone of the same theme. Green, red and orange code
tokens keep Firefox's values so their meaning (strings, errors, numbers) stays the same.

Why 12px: it is the size the most common complaint asks for [S4] [S6], and it matches Chrome's interface text [S22].
It does not match Chrome's code text on macOS and Linux (11px) [S22]. The file's comment says 12px is "the size
Chrome's DevTools uses"; that is accurate for the interface only. Zoom (Ctrl and +) still works on top, as in Firefox
[S6].

No feature, panel, shortcut or layout is removed or moved by the theme. Firefox's light and dark choices in DevTools
Settings stay the two choices; both get Sadim's values.

### 3.2 Default tab order: Inspector, Console, Network, Debugger

Firefox has no default for `devtools.toolbox.tabsOrder` (`pref("devtools.toolbox.tabsOrder", "")` in
`browser/app/profile/firefox.js`), so the order comes from each tool's `ordinal` in `devtools/client/definitions.js`:
Inspector 1, Console 2, Debugger 3, Network 4, Style Editor 5, Performance 6, Memory 7, Storage 8, Accessibility 9,
Application 10.

Sadim sets, in `settings/prefs.js`:

`devtools.toolbox.tabsOrder = inspector,webconsole,netmonitor,jsdebugger,styleeditor,performance,memory,storage,accessibility,application`

This swaps only Network and Debugger. Tools not in the list (DOM, extension panels) sort after the listed ones
(`sortPanelDefinitions` in `devtools/client/framework/toolbox-tabs-order-manager.js`). Dragging a tab still rewrites
the pref, as in Firefox. I found no published usage data on which panels people open most; this order is Sadim's
product judgment, not a sourced finding. Chrome lets users reorder the same way [S19].

### 3.3 Arabic (right to left) interface

- **No access-key underline under Arabic letters.** An underline under one letter of a joined Arabic word cuts through
  the word. `patches/0193-rtl-no-accesskey-underline.patch` skips the underline in `nsCSSFrameConstructor.cpp` for
  labels with an `accesskey` when `LocaleService::IsAppLocaleRTL()` is true, and a CSS rule in
  `theme/toolkit/themes/shared/sadim/tokens.css` (`:root:-moz-locale-dir(rtl) span.accesskey { text-decoration: none; }`)
  covers labels built from spans. The key itself still works.
- **DevTools follows the app locale direction.** This is Firefox behaviour, not a Sadim change. In ESR 153,
  `devtools/client/framework/toolbox.js` computes `direction` from the toolbox document's computed `direction` and
  `setIframeDocumentDir()` copies it to each panel document that declares `dir` (the Inspector, Console and Network
  documents all start with `dir=""`). 47 CSS files under `devtools/client` carry right-to-left rules
  (`:-moz-locale-dir(rtl)`, `:dir(rtl)` or `[dir=rtl]`). Firefox's RTL guidelines say to test with `intl.l10n.pseudo`
  set to `bidi`, or with the "Enable 'bidi' locale" item in the Browser Toolbox menu [S23]; the toolbox code reads the
  same pref (`PSEUDO_LOCALE_PREF` in `toolbox.js`). Code, the markup view and the console input stay left to right
  where Firefox marks them `dir="ltr"`.

### 3.4 Considered and not done

**Replacing DevTools icons wholesale.** Firefox ESR 153 ships about 222 SVG files under `devtools/client` outside
tests, many with meanings particular to DevTools (for example the angle, cubic-bezier and flexbox swatches, the geometry
editor, rulers, "close 3 pane"). Many have no Saqr Icons equivalent with the same meaning. Replacing only some would put
two icon styles side by side in one toolbar, which reads worse than one consistent set. The browser-level Developer
tools icon is already Saqr's "code" (`theme/toolkit/themes/shared/icons/developer.svg`). The theme recolours DevTools
icons (muted, then text colour on hover, accent when on) without changing their shapes.

**Rewriting every empty state and tooltip.** Most DevTools strings are in `.properties` files, not Fluent. Sadim's
overlay tool (`scripts/apply-l10n.py`) already replaces single `.properties` keys for the installer, so an overlay
replaces only the keys it names, in en-US and ar, and a key Mozilla renames fails the build instead of shipping
Firefox's words. Each rewritten key is still one more string to keep in step with ESR, so only the unclear ones were
rewritten (section 3.5). The survey, quoted from the ESR 153 source:

Network (`devtools/client/locales/en-US/netmonitor.properties`, used by `RequestListEmptyNotice.js`):

- `netmonitor.reloadNotice1/2/3`: "• Perform a request or" [Reload button] "the page to see detailed information about
  network activity." Candidate: one sentence split into three keys around a button is hard to reorder for Arabic, and
  "Perform a request" is vague.
- `netmonitor.perfNotice1/2/3`: "• Click on the" [Analyze button] "button to start performance analysis." Candidate:
  same three-part split.
- `netmonitor.emptyBrowserToolbox`: "Perform a request to see detailed information about network activity."
- `netmonitor.actionbar.requestBlockingUsageNotice`: "Add URL patterns here to block matching requests." and
  `requestBlockingAddNotice`: "Start by adding a pattern or dragging a row from the network table." Already clear.

Console (`devtools/shared/locales/en-US/webconsole.properties`; the console strings live under `devtools/shared`, not
`devtools/client`):

- The console has no empty-state message; the output area is blank until something is logged.
- `webconsole.filterInput.placeholder`: "Filter Output". Clear.
- `webconsole.input.editor.onboarding.label`: "Iterate on your code faster with the new multi-line editor mode. Use %1$S
  to add new lines and %2$S to run." Candidate: "new" no longer holds.
- `webconsole.input.editor.onboarding.dismiss.label`: "Got it!" Clear.

Inspector:

- `rule.empty` (`devtools/shared/locales/en-US/styleinspector.properties`): "No element selected." Clear.
- `layout.noGridsOnThisPage` (`devtools/client/locales/en-US/layout.properties`): "CSS Grid is not in use on this page".
  Clear.
- `flexbox.noFlexboxeOnThisPage` (same file): "Select a Flex container or item to continue." Candidate: "to continue"
  does not say what happens next.
- `fontinspector.noFontsUsedOnCurrentElement` (`font-inspector.properties`): "No fonts used on the current element."
  Clear.
- `changes.noChanges` and `changes.noChangesDescription` (`changes.properties`): "No changes found." / "Changes to CSS in
  Inspector will appear here." Clear.
- `inspector.noProperties` (`inspector.properties`): "No CSS properties found." Clear.

Debugger (`devtools/client/locales/en-US/debugger.properties`):

- `noSourcesText`: "This page has no sources." Clear.
- Welcome box: `welcome.search2` "%S Go to file", `welcome.findInFiles2` "%S Find in files", `welcome.allShortcuts`
  "Show all shortcuts". Clear.
- `callStack.notPaused` and `scopes.notPaused`: "Not paused". Clear to developers.
- `outline.noFunctions`: "No functions"; `projectTextSearch.noResults`: "No results found". Clear.

The short ones are already clear and stay as they are.

### 3.5 Strings rewritten

Four candidates from section 3.4 are rewritten in `l10n/en-US/devtools/` and `l10n/ar/devtools/`. The three-part split
around a button stays, because the code joins the parts in that order; each part was written so the whole reads as
one sentence in both languages.

| Key | Firefox | Sadim (en-US) | Sadim (ar) |
|---|---|---|---|
| `netmonitor.reloadNotice1/2/3` | "• Perform a request or [Reload] the page to see detailed information about network activity." | "• No requests yet. [Reload] the page to record its requests." | «• لا توجد طلبات بعد. [أعد تحميل] الصفحة لتسجيل طلباتها.» |
| `netmonitor.perfNotice1/2` | "• Click on the [icon] button to start performance analysis." | "• Select the [icon] button to see how much this page loads and how long it takes." | «• انقر زرّ [icon] لمعرفة حجم ما تحمّله هذه الصفحة ومدة تحميلها.» (Mozilla's first part kept) |
| `netmonitor.emptyBrowserToolbox` | "Perform a request to see detailed information about network activity." | "No requests yet. Requests appear here as they are made." | «لا توجد طلبات بعد. تظهر الطلبات هنا عند إرسالها.» (not translated by Mozilla yet; added) |
| `flexbox.noFlexboxeOnThisPage` | "Select a Flex container or item to continue." | "Select a flex container or a flex item to see its layout here." | «اختر حاوية مرنة أو عنصرًا داخلها لعرض تخطيطها هنا.» |
| `webconsole.input.editor.onboarding.label` | "Iterate on your code faster with the new multi-line editor mode. Use %1$S to add new lines and %2$S to run." | "Write several lines at once in the multi-line editor. %1$S adds a line, %2$S runs the code." | «اكتب عدة أسطر دفعة واحدة في محرر الأسطر المتعددة: اضغط %1$S لإضافة سطر و%2$S للتشغيل.» |

Three Arabic strings Mozilla has not translated yet, which showed in English on the panels' first screens, are added:
the Layout panel's "Overlay Grid" («تراكب الشبكة»), the Network panel's Initiator column («البادئ») and the Debugger's "Pause on debugger statement" («ألبِث عند عبارة debugger», with
the verb Mozilla's Arabic uses for the exception checkboxes beside it).
Mozilla's Arabic leaves about 270 more DevTools keys untranslated in `netmonitor`, `debugger`, `inspector`,
`toolbox`, `layout` and `webconsole` alone, mostly tooltips, context menus and rarer views; they stay for a translator.

The Arabic is marked `[CONFIRM]` for native review, as every Arabic overlay is.

## Sources

All read 2026-12-13.

- [S1] Hacker News, "Why do people seem to prefer Chrome's devtools over Firefox's?", 2023-08-20.
  https://news.ycombinator.com/item?id=37198603
- [S2] Hacker News, comment thread under "RFC 35140: HTTP Do-Not-Stab", 2024-11-25.
  https://news.ycombinator.com/item?id=42235458
- [S3] Hacker News, "How are the Firefox dev tools these days?", 2025-01-14 (replies to 2025-01-17).
  https://news.ycombinator.com/item?id=42696779
- [S4] Bugzilla 1319367, "Allow users to change code font-size in Developer Tools", opened 2016-11-22, open.
  https://bugzilla.mozilla.org/show_bug.cgi?id=1319367
- [S5] Bugzilla 1520440, "Define DevTools main font-size/line-height combinations in variables.css", opened 2019-01-16.
  https://bugzilla.mozilla.org/show_bug.cgi?id=1520440
- [S6] Mozilla Discourse, "Can I set the font with firefox web developer tools?", 2019-05-28.
  https://discourse.mozilla.org/t/can-i-set-the-font-with-firefox-web-developer-tools/40899
- [S7] firefox-devtools/ux issue 4, "Dark theme: improve base color contrast", 2018-08-19, closed.
  https://github.com/firefox-devtools/ux/issues/4
- [S8] Bugzilla 1843332, "Insufficient color contrast for search/filter input label/placeholder", 2023-07-13, fixed.
  https://bugzilla.mozilla.org/show_bug.cgi?id=1843332
- [S9] Bugzilla 1779173, "Debugger freezes when viewing very long single-line JS file (3MB)", 2022-07-12, fixed.
  https://bugzilla.mozilla.org/show_bug.cgi?id=1779173
- [S10] Bugzilla 771597, "[meta] Debugger source mapping", opened 2012-07-06, open.
  https://bugzilla.mozilla.org/show_bug.cgi?id=771597
- [S11] Bugzilla 1409544, "CTRL+P devtools shortcut only works in the Debugger tab", opened 2017-10-17, open.
  https://bugzilla.mozilla.org/show_bug.cgi?id=1409544
- [S12] Mozilla Hacks, Gabriel Luong and Dustin Driver, post on the CSS Grid Inspector and Layout panel, 2017-06-22.
  https://hacks.mozilla.org/2017/06/new-css-grid-layout-panel-in-firefox-nightly/
- [S13] DevTools Tips, "Find inactive CSS styles", 2022-09-02.
  https://devtoolstips.org/tips/en/find-inactive-styles/
- [S14] Firefox DevTools user docs (no date shown):
  (a) Edit fonts, https://firefox-source-docs.mozilla.org/devtools-user/page_inspector/how_to/edit_fonts/index.html
  (b) Network request list, https://firefox-source-docs.mozilla.org/devtools-user/network_monitor/request_list/
  (c) The JavaScript input interpreter,
  https://firefox-source-docs.mozilla.org/devtools-user/web_console/the_command_line_interpreter/index.html
- [S15] Smashing Magazine, Patrick Brosset, "What's That (Dev) Tool?", 2022-05-30.
  https://www.smashingmagazine.com/2022/05/whats-that-dev-tool/
- [S16] Microsoft Edge DevTools explainer, "DevTools: Focus Mode UI" (no date shown; changelog starts at Edge 90).
  https://github.com/MicrosoftEdge/DevTools/blob/main/explainers/FocusMode/explainer.md
- [S17] Microsoft Learn, "What's new in DevTools (Microsoft Edge 116)", 2023-08-17,
  https://learn.microsoft.com/en-us/microsoft-edge/devtools/whats-new/2023/08/devtools-116 ; and "What's new in
  DevTools (Microsoft Edge 144)", 2026-01-15, https://learn.microsoft.com/en-us/microsoft-edge/devtools/whats-new/144
- [S18] Microsoft Q&A, "Why is MS moving the Dev Tool Activity Bar?", 2025-11-04.
  https://learn.microsoft.com/en-us/answers/questions/5608884/why-is-ms-moving-the-dev-tool-activity-bar
- [S19] Chrome for Developers docs: Preferences (last updated 2024-07-16),
  https://developer.chrome.com/docs/devtools/settings/preferences ; Customize DevTools (2024-11-01),
  https://developer.chrome.com/docs/devtools/customize ; Performance panel (2024-09-17),
  https://developer.chrome.com/docs/devtools/performance/overview ; Lighthouse overview (2025-06-02),
  https://developer.chrome.com/docs/lighthouse/overview ; Recorder panel (2024-07-15),
  https://developer.chrome.com/docs/devtools/recorder/overview
- [S20] Stack Overflow question 7613546, "Increase font size in Chrome console", 2011-09-30, read through the Stack
  Exchange API (the HTML page returns 403 to automated fetches):
  https://api.stackexchange.com/2.3/questions/7613546?site=stackoverflow
- [S21] Microsoft Learn: 3D View tool (ms.date 2026-09-17),
  https://learn.microsoft.com/en-us/microsoft-edge/devtools/3d-view/ ; CSS overview tool (2022-09-07),
  https://learn.microsoft.com/en-us/microsoft-edge/devtools/css/css-overview-tool ; "What's new in DevTools (Microsoft
  Edge 99)" (2022-03-09), https://learn.microsoft.com/en-us/microsoft-edge/devtools/whats-new/2022/03/devtools
- [S22] Chrome DevTools source, `front_end/design_system_tokens.css` (last commit 2026-11-09).
  https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/design_system_tokens.css
- [S23] Firefox source docs, "RTL Guidelines" (no date shown).
  https://source.firefox.dev/docs/code-quality/coding-style/rtl_guidelines.html
