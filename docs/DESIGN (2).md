# Sadim: interface principles

The rules every screen Sadim adds or restyles follows. Values live in tokens
(`theme/toolkit/themes/shared/sadim/tokens.css`); `tests/identity/` checks the ones a test can see.

## The feeling

Calm, quiet, out of the way. The page is the content; Sadim is the frame. A user sees the web first, then a thin,
tidy frame, and Wasl only when they ask for it.

## Task first (owner, 2026-12-16)

Karim, the owner, in his words: "users usually don't care about content more than getting their stuff done; they
don't care what you say about your product, they want their stuff done. Add this as an important philosophy; the
same applies to Saqr products."

People open Sadim to get to a page, not to read about Sadim. The main task is the address bar.

- The first screen is a usable new tab with the address bar focused: type an address or a search and go.
- Every change removes steps. No account before a result unless the task needs one: browsing never waits for
  Saqr ID. The first run's screens are steps too; a change that adds one takes another away.
- A limit (a size, a count, a time) is shown before the person starts, never after they reach it.
- After a result, the next action is one click.
- Text inside the browser (the new tab, panels, notices, menus, error pages) is instructions and results, never
  selling Sadim: no tours, no tips about Sadim's features in the way of a page.
- The website keeps Download one click away.
- Judge a change by the steps and seconds from opening Sadim to being on the page. A change that adds a step needs a
  reason that outweighs it, written in its pull request.

## Not allowed

- Coloured side stripes on cards, notices or panels.
- Tinted boxes as decoration (a tint marks a state, and then with words).
- An icon on every line or menu item; icons only where they help find or recognise.
- Any icon that is not Saqr Icons (outline, 24 grid, 1.75 stroke, square caps), and emoji used as icons
  (`tests/identity/test_emoji.py`). Icons mirror right to left only when they point a direction
  (`docs/ICON-LICENSES.md`).
- Gradients (the Sadim mark excepted), gradient text, glows, halos, pulsing or glowing dots, shadows on cards.
- Glass anywhere but the sidebar layout's frame and the new tab, and any shadow under glass (owner, 2026-12-16;
  internal design-system notes section 1.4).
- Badges and chips that repeat what the screen already says.
- Uppercase eyebrows, sparkles as decoration, dashed borders.
- Saqr Tech's colours (gold `#DAA842`, ink `#14171D`) anywhere but the Wasl panel's own interface
  (`tests/identity/test_identity.py`).

## Frame

Sadim's frame is Firefox's interface restyled through Sadim's theme files, not rebuilt.

- **How it is built.** `tokens.css` sets Firefox's own design tokens (surfaces, text, accent, buttons, fields, tabs,
  panels, menus) to Sadim's values in light and dark. Firefox keeps its tokens in cascade layers; Sadim's rules are
  not layered, so they win without `!important`. A user theme, forced colours and high contrast keep Firefox's
  values. `browser.css` holds the few frame rules tokens cannot reach; `content.css`, `pages.css` and `surfaces.css`
  style the new tab, Firefox's pages and the other surfaces.
- **Surfaces by tone, not lines.** The chrome is one neutral surface a step from the page; the selected tab takes
  the page's surface and a 1 px line, never a coloured indicator.
- **Colours come from Sadim's mark.** Violet (`--sadim-accent`) marks the selected item and links; steel
  (`--sadim-primary`) fills primary buttons and is the focus line (`--sadim-focus`). The Wasl mark takes Sadim's
  colours wherever Sadim shows it.
- **Focus is a 2 px line** in `--sadim-focus` (owner, 2026-12-15, as in Saqr Tech's other products), at least 3:1
  against what is beside it: no glow or shadow.
- **Type:** Sora for Latin and IBM Plex Sans Arabic for Arabic, bundled (`patches/0152`); one UI size (13 px), one
  small size (12 px), weight 500 for the selected tab and headings. Plex Arabic is enlarged so its letter body
  matches Sora's x-height. Wrapped Arabic text is never tighter than 1.6.
- **Shapes:** Firefox's, never pills. Buttons, toolbar buttons and fields keep Firefox's radius
  (`--button-border-radius`, 8 px; the address field 10 px; buttons on web pages 4 px), chiclets inside the address
  field Firefox's `--urlbar-inner-border-radius`; tabs and menu rows 8 px; panels, menus and notification bars 12 px
  (the bars as `surfaces.css` draws them); cards 24 px, and what sits inside a card (a row, a button, a field) keeps
  its own 8 px. The new tab follows the same rule: no pills, and its search box and its own controls (`homepage/`)
  take the same small corner radius as every other control.
- **Two tab layouts** ship: tabs above the address bar by default, or an Arc-style sidebar one switch away
  (`tabs/`). Every frame change is checked in both, in English and Arabic. In the sidebar, new tab is one written
  row at the end of the list, "+ New Tab" in the secondary text colour, and the window's only new tab button: the
  toolbar's + is hidden while the sidebar shows. Spaces show at the bottom from the second space on; New space is in
  the menu a right-click below the tabs opens. This is SadimBrowser #128's answer
  (`docs/research/2026-12-18-wasl-panel-sidebar-newtab.md`) to the owner's question of 2026-12-18, "why there is two
  '+' buttons?".
- **Every value is a token**, and every layout rule uses logical properties.
- **Themes are Sadim's own.** Settings, Appearance offers the mode, Sadim's default theme and six more (Dusk, Dune,
  Oasis, Sea, Charcoal, Night), the accent colour, a tinted or neutral frame, density, text size, stronger contrast
  and a space tint for the sidebar layout. Each theme is a set of `--sadim-*` values in light and dark
  (`components/sadimaddons/palettes.json`), applied by `appearance.css` through `-moz-pref()` with no restart; the
  pictures come from `scripts/make-theme-art.mjs`. Every set keeps text 4.5:1 and lines and focus 3:1
  (`tests/appearance/`). Firefox's Light, Dark and Alpenglow are gone.

## Illustrations

Error pages, empty lists, the crashed tab, about:license and the privacy shields show Sadim's own drawings: one real
object in steel outline, the part that carries the meaning in violet, standing on a violet ground line, light and
dark in the same file. A dashed line inside a drawing means "nothing here yet"; it is not a dashed border. The
system, the list of every picture and the rules a test checks are in `docs/design/ILLUSTRATIONS.md`.
The website draws its own in the same line, each at the scale of its section (owner, 2026-12-17): windows and the
Sadim mark behind the stage's window, trackers stopped beside the tilted site panel with its count, the versions for
See what changed, the download box, the empty update log and the missing page (`docs/design/ILLUSTRATIONS.md`
section 10). The home page's three features are explainer scenes in flat fills instead (Karim, 2026-12-19;
`docs/design/MOTION-GRAPHICS.md`, `site/scenes/`): a shield on the page's edge stops an ad and two trackers, then
SShield's button takes its check; the tabs fly from the strip into the sidebar, then a second space's tabs take their
place; a request passes through three relays, each peeling a layer, to a site that sees only the last relay.

## Motion

No animation by default. Something moves only to show where it came from or went (a panel opening from its button,
a tab closing, a menu dropping from its trigger): short opacity and position changes, 150 to 250 ms, ease-out in and
ease-in out. Hover, focus and press change colour only (100 ms or instant). Progress is a determinate bar where
there is real progress. With reduced motion (`prefers-reduced-motion`, `ui.prefersReducedMotion`) every change is
instant.

In the browser, never: entrance animations, staggered lists, fades on text being read, shimmer, pulses, bounces,
overshooting springs, parallax, animated icons, hover lifts or scaling, count-ups, typing effects. Horizontal tabs
keep Firefox's 100 ms open and close.

Focus mode (`tabs/SadimFocus.sys.mjs`, `tabs/tabs.css`, `FOCUS_MOTION` in `tabs/SadimTabsModel.sys.mjs`;
`docs/research/2026-12-18-focus-mode-motion.md`) moves the most and keeps the same rules. The full line and the tab
strip come in over 200 ms and the floating sidebar over 250 ms, for its longer way, with CSS's ease-out,
`cubic-bezier(0, 0, 0.58, 1)`, which starts at 1.7 times its average speed. The curve it replaced,
`cubic-bezier(0, 0, 0, 1)`, starts infinitely fast and covered about 40% of a 200 ms move in its first frame, which
reads as a jump. They go in 150 ms with `cubic-bezier(0.3, 0, 1, 1)`, which starts from rest. Turning focus mode on or
off moves the page, the line and the sidebar from where they were drawn to their new places in 250 ms (flip), by
`transform` only: a page that gets smaller keeps its old size past its far edge until the move ends, so no gap opens
behind it, and takes its new size out of sight. Buttons leaving the line fade out where they stand before they go,
and buttons coming back fade in where they stand, so nothing on the line pops. The floating sidebar lies on the page
card's own edges, so their corners meet. In the sidebar layout it draws its own copy of the glass picture over an
opaque fill, because Gecko 153 does not blur a page drawn by a content process under `backdrop-filter` (Mozilla bug
1799334). No springs and no overshoot; with reduced motion all of it is instant.

The website (`site/`) has one motion system of three kinds (owner, 2026-12-17, replacing the scroll moment of the
same day), taken from the recorded reference sites in SaqrCorp/saqrcorp.github.io's motion references note
(https://github.com/SaqrCorp/saqrcorp.github.io/blob/main/docs/research/2026-12-17-motion-references.md), with the same tokens (`--ease-out`
`cubic-bezier(0.215, 0.61, 0.355, 1)`, `--ease-standard`, `--dur-fast` 150 ms, `--dur-slow` 500 ms, `--stagger`
80 ms, `--rise` 1rem):

- Arrive. A part marked `data-reveal` fades in and rises 1rem over 500 ms on the ease-out curve, its siblings 80 ms
  apart, once, when it comes into view; the first screen arrives on load, and a part that holds the keyboard's focus
  shows at once. It is hidden first only under the `.js` class, which `site/assets/prefs.js` sets only where
  IntersectionObserver exists, so without script every part is simply there. Nothing is tied to the scroll position.
  The headings of the home page, the features page, the download page and the update log arrive; so do the home
  page's feature rows (the words, then the scene), each row of the features page (the words, then the picture) and
  the download page's systems after its heading (owner, 2026-12-18). The headings of the privacy policy, the
  waitlist, a release's page and the missing page are simply there.
- Show the product working. A drawing, row or scene marked `data-story` plays once 60% of it shows, or 60% of the
  screen's height where it is taller than that (a scene on a phone held sideways), rests on its last frame, and is
  done within 5 s; it plays again only after leaving the screen and coming back. A drawing or row plays its beats
  (`data-act` rise or fly, in `data-step` order, and the counts as `data-beat`). Each of the home page's three
  features is an explainer scene (Karim, 2026-12-19; `docs/design/MOTION-GRAPHICS.md`): inline SVG whose markup is
  its last frame, played from its timeline in `site/scenes/` by `site/assets/motion.js`, the one script that
  animates. Its parts travel, meet and change on the scene curves (ease out, standard, ease in, and settle, which
  lands 2.5% past its mark and comes back); without script, with reduced motion or in a hidden tab it shows its last
  frame. No loops, floats, breathing, backdrop motion or hover tilts, and no pause control is needed because nothing
  runs for more than 5 s (the scenes end at 3.8, 3.92 and 4.49 s).
- Respond. Menus open from their button in 150 ms on the standard curve and close at once, and a download's next
  step comes out from under the link that started it the same way; hover, focus and press change colour only.

All of it changes opacity and transform only (a scene also draws a line or moves a part along a path), sits under
`prefers-reduced-motion: no-preference`, mirrors in Arabic (a beat that flies in along its line comes from the inline
end; a scene's world mirrors and its check and pointer keep their side) and needs no inline style
(`site/assets/site.css`, `site/assets/motion.js`, `site/tests/build.test.mjs`).

## Address bar

- The host in full ink, the rest of the address muted; the full address on focus. Always left to right and
  isolated, in both interface languages.
- A connection problem is words ("Not secure", «غير آمن») beside an icon, never colour alone. The site button is
  sliders on a secure page, never a check mark.
- Suggestions keep Firefox's order and rules. The default engine (Nour) changes from the unified search button's
  menu (`patches/0164`) or Settings, Search. No trending searches in an empty address bar.
- SShield's button sits at the end of the field: its mark and the number of requests stopped on the page (none at
  0, "99+" above 99, "Off" when SShield is off). It opens the site panel.
- A past search or visited page row has an "x" that removes it from history (`patches/0166`).

## Wasl panel

- The built-in Wasl add-on (`extensions/wasl/`) in the sidebar, on the sidebar's side; Ctrl+Alt+W opens and closes
  it. It followed Wasl's look, with tonal surfaces, pill buttons and gold as its one accent, until the owner found it
  messy on 2026-12-18 ("wasl needs some ui improvements its messy the side panel has broken layout"). SadimBrowser
  #128 draws it as the sidebar's own pages are (`docs/research/2026-12-18-wasl-panel-sidebar-newtab.md`). The page is
  the sidebar's tone, so Firefox's panel header and the page read as one surface. Firefox's header names the panel,
  so the page adds no title row: only new chat and the account, once signed in. Everything starts at the top under
  the header, 16 px from each edge, never centred in the height. Its shapes are the Shapes rule's, and none is a pill:
  the signed-out view, the page chip and a proposed action are cards (24 px); the account menu is a menu and a notice
  a notification bar (12 px); buttons, the composer and the server field are controls and fields (Firefox's 8 px),
  inside a card too; the user's message is a row (8 px), because 24 px would make a one-line message a pill. Steel
  fills the one primary button and draws focus. Wasl's gold marks only what is Wasl's own: the mark, send, the
  account and the browse switch when on.
- An empty chat is the greeting, one line on what Wasl sees, then three suggestions as rows from the inline start.
- Firefox's other sidebar pages (History, Bookmarks, Tabs from other devices, Customize sidebar) and the frame round
  an add-on's panel share that look (`theme/browser/themes/shared/sadim/sidebar.css`, `patches/0178`). The page shows
  the sidebar's tone; cards and fields sit one step lighter with no outline, cards at 24 px with their rows at 8 px.
  The only lines are hairlines between the rows of one list. Rows take the tab strip's hover tint and the selected
  tab's violet tint. Headings use Sadim's faces at weight 500. A theme with its own sidebar colours, and high
  contrast, keep Firefox's. The owner found these pages did not match the browser (2026-12-18: "the other side panels
  are not looking that satisfying or their UIs are not matching the browser ui"); this look is SadimBrowser #128's
  answer.
- The page chip is the only way a page reaches Wasl: the page's title and host, a remove button, and a preview of
  the exact text that will be sent. No chip, no page context.
- An action Wasl proposes is a card with one sentence naming the real values, then Run and Skip; it runs only after
  the user presses Run.
- Work in progress is an icon and words ("Reading the page", «جارٍ قراءة الصفحة»), never a spinner alone.
- Signed out, the panel shows one card at the top: the Wasl mark, a heading, one line, then the shared Saqr ID button
  (SaqrCorp/Wasl `docs/SAQR_ID.md`): Saqr Icons `circle-user-round` at the inline start, then "Sign in with Saqr ID"
  («الدخول باستخدام Saqr ID»), 8 px apart, 40 px high, on the panel's primary button. The panel and the assistant
  stay Wasl; only the account is Saqr ID. Its sign-in is the browser's, the same one Settings, General shows and the
  first run offers.

## New tab

Sadim's own (owner, 2026-12-17; the internal new-tab-hero decision): the picture of the day, and in the middle only
the plain mark and the search box (Nour, or the engine the user chose). Everything else is one row of cards at the
bottom of the window: Today (the time, the date and the weather, in MENA with the Hijri date and Ramadan's times when those
switches are on), SShield (what it blocked this week, or in total when the user picks All time, counted on the device and cleared
with history, shown once it has blocked something, never a zero), Where you left off (the newest three Read later pages and closed tabs,
then the week's visited pages no tab has open, so it has three lines; read on the device, shown once there is one), and Headlines from Nour. Headlines is off: its card offers one
switch, says "Today's news in your language.", and has a button that hides the card (`sadim.home.news.offer`). On the picture the
cards are soft fills with no line and no shadow, light in light and a mid grey in dark, and the search box is
neutral, white in light and a dark grey in dark, over the picture greyed (internal design-system notes section 1.4).
The one control on first sight is the customise button at the top inline end; the mark, Shortcuts and News are
switches in its panel. Ideas are taken from other browsers, never copied, and improved (internal identity notes
row I31). No default or pinned tiles: the shortcuts, once on, are the sites the user visits most, ranked by Firefox's frecency
(`browser.newtabpage.activity-stream.default.sites` is empty). The regional blocks show only in MENA; each is one
click in the customise panel (Home page blocks, below). No search shortcut tiles. At most one sponsored shortcut,
after the user's own, labelled «إعلان» / "Sponsored" as plain muted text on its own line under the name (Firefox's
own label, in Saqr slate), never gold and never animated; built and off until the owner publishes a list
(internal monetization notes, #24). Sites the user visits that Sadim knows get their bundled icon (`newtab/tippytop/`).
The picture's credit sits behind an info button at the bottom inline end. When the row of cards reaches that corner,
the button sits above the row. While the row follows the page, the credit takes its own line after the row.

Flat and typographic, on Firefox's layout and spacing (owner, 2026-12-11). The sponsored shortcuts (PR #24) follow
the same spec:

| Part | Spec |
| --- | --- |
| Mark | On by default (`browser.newtabpage.activity-stream.hideLogo` false, "Sadim mark" in the panel), above the panel. The plain one-colour mark (a mask of `sadim-mark-white.svg` painted in `--newtab-wordmark-color`): black on light, white on dark and on the picture; no tile, gradient or background; 64 px high, centred. The wordmark beside it in the same colour: "Sadim" in Sora SemiBold, «سديم» in IBM Plex Sans Arabic Bold until the owner draws an Arabic wordmark `[CONFIRM]`. The new tab's tab icon is the same plain mark (`patches/0153`) |
| Cards | 272 px wide (Headlines 248 px), radius 8, every card in the row as high as the tallest one's content, so the row has one top edge and one bottom edge and no fixed height leaves a card half empty, with a card's last line (a link, the Headlines switch) on its bottom edge (review of 8826661); a secondary line that wraps is balanced (`text-wrap: balance`), never one word alone; Where you left off one line per page, its title cut with an ellipsis and its time or "Read later" at the end; a 16 px Saqr Icons icon and a title at 16/24 (17 in Arabic), weight 600; lines at 14/20 (15/24 in Arabic); hierarchy by size and weight, not by fading. Light: `rgb(250 250 252 / 0.78)`, text `#1c1e24`, secondary `#3d424b`. Dark: `rgb(106 108 116 / 0.85)` over the picture halved, text white, secondary `#f6f7fa`. Fixed at the window's bottom when the window is 720 by 640 px or larger and the row clears the middle (the mark, the search box and the shortcuts, whichever show) by 24 px. Otherwise the middle first moves up, never closer than 48 px to the top; if that is not enough, the row follows the shortcuts in the page's flow and the page scrolls, so a card never covers a shortcut (SadimBrowser #128's answer to the owner's "the shortcuts are being overlapped with the cards", 2026-12-18). No card fades in on load |
| Search box | 52 px, Firefox's 6 px radius, no pill, no line at rest (owner, 2026-12-16). On the plain page: a soft fill one step off the page (`#f1f1f5` / `#2a2b30`), no shadow. On the picture (owner, 2026-12-17): white at 92% in light, `rgb(34 35 41 / 0.86)` in dark, over the picture blurred and greyed (`SEARCH`). Only while focused a 1 px steel line (`--sadim-focus`); no ring or glow |
| Shortcut | 88 px wide. A 48 px circle (owner, 2026-12-11; it was a square at 8 px radius) on a flat tone (`#ebebe8` light, `#222328` dark): a bundled icon sits in it at 32 px, a small favicon at 24 px; a site with no icon shows its first letter as plain text, never a coloured disc. No border, no shadow, no growth on hover (`homepage/lib/home.css`) |
| Label | Sora (IBM Plex Sans Arabic in Arabic), the primary text colour, one line, cut with an ellipsis. On the picture the names are white and the row sits on the card tint, as wide as the row and centred |
| Hover and focus | The whole shortcut takes a flat tint (`rgb(20 21 27 / 0.05)` light, `rgb(255 255 255 / 0.06)` dark) at 8 px; keyboard focus is a 1 px steel outline (`--sadim-focus`) | The concept's nebula photo is not shipped: its licence is unknown and this document allows no gradients.

### Home page blocks

The new tab is Firefox's page with Sadim's blocks added by `homepage/lib/SadimHome.mjs` (research and decisions:
internal home-page notes). The default is the picture, the clock, the weather and the search box; everything
else is off until the user turns it on, with one click on the page or in the customise panel:

| Block | Default | What it shows |
| --- | --- | --- |
| Background | Picture of the day | Wikimedia Commons' picture of the day (landscape only), fetched once a day by the parent process; its title, author, licence and source open from the info button at the bottom inline end. No veil covers the picture: every text or button on it sits on glass, the card tint `rgb(10 11 14 / 0.7)` over the blurred picture; text on the picture is white (7.5:1 or more on a white picture; internal identity notes, row I22). In the sidebar layout the same picture, blurred, is the frame's glass. Plain is the page colour (`#ffffff`, `#18191c` dark); Sadim is a flat `#191929`, the mark's colours at 30% over black (`wallpaper.svg`). Until the day's picture is saved, and offline, the page shows the Sadim picture. The mark above the search box is white on a picture |
| Greeting, date and clock | On | On the panel's head: "Good morning" («صباح الخير») by the hour and the Gregorian date (and the Hijri date when that regional row is on) at the inline start, the time at the inline end. A private or Tor window shows the clock and date only |
| Privacy | Off | Trackers Sadim blocked this week, counted on this device, and no time figure; opens `about:protections` |
| Weather | On | One line before the time on the panel's head: icon, temperature, condition and place; the city is picked in the customise panel. One request to Nour's `/api/v1/here`, which reads the city from the connection as any site can; a picked city wins. Only while the new tab is visible, cached 30 minutes, hidden on failure, never in a private or Tor window |
| News | Off | Headlines from Nour (`sadim.home.news.endpoint` `[CONFIRM]`) in the interface language; hidden when empty |
| Prayer times and qibla | Off, in MENA only | Worked out on the device for the chosen city (adhan, `homepage/lib/adhan.mjs`), the qibla as a still needle |
| Ramadan times | Off, in MENA only | Suhoor and iftar under the clock, only in Ramadan |
| Arabic-Indic digits | On in an Arabic interface, off in others; the switch in MENA only | The new tab's numbers in Arabic-Indic digits |

Regional rows (Hijri, prayer, Ramadan, digits) show only in MENA (owner, 2026-12-18; `features/SadimRegion.sys.mjs`),
where the Hijri date, prayer and Ramadan times all start off (owner, 2026-12-19: the Gregorian date is the default and
the Hijri one is a switch, in the new tab and in Settings, Regional). Elsewhere the page draws no Hijri date, prayer
times or Ramadan times and no switch names them; the digits keep their setting, Arabic-Indic by default in an Arabic
interface. They use the `sadim.regional.*` prefs shared with Settings, Languages.

The gear at the top inline end opens the customise panel, a `<dialog>` under the button with Firefox's own controls
(`moz-radio-group`, `moz-toggle`, `moz-select`, `moz-input-search`): Layout ("Search only": search on the plain page;
"Picture", the default: the picture, search, the clock and the weather; "More": adds privacy and news), Background, the blocks,
the regional rows (in MENA) and the city. A layout never changes a regional row. Firefox's own customise button is hidden;
the same rows are in Settings, Home, and its "Choose a wallpaper" link opens this panel (`about:home#sadim-customize`).
No prompt, nag, upsell or assistant appears on the page.

## Settings

Firefox's Settings with Sadim's sections and Firefox's own controls (`moz-toggle`, `moz-checkbox`, `moz-radio-group`).
The first section is General; Mozilla accounts are off, so its first group is Saqr ID, the browser's one account: the
name and email it is signed in as, "Sign in with Saqr ID" (off, with the reason, in a private window) and "Sign out of
Saqr ID", then an offer to sign out on the Saqr ID site too. SShield has its own section. The default browser
question appears at most twice, with "always check" unticked.

The look (`theme/browser/themes/shared/sadim/settings.css`; owner, 2026-12-12; the choices marked SadimBrowser #127
are that pull request's, `docs/research/2026-12-18-settings-look.md`, accepted by merging it):

- **Three tones, no outlines.** The canvas (the rail and the space round the cards), the cards a step lighter, and
  the rows inside a card a half step off the card. The only lines are the hairlines between the rows of one list.
- **Shapes.** A card is 24 px with 16 px inside it, and everything in a card (rows, notices, pictured choices) is
  8 px, so the corners nest (SadimBrowser #127). Cards are 16 px apart. Fields and buttons keep Firefox's radius.
- **The column** is at most 720 px and sits beside the rail, as in Firefox; it never centres in a wide window
  (SadimBrowser #127, in place of an older rule to centre it that never took effect).
- **Nothing scrolls sideways** (owner, 2026-12-18), at any window width or zoom, in English and Arabic, in either tab
  layout. The column is never wider than the space beside the rail, and the rail's separators fit inside the rail.
- **The rail.** Each section is a row with its Saqr Icons icon; the chosen one is the page's one solid violet shape.
  Under 950 px the rail folds to its icons, as Firefox's does.
- **Search** is a 40 px soft field on the card tone with no line at rest. Settings opens with the caret in it but no
  focus line (`patches/0188`, SadimBrowser #127); the 2 px focus line shows once the reader clicks or tabs into it.
  This narrows the focus rule in Frame above (owner, 2026-12-15) for this one field, on open only.
- **Headings, one step each, all weight 500.** The section's name is the page's one large line, a card's name is
  Firefox's medium heading, and a heading inside a card ("Opening", "Closing") is the body size.
- **Built into Sadim**, first under Saqr ID: one tile per feature Sadim adds (SShield, VPN, the Private window with
  Tor, Wasl, the search engine, the tab layout, the memory and energy savers, quick actions), two to a row and one in a
  narrow window. A tile is its icon, its name and its state now in a few words ("On, standard", "Off", "Nour"); it
  opens the feature's section, or the feature itself. A tile's words never name keys (SadimBrowser #127): the keys
  show at the end of its state's line, in the muted tone, while the pointer is on it or the keyboard has focused it,
  and screen readers hear them as the tile's shortcut and description. They are read from the window's own shortcut,
  so they stay right when the keys change. Regional options have no tile (owner, 2026-12-18): they are not a main
  feature, and stay in Settings, Languages, Regional.
- **Card icons are Saqr Icons.** The ones Firefox still draws are listed in
  `docs/research/2026-12-18-settings-look.md`.

## Words

| Concept | English | Arabic | Avoid |
| --- | --- | --- | --- |
| Tab | tab | تبويب | علامة تبويب, لسان (Firefox's Arabic term, replaced by the overlay) |
| Address bar | address bar | شريط العنوان | URL bar, omnibox |
| Bookmark | bookmark | إشارة مرجعية | مفضلة |
| History | history | السجل | التاريخ |
| Private window | private window | نافذة خاصة | Incognito, التصفح المتخفي |
| Download | download | تنزيل | تحميل (ambiguous with loading) |
| Attach this page | Attach this page | أرفق هذه الصفحة | Share page context |
| Run / Dismiss | Run, Dismiss | شغّل، تجاهل | OK, Yes, No |
| Search engine | search engine | محرك البحث | |
| Trackers (owner, 2026-12-15) | trackers | المتتبعات (one: متتبع) | أدوات التتبع, المتعقّبات |
| Block (owner, 2026-12-15) | block, blocked | يحظر، حظر، محظور | يحجب، محجوب |

Mozilla's own Arabic strings take the same two words at build time: `scripts/apply-l10n.py` (`arabic_glossary`) turns
«المتعقّبات» and «أدوات التتبع» into «المتتبعات», and the root of «يحجب» into «يحظر», in every Arabic file, as it
turns «لسان» into «تبويب».
| Add-on | add-on | إضافة | extension |
| Sadim, Nour, Wasl | Sadim, Nour, Wasl | سديم، نور، وصل | Latin names inside Arabic text |
| Saqr ID, the one account for Saqr Tech's products, which Sadim signs in to once for the browser and the Wasl panel uses (owner, 2026-12-14; SaqrCorp/Wasl `docs/SAQR_ID.md`) | Saqr ID, your Saqr ID | Saqr ID in Latin letters, حساب Saqr ID | هوية صقر, Wasl account, حساب وصل |
| The sign-in button | Sign in with Saqr ID | الدخول باستخدام Saqr ID | Continue with Wasl, تابع عبر وصل |
| The sign-out button | Sign out of Saqr ID | تسجيل الخروج من Saqr ID | Log out, Sign out of Wasl |
| Firefox's features that carried its name | Sadim View, Sadim Home, Sadim Suggest, Sadim Screenshots, Sadim Translations | واجهة عرض سديم، شاشة بداية سديم، اقتراحات سديم، لقطات سديم، ترجمات سديم | Firefox View, Firefox Home |
| Mozilla's own services (Mozilla account, Sync, Relay, Monitor, VPN) | not shown; where a string still names one, it stays Mozilla's | | calling them Sadim's |

## Digits

Owner, 2026-12-15: Arabic pages and Arabic interface text use Arabic-Indic digits (١٢٣), English ones Western digits
(123). Western digits stay in code, addresses, version numbers, phone numbers, and wherever a test or a standard
needs them. In the browser an Arabic interface starts with Arabic-Indic digits in dates and numbers
(`sadim.regional.arabicIndicDigits`, `features/SadimDates.sys.mjs`, `patches/0132`), and the switch in Settings,
Languages, Region lets the person choose. It shows in MENA and in an Arabic interface anywhere, and the region never
sets the digits (owner, 2026-12-18). Web pages keep their own digits unless the user turns that switch on.

## Website words

The website (`site/`, words in `site/lib/copy.mjs`) lets Sadim speak for itself (owner, 2026-12-14):

- One fixed headline (owner, 2026-12-16): the home page's H1 is one outcome for the person, "The web without ads or
  trackers." («الويب دون إعلانات ولا متتبعات.»), with the one word "without" («دون») in the accent colour, on a deep
  violet band, Sadim's own colour (owner, 2026-12-17: each product feels like itself). It never lists Saqr Tech's
  products and never rotates or changes between visits. Under it, one line on what Sadim does ("Sadim stops them
  before a page loads, on Windows and Linux."; "Sadim is a..." only in the meta description), the page's one download
  button, then Sadim's own window on the new tab in the first screen with its site panel floating beside it, cut to
  the new tab's cards on a phone. A phone gets no download button: it says Sadim runs on Windows and
  Linux computers and offers to send or copy the link.
- Each product stands alone (owner, 2026-12-16): the home page's body names and links no other Saqr Tech product;
  Wasl, Nour, SShield and Saqr Icons are in the footer only. The blocker is shown at work in the browser (the site
  panel's screenshot), not sold as a second brand.
- Headings are what the reader does or gets ("See what each site tried to load", "Choose where your tabs sit"), never
  feature labels or values ("Your data stays yours", "Calm, not scary"). A claim is backed by a screenshot of the
  browser doing it, never by a self-description. No zero counts on display.
- No small label above a heading (owner, 2026-12-16): no eyebrow, kicker or overline, no coloured line with a small
  word over an H1 or a section heading, in either language. The heading opens its block; a tag, date or notice that
  belongs to it goes under it (the update log's channel and date). `site/tests/build.test.mjs` checks every page.
- No spec sheet on the home page (owner, 2026-12-16 and 2026-12-17): versions, dates, checksums, supported system
  versions and limits sit on the download page, beside the file they describe. The download button names the system
  only.
- A download says what comes next where it started (2026-12-18, `docs/research/2026-12-18-browser-sites.md`
  section 10): the page stays, and under the pressed link a status region shows the one next step, never a dialog. A
  Windows file is checked first: the step says to run its command in PowerShell and to open the installer, or extract
  the zip and open `sadim.exe`, only if it prints True, then what to choose if Windows stops it. On the download page
  the command and its copy button come out under the step, outside the status region so no checksum is read aloud; the
  hero links to the command, because the home page shows no checksum. On Linux the step is to open a terminal and run
  the install commands, which check the package first. A file with no published checksum says so first, and the zip's
  step then leaves out how to get past Windows' warning. On the download page the step names the file; the hero names
  only the kind of file, because the home page shows no version. Every command has a copy button, shown where the
  browser has `navigator.clipboard.writeText`, that says Copied until another is pressed, or how to copy by hand if
  the browser refuses the write. Each file is checked by its own command, which names it and prints OK or True, so no
  checksum is compared by eye; a file with no published checksum says it cannot be checked. The Linux commands ask for
  the package the page names, check it first and stop at the first that fails, so nothing is linked or put in the menu
  unless the package extracted. The features page opens with a link to every feature's row.
- Products are shown in Sadim's own look (owner, 2026-12-16: take the idea, never the look): on the home page three
  rows that alternate sides (SadimBrowser #125, from `docs/research/2026-12-18-browser-sites.md`), each its heading
  and words beside a scene of the browser doing the task, drawn in the page on Sadim's violet tint (Karim,
  2026-12-19; `docs/design/MOTION-GRAPHICS.md`); on the features page one row per feature, the words beside the
  screenshot on Sadim's violet tint. Each screenshot is cut to the one thing its words describe, so its words stay
  readable on a phone (owner, 2026-12-17). Under 960 px a home row is its words, then its scene, at most 40rem wide;
  a scene has no words to keep readable, so it shows whole at every width. Then what changed, as a row of the update
  log's index, and the page closes on "Download Sadim" with one large row per system leading to its files. Research
  decides what to say and in what order and informs the pictures and the motion (owner, 2026-12-18) and the layout
  (SadimBrowser #125, from `docs/research/2026-12-18-browser-sites.md`), as ideas only: the colours, type, drawings
  and illustration style stay Sadim's own, and a screen that could pass for another browser's with the name swapped
  is redone. The home page is under five phone screens (3,745 px at 390 by 844 px in English, 3,751 in Arabic); the
  three scenes are 921 px of it, 307 px each.
- No filled panels, no hairlines (SadimBrowser #125, from `docs/research/2026-12-18-browser-sites.md`, replacing the
  soft cards of 2026-12-17): parts are set apart by space, never by a grey panel or a 1 px line. The only fills are
  the home page's stage, Sadim's violet tint behind a screenshot or a home scene or under a notice (an unreleased
  version's page), controls, menus, code, and the reader's own system on the download page; a field keeps its line,
  which a control needs.
- Controls are filled, never outlined (owner, 2026-12-16): the header's tools, quiet buttons and the download page's
  chosen card use a fill; the focus ring shows for keyboards only (`:focus-visible`).
- Written like Karim (owner, 2026-12-18, `SAQR_AGENT_INSTRUCTIONS.md` section 1.5): direct, plain and short, the
  point first, from the reader's side, in the imperative. No hedging ("may", "can help", "it looks like"): when
  something is true only sometimes, say when ("If Windows stops the installer, choose More info, then Run anyway.").
  Facts carry a line, never adjectives. In Arabic an active verb stands in for «تم» or «يتم» with a verbal noun
  («نُسخ» for «تم النسخ»). The words and shapes that read as written by an AI are under "Phrases we never write".
- Regional (owner, 2026-12-18): English never names Arabic, an Arabic-only feature or a regional one (the Hijri date,
  prayer and Ramadan times, regional shortcuts and news, Franco-Arabic), and never sells Sadim as regional, "right to
  left" included; Arabic may. English keeps the language menu's «العربية», `lang` and `hreflang`, and licence and font
  names. So the English download page offers the English installer and the zip, never the Arabic installer (both
  installers put the same browser on the computer, `docs/INSTALL.md`), and the English words for reader view leave
  its Hijri date out. The English reader screenshots (`site/assets/shots/reader-en-*`) still show a Hijri date until
  they are retaken from a build. `site/tests/build.test.mjs` checks every English page.
- No line that sells languages ("Arabic and English throughout", "bilingual"); the pages simply exist in both, and
  every string is still written natively in each.
- No line that sells Sadim by its languages or by being free (owner, 2026-12-16): no "both languages", "free", "no
  cost", «بلغتين», «مجاني» or «دون مقابل» in titles, descriptions, share cards, JSON-LD (no Offer priced 0) or the
  manifest; the language switch stays. The full list is in the header of `site/lib/copy.mjs`.
- No line about how Saqr Tech works, learns or decides, and no values as slogans.
- No internal facts as copy: no budget or free-tier talk, no "no domain yet", no planning status or planned systems,
  no internal build labels, no hosting or tooling a visitor does not need, no repository or process notes. The privacy
  page still names who serves the site, because a policy must.
- Calm and settled, as an established product page: no self-explanation. Learn from large product sites; never copy
  their words or pictures (`docs/WEBSITE-RESEARCH.md`).
- The line under the name says what Sadim is ("A web browser that blocks ads and trackers."), so a first-time reader
  knows at a glance. No wordplay in its place.
- Saqr Tech appears as a software and research company with a family of products, never as local, regional or a
  services business. Its name is in the copyright line and the footer's Company column, never in the page's words. The footer is short
  (owner, 2026-12-16: under 0.6 of a phone screen): Sadim's name; three short columns (Sadim, Help, and Company with About and the other products); one line with the copyright,
  Saqr Tech's privacy policy and terms, the licence and the language menu; then the notice Mozilla's trademark policy
  asks for. The operator's name comes from `launch/hosts.json` and the company's pages from `COMPANY` in
  `site/lib/pages.mjs`, so neither is written twice.
- The language menu (owner, 2026-12-16) is a globe and the page's language by its own name ("English", «العربية»),
  at the header's end and in the footer, opening a small menu of both languages; no "文A" button or "Languages" text.
  It is a `<details>`, so it works without script. Under 960 px the header is the name, Download and a menu button
  (owner, 2026-12-17); the links, the other language and the theme are in the menu.
- No waitlist panel, bar or banner on any page (owner, 2026-12-16): the paid features' waitlist is a plain link in the
  footer. The site makes no request to another origin (no `connect-src` in `site/build.mjs`).

## Phrases we never write (owner, 14 December 2026)

Generic, machine-sounding copy is out. Every line says one thing only this product does, or a fact a reader can
check. Short sentences, plain words, written the way a person would say it. If a line could sit on any other
product's page, cut it or replace it with a fact.

Never write these, in any form:

- "seamless", "seamlessly"
- "empower", "unlock", "elevate"
- "designed to", "built for", "crafted for"
- "whether you're ... or ..."
- "at its core"
- "not just X, but Y", "more than just X"
- three adjectives in a row ("fast, simple and secure")
- rhetorical questions ("Tired of slow search?")
- "your X, your way"
- vague benefit claims: "save time", "work smarter", "boost productivity", "peace of mind", "effortless",
  "everything you need", "all in one place", "like never before"
- filler intros: "Meet X", "Introducing X", "Welcome to X", "In today's world"
- colon-led taglines ("Wasl: your AI companion")
- the usual tells: "powerful", "cutting-edge", "robust", "intuitive", "supercharge", "harness", "leverage",
  "streamline", "transform", "journey", "dive in", "next level", "game-changing"

Arabic, the same spirit, written natively, never translated from the English: no «بسلاسة», «يمكّنك», «أطلق العنان»,
«ارتقِ بـ», «مصمَّم لـ» or «صُمِّم خصيصًا», «سواء كنت ... أو ...», «في جوهره», «ليس مجرد ... بل», «بطريقتك»,
«تجربة فريدة», «بكل سهولة», «كل ما تحتاجه», «عالم من», «اكتشف», «قوي» as praise, rhetorical questions or three
adjectives in a row.

The AI-writing patterns (owner, 18 December 2026, `SAQR_AGENT_INSTRUCTIONS.md` section 1.5): a line with any of
these is rewritten, in either language and in any form.

- Words: delve, tapestry, testament, effortless, game-changer, revolutionize, revolutionary, next-generation,
  state-of-the-art, world-class, innovative, solution(s), one-stop, pivotal, crucial, vibrant, meticulous, intricate,
  interplay, boasts, bolstered, garner, enduring, fostering, showcasing, underscore, highlighting, emphasizing, align
  with, enhance, valuable, groundbreaking, renowned, nestled, diverse array, "landscape" for anything but land, "rich"
  and "key" as praise, and "Additionally" to open a sentence.
- Phrases: "in today's fast-paced world", "say goodbye to", "stands as", "serves as", "a testament to", "plays a
  pivotal role", "evolving landscape", "indelible mark", "deeply rooted", "setting the stage for", "in the heart of",
  "commitment to", "we are proud to", "we are pleased to", "trusted partner", "experts say", "industry reports show",
  "despite these challenges", "in summary", "in conclusion", "overall", "I hope this helps", "Certainly!", "Great
  question", "let me know", "feel free to".
- Hedging and adjectives: "may", "might", "aims to", "strives to", "helps you", "can help", "a bit", "it looks
  like"; "smart", "simple", "safe" or "powerful" doing a fact's work.
- Shapes: "not only X but also Y"; "it's not X, it's Y"; "no X, no Y, just Z"; three phrases where the third is
  there for the rhythm; a closing line that repeats the point; a tail such as ", ensuring ..." or ", highlighting
  ..."; a claim put in the mouth of unnamed experts; a heading every few lines; bold on every other phrase; Title
  Case Headings; a new synonym for the same thing in each sentence.
- Arabic: «تجربة سلسة»، «ثورة» and «ثوري»، «لا مثيل له»، «الجيل القادم»، «حلول متكاملة»، «رائد»، «الأفضل»، «الأول من
  نوعه»، «نفخر»، «يسعدنا»، «شريككم الموثوق»، «نقلة نوعية»، «بخطى ثابتة»، «الذكي» as praise, «يبدو أن» and «قد» before
  a verb as hedges. The calques of English marketing: «لا تتردد في التواصل» (write «راسلنا على ...»)، «في عالم اليوم
  سريع الخطى» and «لنغص في التفاصيل» (cut them)، «يلعب دورًا محوريًا» (say what it does)، «شهادة على» (cut it)، «نسيج
  من» (name the things)، «رحلتك» (say what the person does)، «في نهاية المطاف» (cut it)، «هل سئمت من...؟»، «قم بـ» with
  a verbal noun (the verb), and «تم» or «يتم» with a verbal noun (an active verb).

| Instead of | Write |
| --- | --- |
| "It looks like you use Windows." | "You use Windows." |
| "Windows may stop the installer." | "If Windows stops the installer, choose More info, then Run anyway." |
| «تم نسخ الرابط» | «نُسخ الرابط» |
| "Pages load. Ads don't." | "A web browser that blocks ads and trackers." |
| "Every feature in one place." | "Settings, General starts with a tile for each feature." |
| "Seamless browsing with built-in AI." | "Press Ctrl+Alt+W and Wasl opens beside the page." |
| "Fast, private and secure." | "SShield downloads signed lists every 6 hours and urgent rules every 30 minutes." |
| "Browse without a trace." | "Alt+Shift+N opens a window that reaches every site through Tor." |
| "Whether you're a student or a professional..." | "Wasl reads a page only after you attach it." |

`site/tests/build.test.mjs` ("no banned phrase in the site's words") checks every string in `site/lib/copy.mjs` and
the release notes in `site/releases/` against this list, except the shapes a pattern cannot see and the words that
need a reader's judgement ("key", "rich", "safe", «قوي», «رائد»).

## Checklist for a screen

1. Both languages, light and dark, at 320 px and 1366 px: nothing cut, no sideways scroll.
2. Every control at least 24 px (44 px on touch), with a visible focus line.
3. Text contrast 4.5:1, control edges and focus lines 3:1.
4. Arabic: right to left throughout, imperative buttons, Arabic punctuation, 13 px smallest step, no italics.
5. Motion only as "Motion" allows; instant with reduced motion.
6. Errors say what happened, what to do, and offer the way out.
7. Nothing from "Not allowed".
8. Task first: count the steps and seconds from opening Sadim to done, before and after; no step added without a
   reason.
