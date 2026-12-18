# Research: Sadim's Settings page, and how Zen and Brave lay out theirs

Written 2026-12-18 for the pull request that fits Settings (about:preferences) to Sadim's look. The owner's words
that day: "its also so messy here plus the horizontal scroll here in areas where this is not supposed to exsit and
complex shortcuts and why regional settings are in the general settings buttongs remove it, its not main thing but
still does exsit in settings just remove its shortcut, the settings is not customized properly for sadim's new look",
then "please do real research on the web and record and use browsers like zen and brave" and "browse zen's website
and zen's browser visually and record how they work in all cases and modes".

Every picture in `2026-12-18-settings-look/` is our own capture, taken on 2026-12-18 on a virtual X display at 96 dpi.

- **Sadim before:** the beta 153.9.0.1b3 for Linux x86_64 (BuildID 20261218033745), on a fresh profile.
- **Sadim after:** the same build with its `omni.ja` rebuilt from this branch's files. It is not a CI build.
- **Zen:** 1.27b (Firefox 162.0.1, BuildID 20261217071957).
- **Brave:** read in source at 1.101.66 (Chromium 159.0.8154.107, the Release channel on brave.com/latest), and run
  at 1.101.67 (Chromium 159.0.8154.113, the newest build on GitHub, marked pre-release on 2026-12-18).

Recordings of each browser are attached to the pull request. Research only for Zen and Brave: ideas may be taken,
no code is copied (Zen and brave-core are MPL-2.0, the Chromium files under them BSD-3-Clause).

![The "Built into Sadim" tiles before and after. Before: three to a row, keys in the words, a Regional tile. After: two to a row, short states, and the pointer on Wasl shows "Shortcut: Ctrl+Alt+W"](2026-12-18-settings-look/sadim-tiles-before-after.jpg)

![Settings at 800 px before and after. Before: the search field opens with a ring and the page scrolls sideways (the bar at the bottom). After: the caret is in the field with no ring, and nothing scrolls sideways](2026-12-18-settings-look/sadim-800-before-after.jpg)

![After, in Arabic, dark, with tabs in the sidebar: the tiles in two columns and the Wasl tooltip «الاختصار: Ctrl+Alt+W»](2026-12-18-settings-look/sadim-ar-dark-sidebar.jpg)

## 1. What was wrong, measured on the beta

### 1.1 Sideways scrolling

A script in the browser's chrome opened each section and read two things: whether the content column
(`.main-content`) was wider than its box by more than 1 px, and every element inside it, shadow roots included,
whose `overflow-x` is `auto` or `scroll` and whose content is wider than its box.

**Before.** 800 px at seven zooms (80% to 150%), and 1024 px at 80% and part of 90%, where the run stopped; tabs on
top; the 14 sections and one search ("tabs", «تبويب»). That is 125 views in English and 121 in Arabic.

- The content scrolled sideways in 75 views in each language: every section at 800 px from 100% zoom up, with
  732 px of content in a 725 px box.
- The section rail scrolled sideways in every view: 252 px in 238 with its labels, 46 or 47 px in 32 when folded to
  icons.

**After.** 683, 800, 1024, 1366 and 1920 px; 80%, 100%, 120% and 150%; tabs on top and in the sidebar; the 14
sections. That is 560 views in each language.

- The content scrolled sideways in none of them, and the rail in none.
- Three lists inside a card still scroll in one corner case: 683 px, 150% zoom, tabs in the sidebar, where the page
  is 281 CSS px wide. They are the search engine list (176 px in 154), the applications list (198 in 154; Arabic
  199) and the update box (191 in 154; Arabic 176). Firefox's `moz-box-item` lays each row out in `.box-container`,
  a flex row that does not wrap and exposes no part to style, so a fix needs a patch to Firefox's widget. Not done
  here.

**Causes**, in Firefox ESR 153's own files:

1. `toolkit/themes/shared/in-content/common-shared.css:671-703`: under 830 px, `.main-content { padding-inline: 0 }`
   and `.pane-container { margin-inline-end: var(--space-small) }`, a fixed margin added to a full width.
2. `browser/themes/shared/preferences/preferences.css:115-121`: `.pane-container { width: min(100%, 600px);
   min-width: min-content; margin-inline-start: 1px }`. With `min-content` the column is never narrower than its
   widest control.
3. `preferences.css:1539`: `.nav-separator { width: 100% }`. With its margins added, each line in the rail stuck
   out of the rail.

Firefox's search bar (`#search-container`, `preferences.css:74-91`) is 4 px wider than the column on purpose (bug
2026689, to hide the shadow beside it). It causes no scrolling; Zen's page shows the same 4 px.

### 1.2 The "Built into Sadim" tiles

- Three tiles to a row in a 720 px column, so names and states wrapped onto two or three lines.
- Two tiles named keys in their words: "Open it in the sidebar (Ctrl+Alt+W)" and "Press F2, or type > in the
  address bar". That was fixed text: it goes stale once a key is changed in about:addons or about:keyboard, and a
  Mac prints other keys.
- A Regional tile ("Hijri dates, prayer times, digits: all off") gave optional regional features the weight of
  SShield and the VPN. The owner's rule is that regional features are optional and live in Settings, Languages,
  Regional (2026-12-11).

### 1.3 The rest

- Opening Settings drew a ring round the search field (the browser's own `outline: auto`), so every visit opened on
  a ring.
- Sadim's rule asked for a centred column, but `[align="start"] { align-items: flex-start !important }`
  (`toolkit/content/xul.css:660`) wins. The column sat beside the rail anyway; centred, it would have sat about 460 px
  from the rail on a 1920 px screen.
- Three cards in Tabs and browsing drew Firefox's icons. The Tabs card used `tabs.svg`, which in Sadim is the
  list-all-tabs arrow, so the card looked as if it would fold. Page navigation had Firefox's cursor arrow and
  Performance its double chevron.

## 2. What the pull request changes

- **The column** (`theme/browser/themes/shared/sadim/settings.css`) stays beside the rail, at most 720 px, with no
  minimum and no fixed margin. Its padding is 32 px, and 16 px under 950 px, where the rail folds to icons:

  ```css
  :root#preferences-root:not([lwtheme]) .pane-container {
    inline-size: 100%;
    max-inline-size: var(--sadim-settings-column);
    min-inline-size: 0;
    margin-inline: 0;
  }
  :root#preferences-root:not([lwtheme]) #categories > .nav-separator {
    inline-size: auto;
    margin-inline: 12px; /* 4px under 950px */
  }
  ```

- **The tiles** sit in a `minmax(min(100%, 280px), 1fr)` grid: two columns with every tile 62 px high, one column in
  a narrow window. States are a few words: VPN "Off" (was "Off. Uses your own WireGuard or proxy"), Tor "Opens in its
  own window", Wasl "In the sidebar", Quick actions "In the address bar". Keys are only in the tooltip ("Shortcut:
  Ctrl+Alt+W"), read from the window's `<key>` through `ShortcutUtils.prettifyShortcut`. The Regional tile is gone;
  the Regional group stays in Settings, Languages.
- **The search field** is 40 px on the card tone with no line at rest. Opening Settings puts the caret in it without
  the ring (`patches/0188`, `focus({ focusVisible: false })`); the 2 px focus line shows once the reader clicks or
  tabs into it.
- **Cards** have a 24 px corner and 16 px padding, everything inside them 8 px, and titles at weight 500.
- **Three card icons** (`patches/0185`) are Saqr Icons: `app-window`, `keyboard` and `gauge`.

## 3. Zen 1.27b

![Zen 1.27b's own Settings window with the interface in Arabic: mirrored, but its words are English, with "...Sign In" and "…swords & Autofill"](2026-12-18-settings-look/zen-settings-window-ar.jpg)

- **Two Settings surfaces.** Ctrl+, opens a separate window, new in 1.25b (2026-11-29): 760 by 780 px, opened with
  `resizable=no`, a 208 px rail with ten panes, four links out to Firefox's page, Mods, More Settings, Donate and
  About. "More Settings" opens about:preferences, Firefox 162's page in Zen's styling.
- **Two looks for one job.** The window has 13.3 px system text, borderless cards with a 12 px corner, 44 px rows
  with inset lines and a grey pill for the chosen pane. The page has 15 px text, bordered and shadowed cards with a
  16 px corner, rows of about 50 px, a 600 px centred column and a tinted pill with a 4 px bar. "Appearance" exists in
  both, with different contents.
- **Search is focused on open** in both, with a 2 px ring (rgb(31,62,101) in light, rgb(157,188,227) in dark) round
  the whole box.
- **The window's rail never folds.** The window manager can still narrow it to about 500 px; then labels wrap ("Zen
  works best as your default browser" takes five lines at 510 px) and menus truncate. "Passwords & Autofill" is cut
  to "Passwords & Aut…" in the 208 px rail, and Tab walks through all 18 rail entries before the first control.
- **The page's rail folds to icons** when the content area is 950 px or less, which with Zen's sidebar is a window
  of 1154 px or less.
- **Sideways scrolling** on the page: the Zen Mods pane, +115 px at a 683 px window (Arabic +137) and +145 px at
  800 px and 133% (Arabic +168), because its row of three buttons does not wrap; the About pane, +14 px at 683 px and
  133%, from Firefox's `min-width: min-content`. The window: none at 760, 640 and 500 px.
- **Arabic** is built in. The page is mirrored and translated. The window is mirrored, but 266 of its 285 visible
  text nodes are English: its Arabic `zen-settings.ftl` has 0 of 199 strings translated. Punctuation lands on the
  wrong side ("...Sign In", "...Check for Updates"), truncation cuts the start of words ("…swords & Autofill"), and
  keycaps mix scripts ("Ctrl+Alt+سهم لليمين").
- **Shortcuts** have a pane in the window: its own search, 14 groups, 120 rows of 44 px, one keycap per chord
  written in words ("Ctrl+Alt+Right Arrow"), "---" when unset, click to record, and a choice per key for clashes with
  websites. Since 2026-10-26 Zen's keys are plain `<key>` elements that Firefox's about:keyboard lists.
- **Motion:** pane switches and the rail's fold are instant; the page's rail hover fades in over 150 ms; toggles take
  100 ms.
- **Complaints** since the window shipped, from Zen's tracker: settings in two places that disagree (#16972),
  options dropped to make room (#17073, #16702), long translations overlapping the layout picker (#17157), the window
  untranslated (#16912), a white flash in dark mode on Windows (#17058), an empty Shortcuts list on macOS (#17340),
  dead menu links on macOS (#17393). Praise: "it feels more modern and less cluttered" (PiunikaWeb, 2026-11-30).

## 4. Brave

![Brave at 800 px: the section menu has moved into a drawer over the page](2026-12-18-settings-look/brave-800-drawer.jpg)

![Brave at 683 px and 133% zoom in Arabic: the card is cut off at its start and the content scrolls sideways](2026-12-18-settings-look/brave-683-ar-133-sideways.jpg)

- **One page**, brave://settings: a 266 px menu on the page background, a rounded grey panel, and 680 px cards
  centred in it with an 8 px corner, a shadow and no border; rows are 48 px.
- **Search** sits in the 56 px top toolbar: 680 by 44 px, 8 px corner, 1 px border, focused on open with a 2 px
  #434fcf outline 2 px out (#bcc6f3 in dark). Opened from the New Tab page, the box drew its ring while the keys
  still went to the browser frame.
- **Narrow windows:** at a page width of 980 px or less (a 1024 px window with Brave's sidebar on) the menu moves into
  a 256 px drawer behind a menu button; it slides in over 200 ms above a 50% black backdrop. The search field shrinks,
  then becomes an icon at about 950 px.
- **Sideways scrolling:** none at 100% (683 to 1920 px, English and Arabic). At 133% the card container's
  `min-width: 550px` makes the content scroll sideways: +96 px at 683 px and +8 px at 800 px. In Arabic the start of
  the card is cut off, the default browser button with it.
- **The chosen section** has indigo text and icon and a 4 by 28 px bar at the outer edge, with no fill.
- **Focus** takes five styles on one page: a 4 px glow on menu items, an inset 2 px ring on icon buttons, a 2 px
  outline pulled 1 px in on selects, a 2 px outline 2 px out on checkboxes, and a 1 px gap plus a 3 px ring that grows
  over 100 ms on toggles and buttons.
- **Shortcuts** have a page of their own, System, Shortcuts: about 150 commands, one keycap per key, each binding on
  its own line (Back shows three), Mac glyphs and DOM key names even on Linux ("⌥ Alt + ArrowLeft", "BrowserBack"),
  an "Add" dialog that does not name the command, and a font stack unlike the rest of Settings. Brave's #59089:
  searching "Shortcuts" in Settings does not find that page.
- **Light and dark** are not on the Settings page, only in the "Theme and colors" side panel, and opening any side
  panel narrows Settings into its folded layout.
- **Arabic** is translated and mirrored, with the menu on the right; the shortcuts page keeps English keycaps.
  Brave's #43415 (open since 2025-01-22) reports right to left trouble in the settings search bar.
- **Complaints:** long startup addresses push Edit and Remove out of the pane (#58646, open); "It looks really bad
  and clunky" (Brave Community, 2024-10-17). Brave's designers have open issues for settings polish (#60159) and a new
  organisation of the pages (#62218).

## 5. Ideas, and what Sadim does instead

| Idea | Seen in | What Sadim does |
| --- | --- | --- |
| Search is focused on open | Zen (`ZenSettingsWindow.mjs:142-144`), Brave (`autofocus`, Chromium `settings_ui.html.ts:12`), Firefox (`findInPage.js:74-81`); all with a ring | The caret is in the field so typing searches at once, but with no ring (`patches/0188`); the focus line shows once the reader clicks or tabs into it |
| Every section stays one click away in a narrow window | Brave's drawer at 980 px; Firefox's icon rail at 950 px; Zen's fixed window | Firefox's icon rail at 950 px: no drawer, no second window. The column narrows with the window and does not scroll sideways (section 1.1) |
| A centred column | Zen's page (600 px) and Brave (680 px) | The column stays beside the rail, at most 720 px, so the rail and the cards read as one block on a wide screen |
| Keys in one place | Zen's Shortcuts pane and about:keyboard; Brave's System, Shortcuts | Each key in the tooltip of the thing it opens, read from the window's `<key>`; never in a tile's words. A Sadim heading in about:keyboard is proposed in section 7, not built |
| Long words wrap instead of pushing the page | Zen #17157 (2026-12-09); Brave #58646 (2026-09-02) | Tiles at least 280 px wide in an auto-fill grid, one column under that; nothing in a card holds the column wider than the window |
| Every string in both languages, mirrored | Zen #16912 (2026-11-30); Brave #43415 (2025-01-22) | Every new string in English and Arabic; logical properties only; checked in Arabic, dark, tabs in the sidebar |
| One focus style | Brave shows five on one page | Sadim's one 2 px line in `--sadim-focus` (owner, 2026-12-15) |
| Overview tiles | Neither has them; Firefox has a status card on Privacy | "Built into Sadim" stays (owner, 2026-12-12), each tile with its state in a few words |

## 6. Not taken

- **A separate Settings window** (Zen): two places for one job. Zen's tracker shows settings that disagree between
  them (#16972) and options lost in the move (#17073, #16702).
- **A drawer for the sections** (Brave): it hides every section behind a button at 1024 px and below, where
  Firefox's icon rail keeps them in view.
- **A shortcuts page with keycaps** (both): Zen's has 120 rows and Brave's about 150 commands. Sadim adds 16 keys
  today and section 7 proposes nine; a tooltip beside the thing does the job, and about:keyboard already edits keys.
- **A 44 px search field in a top toolbar** (Brave): Firefox's search bar above the column stays, at 40 px.

## 7. Shortcuts: what Sadim adds, and a smaller set for the owner to decide

Sadim adds 16 key bindings to every normal window: 15 `<key>` elements and one raw listener (read in the beta and on
`main` at 1363437, which match).

| Windows, Linux | macOS | What it does | Where the interface shows it |
| --- | --- | --- | --- |
| F2 | F2 (Fn+F2) | The address bar's list of actions | The list's footer (fixed text), first run |
| Alt+Shift+L | ⌥⇧L | Copies the page's clean address | Only the F2 list |
| Ctrl+Shift+F, reserved | ⌃⇧F | Focus mode | Menus, the leave button, the F2 list; the Settings row's fixed text |
| Ctrl+Alt+Z, in focus mode | ⌃Z | Grows the frame over the page (a raw listener) | Nowhere; Firefox's tooltip names the key for its sidebar |
| Ctrl+Alt+Page Down, Page Up | ⌘⌥Page Down, Page Up | Next and previous space | Nowhere |
| Alt+Shift+G, C, W | ⌥⇧G, C, W | New group, new tab in the group, close the group | The tab menu and the group editor |
| Alt+Shift+X, Z, R, U | ⌥⇧X, Z, R, U | Next and previous group, the group editor, fold the group | Nowhere |
| Alt+Shift+D | ⌥⇧D | Split view | The tab menu |
| Alt+Shift+N | ⌘⌥N | Private window with Tor | File menu, main menu, first run |
| Ctrl+Alt+W (the Wasl add-on) | ⌘⌥W | Wasl | View, Sidebar; about:addons; first run |

What is wrong with them:

- Seven of the 16 are shown nowhere: Ctrl+Alt+Z, both space keys, and Alt+Shift+X, Z, R and U.
- Windows treats the right Alt key (AltGr) as Ctrl+Alt, so a Ctrl+Alt letter never fires where AltGr types a
  character. Ctrl+Alt+W fails on the Czech and Hungarian layouts and on Arabic (102) and Arabic (102) AZERTY;
  Ctrl+Alt+Z fails on Polish (Programmers), the default Polish layout. Microsoft's own advice (2004): "Windows
  doesn't use Ctrl+Alt as a keyboard shortcut anywhere".
- On a Mac, Option+Shift with a letter types a character (˝ Ç „ ˛ ¸ ‰ ¨ Î Ò), and ⌘⌥W is Apple's "close all windows"
  and DevTools' DOM panel key.
- Ctrl+Shift+F is reserved, so pages never get it: Google Docs' compact mode and VS Code's search on the web.
- Alt+Shift is the Windows layout switch that Arabic and English users press. Whether a letter pressed during the
  chord also switches the layout is UNVERIFIED; no source was found, and Chrome and Brave ship several Alt+Shift
  letters.
- Key text written into strings goes stale and differs from the menus: first run says "Alt+Shift+N" where the File
  menu prints "Shift+Alt+N".

The proposal, 16 keys to 9 on Windows and Linux and to 5 on macOS. **Not built: the owner decides.**

| Action | Windows, Linux | macOS | Change |
| --- | --- | --- | --- |
| Actions list | F2 | F2 | Keep |
| Focus mode | Ctrl+Shift+F | ⌃⇧F | Keep; whether it stays reserved is the owner's call |
| Grow the frame in focus mode | Firefox's sidebar key, Ctrl+Alt+Z | ⌃Z | Answer Firefox's command instead of a raw listener |
| Wasl | Firefox's assistant key, Ctrl+Alt+X | ⌃X | Answer Firefox's command; it does nothing today, because Sadim turns Firefox's chatbot off |
| Private window with Tor | Alt+Shift+N | ⌘⌥N | Keep |
| Next and previous space | Ctrl+Alt+Page Down, Page Up | ⌘⌥Page Down, Page Up | Keep, only while spaces show |
| Tab groups | Alt+Shift+C, W, X, Z | None | Keep Chromium's four; drop G, R, U and D |
| Copy the clean address | None | None | Drop Alt+Shift+L; the F2 row stays |

To test before a release, all UNVERIFIED today: the Alt+Shift keys with Arabic (101) and English (US) installed on
Windows 11; Ctrl+Alt+W, X and Z on Polish (Programmers), Czech, Hungarian and Arabic (102); Ctrl+Shift+F on Google
Docs and vscode.dev; F2 and Ctrl+Shift+F inside a docked DevTools toolbox; which Sadim keys about:keyboard lists;
every key on a Mac once there is a Mac build.

## 8. Found here, not fixed here

1. The Focus mode row in Settings still says "Ctrl+Shift+F turns it on and off." (`tabs/locales/*/tabs.ftl`,
   another session's string).
2. Cards that still draw Firefox's icons: `tabs-browsing.mjs:771` (`trending.svg`, visible),
   `permissions-data.mjs:658` (`trending.svg`), `privacy.mjs` (`tracking-protection.svg` at 670 and 1151,
   `3rdpartycookies.svg` at 812, `globe.svg` at 880, 1448 and 1531), `account-sync.mjs` (`mozilla-logo.svg` at 830
   and 842, hidden; `sync.svg` at 940, not checked against Sadim's icon map). The Media card's camera icon was not
   checked.
3. Screen readers do not read the tiles' tooltips.
4. The three lists that scroll inside a card at 281 CSS px (section 1.1).
5. Search hits in Settings are highlighted in the system blue.
6. The address bar list's footer shows fixed key text ("Alt+Enter New tab | > F2 Actions").
7. Every Settings load logs `Setting group "homepage" not found`.
8. Nothing here was tried on macOS or Windows; Sadim's beta was run on Linux only.

## 9. Card corners: three sources disagree

- `docs/DESIGN.md`, Frame: buttons, fields, tabs and menu rows 8 px; panels and menus 12 px; cards 24 px. Settings
  follows it.
- The internal design system proposal (section 3) gives cards 12 px.
- `theme/toolkit/themes/shared/sadim/pages.css` gives the built-in pages' cards 20 px (14 and 10 px inside); first run
  and the error pages use 24 px; the new tab's cards are 8 px.

The owner should pick one card corner. Settings uses DESIGN.md's 24 px until then.

## 10. Sources

All read 2026-12-18.

Zen
- Releases: https://github.com/zen-browser/desktop/releases/tag/1.27b ; https://github.com/zen-browser/desktop/releases/tag/1.25b
- Settings window source at 1.27b: https://raw.githubusercontent.com/zen-browser/desktop/1.27b/src/zen/settings/zen-settings-window.css ;
  https://raw.githubusercontent.com/zen-browser/desktop/1.27b/src/zen/settings/ZenSettings.sys.mjs ;
  https://raw.githubusercontent.com/zen-browser/desktop/1.27b/src/zen/settings/ZenSettingsWindow.mjs ;
  https://raw.githubusercontent.com/zen-browser/desktop/1.27b/src/zen/settings/panes/shortcuts.inc.xhtml ;
  https://raw.githubusercontent.com/zen-browser/desktop/1.27b/locales/ar/browser/browser/zen-settings.ftl
- Keys: https://raw.githubusercontent.com/zen-browser/desktop/1.27b/src/zen/kbs/ZenKeyboardShortcuts.sys.mjs ;
  https://docs.zen-browser.app/user-manual/shortcuts
- Issues: https://github.com/zen-browser/desktop/issues/16972 ; https://github.com/zen-browser/desktop/issues/17073 ;
  https://github.com/zen-browser/desktop/issues/16702 ; https://github.com/zen-browser/desktop/issues/17157 ;
  https://github.com/zen-browser/desktop/issues/16912 ; https://github.com/zen-browser/desktop/issues/17058 ;
  https://github.com/zen-browser/desktop/issues/17340 ; https://github.com/zen-browser/desktop/issues/17393
- PiunikaWeb, 2026-11-30: https://piunikaweb.com/2026/11/30/zen-browser-1-25b-little-zen-new-settings-page/

Brave
- Release channel: https://brave.com/latest/ ; https://github.com/brave/brave-browser/releases/tag/v1.101.66 ;
  https://github.com/brave/brave-browser/releases/tag/v1.101.67
- Settings source at v1.101.66: https://raw.githubusercontent.com/brave/brave-core/v1.101.66/browser/resources/settings/br/settings_ui.ts ;
  https://raw.githubusercontent.com/brave/brave-core/v1.101.66/browser/resources/settings/br/settings_menu.ts ;
  https://raw.githubusercontent.com/brave/brave-core/v1.101.66/browser/resources/settings/shortcuts_page/commands.tsx ;
  https://raw.githubusercontent.com/brave/brave-core/v1.101.66/chromium_src/ui/webui/resources/cr_elements/cr_toolbar/cr_toolbar_search_field.css
- Chromium 159: https://raw.githubusercontent.com/chromium/chromium/159.0.8154.107/chrome/browser/resources/settings/settings_ui/settings_ui.html.ts ;
  https://raw.githubusercontent.com/chromium/chromium/159.0.8154.107/ui/webui/resources/cr_elements/cr_shared_style_lit.css ;
  https://raw.githubusercontent.com/chromium/chromium/159.0.8154.107/ui/webui/resources/cr_elements/cr_drawer/cr_drawer.css
- Issues: https://github.com/brave/brave-browser/issues/58646 ; https://github.com/brave/brave-browser/issues/59089 ;
  https://github.com/brave/brave-browser/issues/43415 ; https://github.com/brave/brave-browser/issues/60159 ;
  https://github.com/brave/brave-browser/issues/62218
- Brave Community, 2024-10-17: https://community.brave.app/t/settings-look-really-bad/575830

Firefox ESR 153
- https://raw.githubusercontent.com/mozilla-firefox/firefox/FIREFOX_153_9_0esr_RELEASE/browser/themes/shared/preferences/preferences.css ;
  https://raw.githubusercontent.com/mozilla-firefox/firefox/FIREFOX_153_9_0esr_RELEASE/browser/components/preferences/findInPage.js ;
  https://raw.githubusercontent.com/mozilla-firefox/firefox/FIREFOX_153_9_0esr_RELEASE/toolkit/content/widgets/moz-page-nav/moz-page-nav.css

Keys
- Raymond Chen, "Why Ctrl+Alt shouldn't be used as a shortcut modifier" (2004-03-29): https://devblogs.microsoft.com/oldnewthing/20040329-00/?p=40003
- Layouts: https://kbdlayout.info/kbdpl1/ ; https://kbdlayout.info/kbdcz/ ; https://kbdlayout.info/kbdhu/ ;
  https://kbdlayout.info/kbda2/ ; https://kbdlayout.info/kbda3/
- Microsoft, switching layouts with Alt+Shift: https://support.microsoft.com/en-us/office/languages/switch-between-languages-using-the-language-bar
- Apple: https://support.apple.com/en-us/102650 ; https://developer.apple.com/design/human-interface-guidelines/keyboards
- Chromium's key table: https://raw.githubusercontent.com/chromium/chromium/main/chrome/browser/ui/accelerator_table.cc ;
  Brave's: https://raw.githubusercontent.com/brave/brave-core/master/chromium_src/chrome/browser/ui/accelerator_table.cc
- Google Docs: https://support.google.com/docs/answer/179738 ; VS Code: https://code.visualstudio.com/docs/reference/default-keybindings
