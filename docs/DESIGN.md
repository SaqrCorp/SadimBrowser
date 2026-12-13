# Sadim: interface principles

Sadim follows Wasl's interface rules and writing voice: `docs/UI_PRINCIPLES.md` (twelve checkable rules: targets,
type, Arabic reading, line length, direction, motion, one primary action, streaming, contrast, rails, errors,
reflow) and `docs/VOICE.md` (answer first, plain words, the error pattern, the English and Arabic word list) in
`SaqrCorp/Wasl`. This page adds only what a browser needs. Where this page and those two disagree, those two win
and this page is corrected. The palette and contrast contract are in `SAQR_AGENT_INSTRUCTIONS.md` section 2. Tokens,
type, density, states and every allowed motion are in `docs/design/SYSTEM.md` (2026-12-11), with mockups, a reference
board and before and after pages beside it.

## The feeling

Calm, quiet, out of the way. The page is the content; Sadim is the frame. A user should see the web first, then a
thin, tidy frame, and Wasl only when they ask for it.

## Not allowed ("AI slop")

The owner has rejected these in Wasl (`.agents/memory/calm-chat-ui.md` and `no-glow-dots.md` there). None appears in
Sadim:

- Coloured side stripes on cards, notices or panels.
- Pastel tinted boxes as decoration (a tint is allowed only to mark a state, and then with words).
- An icon on every line or every menu item; icons only where they help find or recognise.
- Any icon that is not Saqr Icons (outline, 24 grid, 1.75 stroke, square caps), and emoji used as icons
  (`tests/identity/test_emoji.py` fails on one). Icons mirror right to left only when they point a direction
  (`docs/ICON-LICENSES.md`).
- Gradients, gradient text, glows, halos, pulsing or glowing dots.
- Status-pill clutter: badges and chips that repeat what the screen already says.
- Uppercase eyebrows, emoji, sparkles as decoration, dashed borders.

## Frame

Sadim's frame is Firefox's browser interface, restyled with Sadim's own tokens through Sadim's theme files, not
rebuilt (direction A "Inset", `docs/design/IDENTITY.md`). Firefox's own pages (settings, `about:addons`, dialogs) keep their layout and take the same tokens
`[CONFIRM]` how far to restyle them: every restyled Firefox file is work on each yearly rebase
(`docs/ARCHITECTURE.md` section 1).

- **One toolbar row** on desktop: the sidebar button, back, forward, reload, the address bar between Firefox's two
  springs, Tab groups (open and saved groups, put there once per profile by `tabs/SadimTabGroups.sys.mjs`),
  downloads (once there is one), extensions, the menu (`browser.uiCustomization.state` in `settings/prefs.js`). Settings opens from the main menu only. Tabs start above the address bar; one switch moves
  them into Firefox's sidebar at the inline start, laid out like Arc, with history, bookmarks and Wasl below them
  (owner, 2026-12-11; `SadimBrowser-internal/docs/research/tab-layouts.md`, #29, which replaces #17's vertical default). Tab groups in the
  sidebar show the folder icon (owner, 2026-12-11). Groups and split view are Firefox's, with Brave's keys and a
  few additions (`docs/research/tab-groups.md`, "What Sadim does"). The sidebar's column has Arc's shapes in Sadim's
  tones (owner, 2026-12-13; `tabs/tabs.css`): 32 px rows 36 px apart, 8 px round; pinned tabs as 40 px tiles on a
  tone; folders set in with no coloured side line; New tab, the close button and the spaces as pills; the address
  field on the deck's tone; no line above the tools. A loading tab shows a still Saqr Icons loader and a tab with
  sound Saqr Icons' speaker; Firefox's moving dots, burst, fox and blue group colour (now steel; purple is violet)
  are gone in both layouts.
- **Surfaces by tone, not lines.** The chrome is one neutral surface a step from the page; the active tab takes the
  page's surface, as in Wasl's sidebar rows.
- **Colours from Sadim's mark, never Saqr Tech's** (owner, 2026-12-11; `.agents/memory/no-saqr-colours.md`): violet
  (`#6c4f98`, `#a795c1` dark) marks the selected Settings section and primary buttons; steel (`#3a5a7a`, `#899caf`
  dark) is the focus line. No gold and no Saqr ink; only the Wasl panel's own interface keeps Wasl's colours. The Wasl mark itself takes Sadim's colours wherever Sadim shows it (owner, 2026-12-13). The selected tab is
  marked by tone and a 1 px line, not a coloured indicator. Values and contrasts: `docs/design/IDENTITY.md` section 6.
- **Focus is a 1 px line** in `--sadim-focus` on the address bar and the new tab's box: no ring, no glow, no shadow,
  at least 3:1 against what is beside it (`docs/design/IDENTITY.md` section 8).
- **Type:** Sora for Latin and IBM Plex Sans Arabic for Arabic on the whole chrome, bundled; one UI size (13 px), one
  small size (12 px), weight 500 for the selected tab and headings; Plex Arabic is enlarged 130% so its letter body
  matches Sora's x-height (`docs/design/IDENTITY.md` section 7).
- **Firefox's shapes and spacing** (owner, 2026-12-11): buttons, toggles, checkboxes, cards, menus, panels and
  address bar rows keep Firefox's radii, padding, row heights, type sizes and shadows, so a Sadim surface beside a
  Firefox one shows no seam. Sadim changes their colours only; the accent tints the focused or selected item. No
  pills, no shadowed cards, one toggle (Firefox's `moz-toggle`) and one checkbox (`moz-checkbox`). The address bar
  and the new tab keep the radii of the owner's concept.
- **Radii:** 4 px small controls, 8 px buttons, fields, rows, tabs and menus, 12 px at most; no pills (owner,
  2026-12-11; `docs/design/SYSTEM.md` section 3).
- **The other surfaces** (notification bars, prompts on the address bar, the find bar, dialogs in their own window,
  Page Info, the Library's lists, picture-in-picture) take Wasl's shapes from `surfaces.css`, and wrapped Arabic text in
  the chrome is never tighter than 1.6 (`docs/design/REDESIGN.md` section 17).
- **Every value is a token** (`tokens.css`), and every layout rule uses logical properties.
- **How it is built (2026-12-10):** `theme/toolkit/themes/shared/sadim/tokens.css` sets Firefox's own design tokens
  (surfaces, text, accent, buttons, fields, tabs, panels, menus) to Sadim's colours in light and dark. Firefox keeps its
  tokens in cascade layers; Sadim's rules are not layered, so they win without `!important`. A user theme and high
  contrast mode keep Firefox's values. `content.css` styles the new tab and Firefox's pages, `browser.css` the few
  frame rules tokens cannot reach (separators, the inset page, the focus line). The faces are Sora and IBM Plex Sans
  Arabic (OFL-1.1), packaged with the theme (`patches/0152`).

## Motion

Owner rule, 2026-12-11: no animation by default. Something moves only when the motion shows where it came from or
went (a panel opening from its button, a tab closing, a menu dropping from its trigger), as Chrome, Safari or macOS
move the same element. Openings and closings are short opacity and position changes (150 to 250 ms, ease-out in,
ease-in out); hover, focus and press change colour only (100 ms or instant); progress is a determinate bar where
there is real progress. No entrance animations, staggered lists, fades on text being read, shimmer, glows, pulses,
bounces, overshooting springs, parallax, gradient motion, animated icons, hover lifts, shadows or scaling, count-ups,
typing effects or confetti. With reduced motion (`prefers-reduced-motion`, `ui.prefersReducedMotion`) every change
is instant. Firefox's own motion stays where it follows this rule. The full table lives in `docs/design/SYSTEM.md`
(design-system work).

What Sadim's own code does now: on hover or focus a new tab shortcut only takes the hover colour, at once; its tile
does not grow, lift or gain a shadow (Firefox's hover shadow and Nova growth are removed), and its menu button
and pin appear at once instead of Firefox's delayed fade. The new tab's customise panel opens with a 150 ms opacity
change and a 4 px move, only when reduced motion is off, and closes at once; the search box's engine menu opens and
closes the same way; nothing else on the new tab moves. The
Wasl panel has no motion (its loading icon is still, beside the words). Firefox's panels and menus open as Firefox opens them.

The website (`site/`) is the one exception (owner, 2026-12-13). Its home page tells each feature as a scroll scene:
a drawing of Sadim's real window, in HTML and CSS, that changes one step at a time as the reader scrolls past the
step's text (the menu opens, the ads go, the tabs move to the side). The rules:

- CSS scroll-driven animations (`animation-timeline: view()`, a named `view-timeline` per step), and where a browser
  lacks them an IntersectionObserver in `site/assets/motion.js` adds the same classes. No library.
- Only `transform` and `opacity` move, so a mid-range phone keeps 60 frames a second.
- With reduced motion, or with no script and no scroll timelines, each scene shows its final state and every step's
  text reads in order. Nothing is hidden without script.
- In Arabic the window is mirrored, as Sadim mirrors it; addresses stay left to right.
- Lighthouse mobile performance and accessibility at least 95 in both languages; a home page transfers at most
  250 KB (brotli), checked by `site/tests/build.test.mjs`.
- The site's controls are pills and its cards take the 24 px radius, as `docs/design/REDESIGN.md` sets for the
  browser; there are no shadows, gradients or glows. Primary buttons (Download, Get Sadim) are steel, `#3a5a7a` with
  white text in light and `#899caf` with ink text in dark (owner, 2026-12-13).
- A version is shown as Sadim's own number, without "esr" (owner, 2026-12-13): `153.9.0.1b1`, not `153.9.0.1b1esr`.

## Address bar

- Shows the host in full ink and the rest of the address muted; the full address on focus.
- Always left to right and isolated, in both interface languages.
- A connection problem is words ("Not secure", «غير آمن») beside an icon, never colour alone.
- Suggestions: Firefox's order and rules (history and bookmarks on the device, then the engine's suggestions after
  the second character). The engine is Nour, so typed text goes to Saqr Tech's search, as it would to any default
  engine. The default engine changes in the address bar itself: the unified search button's menu marks the default
  and ends with "Change default search engine", which turns the menu into the engine list with a check on the
  default (`patches/0164`); Settings, Search has the same switch. No trending searches in an empty address bar.
- The site button is sliders on a secure page and an open lock with "Not secure" on one that is not; never a check
  mark, which reads as a verdict on the site.
- SShield's button sits at the end of the field: SShield's own gold mark, unchanged (on an ink disc in light, where
  the gold alone is under 3:1), and how many requests it stopped on the page, no figures at 0, "99+" above 99, "Off"
  when SShield is off. The count can be hidden from the button's menu. It opens the site panel.
- Rows: the favicon in a 28 px tile, the title first, the host muted after a gap (no dash), a small glyph for where the
  row comes from. Group labels name what is in the group. A past search or a visited page has an "x" at its end that
  removes it from history (`patches/0166`).
- The line under the list says what Enter does with the chosen row, and that ">" or F2 open the actions.
- The field opens in place; no animation grows it. Round 3 in `docs/design/REDESIGN.md`; research in
  `docs/research/urlbar.md`.

## Wasl panel

- Opens in the sidebar, on the sidebar's side: the inline start by default (left in English, right in Arabic), or
  wherever the user moved the sidebar (owner, 2026-12-10). 360 to 480 px wide, resizable; a bottom sheet on a phone.
  It is the built-in Wasl add-on, the one Wasl in Sadim; Firefox's chatbot sidebar is off (redesign round 2,
  `docs/ARCHITECTURE.md` section 5, `docs/design/REDESIGN.md`). Ctrl+Alt+W opens and closes it.
- Follows Wasl's own rules (round 2, 2026-12-12, replacing the flat Firefox look of 2026-12-11): tonal surfaces with
  no dividing lines, pill buttons, radii of 8, 12, 24 and 28 px, Wasl's gold as the one accent (send, the account,
  focus, the browse switch when on), ink primary buttons, no gradient or glow. Answers as plain text, the user's
  message in a tonal bubble, words fading in as they stream (not with reduced motion). Arabic message text 17 px at
  1.8; 44 px touch targets through `::before` on a touch screen; a 2 px gold focus ring. Light and dark follow the
  system.
- **Screens:** signed out is one decision, "Continue with Wasl" (ink pill), with a line saying it opens Wasl's
  website where Google or email works, and one click when already signed in there; the server field is folded under
  "Server". An empty chat shows the Wasl mark, "Hello, <name>" and three pills: Summarise this page, Explain the
  selection, Find on this page. The header has the Wasl mark, New chat and the account (name, Open Wasl, Sign out).
- **Let Wasl browse** is a switch in the composer row with a line under the composer saying what it does; off by
  default, on for one chat.
- **The page chip** is the one new element: the page's title and host, a remove button, and a preview of the exact
  text that will be sent. No chip, no page context.
- **Step cards** follow the playground's `ActionCard`: one sentence that says what will happen with the real
  values ("Wasl wants to open example.com", «يريد وصل فتح example.com»), then Run and Skip («شغّل»، «تخطَّ»). After it
  runs, the card becomes a line that says what happened; a reading step is only that line.
- Work in progress is an icon and words ("Reading the page", «جارٍ قراءة الصفحة»), never a spinner alone.
- **Page actions** sit in the page's context menu under one Wasl submenu: "Summarise this page" «لخّص هذه الصفحة» and
  "Ask about this page" «اسأل عن هذه الصفحة» on a page; "Explain the selection" «اشرح النص المحدد» and "Translate the
  selection" «ترجم النص المحدد» on selected text. Each opens the panel. Summarise, Explain and Translate send at once
  with a short request in the user's language; Ask attaches the page and puts the cursor in the box. The message
  says what went with it: "Page sent" «أُرسلت الصفحة» or "Selection sent" «أُرسل النص المحدد», with the page's
  title. Firefox's "Ask Wasl" chatbot items are hidden, so Wasl appears once in the menu.

What ships now (`extensions/wasl/` 2.0.0, 2026-12-12): Continue with Wasl, the empty chat with its greeting and three
suggestions, the page chip with a Preview of the exact text, "Waiting for Wasl" and "Wasl is writing" as icon and
words, Stop, New chat, the account menu, Let Wasl browse with its step lines and cards, and notices in Wasl's words on
the tonal surface with the info icon, never a danger colour (Wasl's rule 11), with Try again when sending again can
work. A failed question goes back into the box with its page, ready to send again. The panel sits wherever the
sidebar is (inline start by default, so right in Arabic) and keeps its content usable at 320 px; the browser window
cannot be narrower than about 640 px.

## Add-ons catalogue

Sadim's add-ons page lists add-ons from addons.mozilla.org (`docs/ARCHITECTURE.md` section 10).

- Search first, then a short list chosen by Saqr Tech, then categories. No ratings badges, download counters or
  "trending" lists.
- Each listing shows the add-on's name, its own summary (in Arabic only when the developer wrote one; otherwise the
  English text, marked with `lang="en"` and `dir="ltr"`), its permissions in plain words, and its licence.
- The install button says what will happen («أضِف إلى سديم», "Add to Sadim") `[CONFIRM]`; Firefox's own permission
  prompt follows.
- The page says, in both languages, that add-ons come from Mozilla's add-ons site and are signed by Mozilla.

## New tab

By default (owner, 2026-12-11, replacing the plain page): the picture of the day under one dark overlay, the plain
Sadim mark with its wordmark, a greeting («صباح الخير», "Good morning"), one 584 px search box (Nour, or the engine the user chose),
and the clock and the weather as two cards under it. Two quiet text switches under the search box turn on Shortcuts and News.
No default or pinned tiles: the shortcuts, once on, are the sites the user visits most, ranked by Firefox's frecency
(`browser.newtabpage.activity-stream.default.sites` is empty). Privacy and the regional blocks are off; each is one
click in the customise panel (Home page blocks, below). No search shortcut tiles. At most one sponsored shortcut,
after the user's own, labelled «إعلان» / "Sponsored" as plain muted text on its own line under the name (Firefox's
own label, in Saqr slate), never gold and never animated; built and off until the owner publishes a list
(`docs/MONETIZATION.md`, #24). Sites the user visits that Sadim knows get their bundled icon (`newtab/tippytop/`).
The picture's credit sits behind an info button at the bottom inline end.

Flat and typographic, on Firefox's layout and spacing (owner, 2026-12-11). The sponsored shortcuts (PR #24) follow
the same spec:

| Part | Spec |
| --- | --- |
| Mark | On by default (`browser.newtabpage.activity-stream.hideLogo` false, "Sadim mark" in the panel). The gradient mark with no tile or background (`sadim-mark.svg`, and `sadim-mark-dark.svg` in dark mode, on the picture and in private windows; owner, 2026-12-12); 64 px high, centred. The wordmark beside it in the text colour: "Sadim" in Sora SemiBold, «سديم» in IBM Plex Sans Arabic Bold until the owner draws an Arabic wordmark `[CONFIRM]`. The new tab's tab icon is the same mark (`sadim-mark-auto.svg`, `patches/0153`) |
| Greeting | "Good morning", "Good afternoon", "Good evening" by the hour («صباح الخير», «مساء الخير»), Firefox's heading font, white on the picture; hidden in private windows |
| Search box | 584 px wide (`--sadim-search`), 52 px, fully round, page-raised fill, a 1 px line (`#e6e6e2` light, `#2e2f35` dark), no shadow. Focus: the line turns steel (`--sadim-focus`), still 1 px, no ring or glow |
| Search engine button | Inside the search box at its inline start, where Firefox draws the engine's icon: the default engine's icon (20 px) and a 16 px chevron on a 32 px button with an 8 px radius, the hover tint on hover. It opens a menu under it (8 px radius, 1 px line, the page's surface, no shadow) titled "Default search engine": each visible engine with its icon, a check in the accent on the default, then "Search settings". Picking an engine makes it the default everywhere, as Settings, Search does. Arrow keys, Home, End and a first letter move as in a native menu; Escape closes it and returns focus to the button. Hidden in private and Tor windows. Icons reach the page only as `data:` images read by the parent, so the page asks the network for nothing (`homepage/lib/SadimHome.mjs`) |
| Shortcut | 88 px wide. A 48 px circle (owner, 2026-12-11; it was a square at 8 px radius) on a flat tone (`#ebebe8` light, `#222328` dark): a bundled icon sits in it at 32 px, a small favicon at 24 px; a site with no icon shows its first letter as plain text, never a coloured disc. No border, no shadow, no growth on hover (`homepage/lib/home.css`) |
| Label | Sora (IBM Plex Sans Arabic in Arabic), the primary text colour, one line, cut with an ellipsis |
| Hover and focus | The whole shortcut takes a flat tint (`rgb(20 21 27 / 0.05)` light, `rgb(255 255 255 / 0.06)` dark) at 8 px; keyboard focus is a 1 px steel outline (`--sadim-focus`) | The concept's nebula photo is not shipped: its licence is unknown and this document allows no gradients.

### Home page blocks

The new tab is Firefox's page with Sadim's blocks added by `homepage/lib/SadimHome.mjs` (research and decisions:
`SadimBrowser-internal/docs/research/home-page.md`). The default is the picture, the clock, the weather and the search box; everything
else is off until the user turns it on, with one click on the page or in the customise panel:

| Block | Default | What it shows |
| --- | --- | --- |
| Background | Picture of the day | Wikimedia Commons' picture of the day (landscape only), fetched once a day by the parent process; its title, author, licence and source open from the info button at the bottom inline end. No veil covers the picture: a soft shade, `rgb(10 11 14 / 0.62)` at its core, sits behind the mark and the greeting only, and every other text or button on it sits on the card tint `rgb(10 11 14 / 0.7)`; text on the picture is white (5.58:1 or more measured on a white picture; `docs/design/IDENTITY.md`, row I22). Plain is the page colour (`#ffffff`, `#18191c` dark); Sadim is a flat `#191929`, the mark's colours at 30% over black (`wallpaper.svg`). Until the day's picture is saved, and offline, the page shows the Sadim picture. The mark above the search box is white on a picture |
| Greeting | On | Top inline end: good morning, afternoon or evening, with the name typed in Customize (`sadim.home.name`, empty by default, kept on the device) |
| Clock and date | On | Under the greeting: time, the Gregorian date, and the Hijri date when that regional row is on. The only block in a private or Tor window |
| Protection | On (round 3) | Two blocks at the top inline start (`homepage/lib/SadimHomeProtection.mjs`). SShield: its state, level and lists' date, one button when a state needs one (Turn on, Check for updates), Settings, and the sites where it is off with Turn back on. Today on your sites: what SShield stopped today by kind, the three sites with the most, seven days as bars, Firefox's other tracking protection this week, and "Full report" (`about:protections`). Counted on this device in `sadim-home-protection.json`, seven days; never a private or Tor window; no time or data estimate (`docs/research/newtab.md`) |
| Weather | On | In the clock's block: icon, temperature, condition, place, high and low, and a "Change" link to the city picker. One request to Nour's `/api/v1/here`, which reads the city from the connection as any site can; a picked city wins. Only while the new tab is visible, cached 30 minutes, hidden on failure, never in a private or Tor window |
| News | Off | Headlines from Nour (`sadim.home.news.endpoint` `[CONFIRM]`) in the interface language; hidden when empty |
| Prayer times and qibla | Off | Worked out on the device for the chosen city (adhan, `homepage/lib/adhan.mjs`), the qibla as a still needle |
| Ramadan times | Off | Suhoor and iftar under the clock, only in Ramadan |
| Arabic-Indic digits | Off (Western digits) | The new tab's numbers in Arabic-Indic digits |

Regional rows (Hijri, prayer, Ramadan, digits) are off by default in every region, MENA included (owner,
2026-12-11), and use the `sadim.regional.*` prefs shared with the Regional Settings section.

The gear at the bottom inline start (round 3) opens the customise panel, a `<dialog>` above the button with Firefox's own controls
(`moz-radio-group`, `moz-toggle`, `moz-select`, `moz-input-search`): Layout (Focused: search on the plain page;
Inspirational: the same on the picture; Informational: adds news), Background, your name, the blocks,
the regional rows and the city. A layout never changes a regional row. Firefox's own customise button is hidden;
the same rows are in Settings, Home, and its "Choose a wallpaper" link opens this panel (`about:home#sadim-customize`).
No prompt, nag, upsell or assistant appears on the page.

## Settings

Firefox's Settings, with Sadim's sections: the first is General (default browser, import, backup, profiles), not
"Account and sync", because Sadim has no accounts; no Mozilla account card and no Firefox Labs (`patches/0046`).
Each section is Firefox's own config, with Firefox's controls (see "Firefox's controls" above). The default browser
line is plain: "Sadim is not your default browser." «سديم ليس متصفحك المبدئي.» The default browser question appears
at most twice, with "always check" unticked.

Since round 3 (`docs/design/REDESIGN.md`, section 13) Settings has Sadim's own shapes: three tones with no outlines,
the rail in three groups with the chosen section as a solid violet pill, SShield as its own section, and "Built into
Sadim" at the top of General, a tile per Sadim feature with its state and one click to it. about:addons,
about:protections, about:logins, about:downloads, about:sadim-tor and the error pages share those tones
(`theme/toolkit/themes/shared/sadim/pages.css`).

## Words

From Wasl's `docs/VOICE.md`, plus browser terms:

| Concept | English | Arabic | Avoid |
| --- | --- | --- | --- |
| Tab | tab | تبويب (decided 2026-12-10) | علامة تبويب (long), لسان (Firefox's Arabic term, replaced by the overlay) |
| Address bar | address bar | شريط العنوان | URL bar, omnibox (in UI) |
| Bookmark | bookmark | إشارة مرجعية | مفضلة (in UI) `[CONFIRM]` |
| History | history | السجل | التاريخ |
| Private window | private window | نافذة خاصة | Incognito, التصفح المتخفي |
| Download | download | تنزيل | تحميل (ambiguous with loading) |
| Attach this page | Attach this page | أرفق هذه الصفحة | Share page context |
| Run / Dismiss | Run, Dismiss | شغّل، تجاهل | OK, Yes, No |
| Search engine | search engine | محرك البحث | |
| Add-on | add-on | إضافة `[CONFIRM]` | extension (in UI) |
| Sadim, Nour, Wasl | Sadim, Nour, Wasl | سديم، نور، وصل | Latin names inside Arabic text |
| Firefox's features that carried its name (`l10n/*/toolkit/toolkit/branding/brandings.ftl`) | Sadim View, Sadim Home, Sadim Suggest, Sadim Labs, Sadim Screenshots, Sadim Translations | واجهة عرض سديم، شاشة بداية سديم، اقتراحات سديم، مختبرات سديم، لقطات سديم، ترجمات سديم | Firefox View, Firefox Home and the rest |
| The colourful built-in theme | Alpenglow | شفق | Firefox Alpenglow |
| Mozilla's own services (Mozilla account, Sync, Relay, Monitor, VPN, Pocket, Fakespot) | not shown; their names stay Mozilla's where a string still names them | | calling them Sadim's |

## Concepts

`docs/design/home-en.svg` is the owner's concept drawing of the new tab with the Wasl panel (2026-12-10). It is a
design concept, not a specification: its text, pictures and products are placeholders. The summary panel is Wasl's,
with its sources, and an Arabic concept is still to be drawn. The results-page concept belongs to Nour, a separate
project, and lives in `SaqrCorp/NourSearch` (`docs/design/results-en.svg`).

`docs/design/Branding.svg` is the owner's brand board (2026-12-10). Its first row is the Sadim mark, on the indigo
to purple gradient tile and on white; `scripts/make-branding-art.py` exports it to `brand/sadim/` and renders every
icon from it. Rows 2 and 3 are the owner's marks for Zaki and Nour, in the same board: row 2, the gradient rounded
square, is the Zaki assistant's; row 3, the black and white "N", is Nour's, exported in `SaqrCorp/NourSearch`.
Neither goes into Sadim's application branding. `docs/design/Elements.svg` is the owner's concept of the browser
frame with a sidebar, cards, search suggestions and an assistant panel. Its "Zaki Ai" panel label is superseded:
the panel is Wasl, with the Wasl mark from `SaqrCorp/Wasl` (owner, 2026-12-10;
`.agents/memory/assistant-is-wasl.md`), and the Zaki mark is not used in Sadim. It is a concept: the third-party
logos in it are placeholders and never ship.

### Where the product departs from the concepts

| Concept | What ships | Why |
| --- | --- | --- |
| Nebula and road photo behind the new tab | A plain tonal surface; the customize panel offers colours and the user's own picture | The photo's licence is unknown; no gradients (Saqr rule) |
| Nour logo and "Search in Nour or write a question" | Firefox's search box with the default engine's name | Nour is not deployed, and a built-in add-on cannot add an engine (`docs/ARCHITECTURE.md` section 8) |
| A profile picture at the bottom of the tab sidebar | Firefox's sidebar tools (Wasl, history, bookmarks) | Sadim has no accounts or Sync yet |
| Assistant header with a "..." menu and a history icon | One line: who is signed in and "Temporary chat", then New chat and Sign out | Chats are temporary by default; nothing to list |
| "Creative Mode" switch, messenger icons, weather widget | Not shipped | No such Wasl feature; third-party logos never ship; the weather card calls Mozilla's servers |
| Square tiles | 48 px squares at an 8 px radius, flat, no shadow | Flat and typographic on Firefox's layout (owner, 2026-12-11) |

## Checklist for a screen

1. Both languages, light and dark, at 320 px and 1366 px: nothing cut, no sideways scroll.
2. Every control at least 24 px (44 px on touch), with a visible 2 px focus ring.
3. Text contrast 4.5:1, control edges 3:1.
4. Arabic: right to left throughout, imperative buttons, Arabic punctuation, 13 px smallest step, no italics.
5. Motion only from the table in `docs/design/SYSTEM.md` section 5.3; instant with reduced motion.
6. Errors say what happened, what to do, and offer the way out (Wasl `docs/VOICE.md`, "Writing errors").
7. Nothing from the "Not allowed" list.
