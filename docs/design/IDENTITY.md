# Sadim's identity: direction A "Inset"

The owner's brief (2026-12-11): give Sadim's chrome its own identity, compared element by element with the major
browsers, on measured values. Every chrome change has one row in section 4 with the problem it fixes, the browser or
guideline it follows and a before and after capture; a change with no row does not ship. Changes go through theming
hooks only: chrome CSS (`theme/browser/themes/shared/sadim/browser.css`), tokens, or one documented patch.

Banned by the brief: gradients, glow, glass blur (one owner-approved exception, section 5), sparkle or AI icons, pills
and badges, decorative animation, oversized radii, decorative colour, copying one browser wholesale. Motion: open and
close 150 to 250 ms, colour 100 ms, instant under reduced motion.

## 1. Method

- Every browser at 1x, 1440 by 900, under Xvfb with no window manager or compositor, English light, English dark and
  Arabic dark; horizontal and vertical tabs where the browser has both. Chrome 159, Edge 159, Brave 1.101 (Chromium
  159), Vivaldi, Opera, Firefox 162 and Firefox ESR 153 (Linux builds), Zen 1.26b (Gecko 162). Arc runs only on macOS
  and Windows: its column is the vendor's own published images (start.arc.net video frames and Help Center images,
  fetched 2026-12-11), not measured.
- Measured with Pillow on the PNGs: colour runs along rows and columns, radii from the corner inset fitted to a
  circle (plus or minus 1 px), WCAG 2.2 contrast. Popups have no radius under Xvfb (no compositor), so popup radii
  are read from the CSS, not the pixels.
- Sadim "after" is the working tree packed into the 25fb9e2 Linux build (the CI build plus the changed theme files,
  strings and new tab); CI builds the real thing. Rows I9 to I16 were checked the same way on the 5149801 build, and
  their final captures are the CI build of the commit that adds them, beside Brave and Chrome at the same size, in
  pull request #31's description.

What users praise and complain about in other browsers' chrome, with links, and how each row below stands against it:
`SadimBrowser-internal/docs/research/browser-ux-feedback.md` ("IDENTITY rows against this feedback" and
"Changes implied").

## 2. Element by element (measured)

| Element | Sadim before | Sadim A (this pass) | Chrome | Edge | Brave | Zen | Firefox 162 | Arc (vendor image) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Frame | `#ececea`, page flush to the frame | `#ececea` light, `#0b0c0e` dark, page inset | tinted frame | tinted frame | tinted frame | tinted, page inset | GTK grey | tinted, page inset |
| Tab height, radius | 36 px, 10 | 32 px, 6 | 34 px, 12 | 36 px, 9 | 32 px, 8 | sidebar, 12 | 32 px, 16 | sidebar |
| Selected tab | white fill, shadow; dark fill 1.11:1 on the frame | raised fill and a 1 px outline: dark fill 1.25:1, outline 2.55:1; light fill 1.18:1, outline 1.63:1 | fill only | fill and shadow | fill only | fill | fill and shadow | fill |
| Address bar | 32 px, radius 10, grey fill 1.21:1 on the toolbar | 32 px, radius 6, raised fill, 1 px line; host text 17.95:1 light, 13.29:1 dark | 34 px, 17 | 32 px, 16, outlined | 32 px, 8 | 34 px, 12 | 32 px, 16 | rounded pill in the sidebar |
| Page | flush, square | inset 6 px, radius 8, 1 px line | flush | inset 3 px | flush | inset | flush | inset |
| Main menu | 302 px, 19 items at 32 px, no icons | 324 px, 19 items, Saqr Icons | 391 px, 30 px rows, icons | 416 px, 32 px rows, icons | 377 px, icons | 335 px, 34 px rows, icons | no icons | text menu |
| RTL reload, menu button | mirrored | not mirrored (Saqr Icons rule: only icons that point mirror) | not mirrored | not mirrored | not mirrored | mirrored | mirrored | no Arabic UI |

Raw numbers: `measure.json` beside each capture set (kept with the captures, not committed).

## 3. Directions

Three directions were drawn on the same build and sent to the owner on 2026-12-11.

- **A Inset (chosen).** A tinted frame with the page as an inset panel, outlined tabs and address bar, menu icons.
  It reads as Sadim's own at a glance (Zen and Arc inset the page; Edge by 3 px) without copying either: Sadim keeps
  horizontal tabs by default, square-cornered 6 px controls and the colours of its own mark (section 6).
- **B Ledger (rejected by the owner).** The chosen tab joined to a page-tone toolbar with an outlined address bar:
  too close to stock Firefox to be told apart.
- **C Space (kept for later).** The frame tinted by the space's colour, as Arc's spaces: needs spaces first.

## 4. Chrome changes, one row each

Boards (before, after, and Sadim beside the others):

- Sadim A beside Chrome, Edge, Brave, Zen and Arc: [English light](https://backend.blacksmith.sh/api/attachments/01a264d0-1559-7160-a2bc-17d085939745.83dddf2731f0aabe), [English dark](https://backend.blacksmith.sh/api/attachments/01a264d0-1b4c-70bb-aea1-b1c5638c037a.a264d07e31f89ef6), [Arabic dark](https://backend.blacksmith.sh/api/attachments/01a264d0-208b-717e-a469-574c76a60f97.cbb88d8c1e6ce251)
- Main menu beside Chrome, Edge, Brave and Zen: [board](https://backend.blacksmith.sh/api/attachments/01a264d0-3f30-708d-a99c-4734b75de16b.c39e7efc3f2ad6c2)

| Row | Change | Problem it fixes | Follows | Before and after |
| --- | --- | --- | --- | --- |
| I1 | Frame tone: the toolbar takes the frame colour (`--sadim-frame`) | The toolbar and the page were one surface, so nothing said "browser chrome" apart from stock Firefox | Chrome, Edge, Brave, Zen: a tinted frame around a white page | [English light](https://backend.blacksmith.sh/api/attachments/01a264d0-24fc-7008-9a6f-7368d02fdf93.54b0a66727485be8), [Arabic light](https://backend.blacksmith.sh/api/attachments/01a264d0-294f-704c-a933-997a696f6971.c97f11fbb4517b25) |
| I2 | Page inset 6 px with an 8 px radius and a 1 px line (`#tabbrowser-tabbox`), also under vertical tabs with the address bar in the sidebar | The page ran into the window edge; nothing framed it | Zen and Arc inset the page; Edge by 3 px | [vertical tabs, English light](https://backend.blacksmith.sh/api/attachments/01a264d0-4ec4-7211-adbf-a171cc4d4c8b.3f621ad8f0d54d46), [Arabic dark](https://backend.blacksmith.sh/api/attachments/01a264d0-536d-70ae-b556-9e69e709f988.f1dca9670cc1ed10) |
| I3 | Selected tab: raised fill and a 1 px outline (`--sadim-control-line`), no shadow | In dark mode the selected tab was 1.11:1 against the frame, hard to find | WCAG 2.2 1.4.11 asks 3:1 for a control's boundary; Brave and Chrome use fill alone, Sadim adds the line | [English dark](https://backend.blacksmith.sh/api/attachments/01a264d0-2d92-7003-9f96-3c9fcf6e57ca.4d04edf0c8b7785f), [Arabic dark](https://backend.blacksmith.sh/api/attachments/01a264d0-31ba-73c0-942a-7c3a912728de.49e2be98078fc926) |
| I4 | Radii: tabs and toolbar buttons 6 px, panels 8 px | Firefox's 10 to 16 px radii read soft and generic | Vivaldi 6, Brave 8; the brief bans oversized radii | in the frame boards above |
| I5 | Tab height 32 px with a 4 px block margin (normal density only) | 36 px tabs wasted height | Brave 32, Firefox 162 32 | in the frame boards above |
| I6 | Address bar: a 1 px line, 6 px radius, raised fill | The grey fill was 1.21:1 on the toolbar and the field's edge was unclear | Edge's outlined address bar; WCAG 2.2 1.4.11 | [dropdown](https://backend.blacksmith.sh/api/attachments/01a264d0-583b-726c-aa12-316b22048508.32a0329bff310eff) |
| I7 | Main menu: Saqr Icons on every item, 324 px wide | A text-only menu was slower to scan than every Chromium menu | Chrome, Edge, Brave and Zen menus all carry icons | [English light](https://backend.blacksmith.sh/api/attachments/01a264d0-3607-7355-a57c-bc9ae48e70f3.af6bbd88565e4b7a), [Arabic dark](https://backend.blacksmith.sh/api/attachments/01a264d0-3a9f-73ff-98ee-784c3f44f4af.9b0291bb08249074) |
| I8 | Right to left: reload and the menu button are not mirrored | Firefox flipped icons that do not point a direction, against Saqr Icons' rule | `.agents/memory/saqr-icons.md`; Chromium does not mirror them | [reload](https://backend.blacksmith.sh/api/attachments/01a264d0-4377-7223-80ed-e8518c3b9a09.5788bf6581ea83fe), [menu button](https://backend.blacksmith.sh/api/attachments/01a264d0-4a5d-7051-bafb-dafef5c230f7.16f20214ab3b9d56) |
| I9 | Type: Sora for Latin and IBM Plex Sans Arabic for Arabic on the whole chrome (tabs, address bar, menus, panels, tooltips, sidebar, Firefox's own pages, the new tab), bundled and loaded from `chrome://` (`patches/0152`, `patches/0154`); one UI size, 13 px (`--sadim-text-ui`), one small size, 12 px (`--sadim-text-small`); weight 500 for the selected tab's title and for headings | The chrome took the system's message-box face and size (15 px on GNOME, 12 px on Windows), so Sadim looked like whichever desktop it ran on, and Arabic fell back to a system face with a short letter body | Every browser captured draws its strip, address bar and menus in one face at one size; Zen and Arc set their own. Arabic legibility: section 7 | final boards in PR #31 |
| I10 | Focus: a 1 px line in `--sadim-focus` on the address bar and on the new tab's box; no ring, no glow, no shadow | Firefox drew a 2 px accent ring with an outer glow, the brief bans glow, and the owner asked for a quiet line | Chrome and Brave draw a 2 px ring with no dropdown and none with it open (section 8); WCAG 2.2 1.4.11 asks 3:1, Sadim's line is 4.73:1 or more against everything beside it | final boards in PR #31 |
| I11 | Menus and panels: Sadim's raised surface, text and line in place of the system's Menu, MenuText and ThreeDShadow; 12 px radius; rows inset 4 px with an 8 px radius and a neutral hover (`--sadim-hover`), pressed `--sadim-active` (row I30); on Windows 11 Sadim draws them, not the mica backdrop (`widget.windows.mica.popups` 0). macOS keeps its native menus | The context menu and other popups were GTK's or Windows' own, unlike the frame and the main menu | Chrome, Edge and Arc draw their own menus with inset rows; macOS browsers keep native menus | final boards in PR #31 |
| I12 | Compact toolbar: the extensions button shows only when an extension needs it (`extensions.unifiedExtensions.button.always_visible` false); Extensions and themes stays in the main menu | A puzzle piece with nothing behind it took a toolbar slot on every window | Chrome and Brave show the puzzle piece; Arc and Zen keep it out of the bar; Firefox's own pref, the one "Remove from toolbar" sets | final boards in PR #31 |
| I13 | Icons: Saqr Icons on every toolbar, main menu, sidebar and address bar icon Firefox draws (134 icons over 170 files, `scripts/sync-icons.mjs`), the Extensions item included | Most menu, sidebar and identity icons were still Mozilla's, two families on one screen | `.agents/memory/saqr-icons.md`; every Chromium browser uses one icon family | final boards in PR #31 |
| I14 | The new tab's mark: the plain one-colour mark (`sadim-mark-plain.svg`, `context-fill`), black on light, white on dark and on the photo, no tile, gradient or background; the wordmark "Sadim" / «سديم» set the same way; the new tab's tab icon is the same plain mark | The new tab showed the gradient tile, and its tab icon the tile too | the owner, 2026-12-11; Chrome, Edge and Brave show a one-colour logo on their new tab | final boards in PR #31 |
| I15 | Settings: the page takes Sadim's tokens (accent on the selected section, the primary button in steel, raised cards with the 1 px line, the faces of I9); no rule of its own | Settings took Saqr gold as its accent and the system's face | Chrome and Edge settings: one accent, flat cards | final boards in PR #31 |
| I16 | Colours from Sadim's mark, no Saqr Tech colour (section 6) | The accent, focus, private tile and new tab card were Saqr gold and ink, the company's colours, not the product's | the owner, 2026-12-11 (`.agents/memory/no-saqr-colours.md`) | final boards in PR #31 |
| I17 | (Round 2: the chatbot entry is off and its icon removed; only the Wasl panel's 20 px mark remains.) Sidebar: the chatbot entry (Wasl's web app, `viewGenaiChatSidebar`) gets the Saqr Icons chat icon `message-square-text` (`patches/0003`); the Wasl panel add-on keeps the Wasl mark, drawn at 20 px instead of 16 (`patches/0155`) | Both entries showed the same 16 px Wasl mark, which is 90 by 52 and so 9 px high: two identical smudges side by side | Chrome and Edge give each side panel its own icon; the Wasl mark is never redrawn (`.agents/memory/assistant-is-wasl.md`) | boards in PR #31 |
| I18 | Address list rows: 4 px in from the list's edge, 4 px radius, the icons moved 3 px in to stay under the field's icon | Rows sat 7 px in at a 6 px radius, looser than the menus' 4 px rows (I11) | I11; Chrome and Edge inset their address list rows | boards in PR #31 |
| I19 | Arabic "press Tab" hint: «اضغط على مفتاح Tab لتحديد:» (`l10n/ar/browser/browser/browser.ftl`) `[CONFIRM]` native review | Mozilla's Arabic said «اضغط على tab لتحديد:», the key's name in lower case, which reads as a stray English word | the key as printed on a keyboard | boards in PR #31 |
| I20 | The plain mark everywhere Sadim draws itself: about: pages and their tab icons, Settings, dialogs, the address bar's identity, the default browser card, the About dialog, the installer's pages and the document icons; black on light, white on dark (`brand/sadim/sadim-mark-auto.svg`, `prefers-color-scheme` inside the SVG, checked in the built browser in both schemes). The gradient tile stays only where the operating system shows the app: its icons, the taskbar, the Start menu tiles, the installer's shortcut (`scripts/plain-mark.py`, `scripts/make-branding-art.py`) | The tile with its gradient and shadow showed inside the app in about 40 places, next to the plain mark of I14 | the owner, 2026-12-11; Chrome and Edge draw a one-colour logo inside the app | boards in PR #31 |
| I21 | Settings and the add-ons manager: the chosen section is the selection fill (`--sadim-selected`) inside a 1 px line in `--sadim-line-strong`, like the chosen tab (I3), no bar at its edge (`patches/0156`); the button keeps `role="tab"` and `aria-selected` | Firefox drew a 4 px accent bar beside the fill, a second mark for one state; the fill alone, tried first, was 1.19:1 light and 1.37:1 dark against the page, under 3:1. The line measures 4.58:1 on the light page and 4.62:1 on the dark one, in English and Arabic (built browser) | WCAG 2.2 1.4.11; Chrome and Edge settings mark the section by a fill | boards in PR #31 |
| I22 | New tab picture: no veil over the whole picture; a soft shade (`rgb(10 11 14 / 0.62)` at its core) behind the mark and the greeting only; every other text and button on the picture sits on the card tint, darker at `rgb(10 11 14 / 0.7)`; the search box gets a `#7d848e` edge on a picture (section 5) | The picture was under a 62% veil, so the photo looked grey and dim | the owner, 2026-12-11; Chrome and Edge show the photo as it is and put text on its own surface | boards in PR #31 |
| I23 | Settings: no "AI controls" section (`browser.preferences.aiControls` false). "VPN" stays: it is Sadim's own pane (`paneSadimVpn`, #20), not Mozilla's VPN, whose promo is already off (`browser.vpn_promo.enabled`) | The AI controls pane showed Mozilla's fox and offered Claude, ChatGPT, Copilot, Gemini and Le Chat, none of which Sadim lists; Wasl is the only chatbot (`browser.ml.chat.providers`) | the owner's critique, 2026-12-11; the pref only hides the pane, the chatbot entry keeps working | boards in PR #31 |
| I24 | Selected tab's line: `--sadim-control-line` at 90% of `--sadim-line-strong` over the raised tone: `#7d848e` light, `#747986` dark (measured in the built browser: `#7d848f` and `#747986`) | At 50% the line was `#b7bbc1`, 1.58:1 on the light frame, and `#50535c`, 2.44:1 on the dark one, under WCAG's 3:1 | WCAG 2.2 1.4.11 | boards in PR #31 |
| I25 | Address field: the same line as I24, also round the open list (Firefox used the panel border, `#e2e2e8`, 1.2:1); the placeholder in `--sadim-text-muted` at full opacity | The line was 1.58:1 on the light frame; the placeholder, Firefox's text at 69%, measured `#a7a8aa` on white (2.4:1) and `#6e6e72` on `#222328` (3.09:1) | WCAG 2.2 1.4.11 and 1.4.3 | boards in PR #31 |
| I26 | New tab search box: its resting line is the control line of I24, `#7d848e` light and `#747986` dark, on the plain page and on a picture; the page's other lines stay `--sadim-line` `#e2e2e8` / `#2e2f35` | The `#e6e6e2` / `#2e2f35` line was about 1.24:1 on white and 1.3:1 on the dark page, so the box's edge failed 3:1; now 3.77:1 on white, 3.52:1 on `#f7f7f5`, 4.04:1 on `#18191c`, 3.60:1 on the box's raised `#222328` | WCAG 2.2 1.4.11; `SadimBrowser-internal/docs/research/browser-ux-feedback.md` (faint edges) | `homepage/tests/repo.test.mjs` computes it; boards in PR #31 |
| I27 | A tab that is not loaded (unloaded by Sadim, by the user or not yet restored) shows a grey icon at half opacity; its title keeps full contrast (`browser.tabs.fadeOutUnloadedTabs`, Firefox's own rule in `tabs.css`) | Firefox fades only tabs the user unloaded by hand, so a restored or low-memory-unloaded tab looked loaded | `SadimBrowser-internal/docs/research/browser-ux-feedback.md` A4 (Zen users: loaded and unloaded tabs look the same) | `tests/defaults/test_defaults.py`; capture in PR #31 |
| I28 | Compact density listed in Customize's Density menu (`browser.compactmode.show`); normal stays the default | Firefox hides compact density since Proton | `SadimBrowser-internal/docs/research/browser-ux-feedback.md` B1 (Bugzilla 1698171, Hacker News) | `tests/defaults/test_defaults.py`; capture in PR #31 |
| I30 | Context menus (page, link, image, text field, selection, tab in both layouts, toolbar): rows 4 px from every edge, 8 px rows in a 12 px surface, 6 px 12 px padding (4 px 12 px and a 28 px line box right to left: 1.66 of Plex Arabic's drawn 16.9 px, 36 px rows); hover `--sadim-hover`, pressed `--sadim-active`; the keyboard's row a 1 px `--sadim-focus` line; separators `--sadim-line` inset 8 px; disabled rows muted text 70% toward the surface; checks and radio dots in Saqr Icons and the accent; submenu chevron mirrored right to left; a Saqr Icons outline icon at 16 px in the muted colour on the common items, in one column that every row keeps; only undo, redo and the sidebar icon mirror; no access key underline on Arabic labels in any menu (the label draws `attr(value)`, right to left only; keys still work); the "New" badge accent on `--sadim-muted`; the navigation row as 32 px round buttons; Wasl's submenu in the one-colour mark; container and tab group icons from Saqr Icons. Firefox's item order kept | Plain Firefox menus: GTK checkboxes, Firefox's green badge, no icons, the Wasl mark in colour, underlined access keys cutting Arabic letters, Arabic rows at a 17 px line box | Chrome and Edge draw their own menus with inset rows; Edge marks its menus with icons; Windows and Chrome hide access key underlines until asked; owner rules A to C (2026-12-13) | `menu-*` grids in PR #42 |
| I31 | Error pages (about:neterror, about:certerror, the VPN kill-switch page): one card, 24 px radius, at most 640 px, on the canvas; the plain Sadim mark at its top in place of Firefox's illustrations (also off by `browser.netError.illustration.enabled`); primary button in steel (7.18:1 / 6.45:1; owner, 2026-12-13), secondary muted with the 1 px control line (4.58:1 / 4.33:1 on the card), focus a 1 px steel line; "Advanced" is "Details"; Arabic card text at line height 2.1 (1.62 of the drawn letter) and 42.6 px pills; Latin words in the Arabic strings between U+2068 and U+2069. The rules sit in `content.css`, which the card's shadow root also loads through `aboutNetError.css` | Firefox's fox illustrations, an ink pill, Firefox's wording, an Arabic button cut on the kill-switch page | PR #41's pages; owner rules A to C (2026-12-13) | `errpage-*` grids in PR #42 |
| I32 | Notification bars, permission panels and prompts: raised surface, 1 px `--sadim-line`, 12 px radius where floating, pill buttons 32 px at 0 16px with the primary in steel, round close, 1 px focus line, Arabic line height 1.8, no access key underline in Arabic; the private badge is Saqr Icons' venetian-mask in the text colour. The request for English pages in the Tor window opens in its tab (`patches/0063`) | Firefox's blue icon and gradient strip, grey GTK buttons, a parentless prompt window over the Tor window's card, the purple mask badge | owner rules A to C (2026-12-13) | `notif-*` and `private-indicator` grids in PR #42 |
| I33 | About window: the gradient mark beside the wordmark as live text (Sora 600, Plex Arabic 700 right to left); one column of edition, version, update status, links and credits; a bottom strip on `--sadim-deck` with the licence and privacy links and the trademark line; accent links and update pill, `--sadim-success` check, 1 px focus line; "Extended Support Release" localised (`patches/0172`); channel in words; Arabic line height 2.2 (1.7 of the drawn letter), Latin runs isolated, no access key underline; the status icon a still Saqr Icon | Firefox's layout with the wordmark as an image, "Extended Support Release" in English in Arabic, Mozilla and Firefox runs breaking the Arabic line order, Firefox's spinner | owner rules A to C (2026-12-13) | `about` grids in PR #42 |

Every rule sits under `@media not ((forced-colors) or (prefers-contrast))` and `:root:not([lwtheme])`, so high
contrast and user themes keep Firefox's own look.

Round 2 (owner, 2026-12-12; `docs/design/REDESIGN.md`) replaces four rows. I1: the toolbar is one tone lighter
than the tab strip (the deck, `--sadim-deck`), not the frame. I3 and I24: the chosen tab has no outline; it takes the
deck's tone and joins the toolbar, so the two read as one shape. I6: the address field is a pill in the frame's tone
with no line at rest, rising to the page's tone with the steel line when focused. The line of I24 remains only round
the open address list (I25), where it sits on the deck and the raised list.

Round 3 (owner, 2026-12-12; `docs/design/REDESIGN.md`, section 13) replaces I21 in Settings and about:addons: the
chosen section is a solid violet pill (`--sadim-accent`) with its words in `--sadim-on-accent`, not the selection fill
inside a 1 px line. The pill stands 3:1 or more against the canvas and its words 4.5:1 or more on it, in both schemes
(`tests/identity`, `SettingsPages`). Other pages that use `moz-page-nav` keep I21's line from `content.css`.

## 5. New tab

Owner decisions of 2026-12-11. The new tab and Nour's home (SaqrCorp/NourSearch #49 at f594907) read as one family.

### The top blocks

Round 3 (2026-12-12, `docs/design/REDESIGN.md` section 12): four cards at the top in two columns of two, each column
400 px (`--sadim-column`). The greeting over the day (time, date, weather) at the inline end; SShield over "Today on
your sites" at the inline start. Grid columns follow the writing direction, so Arabic mirrors. They replace the clock
and weather cards that sat under the search box. Type sizes are still Nour's home card (`.hw`, `worker/public/home.css`
at f594907); the surface is Wasl's, a tone with no line and no blur:

| Property | Nour f594907 | Sadim |
| --- | --- | --- |
| Tint on a picture | `--hw-tint: rgb(10 11 14 / 0.62)` | `--sadim-card-tint: rgb(10 11 14 / 0.7)`, darker, since no veil covers the picture (row I22) |
| Blur | `blur(14px) saturate(1.3)` | none since round 3: Wasl has no glass |
| Border | 1 px `rgb(255 255 255 / 0.22)` | none since round 3; a 1 px CanvasText line in forced colours only |
| Radius | `--radius-lg` 16 px | `--sadim-radius-card` 24 px, Wasl's card |
| Padding | 12 px by 16 px (8 by 12 px on a phone) | 16 by 24 px (12 by 16 px below 736 px wide) |
| Gap between cards | 12 px (8 px on a phone) | 12 px between rows, 24 px between columns |
| Gap between lines | 0.125rem, 2 px | `--sadim-card-gap` 2 px |
| Time, temperature | 1.75rem (28 px), weight 600, line height 1.15, tabular figures | `--sadim-card-big` 28 px, the same |
| Day period, sky | `--text-md` 16 px, weight 500 | `--sadim-card-words` 16 px |
| Icon | 1.5rem, 24 px | `--sadim-card-icon` 24 px |
| Other lines | `--text-sm` 14 px, white at 0.86, one line with an ellipsis | `--sadim-card-sub` 14 px, `rgb(255 255 255 / 0.86)` |
| Line height | 1.6, Arabic 1.8 | `--sadim-card-leading` 1.6, Arabic 1.8 |
| Plain page | `--surface` `#f7f7f5` / `#111214`, `--border` `#e6e6e2` / `#2e2f35` | `#f7f7f5` / `#111214`; lines `--sadim-line` `#e2e2e8` / `#2e2f35`, the frame's panel line |

Contrast on the picture (WCAG 2.2), with no veil over it (row I22): computed in `homepage/tests/rules.test.mjs`, and
measured in the built browser (63866be with this pass packed in, 1440 by 900, English and Arabic, light) on a pure
white picture and on the day's photo, a snowy train with white, grey and magenta areas behind the text. Each figure is
the worst and the median over the pixels behind the glyphs: the page was captured with the text shown and hidden, and
the pixels that differ are the glyphs (`measure.py` in the PR's capture notes).

| Text | Computed, white picture | Measured, white picture | Measured, the photo (worst / median) |
| --- | --- | --- | --- |
| Mark and wordmark, in the shade | 5.6:1 | 5.58:1 | 5.63:1 / 9.29:1 to 11.9:1 (English), 6.01:1 / 8.52:1 to 9.12:1 (Arabic) |
| Greeting, in the shade (round 2; on the card tint since round 3, as card text) | 5.6:1 | 5.58:1 | 5.60:1 / 14.8:1 (English), 6.21:1 / 12.7:1 (Arabic) |
| Card text, white | 7.5:1 | 7.58:1 | 9.69:1 / 10.3:1 (English), 10.2:1 / 16.0:1 (Arabic) |
| Card secondary text, 0.86 white | 6.1:1 | 6.13:1 | 7.60:1 / 8.04:1 (English), 8.04:1 / 9.38:1 (Arabic) |
| Shortcuts and News switches, the gear | 7.5:1 | 7.58:1 | 8.59:1 / 8.62:1 or more |
| Search box edge `#7d848e` on white | 3.77:1 | | |

Before this pass a 0.62 veil covered the whole picture: 13.5:1 on the cards, 5.6:1 for the rest, and a grey photo.

**The blur exception.** The brief bans glass blur. The owner approved it for these two cards only (2026-12-11), to
match Nour's home. A test (`homepage/tests/repo.test.mjs`) allows exactly one `backdrop-filter` with a blur on the
page; forced colours turn it off.

Rules kept: the time, the dates, the temperatures and the place are each isolated (`<bdi>`, `unicode-bidi: isolate`),
so «3:32 ص» and «22°C» keep their order in Arabic; the figures are set left to right and the day period follows them
smaller, as on Nour. The weather card is hidden on a failed call or a null reading, in private and Tor windows and
with the Weather switch off; the clock card then stays centred, one card wide, at the pair's three-line height.
Nothing animates on load.

Captures, English and Arabic, light and dark:
[close-up of the cards](https://backend.blacksmith.sh/api/attachments/01a264cf-fbd5-709a-993d-0bfd03ffaafb.6ff8a00a737df745),
[pure white picture](https://backend.blacksmith.sh/api/attachments/01a264d0-00ae-7379-9a3e-00e9795d48b5.0f9e4502d028547c),
[bright photo](https://backend.blacksmith.sh/api/attachments/01a264d0-06bb-7318-8fa1-f01f9791b3a2.691b69af2da3b452),
[tinted fallback and plain page](https://backend.blacksmith.sh/api/attachments/01a264d0-0bb0-7023-840f-70685bb4a460.a96f33e0c0ac720b),
[Weather off and private](https://backend.blacksmith.sh/api/attachments/01a264d0-1084-72b9-9e0a-f281b0c0b317.3bf83a22d65eeeff).

### Search box, wordmark, switches, placeholder

| Element | Before | After | Follows |
| --- | --- | --- | --- |
| Search box | 52 px, 8 px radius, `#d6d6d1` line, a gold border on focus | 52 px, fully round (26 px), 1 px `#7d848e` / `#747986` line (row I26), raised fill; on focus the line turns `--sadim-focus` (steel), 1 px, no ring or shadow (row I10); on a picture the box stays light, with the same `#7d848e` line (3.77:1 on white, rows I22 and I26) | Nour's `.search-home .search-field` at f594907; the owner's focus rule, 2026-12-11 |
| Mark and wordmark | the gradient tile; "Sadim" in English, none in Arabic | the plain mark (row I14) and "Sadim" in Sora SemiBold or «سديم» in IBM Plex Sans Arabic Bold, 40 px on the 64 px mark line, both in the wordmark colour (black on light, white on dark and on the picture), until the owner draws an Arabic wordmark `[CONFIRM]` | the owner, 2026-12-11 |
| Shortcuts and News | plain words with `aria-pressed` and an underline | Nour's words with a 16 px chevron; real buttons with `aria-expanded` and `aria-controls`; the chevron turns 180 degrees in 150 ms while the section shows, at once with reduced motion; the chevron is symmetric, so it is not mirrored in Arabic | Nour's `.home-toggle`; WAI-ARIA disclosure pattern |
| Arabic placeholder | «ابحث بـ نور أو أدخِل عنوانا» | «ابحث في نور أو أدخل عنوانًا» (`l10n/ar/browser/browser/newtab/newtab.ftl`) | the owner, 2026-12-11 |

## 6. Colours

The owner's rule (2026-12-11): no Saqr Tech colour in a product. Gold (`#DAA842`, `#c0902f`, `#8a6420`) and Saqr ink
(`#14171D`) as a brand colour are gone from everything Sadim draws; the Wasl panel's own interface keeps Wasl's
colours, since it is Wasl, but the Wasl mark takes Sadim's colours wherever Sadim shows it: the add-on's icon and the
panel's mark in steel and violet (`extensions/wasl/extension/icons/wasl.svg`), the sidebar entry and the address bar's
actions in the icon colour (`context-fill`) (owner, 2026-12-13; row I17). Sadim's colours come from its own mark: steel `#3a5a7a` and violet `#6c4f98`
(`scripts/make-branding-art.py`, `INDIGO, PURPLE`). `tests/identity/` fails on a Saqr colour in a shipped file.

| Token | Light | Dark | Contrast (WCAG 2.2) |
| --- | --- | --- | --- |
| Accent `--sadim-accent` (selected Settings section, tab loading, links on Sadim's pages) | `#6c4f98` violet | `#a795c1` | 6.54:1 on white; 5.32:1 on the light frame; 6.46:1 on the dark page `#18191c`; 5.76:1 on raised `#222328`; 6.89:1 on the dark frame |
| Primary button `--sadim-primary` (every primary button Sadim styles, owner 2026-12-13; the Wasl panel keeps Wasl's, the deceptive-site page keeps white on red) | `#3a5a7a` steel, words `#ffffff` (7.18:1); hover `#324d69`, pressed `#2b435a` | `#899caf`, words `#14151b` (6.45:1); hover `#9aaaba`, pressed `#a8b6c4` | `tests/identity` `SteelPrimary` |
| Text on the accent | white | `#14151b` | 6.54:1 and 6.69:1 |
| Focus `--sadim-focus` | `#3a5a7a` steel | `#899caf` | light: 5.84:1 on the frame `#e7e7ee`, 7.18:1 on a white field, 6.38:1 on `#f1f1f5`; dark: 6.64:1 on the frame `#11111b`, 5.55:1 on raised, 6.23:1 on the page; against the box's resting line (row I26) 1.90:1 (`#7d848e`) and 1.54:1 (`#747986`): the focused line differs from the resting one by hue and lightness, under WCAG 2.4.13's 3:1 (AAA, not required), with the owner's 1 px rule kept `[CONFIRM]` |
| Strong line `--sadim-line-strong` | `#6f7682` | `#7d8390` | 3.72:1 on the light frame |
| Control line `--sadim-control-line` (selected tab, address field, new tab search box) | `#7d848e` | `#747986` | 3.07:1 on the light frame `#e7e7ee`, 3.77:1 on white; 4.31:1 on the dark frame, 3.60:1 on raised `#222328` (rows I24 to I26) |
| Placeholder `--sadim-text-muted` | `#535b68` | `#a8adb6` | 6.85:1 on the white field, 6.96:1 on the dark field (row I25) |
| New tab wallpaper (no picture) | `#191929` | the same | the mark's midpoint `#535489` at 30% over black; white on it 17.3:1 |
| Private window tile | `#2B203D` | the same | violet at 40% over black; white mark on it 15.3:1 |
| Shade behind the mark and greeting on a picture | `rgb(10 11 14 / 0.62)` at its core | the same | white over a pure white picture 5.6:1 (row I22) |
| Card tint on a picture | `rgb(10 11 14 / 0.7)` | the same | white text over a pure white picture 7.5:1, secondary 6.1:1 (row I22) |

## 7. Type

Sora (Latin) and IBM Plex Sans Arabic (Arabic), both under the SIL Open Font License 1.1, from Fontsource 5.3.1 as
woff2, nine files (Sora 400, 500, 600 in its latin and latin-ext subsets; Plex Arabic 400, 500, 600 in its arabic
subset), registered in the global skin by `patches/0152-sadim-fonts.patch` and read from
`chrome://global/skin/sadim/fonts/` on Windows, Linux and macOS alike: no network font, no system font needed. The new
tab's Content Security Policy is `default-src 'none'`, so `patches/0154-sadim-newtab-font-src.patch` adds
`font-src chrome:` there; without it the new tab drew the system face. One family stack, `--sadim-font: "Sora", "IBM
Plex Sans Arabic", system-ui, sans-serif`: Sora has no Arabic letters, so Arabic falls to Plex Arabic in every string,
mixed ones too.

| Token | Value | Use |
| --- | --- | --- |
| `--sadim-text-ui` | 13 px | tabs, address bar, menus, panels, sidebar, tooltips |
| `--sadim-text-small` | 12 px | secondary lines, shortcuts in menus |
| `--sadim-weight-medium` | 500 | the selected tab's title, headings |

**Arabic at least as legible as Latin.** Sora's x-height is 534 units in 1,000; Plex Arabic's letter body (the height
of «م», «س», «و» above the line) is about 410. At the same size Arabic would read about a quarter smaller, so the
Plex Arabic faces carry `size-adjust: 130%`, with `ascent-override: 75%`, `descent-override: 22%` and
`line-gap-override: 0%` so a mixed line keeps Sora's line box. At 13 px that is 534 x 13 / 1000 = 6.94 px for Latin and
410 x 1.3 x 13 / 1000 = 6.93 px for Arabic. Measured in the built browser (5149801 with this pass packed in, canvas
`measureText` at 13 px in the chrome window, whole pixels): Sora «x» 7 px, Plex Arabic «مسو» 7 px; the system Arabic
face it replaces, 5 px. Fonts loaded in the window: Sora 400 and 500, IBM Plex Sans Arabic 400 and 500.

## 8. Focus

| Browser | Focused, no dropdown | Dropdown open |
| --- | --- | --- |
| Chrome 159 | 2 px ring, `#0b57d0` light (6.39:1), `#a8c7fa` dark (6.42:1) | no ring; the popup's soft shadow (1.23:1 light) |
| Brave 1.101 | 2 px ring, `#5b67e8` in both schemes: 4.62:1 light, 2.50:1 to 2.85:1 dark, under 3:1 | no ring; soft shadow (1.31:1 light) |
| Sadim | 1 px line, `--sadim-focus`: 5.84:1 to 7.18:1 light, 5.55:1 to 6.64:1 dark (section 6) | the same line on the field, no shadow |

Measured with Pillow on 1440 by 900 captures of Chrome and Brave, English and Arabic alike. The line keeps 3:1 against
both the frame and the field in each scheme, which Brave's dark ring does not.

## 9. Limitations

- The address bar's path stays dimmed by Firefox: `#8a8b8e` is 3.41:1 light, `#87888b` 4.42:1 dark, under 4.5:1.
  Gecko draws it at half the text's alpha in C++ (`nsTextPaintStyle::GetURLSecondaryColor`), so no CSS reaches
  it; raising it to 4.5:1 needs a layout patch `[CONFIRM]` (`SadimBrowser-internal/docs/research/browser-ux-feedback.md`, change 9).
- Popup radii cannot be checked in the captures: Xvfb has no compositor, so popups draw square.
- A Tor window does not open under Xvfb (cause unknown), so its new tab is not captured; its prefs turn the weather
  off (`components/tor/profile/tor-window-prefs.js`) and the page hides it in private windows.
- Arc is not measured: it has no Linux build; its column is the vendor's published images.
- The browser's own address bar still says «ابحث أو أدخل عنوانا» (Mozilla's Arabic); only the new tab's box changed.
