# Redesign round, December 2026

Karim asked for real changes, not small ones (2026-12-18). This round draws two directions for six screens as HTML
mockups and puts each beside a capture of today's build (16e5252) at the same size. Nothing here is built into Sadim.
Pick a direction, or parts of both; the build pull request follows the pick and reruns `tools/capture.py` on its build
for the after column.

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
| The new tab's picture behind the frame | The frame draws its own copy (`#sadim-frame-picture`, `tabs/SadimTabs.sys.mjs:76`), because Gecko 153 does not blur a content-process page under `backdrop-filter` (Mozilla bug 1799334); B extends it to tabs above | No |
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
  and «إضافة» (lines 307 and 320). The mockups keep today's words so that only the design differs; the build pull
  request fixes the words.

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
