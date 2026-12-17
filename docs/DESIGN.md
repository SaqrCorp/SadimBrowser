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
  field Firefox's `--urlbar-inner-border-radius`; tabs and menu rows 8 px; panels and menus 12 px; cards 24 px. The
  new tab follows the same rule: no pills, and its search box and its own controls (`homepage/`) take the same small
  corner radius as every other control.
- **Two tab layouts** ship: tabs above the address bar by default, or an Arc-style sidebar one switch away
  (`tabs/`). Every frame change is checked in both, in English and Arabic.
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
Sadim mark behind the stage's window, trackers stopped beside the tilted site panel with its count, a drawing for
each feature card (requests struck out, the tab strip folding into a sidebar, a path through three relays to an
onion), the versions for See what changed, the download box, the empty update log and the missing page
(`docs/design/ILLUSTRATIONS.md` section 10).

## Motion

No animation by default. Something moves only to show where it came from or went (a panel opening from its button,
a tab closing, a menu dropping from its trigger): short opacity and position changes, 150 to 250 ms, ease-out in and
ease-in out. Hover, focus and press change colour only (100 ms or instant). Progress is a determinate bar where
there is real progress. With reduced motion (`prefers-reduced-motion`, `ui.prefersReducedMotion`) every change is
instant.

In the browser, never: entrance animations, staggered lists, fades on text being read, shimmer, pulses, bounces,
overshooting springs, parallax, animated icons, hover lifts or scaling, count-ups, typing effects.

Exceptions: horizontal tabs keep Firefox's 100 ms open and close.

The website (`site/`) moves more than the browser (owner, 2026-12-17: "add more lifeness and motion", replacing the
one scroll moment of the same morning). A website is read once and has to show what Sadim does, so on the site:

- The drawings act out their story (`docs/design/ILLUSTRATIONS.md` section 10): what the site panel stopped flies in
  from the page's edge and is struck out, the tabs fold into the sidebar, a path runs through the relays. Parts come
  one step (90 ms) apart, each in 400 ms on the enter curve, and a drawing is done in under 1.5 s. The first screen's
  drawings act on load; the others as they scroll into view, on a CSS view timeline.
- The stage still grows on the page's scroll, and the sections further down come in (opacity and 32 px) as they
  enter, the three feature cards one after another.
- Once loaded, the stage keeps a calm life: the windows behind and the mark breathe 4 px, the site panel floats
  6 px, and every 9 s what it stopped comes in and is struck out again. It runs only while the stage is on screen,
  the tab is shown and the reader has not pressed its pause button (WCAG 2.2.2), all decided by
  `site/assets/motion.js`; without it nothing loops.
- Hover: a link row lifts 2 px, an arrow moves 3 px the way it points (mirrored in Arabic), a pressed button sinks
  1 px, a card's drawing answers by 6 px. Menus open from their button in 150 ms and close at once.

Every one changes opacity, transform or a line's `stroke-dashoffset` only, so nothing shifts the layout; durations
and curves are the tokens of `docs/design/SYSTEM.md` section 5 plus the site's own in `:root`. Each starts from an
offset and ends on the element's own style, so with reduced motion, without script or without scroll timelines the
page is complete and still. A direction mirrors in Arabic; the mark never mirrors. No library, Lottie, video, GIF or
canvas draws any of it. The home page's short clips of the browser play muted while on screen, with a pause button,
and never with reduced motion (`site/assets/site.css`, `site/tests/build.test.mjs`).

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
  it. It follows Wasl's own look: tonal surfaces, pill buttons, Wasl's gold as its one accent.
- The page chip is the only way a page reaches Wasl: the page's title and host, a remove button, and a preview of
  the exact text that will be sent. No chip, no page context.
- An action Wasl proposes is a card with one sentence naming the real values, then Run and Skip; it runs only after
  the user presses Run.
- Work in progress is an icon and words ("Reading the page", «جارٍ قراءة الصفحة»), never a spinner alone.
- Signed out, the panel shows the shared Saqr ID button (SaqrCorp/Wasl `docs/SAQR_ID.md`): Saqr Icons
  `circle-user-round` at the inline start, then "Sign in with Saqr ID" («الدخول باستخدام Saqr ID»), 8 px apart,
  40 px high, on the panel's primary button. The panel and the assistant stay Wasl; only the account is Saqr ID.
  Its sign-in is the browser's, the same one Settings, General shows and the first run offers.

## New tab

One focus: the search box at the centre, about 40% down, with the small Sadim mark above it, on the picture of the
day, full-bleed and fixed behind the page (on by default; plain is one switch away in Customize and is the page
colour, with no tone or frame). Quiet corners around it: the greeting, the time with the weather beside it and the
date at the top inline start, on a soft shade only where the words sit, the page's one gradient; SShield's small
block with this week's count at the top inline end; Customize at the bottom inline start; the picture's credit at the
bottom inline end. Everything else on the picture sits on the card tint. No default or pinned tiles; shortcuts and
news are opt-in. The research behind it is `docs/research/new-tab-2026-12.md`. Regional blocks (Hijri date, prayer
times, Ramadan times) are off by default in every region. Digits follow the interface: Arabic-Indic in Arabic,
Western in English (owner, 2026-12-15; see Digits). No prompt, nag, upsell or assistant on the page. The blocks
and their network rules are in `homepage/` (`SadimHomeRules.mjs`), checked by `homepage/tests/`.

## Settings

Firefox's Settings with Sadim's sections and Firefox's own controls (`moz-toggle`, `moz-checkbox`, `moz-radio-group`).
The first section is General; Mozilla accounts are off, so its first group is Saqr ID, the browser's one account: the
name and email it is signed in as, "Sign in with Saqr ID" (off, with the reason, in a private window) and "Sign out of
Saqr ID", then an offer to sign out on the Saqr ID site too. SShield has its own section. The default browser
question appears at most twice, with "always check" unticked.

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
Regional still lets anyone choose; web pages keep their own digits unless the user turns that switch on.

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
- Products are shown in Sadim's own look (owner, 2026-12-16: take the idea, never the look): on the home page three
  equal cards on the browser's own card colour, each its heading, words and screenshot at its foot; on the features
  page one row per feature, the words beside the screenshot on Sadim's violet tint. Each screenshot is cut to the one
  thing its words describe, so its words stay readable on a phone (owner, 2026-12-17). Then what changed, as a row of
  the update log's index, and the page closes on "Download Sadim" with one large row per system leading to its files.
  Research decides what to say and in what order, never the layout, colours or illustration style; a screen that
  could pass for another browser's with the name swapped is redone. About four phone screens in all.
- Soft fills, no hairlines (2026-12-17): parts are set apart by space, and a part that needs an edge is a card on the
  browser's own card colour (`--card`), never a 1 px line; a field keeps its line, which a control needs.
- Controls are filled, never outlined (owner, 2026-12-16): the header's tools, quiet buttons and the download page's
  chosen card use a fill; the focus ring shows for keyboards only (`:focus-visible`).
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

| Instead of | Write |
| --- | --- |
| "Pages load. Ads don't." | "A web browser that blocks ads and trackers." |
| "Every feature in one place." | "Settings, General starts with a tile for each feature." |
| "Seamless browsing with built-in AI." | "Press Ctrl+Alt+W and Wasl opens beside the page." |
| "Fast, private and secure." | "SShield downloads signed lists every 6 hours and urgent rules every 30 minutes." |
| "Browse without a trace." | "Alt+Shift+N opens a window that reaches every site through Tor." |
| "Whether you're a student or a professional..." | "Wasl reads a page only after you attach it." |

`site/tests/build.test.mjs` ("no banned phrase in the site's words") checks every string in `site/lib/copy.mjs` and
the release notes in `site/releases/` against this list.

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
