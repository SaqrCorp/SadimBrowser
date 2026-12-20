# Redesign round, December 2026

Karim asked for real changes, not small ones (2026-12-18). This round draws two directions for six screens as HTML
mockups and puts each beside a capture of today's build (16e5252) at the same size. Karim picked B, Rooms, with A's
ink as the room's colour, on 2026-12-19, and sent fixes the same day; what the build pull request built, and every
choice it made on the way, is under [Decision, 2026-12-19](#decision-2026-12-19). The mockups and sheets stay as they
were drawn.

- **A, Ink.** Firefox's shapes stay; everything else changes. The frame is ink violet in both themes, the selected tab
  is its one light shape, menus are ink without icons, and Sadim's own pages are set as type on paper.
- **B, Rooms.** The frame changes. The window takes the colour of its space, the page is a card in it, the tabs and
  buttons sit in groups, the address field sits in the middle and shows the host at rest, and the main menu is grouped.

Each sheet is one screen: today, A and B, in English and Arabic, light and dark, at 1366 by 768. The mockups draw
with Sadim's own files from this repository: Saqr Icons from `theme/`, the Sadim, Wasl, Nour and SShield marks, Sora
and IBM Plex Sans Arabic, and today's strings wherever the build already has the words. The page in the frame is the
live page, taken at the exact size each frame leaves for it.

## The sheets

### The frame, tabs above the address bar

![The frame with tabs above the address bar: today, A and B](sheets/frame-h.webp)

### The frame, tabs in the sidebar

![The frame with tabs in the sidebar: today, A and B](sheets/frame-v.webp)

### The new tab

![The new tab: today, A and B](sheets/newtab.webp)

### The Wasl panel beside a page

![The Wasl panel beside a page: today, A and B](sheets/wasl.webp)

### The main menu and the page's context menu

![The main menu and the context menu: today, A and B](sheets/menus.webp)

### Settings home

![Settings home: today, A and B](sheets/settings.webp)

### First run

![First run: today, A and B](sheets/firstrun.webp)

## A, Ink

- **What changes.** The frame is one ink violet (`#2b2242`, `#221935` in dark) in both themes, and the page meets it
  with no inset (6 px today). The selected tab is the frame's one light shape: white in light, lilac in dark. Menus
  are ink, in 28 px rows with no icons and a solid violet hover. The Wasl panel and the Settings rail are ink too, so
  the frame wraps the page. Sadim's own pages are type on paper (`#f7f6f2`): the new tab is a dated front page (the
  weekday and date as a headline, the time and weather, the search box, then Where you left off and SShield's count
  as columns, with the picture of the day as a plate beside them, its credit and the Headlines offer under it);
  Settings is a large section title with rows and rules instead of cards; first run is one screen with four numbered
  choices.
- **Research.** When Firefox's Proton design made the selected tab low contrast, people could not tell which tab was
  selected: four Firefox bugs ([1697559](https://bugzilla.mozilla.org/show_bug.cgi?id=1697559),
  [1701413](https://bugzilla.mozilla.org/show_bug.cgi?id=1701413),
  [1704347](https://bugzilla.mozilla.org/show_bug.cgi?id=1704347),
  [1713990](https://bugzilla.mozilla.org/show_bug.cgi?id=1713990)) and
  [a post on r/firefox](https://www.reddit.com/r/firefox/comments/mwy4o8/my_biggest_complaint_about_proton_ui_is/).
  A makes the selected tab the only light shape on a dark frame. First runs lose people when they are long or cannot
  be skipped: welcome screens with no way past them
  ([r/duckduckgo](https://www.reddit.com/r/duckduckgo/comments/1cghn9k/duckduckgo_app_wont_let_me_skip_the_welcome/)),
  more than 30 seconds of first run for every new account
  ([r/sysadmin](https://www.reddit.com/r/sysadmin/comments/jsm0u5/chromium_ms_edge_first_run_experience_length/)), and
  a browser closed at its first screen because that screen asked for an account
  ([a blog post](https://beeps.website/blog/2023-12-10-initial-experiences-using-arc-browser/)). A's first run is one
  screen with no account step; Saqr ID stays first in Settings, General.
- **Cost.** No patch. The frame, menus, Wasl and Settings are CSS in Sadim's theme files: an ink set for the toolbox,
  menus, panels and sidebar in `tokens.css` and `appearance.css`, `--sadim-inset: 0` in `browser.css`, the main
  menu's icon rules (`browser.css:144-193`) removed, the rail and rules in `settings.css`. Untested on a build: giving
  those parts `color-scheme: dark`, so Firefox's `light-dark()` tokens take their dark values over a light page. The
  new tab's front page is new markup in `homepage/lib/SadimHome.mjs` and `home.css`. First run fits
  `settings/firstrun.json` only if one about:welcome screen can hold four choice groups, which is untested; if it
  cannot, first run becomes a Sadim page. Upkeep: A dresses ESR 153's shapes. The next ESR, 175
  (`docs/RELEASING.md` section 6), comes after Firefox made Nova its only design, so A's frame CSS is redone at that
  rebase.
- **Risk.** A dark frame for people who chose a light system theme, in a saturated violet that sits beside every photo
  on a page. It reverses recent decisions: the new tab's full-window picture (owner, 2026-12-17; here a plate), the
  icon beside each main menu row (`browser.css:144`), Settings' cards and rail icons (SadimBrowser #127) and the
  sidebar layout on glass. Its masthead uses the gradient Sadim mark where `docs/DESIGN.md` asks for the plain one.
- **For the user.** The selected tab is the one light shape, so it is found at a glance. The page gets 89.1% of the
  window, against 87.9% today. Menus are shorter rows with less to scan. First run is one screen and one click with
  the defaults, against up to seven screens today (`settings/firstrun.json`).

## B, Rooms

- **What changes.** The window is a room tinted by its space (steel for "Personal" here). The page is a card with a
  10 px margin and a 14 px radius (6 and 8 px today). The space's name opens the tab row, each tab is its own rounded
  shape, back, forward and reload sit in one group and the tools in another. The address field sits in the middle of
  the window and shows the host at rest, the full address on focus. The Wasl panel is a card at the window's end,
  beside the page. The main menu opens on four large buttons (New Tab, New Window, Private Window, Tor Window), then
  grouped rows. Settings opens on an overview, every section as a tile with its state (SShield reads "On, standard,
  5 this week"). The new tab keeps the picture full window and gathers the cards into one sheet, with the mark, the
  picture's credit and Customise in its header. First run is a "Set up Sadim" card beside a new tab that already
  works: four steps, each applied as it is picked, and Skip.
- **Research.** Firefox's new design, Nova, sets the page apart from the frame with a gap and rounder corners. ESR 153
  already carries its rules, off behind `browser.nova.enabled`. Firefox 157 rolled it out to everyone, Firefox 162
  locked the switch back to the old design, and Mozilla plans to remove the switch in 164
  ([Winaero](https://winaero.com/firefox-162-is-out-nova-design-is-now-mandatory/),
  [The Droid Guy](https://thedroidguy.com/firefox-nova-design-turn-off-1302597)). The biggest complaint is the rounded
  corners (Neowin, as The Droid Guy reports it). Compact mode answers another of the most common ones, the room the
  toolbars take (the same article). People also ask for a way back
  ([Mozilla Connect](https://connect.mozilla.org/t5/discussions/how-to-disable-this-disturbing-nova-design/m-p/139609),
  [r/firefox](https://www.reddit.com/r/firefox/comments/1ygfrr0/guide_how_to_unlock_and_disable_the_new_firefox/),
  [PiunikaWeb](https://piunikaweb.com/2026/12/09/disable-firefox-nova-autoconfig-unlock-toggle/)). B takes the page set
  apart from the frame and keeps the frame's corners at 10 to 14 px, with no gradients. Spaces already tint the
  sidebar layout (`appearance.css:305-344`); B makes the whole window show its space. First run blocks nothing, for
  the complaints in A's research line. Of the two, B is the closer to the owner's concept drawing: the field in the
  middle, the page as a card and the assistant floating beside it.
- **Cost.** Two patches for certain: the host only at rest (`UrlbarInput.mjs`) and the Settings overview (a new pane).
  One is likely: exact centring of the field, since `UrlbarInput.mjs` `#updateTextboxPosition` places the open field
  by `top` only. One is possible: the grouped main menu, if CSS alone cannot draw the four large buttons. New Sadim JS:
  the space's name in the tab row, and first run on the new tab, which takes the language choice away from
  `patches/0024`. The rest is CSS in Sadim's files; the table below goes part by part. Upkeep: every patch is one more
  hunk on every ESR rebase (`scripts/rebase.sh`). B already draws what Nova draws, a page set apart by a gap, so at
  ESR 175 its CSS overrides Nova's gradients and corners instead of rebuilding the frame.
- **Risk.** The most code and the most patches of the two. The page gets 84.9% of the window, against 87.9% today.
  The groups follow Firefox's default button order, so moving buttons with Customize Toolbar breaks them; B needs a
  switch back to the plain frame (`docs/research/browser-ui-2026-12.md` line 140: never move buttons people use
  without a way back). Host only at rest hides the path that `docs/DESIGN.md` shows in a muted tone. A page set into
  the frame is common in other browsers now, and `docs/DESIGN.md` takes ideas from other browsers but never copies
  them (line 213), so the room colour and the grouped tools have to make B Sadim's own. On the new tab the tabs and
  the field are glass over the picture, which bends the rule that keeps glass to the sidebar layout's frame and the
  new tab's page.
- **For the user.** The whole window shows which space is open. The field says which site the page is from, and gives
  the full address on a click. New tab, new window, private window and Tor window are four large buttons. Settings
  opens on the state of everything, one click from each change. First run never stands between the user and a page.

### What B costs, part by part

| Part | How | Patch |
| --- | --- | --- |
| The page as a card | `--sadim-inset` and `--sadim-panel-radius` (`theme/browser/themes/shared/sadim/browser.css:52-53`): 6 and 8 px today, 10 and 14 px in B. Today already sets the page into the frame | No |
| The room's colour | `theme/toolkit/themes/shared/sadim/appearance.css:305-344` tints the frame and the sidebar by space today, with vertical tabs only and at 8 to 16%; B widens it to both layouts with a stronger mix | No |
| The space's name in the tab row | `#sadim-spaces` is built only in `#sidebar-container` (`tabs/SadimSpaces.sys.mjs:384`) and hidden without vertical tabs (`tabs/tabs.css:751-773`); B needs a second switcher in the tab row | No, new JS |
| Tabs and buttons in groups | CSS on Firefox's ids (`#tabbrowser-tabs`, `#back-button`, `#stop-reload-button`, `#urlbar-container`) with sibling selectors; moved buttons break it | No |
| The field in the middle | CSS centres it only when the groups on each side are equally wide. Exact centring needs absolute positioning tested against the field's popover, or a patch | Likely |
| The host only at rest | ESR 153 has `browser.urlbar.trimURLs` and `browser.urlbar.trimHttps`, and no host-only setting | Yes, `UrlbarInput.mjs` |
| The grouped main menu | CSS on `#appMenu-mainView`; the four large buttons are untested in CSS alone | Possible |
| Settings' overview | A new pane in Firefox's Settings | Yes |
| First run on the new tab | `browser.aboutwelcome.enabled` false and a card in `homepage/`; the language choice, which `patches/0024` lets about:welcome set today, moves to the home page's feed | Reworks `0024` |
| Wasl at the window's end | `sidebar.position_start` false moves the whole sidebar; in the sidebar layout the tabs go with it, so Wasl needs its own place | To test |
| The new tab's picture behind the frame | The frame drew its own copy (`#sadim-frame-picture` in `tabs/SadimTabs.sys.mjs`), because Gecko 153 does not blur a content-process page under `backdrop-filter` (Mozilla bug 1799334); B extends it to tabs above. Retired in the build: the room is solid ink, so the frame draws no picture (Decision) | No |
| Nova as the base | Optional: turn on ESR 153's Nova rules with `browser.nova.enabled` and override its gradients and corners | Pref, untested |

## The rules each direction breaks

Line numbers are `docs/DESIGN.md`'s unless a file is named.

| Rule | A | B |
| --- | --- | --- |
| 48: the frame is restyled, not rebuilt | Keeps it | Breaks it: regrouped toolbar, the field in the middle, the page as a card |
| 55-56: the chrome is one neutral tone a step from the page | Breaks it: ink violet in both themes, a lilac selected tab in dark | Breaks it: the space's colour |
| 65-70: tabs and menu rows 8 px, menus and panels 12 px, cards 24 px | Menus at 8 px | The page, panels and cards at 14 px, the new tab's sheet at 18 px |
| 39: glass only in the sidebar layout's frame and on the new tab | Keeps it; the sidebar layout's frame is ink instead of glass | Bends it: the frame with tabs above is glass on the new tab; the sidebar layout takes the room's colour instead of glass |
| `browser.css:144-193`: an icon beside each main menu row | Drops them | Keeps icons on the four large buttons only |
| 157: the host in full ink, the rest of the address muted | Keeps it | Breaks it: the host only at rest |
| 169: Wasl in the sidebar, on the sidebar's side | Keeps it, in ink | Breaks it: a card at the window's end |
| 203-233: the picture, the mark and the search box in the middle, a row of cards at the bottom | Breaks it: a front page on paper, the picture as a plate | Changes it: one sheet, with the credit and Customise in its header |
| 228: the plain one-colour mark on the new tab | Breaks it: the gradient mark | Keeps it |
| 272-299: Settings in three tones, cards, a rail with icons | Breaks it: an ink rail without icons, rules, no cards | Breaks it: opens on an overview |
| 453: never "Welcome to X" | Fixes today's first run | Fixes today's first run |

## How much each screen changes

`tools/render.mjs` counts a pixel as changed when one of its colour channels moves by more than 16 of 255, over the
whole window and outside the page (the frame, panels and rails). Each cell is the range over the four rows.

| Screen | A, whole window | A, outside the page | B, whole window | B, outside the page |
| --- | --- | --- | --- | --- |
| Frame, tabs above | 23 to 26% | 77 to 94% | 25 to 28% | 65 to 66% |
| Frame, tabs in the sidebar | 48 to 50% | 97 to 99% | 40 to 46% | 93 to 94% |
| New tab | 92 to 97% | no page | 82 to 93% | no page |
| Wasl | 27 to 50% | 37 to 98% | 39 to 71% | 54 to 84% |
| Menus | 29 to 51% | 77 to 94% | 28 to 50% | 62 to 66% |
| Settings | 33 to 61% | no page | 14 to 44% | no page |
| First run | 15 to 71% | no page | 96 to 98% | no page |

- The build pull request's first screen has to change at least 25% of the window against today. On the frame with
  tabs above, A reaches 25 to 26% in English and 23% in Arabic; B reaches 28% and 25%. Today's frame is 12.1% of the
  window (A's 10.9%, B's 15.1%), so most of the whole-window figure is the page moving a few pixels inside a new
  frame. Outside the page, A changes 77 to 94% of the frame and B 65 to 66%.
- Counting pixels rewards colour over layout. B's light groups are close in tone to today's light frame, so they count
  as unchanged where they moved. A's dark first run counts 15% because it is dark on dark, though it is one screen
  against up to seven today. Nothing was recoloured to raise a figure.

## Words found on the way

- Today's first run opens with "Welcome to Sadim" (`l10n/en-US/browser/browser/sadim/firstrun.ftl:25`), which line
  453 rules out. Both directions drop it. The home page blocks table still lists a "Good morning" greeting (line 244);
  today's new tab shows none (`homepage/lib/`), and neither direction adds one. Wasl's empty chat keeps its own
  greeting (line 181).
- The Arabic main menu says «العلامات» and «الامتدادات», Mozilla's Arabic, where the Words table asks for «إشارة مرجعية»
  and «إضافة» (lines 307 and 320). The mockups keep today's words so that only the design differs. The build pull
  request leaves them too: Karim asked it to leave every string but the ones the new layout needs (2026-12-19), so
  they wait for a words pull request.

## Decision, 2026-12-19

Karim picked B, Rooms, with A's ink as the room's colour, and sent fixes the same day: the new tab is a card in the
room, cleanly apart from the frame and the panels; every side panel resizes, remembers its width, closes and stays
closed; and the panels move on springs, because closing the chat panel was "horrible and not as organic". The build
pull request made the choices below. `docs/DESIGN.md` carries the rules that follow from them.

### The room

- One solid ink, `#2b2242` in light and `#221935` in dark (`--sadim-room` in `tokens.css`). The islands are one step
  lighter (`#3b3057`, `#33284a`) and hover one more (`#4b3e6c`, `#43375e`). Text is `#f1edf8` / `#ece6f6` and muted
  text `#b7adcc` / `#a99dc0`. The selected tab is white in light and lilac `#cbbde6` in dark, and the focus line is
  lilac. Sadim's six other themes make their room from their primary colour, and the neutral frame makes it grey.
  `tabs/tests/rooms.test.mjs` checks 4.5:1 for text and 3:1 for the focus line and the loader on every room surface,
  in every theme and space tint. So pressed, open and checked keep the hover tone, and muted text takes the room's
  text on it: a step lighter leaves the room's text at 3.20:1, and the muted text on the hover tone falls to 3.88:1,
  in a tinted light theme.
- No glass by default, focus mode included. A solid room keeps its text readable over any page and needs no copy of
  the picture behind the frame. This reverses the glass of 2026-12-16 and SadimBrowser #129's glass in focus mode;
  #129's curved edges stay. Karim asked the same day for a glass option, which is left for later (below).
- The page, the side panel and the tabs sidebar are cards with 14 px corners. The gaps are `#browser`'s own `gap` and
  `padding` of 10 px (`--sadim-inset`). Each splitter is the 10 px between two cards, laid over the gap with negative
  margins, so the room between the cards is what a pointer drags. In dark a hairline of the room's text at 14% marks a
  card's edge.
- The space tint mixes 20% of the space's colour into the room (18% in dark), in both layouts. It keys on Firefox
  153's container colour names (`blue`, `cyan`, `green`, `yellow`, `orange`, `red`, `pink`, `purple`, `violet`);
  `gray` has no tint.

### Tabs and the toolbar

- Spaces work in both layouts. A chip names the window's space at the start of the row of tabs, or at the top of the
  sidebar: the space's icon and name and, from the second space on, a dot per space (in the sidebar, as many as fit
  after the name, so the dots never widen the sidebar or crowd out the name). The chip, the spaces switcher and a
  container's name and icon in the address field take the room's text colour, because the containers' own colours
  fall between 1.5:1 and 5.4:1 on the islands and on the focused field. A space's own tabs hide Firefox's container
  line; a tab of another container keeps it.
- Each tab is an island, 34 px tall and at most 196 px wide. The loader takes the tab's text colour, at 70% until the
  page answers, because the muted text and the accent fall under 2:1 on the islands. Tabs picked with Ctrl or Shift
  take the room's lilac line and tint, because the page's focus colour has 2:1 on the room in light.
- The toolbar's two groups are drawn round the field by position, so no button moves, and a button moved with
  Customize Toolbar joins the group on its side. So B needs no switch back to the plain frame. Customize Toolbar and
  focus mode show Firefox's flat row. A disabled button dims its icon alone, so its group stays one island.
- The field sits between the groups, at most 600 px wide, and the toolbar's two springs share the room evenly. It is
  centred between the groups, not on the window: centring it on the window needed a patch to `UrlbarInput.mjs` (the
  cost table above), and the groups differ by a few buttons.
- The host at rest is a label over the field (`SadimTabs.initHostAtRest`), with no patch: the field keeps its value,
  so typing, selection and screen readers are Firefox's own. SShield's gold mark stands bare on the field at rest,
  6.50:1 on the light island and 7.36:1 on the dark.
- With vertical tabs the tabs sidebar stays at the window's start. Above the address bar, Firefox's launcher, its few
  tools, moves to the window's end beside the side panel, so a panel and its tools sit together.

### The main menu

- Four tiles open it: New Tab, New Window, Private Window and Tor Window, or three without tor. Tiles need short
  names, so "Private Window" («نافذة خاصة») and "Tor Window" («نافذة تور») are the two strings this pull request
  changes outside its own features.
- The rows keep their Saqr Icons and Firefox's order and keys, and stand in runs on one soft fill where Firefox draws
  separators. Zoom keeps Firefox's own controls and Quit stands alone. It is all CSS on `#appMenu-mainView`; no patch.

### Side panels

- Wasl's panel and Firefox's own panels are a card at the window's end in both layouts, 360 px wide until dragged.
- Firefox already keeps a closed panel closed and keeps a dragged width. `tabs/SadimPanels.sys.mjs` adds the keyboard:
  each splitter is a focusable separator, the arrows move its edge 16 px (64 px with Shift), and Home and End go to
  the narrowest and widest.
- The motion is two critically damped springs, so nothing overshoots: the smooth one in (0.5 s perceptual, 735 ms)
  and the micro one out (0.25 s, 368 ms). It changes translate and clip-path only, so nothing is laid out mid-move,
  and a second click turns the move round from where it is drawn. Reduced motion fades a panel in over 200 ms and out
  over 150 ms. With the sidebar moved to the window's end (`sidebar.position_start` false) the panel fades too: there
  Firefox's own order lays the parts out, and only the default order was checked frame by frame. `patches/0195` hands
  Firefox's sidebar moves to it.
- A move puts back only the inline styles it set, so the limits Firefox keeps on the launcher and the panel stay:
  together they still stop at three quarters of the window.
- The launcher's tools come in with it. Firefox hides a tool that is less than half in view, and during a move it
  still sees the launcher past the window's edge, where the move starts, so the tools appeared only once it stopped. A
  sheet in the launcher's own tree keeps them shown while a move runs.
- Settings' list of sections (`#categories`) is not a side panel, so it does not resize or move.

### The new tab

- A card in the room: the picture of the day fills the page card, and one opaque sheet at its bottom holds the page,
  white in light and `#222328` in dark, 1060 px wide, radius 16.
- No search box and no mark in the middle. The address field, focused on every new tab, is the search.
- The sheet's first line is the Sadim mark and name, the picture's credit cut with an ellipsis and whole in its
  tooltip, and "Customize new tab". The mark is the gradient mark, as every mark inside the app since 2026-12-12
  (`tests/identity/`), where B's mockup drew it in one colour.
- The columns stand in B's order, with no icons on their headings: Today, Where you left off, SShield, prayer times in
  MENA once on, and Headlines. Where you left off is about two and a half columns wide, as B draws it.
- Text is 13 px, 15 px in Arabic. On white, text is 18.22:1, secondary text 6.85:1 and the focus line 7.18:1; on the
  plain page 15.32:1, 5.76:1 and 6.04:1; in dark 13.29:1, 6.96:1 and 5.55:1. Firefox's shortcuts keep their tint,
  white names at 7.55:1.
- The sheet stays at the page's bottom while it clears the shortcuts, and follows them in the page when it would not.
  Firefox's empty row for its hidden mark goes, so two rows of shortcuts clear the sheet in a 1366 by 768 window.
- The customise panel is a plain surface. The icons the sheet no longer draws (`book-open-text`, `calendar`, `info`,
  `newspaper`, `shield-check`) leave `homepage/lib/icons/`.

### Left for later

- Settings opening on an overview, every section a tile with its state: its own pull request.
- First run as a "Set up Sadim" card beside a working new tab: its own pull request, since it reworks `patches/0024`.
- ~~A glass option (Karim, 2026-12-19)~~: built, as `sadim.appearance.glass` (Settings, Appearance, Glass; off). It is
  depth, not blur: a sheen of the accent behind the frame and panes that keep 78% of their tone over it, because Gecko
  cannot blur the page under the chrome on this base and pays a frame for it where it can
  (`docs/research/2026-12-20-glass.md`).
- The Arabic menu words under Words found on the way: a words pull request.
- Site icons drawn for a light page, such as GitHub's and Nour's, stand dark on the room's islands in light. The page
  picks its icon for its own scheme and Firefox draws a site's SVG icon for the window's, so a fix needs a plate
  behind the icons or a change to Firefox's tab code: a design call of its own.

## Credits

The page in the frame is Wikipedia's article [Nebula](https://en.wikipedia.org/wiki/Nebula) in English and
[«سديم»](https://ar.wikipedia.org/wiki/%D8%B3%D8%AF%D9%8A%D9%85) in Arabic, under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), taken live on 2026-12-19; the articles credit their
own images. The new tab's picture is Wikimedia Commons' picture of the day for 2026-12-19,
[Watercock in Bhigwan August 2025 by Tisha Mukherjee 04](https://commons.wikimedia.org/wiki/File:Watercock_in_Bhigwan_August_2025_by_Tisha_Mukherjee_04.jpg)
by Tisha Mukherjee, under CC BY-SA 4.0. The tab row shows the live titles and icons of the five pages `tools/capture.py`
opens. Today's captures and the full-size renders stay out of git (`.gitignore`); the sheets in `sheets/` are at most
half size.

## Make the sheets again

Today's column needs a built Sadim on Linux, an X display of 1366 by 768 with a window manager, `xdotool`,
ImageMagick's `import` and Pillow (`pip install pillow`), which composes the menus:

```sh
Xvfb :99 -screen 0 1366x768x24 &
DISPLAY=:99 openbox &
python3 docs/design/redesign-2026-12/tools/capture.py --binary <build>/sadim --out <today>
```

The mockups, the sheets and the figures need the network (the live page) and Playwright's Chromium: playwright-core
1.61.1, as `shield/crawler/package.json` locks it, or `PLAYWRIGHT_MODULE` pointing at another Playwright entry file.

```sh
node docs/design/redesign-2026-12/tools/render.mjs --today <today> [--only frame-h,newtab]
```

It writes the renders and the full-size sheets to `scratch/` and the sheets git keeps to `sheets/`, each under
250 KB. One screen on its own: serve the repository root and open
`docs/design/redesign-2026-12/mockups/index.html?dir=b&screen=frame-h&lang=ar&theme=dark` after a render has filled
`scratch/today/` and `scratch/pages/`; the page shows the live article that render took.
