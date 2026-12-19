# Research: thirteen browser websites on 18 December 2026, and what Sadim's site took from them

Written 2026-12-18 at the owner's request: study the websites of the browsers people compare Sadim with, one at a
time, and bring Sadim's site to their level in motion, illustration and real product pictures. Internal: this note
names other browsers, the site never does (`site/tests/build.test.mjs` checks). It holds text and numbers only. No
wording is quoted and no capture of another site is kept in the repository.

## 1. How this was done

- Thirteen sites, each read live on 2026-12-18: the home page and the download page, in English, and in Arabic where
  the page linked an Arabic version (Brave, Chrome, Edge, Firefox, Mullvad, Tor).
- Chromium 149.0.7827.55 (Playwright 1.61.1) at 1366 x 768 and 390 x 844 (a phone, with touch), in light and dark,
  with the Riyadh time zone and the page's language as the browser's.
- Each page was recorded from load, left for five seconds, then scrolled to its footer in steps of 0.8 of a screen.
  Type sizes and weights come from computed styles; words from the visible text, the whole page and the first screen;
  heights from the document; motion from `document.getAnimations()` and the page's animation and transition events,
  on load, at rest and during the scroll; weight from the network log's transfer sizes, at load and after the scroll.
- Sites change often. Every number is that day's, and a number a reader will see in public needs a fresh look first.
- Sadim's own rows were measured on local builds the same day in the same browser: before is `main` at 1363437,
  after is this branch. The local server does not compress, so Sadim's weights are the brotli sizes of the files the
  page fetched (pictures as they are).

## 2. The home pages

| Site | Headline, desktop (px / weight, face); phone px | Words, page / first screen | Height, desktop / phone (px) | On load | Then | Weight at load / after the scroll (KB) | Follows dark | The pictures |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Arc](https://arc.net/) | 76 / 600, Exposure; 52 | 1,776 / 102 | 5,995 / 7,252 | 61 animations, the last ends at 4.44 s | 29 on scroll, text lighting up as it passes; nothing at rest | 1,721 / 1,787 | no | 165 images; the page now promotes the same company's newer browser, Dia |
| [Brave](https://brave.com/) | 80 / 500, FlechaM; 54 | 638 / 66 | 6,627 / 9,840 | 6, by 0.87 s | 5 on scroll; Lottie drawings | 515 / 872 | no | a slider comparing one page with and without ads; drawings |
| [Chrome](https://www.google.com/chrome/) | 72 / 700, Google Sans; 48 | 1,312 / 97 | 12,614 / 10,320 | 55, by 7.68 s | 29 on scroll (GSAP and ScrollTrigger); 8 videos, 2 looping; 7 pause buttons; 9 animations still running at rest | 2,999 / 8,017 | no | product screens and videos; a word in the headline that changes on its own, with a pause button |
| [Dia](https://www.diabrowser.com/) | 34.9 / 500, Exposure; 28 | 582 / 20 | 6,125 / 6,562 | 15, by 2.09 s | 48 on scroll; 4 looping videos with no pause; 1 pinned section | 3,449 / 7,251 | no | recordings of the product |
| [DuckDuckGo](https://duckduckgo.com/app) | 52 / 400, DuckSans Display; 36 | 1,095 / 22 | 8,896 / 10,876 | none | 30 on scroll; 1 pause button | 1,830 / 2,353 | yes | a drawn browser window with a mascot; coloured panels, each a drawing of interface pieces with a photo |
| [Edge](https://explore.microsoft.com/en-us/edge/) | no h1; largest text 57.5 / 400, Segoe; 32 | 703 / 19 | 7,316 / 6,485 | 21, by 3.43 s | 7 on scroll; 18 looping, 12 still running at rest | 5,551 / 5,689 | no | the product on a laptop and a phone; rows that alternate sides, with drawn interface pieces or a photo; 4.2 MB of media that plays on its own |
| [Firefox](https://www.firefox.com/en-US/) | 80 / 600, Mozilla Headline; 40 | 451 / 50 | 7,520 / 8,939 | 4, by 5.05 s | 10 on scroll; the hero's window shrinks as the page scrolls | 892 / 980 | no, purple in both | drawn browser windows with a mascot; an import window whose items tick one by one |
| [Mullvad Browser](https://mullvad.net/en/browser) | 75.2 / 600, Source Sans Pro; 39 | 717 / 126 | 7,050 / 10,507 | 3, by 1.32 s | none | 972 / 972 | no, navy in both | no images; text on navy and in grey cards |
| [Opera](https://www.opera.com/) | 56 / 900, Be Vietnam Pro; 40 | 488 / 54 | 11,614 / 12,262 | 2, by 0.63 s | none; 5 sticky parts | 1,182 / 2,190 | no | the product on a laptop and a phone over soft colour; grey cards with interface pieces; photos of people |
| [Orion](https://orionbrowser.com/) | 60 / 700, Lufga; 42 | 442 / 50 | 4,921 / 7,114 | 1, by 0.53 s | none | 214 / 332 | no | the product on Apple devices; grey feature cards |
| [Tor Browser](https://www.torproject.org/) | 56 / 700, Space Grotesk; 28 | 333 / 48 | 4,638 / 6,288 | none | none | 1,780 / 1,780 | no | flat drawings of people in rows that alternate sides, on the page with space between; no product picture |
| [Vivaldi](https://vivaldi.com/) | 64 / 900, system-ui; 32 (largest text) | 1,113 / 28 | 10,926 / 12,710 | 1, by 3.22 s | 9 on scroll; a marquee of press quotes that never stops; 1 pause button | 341 / 1,124 | yes | the product on a laptop and a phone; rows of real screenshots that alternate sides |
| [Zen](https://zen-browser.app/) | 128 / 600, Junicode; 48 | 273 / 34 | 5,094 / 3,818 | 4, by 1.02 s | 5 looping videos; 1 sticky part | 10,642 / 28,142 | yes | a recording of the product on a painting; a list of features that switches the picture beside it |
| Sadim before (`main`) | 72 / 600, Sora; 36 | 258 / 37 | 3,636 / 4,223 | 2 | none | 352 / 423 | yes | the stage (Sadim's new tab); three equal grey cards, each a small drawing, words and a screenshot at its foot |
| Sadim after | 72 / 600, Sora; 36 | 258 / 37 | 4,809 / 3,736 | 4 parts arrive, done by 0.79 s; on a phone also the stage's row story, done by 3.2 s | 15 parts arrive on scroll and the stage and three scenes play 22 beats, each once; nothing at rest | 415 / 486 | yes | the stage; three rows that alternate sides, each a line drawing of the task around the browser's real screenshot |

Footers ran from 0.15 of a desktop screen (Arc) to 1.35 (DuckDuckGo), and on a phone up to 3.51 screens (Brave).
Sadim's footer stays under 0.6 of a phone screen by rule (`docs/DESIGN.md`, Website words).

## 3. The download pages

| Site | Words | Height, desktop (px) | On load | Weight at load (KB) | Download links | The main button names the system |
| --- | --- | --- | --- | --- | --- | --- |
| [Arc](https://arc.net/download) | 93 | 1,368 | 2, by 0.45 s | 3,756 | 6 | yes |
| [Brave](https://brave.com/download/) | 379 | 3,429 | 3, by 0.73 s | 597 | 1 | in Arabic; the English page's largest button offers a paid edition |
| [Chrome](https://www.google.com/intl/en/chrome/dr/download/) | 1,487 | 13,941 | 47, by 7.07 s | 3,005 (28,478 after the scroll, 24 MB of it media) | 4 | no |
| [Dia](https://www.diabrowser.com/download) | 61 | 1,034 | 10, by 1.22 s | 1,264 | 1 | no |
| [DuckDuckGo](https://duckduckgo.com/windows) | 31 | 793 | none | 1,048 | 1 | the download starts on arrival; a link tries again |
| [Edge](https://explore.microsoft.com/en-us/edge/download) | 327 | 2,618 | 13, by 3.78 s | 1,355 | 9 | yes |
| [Firefox](https://www.firefox.com/en-US/download/windows/) | 304 | 3,072 | none | 895 | 3 | no |
| [Mullvad Browser](https://mullvad.net/en/download/browser/windows) | 616 | 2,764 | 3, by 1.5 s | 969 | 6 | no; it names where the file is hosted |
| [Opera](https://www.opera.com/download) | 588 | 9,571 | 27, by 0.72 s | 1,444 | 30 | no |
| [Tor Browser](https://download.torproject.org/) | 191 | 1,887 | none | 371 | 5 | no single button |
| [Vivaldi](https://vivaldi.com/download/) | 289 | 3,012 | none | 241 | 3 | yes, with the system's version and chip |
| [Zen](https://zen-browser.app/download/) | 107 | 1,738 | none | 396 | 4 | yes |
| Sadim (words and height unchanged) | 383 | 2,225 | 4 parts arrive, done by 2.0 s, after this change | not measured | one card per system, each file with its size and checksum | yes |

## 4. Arabic

- Brave, Edge, Mullvad and Tor serve Arabic pages fully right to left, the logo on the right. Chrome's Arabic home
  adds a pinned section the English one lacks. Firefox's Arabic home is an older layout than its English one.
- None of the Arabic pages read used Arabic-Indic digits. Sadim's do (owner, 2026-12-15).
- No site drew its Arabic pictures again for right to left. Sadim mirrors every drawing (`*-rtl.svg`), so the task
  still reads from the start of the line.

## 5. What Sadim's site was missing

1. **Pictures at the size of a section.** DuckDuckGo, Edge, Firefox, Tor and Vivaldi give each feature a picture
   about as large as its words. Sadim's home gave each feature a third of the width: a small drawing above its words
   and a cropped screenshot below them, so neither could tell the task.
2. **One picture that tells the task.** Firefox's import window ticks its items one by one; Brave's slider takes the
   ads off a page. Sadim's drawings and screenshots sat one above the other and never worked together.
3. **Rows, not tiles.** Tor, Edge and Vivaldi give each feature its own row, the picture on alternate sides, so the
   eye moves down the page. Sadim's three equal cards read as one grey block.
4. **Space, not panels.** Tor's rows, Zen's feature list and Mullvad's feature band are set apart by space alone.
   Sadim drew a grey panel under every card, every system row and every quiet note: eight filled panels on the home
   page, twelve on the privacy page.
5. **Arrival beyond the first screen.** Eight of the thirteen bring parts in as they come into view (Arc 29,
   DuckDuckGo 30, Dia 48 on scroll). Sadim's features page and download page did not move at all.

## 6. Motion

- **What they do.** Eleven of the thirteen move on load and eight on scroll. Chrome, Dia, Edge, Vivaldi and Zen keep
  something moving with no end (loops, videos, a marquee), and Chrome and Vivaldi then need pause buttons. Dia, and
  Chrome in Arabic, pin a section while the page scrolls past it; Arc and Firefox change parts with the scroll (text
  lighting up, a window shrinking).
- **What Sadim does.** The motion system first proposed in #120, which lands with this change: a part arrives once
  as it first comes into view (500 ms, rising 1 rem, parts 80 ms apart); a picture plays its task once, beat by
  beat, and rests within five seconds; a control answers in 150 ms. Opacity and transform only, under
  `prefers-reduced-motion: no-preference`, and a page without script is whole and still.
- **What this change adds.** Each home scene is one story: it arrives with its row, then the drawing around the real
  screenshot tells the task (the page's ads and trackers struck out one by one while the panel counts them; the
  chosen tab's way from the tab strip into the sidebar and back; a path through three relays to the Tor window). A
  story starts once 60% of its picture shows, or 60% of the screen where the picture is taller, so it plays where it
  can be seen, and the first scene's clip starts with it. The features page's rows and the download page's columns
  now arrive like the home page's. Nothing loops, nothing is pinned, nothing follows the scroll, so no page needs a
  pause button.
- **A fix on the way.** The first screen used to be marked shown before the browser had drawn it hidden, and on about
  one load in ten it appeared with no arrival. It is now marked from the observer's first report, which comes after
  that first drawing; twenty loads in a row arrived.

## 7. What the website took, and what it does differently

| Idea | From | What Sadim's site does |
| --- | --- | --- |
| A picture as large as its words, drawn around the product | DuckDuckGo, Edge, Firefox | Sadim's own line drawings hold the browser's real screenshots, so the task is drawn and the browser is real; no mascot, no colour fields |
| Rows that alternate sides | Tor, Edge, Vivaldi | the idea, in Sadim's own drawings and colours: three rows on the home page, the scene on alternate sides; one column under 960 px, where a phone shows the part of each drawing around its screenshot so the screenshot stays readable; every drawing mirrored for Arabic |
| Show the product working, once | Firefox's import window, Brave's slider, Zen's recording | each scene's beats play around the real screenshot once and rest within five seconds, where Dia, Edge and Zen loop and Chrome and Vivaldi need pause buttons |
| Parts arrive as they come into view | Arc, DuckDuckGo, Vivaldi | arrivals on the headings of the home, features and download pages and the update log, the home rows, the features rows and the download columns; nothing pinned or tied to the scroll, as Dia and Chrome do |
| Space instead of panels | Tor, Zen, Mullvad's feature band | every grey card is gone; the only fills left are the stage, the violet tint behind a screenshot or under a notice, controls, menus, code and the reader's own system |
| A light page | Orion (214 KB), Brave (515 KB) | 417 KB at load on a desktop and 159 KB on a phone, with no animation library, against Chrome's 3 MB and Zen's 10.6 MB |
| Follows the reader's dark setting | DuckDuckGo, Vivaldi, Zen | as before; the drawings take their colours from the page, so they change with it |

## 8. Left out, and why

- **Mascots and colour fields** (DuckDuckGo, Firefox): Sadim's drawings are line art in the browser's own colours
  (`docs/design/ILLUSTRATIONS.md`).
- **Loops, autoplaying video and marquees** (Chrome, Dia, Edge, Vivaldi, Zen): nothing on Sadim's site moves for more
  than five seconds, so it needs no pause control (WCAG 2.2.2).
- **Pinned sections and motion tied to the scroll** (Arc, Chrome, Dia, Firefox): a reader scans at their own pace.
- **A headline word that changes** (Chrome): the headline is fixed (owner, 2026-12-16).
- **Comparison tables naming other browsers** (DuckDuckGo): the site names no other browser.
- **Press quotes and user counts** (DuckDuckGo, Vivaldi): Sadim has none, and measures no usage.
- **Very long pages** (Chrome, Opera, Vivaldi past 10,000 px): Sadim's home is about five phone screens (4,105 px
  at 390 px), a third of it the three scenes, each as wide as the phone so its screenshot stays readable.

## 9. Before and after

| | Before (`main` at 1363437) | After |
| --- | --- | --- |
| Home, height at 1366 px / 390 px, English | 3,636 / 4,223 px | 4,809 / 4,105 px |
| Home, height at 1366 px / 390 px, Arabic | 3,748 / 4,245 px | 4,909 / 4,133 px |
| Home, each feature's screenshot at 390 px / 768 px as a share of its size (the count, the tabs, the Tor window) | 0.69, 0.80, 0.72 / 1.48, 1.70, 1.55 | 0.72, 0.79, 0.72 / 0.89, 1.02, 0.93 |
| Home, filled panels | 8 | 3 (the stage and two closed menus) |
| Privacy page, filled panels | 12 | 2 (the closed menus) |
| Home, words, English / Arabic | 257 / 208 | 257 / 208 |
| Home, HTML, styles, scripts and fonts with brotli, English / Arabic (budget 250,000 B) | 223,218 / 223,675 B | 226,698 / 227,201 B |
| Home, pictures per scheme, English light / dark (budget 600 KB) | 422,886 / 415,882 B | 422,886 / 415,882 B |
| Home, fetched at load on a desktop / a phone, English | 353 / 156 KB | 417 / 159 KB |
| Largest drawing (budget 4,096 B) | | 2,584 B (`requests-rtl.svg`) |

A desktop fetches 64 KB more at load: the tabs scene shows its screenshot 412 px wide, past the 400 px file, so the
browser takes the 800 px one.

In review (third round) a scene on a phone was cut to the part of its drawing around the screenshot: with the whole
drawing the screenshots were drawn at 0.50, 0.57 and 0.52 of their size at 390 px and the page was 3,736 px tall;
cut, they are at 0.72, 0.79 and 0.72, as on `main`, for 369 px more. From 761 to 960 px the rows now stand in one
column, as they do below that, with the scene at most 40rem wide, so a screenshot is at 0.89 of its size or more
there, where two columns had left it at 0.55 to 0.81.

## 10. Zen and Brave, recorded (2026-12-18, second round)

The owner asked for a closer look at two of the thirteen, zen-browser.app and brave.com: record them, measure them,
and take into Sadim's site only what makes it concretely better, in Sadim's own look. Same browser, sizes and
schemes as section 1, and the same rule: text and numbers here, no capture of either site in the repository.

- **What was read.** 38 pages: 14 on Zen (home, download and its Twilight builds, welcome, what's new, the release
  notes and the latest ones, mods and one mod, about, docs, donate, privacy, status) and 24 on Brave (home, download
  and its beta and nightly pages, Linux, features, privacy features, Shields, Firewall + VPN, Leo, Search, Wallet,
  Rewards, Origin, Premium, compare, latest, what's new, AI, and the Arabic home, download, beta, nightly and
  Firewall + VPN). Eleven recordings follow a page from load to its footer, and 35 follow a reader: hover and press
  each control in the header and the first screen, open each menu, press each download button, copy each command,
  open each answer, type into a search.
- **How motion was measured.** Three ways for each change: what the page declares (its transitions and animations),
  the computed style sampled every frame, and the recorded frames. Where they differ, both are given.

### Load and scroll

| Page | On load | Then |
| --- | --- | --- |
| Brave home | 6 motions, the last ends at 615 ms | on scroll only the header shrinks (0.3 s) |
| Brave home, phone | 2, by 168 ms | nothing |
| Brave download, Shields, Firewall + VPN | 3 to 14, the last ending between 539 and 583 ms | the header, and on Firewall + VPN a 0.15 s filter on two screens |
| Brave Leo | 748, the last ends at 5,012 ms | 265 to 291 more start on every one of its 12 screens, and the first screen's drawing keeps floating, about 1.4 to 1.7 s a swing |
| Zen home | 4 transforms of 0.6 s; the title's lines fade in at 157, 361 and 562 ms (about 530 ms each); the feature tabs at 1,160 ms and the feature at 1,762 ms; done by about 2.2 s | on the fourth screen the community links rise 19 px in about 310 ms, linear |
| Zen download | nothing | nothing |
| Zen welcome | the title's lines as on the home page, and the video grows from 0.95 to 1 in 468 ms | nothing |

### What a reader's press does

| Interaction | Declared | Computed, per frame | Frames |
| --- | --- | --- | --- |
| Brave, the download button | a full-screen dialog opens at +29 ms and fades in over 0.3 s | | 320 ms; the file starts 516 ms after the press |
| Brave, the copy icon in a Linux command | the icon swaps in 300 ms, ease, and swaps back after 1.0 s | | 240 ms, then 320 ms |
| Brave, an answer opening | height, 100 ms ease-out; its icon turns in 0.1 s | | 120 ms |
| Brave, a header link and its menu | colour 100 ms; the menu fades in 0.3 s on hover | colour 83 ms, menu 233 ms | |
| Brave, the phone menu | fades in 0.3 s | 233 ms | |
| Zen, the download button | nothing on the page changes; the installer comes from GitHub | | |
| Zen, a button on hover | grows to 1.02 in 0.15 s | 116 ms | |
| Zen, the phone menu | slides in over 0.3 s on the standard curve, and out the same way | 227 to 238 ms | |
| Zen, the theme switch | | the page's colours change at once | |

- **Brave's dialog** covers the page with three step cards that assume Chrome's download bar, and a banner with a QR
  code for the phone app slides in over 0.2 s. On a phone the main button goes to Google Play.
- **Brave's copy icon** is a 20 x 26 px element inside the command, at 0.7 opacity (0.9 on hover), with no role, no
  text, no live region, and it cannot be reached by keyboard. Its signature check is a gpg command in a details
  element.
- **Zen's download** leaves the reader with no next step. An Android browser is offered the macOS disk image, and
  the other downloads are a link to GitHub's releases. The mods search writes the query into the address (`?q=`);
  the theme switch is kept in local storage.
- **Features.** Brave's features page is rows on alternating sides, each saying where the feature is, with a grid of
  more at its foot. Zen's home has a list of features that swaps one picture beside it.
- **Dark, Arabic, width.** Zen has no Arabic and follows the reader's dark setting. Brave never follows it; its
  Arabic pages use Western digits, and most of their links lead to English pages. Neither scrolls sideways at
  390 or 1366 px.
- **For the update log and release pages,** which another change owns: Zen's what's new page is one version (1,680
  px, 182 words, one looping video, then the full notes a link away), and Brave's is every version on one page (22,036
  px, 2,536 words). Nothing from them is used here.

### What the website took, and what it does better

| Idea | Source | What we improved |
| --- | --- | --- |
| Say what to do once the download starts | Brave's full-screen dialog of steps written for another browser; Zen, where nothing happens | the step comes out under the pressed link in 150 ms, as a menu does, inside a status region a screen reader reads: run a Windows file's own check command first (under the step on the download page, linked from the hero), then open the installer, or extract the zip and open `sadim.exe`, and what to choose if Windows stops it; or open a terminal and run the install commands, which it links and which check the package first. A file with no published checksum says so first. The download page names the file; the hero only the kind of file. Nothing covers the page, nothing to close, and without script nothing changes |
| Copy a command | Brave's copy icon | a real button with words ("Copy the commands", «انسخ الأوامر»), 36 px tall and 44 px on touch, reachable by keyboard, whose label is a polite live region that says Copied until another is pressed; shown where the browser has `navigator.clipboard.writeText`, and if the browser refuses the write, the label says to select the text and copy it; one press copies all the Linux commands, joined so each runs only if the one before it worked, the phone's button the link |
| Check a file | Brave's gpg command; Sadim's own hash printed to compare by eye | one command per file, naming it, that compares for the reader and prints OK (a terminal) or True (PowerShell), each with its copy button, so a check never passes on another file in the folder; a file with no published checksum says it cannot be checked; the words that ask for a command show only with one. The Linux install commands check the package the page names before anything is extracted |
| A way into every feature | Brave's features rows; Zen's feature list | the features page opens with all 14 headings as links to their rows, in columns on a desktop; nothing swaps or hides a picture, every row stays on the page, and each anchor clears the sticky header |
| Short motion that ends | Brave's load done by 615 ms, Zen's by about 2.2 s | kept: the first screen arrives by 0.79 s, and menus open in 150 ms where Brave's take 233 ms and Zen's phone menu 227 to 238 ms |
| Follow the reader's dark setting | Zen | kept, as before |

### Left out, and why

- **A dialog over the page after the press, and the QR banner** (Brave): the step sits under the link; Sadim has no
  phone app.
- **A header that shrinks on scroll** (Brave) and **answers that grow in height** (Brave): motion is opacity and
  transform only, and nothing follows the scroll.
- **Drawings that float on every screen** (Brave Leo) and **buttons that grow on hover** (Zen): nothing loops, and
  hover changes colour only.
- **Sending a phone to a store or to another system's file** (Brave, Zen): Sadim's phone page says it runs on
  Windows and Linux computers and offers to send or copy the link.
- **A search over add-ons** (Zen): Sadim has no catalogue to search.

### Before and after

Measured as in section 1, on local builds at 1366 x 768 and 390 x 844 with touch.

| | Before (0336ede) | After |
| --- | --- | --- |
| Download page, height at 1366 px / 390 px, English | 2,225 / 3,960 px | 2,985 / 4,877 px |
| Download page, height at 1366 px / 390 px, Arabic | 2,254 / 4,147 px | 3,135 / 5,150 px |
| Features page, height at 1366 px / 390 px, English | 8,954 / 8,594 px | 9,122 / 9,016 px |
| Features page, height at 1366 px / 390 px, Arabic | 8,975 / 8,776 px | 9,155 / 9,266 px |
| Features page, where the first row starts at 1366 px / 390 px, English | 246 / 224 px | 414 / 646 px, still in the first screen |
| Home, height | | unchanged by this round: the step shows only after a press |
| A command option split after its hyphen where it wraps, 320 to 1600 px in 8 px steps | `-C` at 528, 1,112 and 1,120 px | never |

- The copied install commands, which check the package first, printed OK on the real 153.9.0.1b3 Linux package
  (94,827,844 B), exited 0 in a scratch home and made the link, the menu entry and the icons. In a folder without
  the package, or with a damaged one, they stopped at the check and made nothing. Over an earlier install with its
  link and menu entry removed, they put neither back, where the five separate commands did and exited 0 after tar
  failed. Without a published checksum they start at mkdir and stop at tar. The Windows zip holds
  `sadim/sadim.exe`, as its step says.
- What the buttons put on the clipboard matched the commands exactly, joined by new lines with none at the end.
- No page scrolls sideways at 320, 390 or 1366 px with every step and button shown, and no step, file name, button
  or command runs out of its box at 15 widths from 320 to 1600 px.
