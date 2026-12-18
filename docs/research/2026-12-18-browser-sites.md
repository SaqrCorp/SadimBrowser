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
- **What Sadim does.** The motion system from #120 stays as it is: a part arrives once as it first comes into view
  (500 ms, rising 1 rem, parts 80 ms apart); a picture plays its task once, beat by beat, and rests within five
  seconds; a control answers in 150 ms. Opacity and transform only, under `prefers-reduced-motion: no-preference`,
  and a page without script is whole and still.
- **What this change adds.** Each home scene is one story: it arrives with its row, then the drawing around the real
  screenshot tells the task (requests stopped at a line; the tab strip folding into a sidebar; a path through three
  relays to an onion). The features page's rows and the download page's columns now arrive like the home page's.
  Nothing loops, nothing is pinned, nothing follows the scroll, so no page needs a pause button.
- **A fix on the way.** The first screen used to be marked shown before the browser had drawn it hidden, and on about
  one load in ten it appeared with no arrival. It is now marked from the observer's first report, which comes after
  that first drawing; twenty loads in a row arrived.

## 7. What the website took, and what it does differently

| Idea | From | What Sadim's site does |
| --- | --- | --- |
| A picture as large as its words, drawn around the product | DuckDuckGo, Edge, Firefox | Sadim's own line drawings hold the browser's real screenshots, so the task is drawn and the browser is real; no mascot, no colour fields |
| Rows that alternate sides | Tor, Edge, Vivaldi | three rows on the home page, the scene on alternate sides; one column on a phone; every drawing mirrored for Arabic |
| Show the product working, once | Firefox's import window, Brave's slider, Zen's recording | each scene's beats play around the real screenshot once and rest within five seconds, where Dia, Edge and Zen loop and Chrome and Vivaldi need pause buttons |
| Parts arrive as they come into view | Arc, DuckDuckGo, Vivaldi | arrivals on every page's heading, the home rows, the features rows and the download columns; nothing pinned or tied to the scroll, as Dia and Chrome do |
| Space instead of panels | Tor, Zen, Mullvad's feature band | every grey card is gone; the only fills left are the stage, the violet tint behind a screenshot or under a notice, controls, menus, code and the reader's own system |
| A light page | Orion (214 KB), Brave (515 KB) | 415 KB at load on a desktop and 157 KB on a phone, with no animation library, against Chrome's 3 MB and Zen's 10.6 MB |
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
- **Very long pages** (Chrome, Opera, Vivaldi past 10,000 px): Sadim's home stays about four and a half phone
  screens.

## 9. Before and after

| | Before (`main` at 1363437) | After |
| --- | --- | --- |
| Home, height at 1366 px / 390 px, English | 3,636 / 4,223 px | 4,809 / 3,736 px |
| Home, height at 1366 px / 390 px, Arabic | 3,748 / 4,245 px | 4,909 / 3,765 px |
| Home, filled panels | 8 | 3 (the stage and two closed menus) |
| Privacy page, filled panels | 12 | 2 (the closed menus) |
| Home, words, English / Arabic | 257 / 208 | 257 / 208 |
| Home, HTML, styles, scripts and fonts with brotli, English / Arabic (budget 250,000 B) | 223,218 / 223,675 B | 225,284 / 225,728 B |
| Home, pictures per scheme, English light / dark (budget 600 KB) | 422,886 / 415,882 B | 422,886 / 415,882 B |
| Home, fetched at load on a desktop / a phone, English | 352 / 155 KB | 415 / 157 KB |
| Largest drawing (budget 4,096 B) | | 2,584 B (`requests-rtl.svg`) |

A desktop fetches 63 KB more at load: the tabs scene shows its screenshot 412 px wide, past the 400 px file, so the
browser takes the 800 px one.
