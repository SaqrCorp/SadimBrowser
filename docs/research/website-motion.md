# Research: how browser and privacy product sites show their product with scroll motion

On 2026-12-13 we opened the home or product pages of eleven vendors (Arc, Zen, Brave, Opera, Vivaldi, Firefox, Chrome,
Apple, 1Password, Proton and Cloudflare) to see how a real product site shows its interface while the reader scrolls,
what drives the motion and what it costs. Each page was opened with Playwright 1.61.1 and its bundled Chromium
149.0.7827.55 (headless shell, no GPU) at 1440 by 900 and at 390 by 844 (mobile: `isMobile`, touch, iPhone 13 user
agent). The script waited for `load` and up to 6 s of network quiet, tried to dismiss a cookie banner, took the first
viewport, then scrolled ten steps (600 px on desktop, 500 px on mobile, 700 ms settle each) with a screenshot per
step. It read, in the page: which rules set `animation-timeline`, `view-timeline-name`, `scroll-timeline-name` or
`timeline-scope` to a real value, the computed `animation-timeline` of every element, `position: sticky` elements,
`<video>` and `<canvas>` elements, `prefers-reduced-motion` rules, and animation libraries by script URL, by global and
by signature in the script bodies. Weight is the bytes on the wire from Chromium's network events (Chrome DevTools
Protocol `encodedDataLength`), once after load and once after the ten steps. A second pass loaded each page with
JavaScript off and with reduced motion on. The screenshots (336 PNGs) are kept in `/tmp/codesmith/research/`,
outside the repository, because they are the vendors' work and are for internal study only. This file names other
products because it is internal; none of these names may appear on Sadim's public pages (`site/tests/build.test.mjs`).

## 1. What was measured, all sites

No site blocked the script: every page answered 200. Two URLs had moved: `mozilla.org/firefox/` redirects to
`firefox.com/en-US/`, and `apple.com/macbook-pro/` is now a two-model chooser, so Apple's product page was studied at
`apple.com/macbook-pro/proled-xdr-display/`. `arc.net` is now a farewell page (Arc closes on 2026-12-22, the page says).

| Site | CSS scroll timelines | Library found | Sticky (desktop, mobile) | Video | Wire MB at load, after scroll (desktop) | Mobile after scroll | Reduced motion rules |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Arc | none | none (Next.js) | 1, 1 | 0 | 1.77, 1.84 | 1.84 | 3 |
| Zen | none | none | 1, 1 | 5, autoplay loop | 11.03, 28.81 | 28.81 | 0 |
| Brave | none | Lottie (lottie-player) | 0, 1 | 0 | 1.16, 1.16 | 1.33 | 1 |
| Opera | none | none | 5, 5 | 0 | 1.43, 2.28 | 1.74 | 0 |
| Vivaldi | none | none | 0, 0 | 1, click to play | 0.57, 1.15 | 1.23 | 0 |
| Firefox | none | none | 2, 0 | 0 | 0.96, 1.00 | 1.09 | 15 |
| Chrome | none | GSAP 3 and ScrollTrigger, Lottie | 0, 0 (GSAP pins) | 8 | 3.22, 14.33 | 4.74 | 1 |
| Apple, MacBook Pro chooser | none | none | 0, 0 | 0 | 1.16, 1.16 | 1.17 | not read |
| Apple, MacBook Pro product page | none | own code (a Lottie signature in its scripts) | 17, 19 | 12, one canvas | 4.13, 7.06 | 6.37 | 33 |
| Apple, Safari | none | own code | 0, 0 | 0 | 2.12, 2.66 | 1.98 | 4 |
| 1Password | none | Rive 2.38.4 (WebAssembly), Next.js | 1, 1 | 1, autoplay loop | 4.64, 5.15 | 5.05 | 39 |
| Proton Pass | none | none | 1, 1 | 2, loop | 1.37, 2.55 | 1.67 | 6 |
| Cloudflare, application services | none | none | 2, 3 | 0 | 1.76, 2.48 | 4.10 | 0 |
| Cloudflare, 1.1.1.1 | none | none | 0, 0 | 0, one canvas | 0.62, 0.62 | 0.62 | 0 |

- **No site uses CSS scroll-driven animation.** On all 14 pages the computed `animation-timeline` was `auto` on every
  element, and no readable rule gave a timeline property a real value. The only rules that named one were `unset`
  (from `all: unset`) or the empty reset that Chromium writes out for the `animation` shorthand. No script contained
  `new ScrollTimeline` or `new ViewTimeline`.
- **Motion is mostly reveal on entry.** Eleven of the fourteen pages ship `IntersectionObserver` code; what moves is
  sections fading or sliding in. Only two pages scrub something with the scroll position: Chrome's hero (GSAP
  ScrollTrigger) and Apple's product page (sticky scenes with video and a canvas).
- **No site uses** Lenis, Locomotive Scroll, Framer Motion or Motion, or three.js. None takes over the scroll wheel.
- **The pages read without JavaScript.** Thirteen pages were loaded again with scripts off (all but Apple's chooser).
  Twelve kept nearly all their text (Arc 10,083 characters either way; Apple's product page 66,283 off and 50,485 on).
  Cloudflare's products page lost a third (10,688 to 7,398 characters). Scroll motion is an addition on all of them.
- **Weight comes from video.** Pages without video weigh 0.6 to 2.7 MB after scrolling on desktop (Cloudflare's
  products page reaches 4.1 MB on a phone). Zen (28.1 MB of video), Chrome (10.0 MB of video on desktop) and Apple's
  product page (1.9 MB of video, 1.5 MB of AVIF) are the heavy ones. Summing `content-length` overstates video:
  Vivaldi declares a 30 MB clip but fetches none of it until it is played.
- **Formats.** Apple serves AVIF (33 on the product page) and Proton serves AVIF and SVG only. Arc, Chrome, Opera,
  Vivaldi and Zen serve WebP. GIFs on Opera, Cloudflare and Apple are small (most look like tracking pixels).

Counts of images by format (desktop, from response types; mobile was the same or close unless noted):

| Site | AVIF | WebP | PNG | JPEG | SVG | GIF |
| --- | --- | --- | --- | --- | --- | --- |
| Arc | 0 | 38 | 19 | 8 | 9 | 0 |
| Zen | 0 | 6 | 0 | 0 | 3 | 0 |
| Brave | 0 | 4 | 1 | 0 | 22 | 0 |
| Opera | 0 | 12 | 3 | 0 (1 on mobile) | 4 | 4 |
| Vivaldi | 0 | 26 (20 on mobile) | 0 | 0 | 28 | 0 |
| Firefox | 0 | 6 | 2 | 0 | 21 | 0 |
| Chrome | 0 | 39 (20 on mobile) | 0 | 2 | 9 | 4 |
| Apple, MacBook Pro product page | 33 | 0 | 1 | 1 | 2 | 6 |
| Apple, Safari | 0 | 0 | 11 | 6 | 2 | 5 |
| 1Password | 2 | 7 | 5 | 0 | 10 | 0 |
| Proton Pass | 15 | 0 | 0 | 0 | 42 | 0 |
| Cloudflare, application services | 1 | 0 | 17 | 0 (8 on mobile) | 51 | 22 |
| Cloudflare, 1.1.1.1 | 0 | 0 | 4 | 0 | 1 | 0 |

## 2. Site by site

### Arc

| | |
| --- | --- |
| URL | https://arc.net/ (now "A farewell to Arc", with a guide to moving to Dia) |
| Opened | 2026-12-13 |
| Product scene | Real screenshots of the window, cropped to the part being described (sidebar, folders, Peek, the theme dial), at about real size, with rounded corners. No border and no shadow (pixels sampled at the edge) |
| Scroll motion | A sticky row of section names (Spaces, Themes, Folders, Sidebar, Pinned Tabs, Air Traffic Control, Peek) marks the section in view. Small live controls sit in the scenes (a Personal and Work switch, a colour row). No library, no scroll timeline, no pinned scene |
| Weight and formats | 1.77 MB at load, 1.84 MB after scrolling, same on mobile. 74 images: 38 WebP, 19 PNG, 8 JPEG, 9 SVG |
| Feels real because | Each heading names one feature and the crop beside it shows exactly that control, at the size it has on screen. Plain type, white page, nothing decorative |
| Avoid | 74 image requests for one page; the bottom bar that stays on screen and takes 110 px of a 900 px viewport |

### Zen

| | |
| --- | --- |
| URL | https://zen-browser.app/ |
| Opened | 2026-12-13 |
| Product scene | Video: a 1216 by 817 recording of the real browser over a painted background in the hero, then four feature videos (Workspaces, Compact Mode, Glance, Split View) at 730 by 490 beside a list |
| Scroll motion | None driven by scroll. Five muted, looping, autoplaying WebM videos. No library, no reduced motion rules |
| Weight and formats | 11.03 MB at load, 28.81 MB after scrolling (28.13 MB of video). Mobile receives the same files and the same 28.81 MB. 6 WebP, 3 SVG |
| Feels real because | It is a recording of the real interface, cursor included |
| Avoid | 28 MB for a home page, the same on a phone; autoplay with no reduced motion handling; a busy painting behind the window that competes with the interface |

### Brave

| | |
| --- | --- |
| URL | https://brave.com/ |
| Opened | 2026-12-13 |
| Product scene | Mostly Lottie illustrations (hands, phones, cookies; five Lottie elements). The one product scene is "A Web with fewer ads": a real screenshot of a recipe site in a browser window, with a slider that wipes between the page with its ads and the page without them, and a tab per other browser |
| Scroll motion | Sections reveal on entry; accordions. No pinned scene, no scroll timeline. Lottie through `lottie-player` |
| Weight and formats | 1.16 MB at load and after scrolling; 1.33 MB on mobile. 22 SVG, 4 WebP, 1 PNG |
| Feels real because | The before and after on one real page shows what blocking does better than any number. This is the scene most like what SShield needs |
| Avoid | Naming other browsers on the page; cartoon illustrations in place of the product; a tagline in the title |

### Opera

| | |
| --- | --- |
| URL | https://www.opera.com/ |
| Opened | 2026-12-13 |
| Product scene | Rendered device groups (a laptop and two phones showing the start page), then fragments of the interface as images (tab chips for Tab Islands, the AI panel, the VPN switch) on pale panels |
| Scroll motion | Reveals on entry, five sticky elements. No library, no scroll timeline, no reduced motion rules |
| Weight and formats | 1.43 MB at load, 2.28 MB after scrolling; 1.74 MB on mobile. 12 WebP, 3 PNG, 4 SVG, 4 GIF |
| Feels real because | The fragments are the real controls, shown one at a time beside one sentence each |
| Avoid | Gradient backgrounds, stock lifestyle photos, a survey pop-up that covers the content after a few seconds, slogans |

### Vivaldi

| | |
| --- | --- |
| URL | https://vivaldi.com/ |
| Opened | 2026-12-13 |
| Product scene | Real screenshots of the whole window and of a phone, large, then a screenshot beside each section (Powerful, Personal, Private with its tracker panel). One video, played on click |
| Scroll motion | None to speak of: a static page. No library, no reduced motion rules |
| Weight and formats | 0.57 MB at load, 1.15 MB after scrolling; 1.23 MB on mobile. 26 WebP, 28 SVG. The 30 MB video is not fetched until played |
| Feels real because | Large, honest screenshots of the shipping product and a plain layout |
| Avoid | A large "trackers blocked" total as decoration, a wall of quotes, press logos |

### Firefox

| | |
| --- | --- |
| URL | https://www.mozilla.org/en-US/firefox/ (redirects to https://www.firefox.com/en-US/) |
| Opened | 2026-12-13 |
| Product scene | HTML recreation: a simplified window drawn in HTML and SVG with the mascot over it, and an import dialog drawn in three steps |
| Scroll motion | Reveals on entry; 15 reduced motion rules. No library, no scroll timeline |
| Weight and formats | 0.96 MB at load, 1.00 MB after scrolling; 1.09 MB on mobile. 21 SVG, 6 WebP, 2 PNG |
| Feels real because | A drawn window stays sharp at any size and weighs almost nothing; the three import steps state what happens in order |
| Avoid | The mascot, purple gradients, slogans, cards with very large radii |

### Chrome

| | |
| --- | --- |
| URL | https://www.google.com/chrome/ |
| Opened | 2026-12-13 |
| Product scene | A real new tab window (HTML frame with image content) in the hero; later, window crops in carousels, autoplaying demo videos and a YouTube film |
| Scroll motion | GSAP 3 with ScrollTrigger from `gstatic.com`: two triggers on the hero, both scrubbed, one pinned. The headline holds while the window grows from about 1080 px to 1290 px wide. A fixed bar of section names (Fast, AI, Safe, Yours, By Google) marks where the reader is. Seven Lottie elements |
| Weight and formats | 3.22 MB at load, 14.33 MB after scrolling on desktop (9.96 MB of it video); 4.74 MB on mobile. 39 WebP (20 on mobile), 9 SVG |
| Feels real because | The window is the real interface at close to real size, with a 1 px border and a soft shadow |
| Avoid | 10 MB of video arriving as the reader scrolls; a JavaScript library for a pin and a scale that CSS can do; many carousels |

### Apple (MacBook Pro product page and Safari)

| | |
| --- | --- |
| URL | https://www.apple.com/macbook-pro/proled-xdr-display/ (the chooser at /macbook-pro/ was also opened) and https://www.apple.com/safari/ |
| Opened | 2026-12-13 |
| Product scene | MacBook Pro: photographic renders and scroll-scrubbed video (12 videos, one canvas) of the laptop, which stays in place, closes, turns and opens. Safari: real screenshots in device frames, and the Privacy Report panel drawn at real size with the tracker domains it lists |
| Scroll motion | MacBook Pro: pinned scenes with `position: sticky` (17 sticky elements on desktop, 19 on mobile) and Apple's own code; 33 reduced motion rules. Safari: reveals on entry, four reduced motion rules. Neither uses a scroll timeline or a third-party library URL |
| Weight and formats | MacBook Pro page: 4.13 MB at load, 7.06 MB after scrolling; 6.37 MB on mobile; 33 AVIF. Safari: 2.12 MB at load, 2.66 MB after scrolling; 11 PNG, 6 JPEG. Chooser: 1.16 MB, 9 AVIF |
| Feels real because | One object stays still while the scroll changes one thing about it, with a short sentence beside it. Safari's privacy panel shows real tracker domains and a real count for one site |
| Avoid | Photoreal 3D renders and a dark theatre; scrubbed video. Playwright could not get a frame from the MacBook Pro page at the fifth scroll step on desktop or mobile within 15 to 20 s (headless, no GPU), so a weak machine will stutter there. Safari's gradient cards, comparison table against another browser and percentage claims |

### 1Password

| | |
| --- | --- |
| URL | https://1password.com/ |
| Opened | 2026-12-13 |
| Product scene | An image of the admin dashboard ("this is your team" with counts) in the hero, a 1024 by 576 autoplaying video, and a Rive animation of customer logos |
| Scroll motion | Reveals on entry; 39 reduced motion rules. Rive 2.38.4 runs as WebAssembly. No scroll timeline |
| Weight and formats | 4.64 MB at load, 5.15 MB after scrolling (1.91 MB video, 0.71 MB WebAssembly); 5.05 MB on mobile. 10 SVG, 7 WebP, 5 PNG, 2 AVIF. The cookie banner was not dismissed by the script and covers part of every screenshot |
| Feels real because | The dashboard shows real kinds of data (people, reports, recovery) at legible size |
| Avoid | A WebAssembly runtime to animate a logo wall; logo walls; an analyst badge; a video hero |

### Proton (Pass)

| | |
| --- | --- |
| URL | https://proton.me/pass |
| Opened | 2026-12-13 |
| Product scene | A phone frame with the app drawn as images, floating cards around it (an alias, a one-time code, a shared vault), and a looping video |
| Scroll motion | Reveals on entry, carousels; six reduced motion rules. No library, no scroll timeline |
| Weight and formats | 1.37 MB at load, 2.55 MB after scrolling (1.10 MB video); 1.67 MB on mobile. 42 SVG, 15 AVIF |
| Feels real because | Each floating card is one real item from the app with real fields |
| Avoid | Soft violet glows behind the phone, floating cards that overlap, "best free" in the heading |

### Cloudflare (application services and 1.1.1.1)

| | |
| --- | --- |
| URL | https://www.cloudflare.com/application-services/products/ and https://one.one.one.one/ |
| Opened | 2026-12-13 |
| Product scene | Products page: no interface at all; a world map, a grid of product cards with an icon and one sentence each, an illustration. 1.1.1.1: drawings of the app on a laptop and a phone (PNG) |
| Scroll motion | Products page: none to speak of. 1.1.1.1: large coloured arcs that move with the scroll (parallax), one canvas. No library on either, no reduced motion rules |
| Weight and formats | Products page: 1.76 MB at load, 2.48 MB after scrolling; 4.10 MB on mobile; 1.68 MB of it script; 51 SVG, 17 PNG, 22 GIF. 1.1.1.1: 0.62 MB in 8 requests; 4 PNG, 1 SVG |
| Feels real because | The products page states one plain fact per product. 1.1.1.1 is small and quick |
| Avoid | Scripts that outweigh the content; parallax shapes; a catalogue with no product in it |

## 3. What Sadim's site takes

1. **One pinned scene per idea.** A section is a sticky stage (`position: sticky` in a taller section) holding Sadim's
   window. The window stays put; as the reader scrolls, one part of it changes (the SShield button's count rises, its
   panel opens, a tab moves into a group). Apple's product page and Chrome's hero do this; Sadim does it with CSS.
2. **The interface at real size.** The window is drawn at 1:1 on desktop (the toolbar 40 px, type at the browser's own
   size), as Arc and Chrome show theirs. On a phone the scene shows a crop of the part being described, not the whole
   window scaled down, the way Arc crops to the sidebar.
3. **A few scenes, not dozens.** Four to six scenes on the home page, each one feature. Arc gets through seven features
   on one page; Chrome's carousels and Zen's five videos show where more becomes noise.
4. **Text beside the scene states one fact.** A heading of a few words and one sentence of what happens, mirrored to
   the other side in Arabic. The sentence matches the frame the reader sees (Arc, Opera).
5. **Drawn in HTML and CSS, not video.** The window is HTML (as `site/lib/scenes.mjs` draws it; that file was
   uncommitted in the working tree on 2026-12-13), so it is sharp at any size, follows light and dark, mirrors right to
   left by itself, can be translated, and weighs kilobytes. Firefox's whole page is 1.0 MB with its drawn window; Zen's
   with its recorded one is 28.8 MB.
6. **Show SShield with a before and after on one page.** One real-looking page with its ad slots, then the same page
   with them gone and the count in the SShield button, as Brave's slider and Safari's Privacy Report do, without naming
   anyone. The panel lists real kinds of blocked hosts, as Safari's does.
7. **Motion only through `transform` and `opacity`.** Driven by `animation-timeline: view()` or `scroll()` where the
   browser supports it, by an `IntersectionObserver` that sets a class where it does not (section 5).
8. **Reduced motion shows the final frame.** Every moving rule sits inside `@media (prefers-reduced-motion:
   no-preference)`; the static styles are the last frame of each scene. Apple (33 rules) and 1Password (39) handle it;
   Zen, Opera, Vivaldi and Cloudflare have none, and that is the gap to avoid.
9. **The page is complete without JavaScript.** Every word and every scene's final frame is in the HTML. Twelve of the
   thirteen pages tested with scripts off pass this; Sadim's must too.
10. **Weight budget.** The home page stays under 1 MB on the wire after a full scroll, on desktop and on a phone. That
    is lighter than every page studied except 1.1.1.1 and level with Firefox. Pictures that are photographs (none are
    planned) would be AVIF with a WebP fallback, as Apple does.
11. **A section index that follows the reader** (Arc's sticky row, Chrome's bar) is optional; if used, it is a plain
    sticky list of links that marks the section in view with a 1 px line, and it mirrors in Arabic.

## 4. What Sadim's site avoids

- **Scroll-jacking and smooth-scroll libraries.** None of the eleven vendors takes over the wheel; neither does Sadim.
  No Lenis, no Locomotive Scroll, no snapping that fights the reader.
- **Autoplay video and scrubbed video.** Zen sends 28.8 MB to a phone; Chrome adds 10 MB as you scroll; Apple's
  scrubbed scene stalled a headless browser. Sadim's scenes are drawn, so there is no video to send.
- **Gradients, glows and shadows.** Opera's and Firefox's gradients, Proton's glows and Safari's gradient cards are
  decoration. Sadim's rule is no gradients or glows on the site. The current site still has the `.glow` stage behind
  the hero and the download section (`site/assets/site.css`, allowed by the `noGlow` exception in
  `site/tests/build.test.mjs`); under this rule both go.
- **3D and photoreal renders.** Apple's turning laptop needs renders, video and a canvas. A browser is flat; it is shown
  flat.
- **Counters and hype numbers.** Vivaldi's large "trackers blocked" total, Safari's "+35%", Chrome's percentages. The
  current site's `[data-count]` count-up and the word-by-word `[data-type]` effect (`site/assets/motion.js`) go: a
  number appears as it is, inside the scene where the browser would show it.
- **Mascots, cartoon illustrations, stock photos, logo walls, quotes, analyst badges.** Brave, Firefox, Opera,
  1Password and Vivaldi all spend sections on these; none of it shows the product.
- **Naming other products** (Brave's tabs per browser, Safari's table). Never on Sadim's pages.
- **Carousels and pop-ups.** Chrome's carousels hide most of their cards; Opera's survey covers the content.
- **Parallax** (1.1.1.1's arcs): it moves things that are not the product.

## 5. Is an animation library needed?

No. The evidence:

- **What the vendors use it for is small.** Only Chrome loads GSAP, and on the page it drives two ScrollTriggers: a
  pinned headline and a scrubbed scale of the window. A sticky element and `animation-timeline: view()` on a
  `transform: scale()` keyframe express both. Brave's and Chrome's Lottie and 1Password's Rive animate illustrations,
  which Sadim does not have. Apple's pinned scenes use its own code and `position: sticky`.
- **CSS scroll-driven animation is now in every major engine.** MDN's `animation-timeline` page (read 2026-12-13)
  marks it "Baseline 2026, newly available: since October 2026, this feature works across the latest devices and
  browser versions". MDN's browser compatibility data (repository head of 2026-12-11) gives `animation-timeline`,
  `scroll()`, `view()` and `view-timeline` as Chrome and Edge 115, Firefox 159, Safari 26 (iOS the same). Can I use
  (read 2026-12-13, usage from StatCounter, November 2026) gives `animation-timeline: view()` and `scroll()` 90.07% of
  global use.
- **Firefox is no longer behind a flag.** Firefox 159, released 2026-10-27, turned scroll-driven animations on by
  default (MDN, "Firefox 159 release notes for developers", Firefox bug 1324602; Mozilla's own release notes say the
  same). Before 159 they were behind the preference `layout.css.scroll-driven-animations.enabled`, on by default only
  in Nightly. The brief's premise ("Firefox behind a flag") was true before 2026-10-27 and is out of date on 2026-12-13.
- **Sadim itself is the exception.** Sadim builds on Firefox ESR 153 (`upstream.txt`: 153.9.0esr), which predates 159,
  so in Sadim the preference is off and the site's scroll timelines do not run. Sadim users see the
  `IntersectionObserver` path until the move to ESR 175 (ESR 175.0 ships 2027-06-29, `docs/ARCHITECTURE.md`), unless
  the owner decides to turn the preference on in Sadim `[CONFIRM]`. Turning it on in an ESR that predates the fixes
  that shipped with 159 is not recommended here.

So the site uses CSS with a small fallback:

- In CSS: the scroll-driven rules sit inside `@supports (animation-timeline: view())` and inside
  `@media (prefers-reduced-motion: no-preference)`. Give each scroll-linked animation a duration (MDN's own examples
  use `animation: name 1ms linear`) and declare `animation-timeline` after the `animation` shorthand, which resets it.
- In JavaScript: if `CSS.supports("animation-timeline: view()")` is false and motion is allowed, an
  `IntersectionObserver` sets a class when a scene enters, and CSS transitions `transform` and `opacity` to that state.
  This is what `site/assets/motion.js` does now for reveals; it grows by a few lines, not by a library.
- Without JavaScript, or with reduced motion, the reader gets the final frame.

## 6. Do the product pictures need shadows or gradients?

At the edge of each window picture (pixel values read from the screenshots where marked, otherwise judged by eye):

| Site | How the window is separated from the page |
| --- | --- |
| Chrome | A 1 px border (rgb 208, 210, 214) and a soft shadow that fades over about 19 px at the sides and none at the top |
| Brave | A 2 px dark frame (rgb 28, 28, 29) on a light grey page; no shadow |
| Arc | Neither border nor shadow: the screenshot's own wallpaper and rounded corners end against the white page |
| Vivaldi | The window's own frame on white; no added shadow (seen, not sampled) |
| Zen | The macOS window shadow, recorded inside the video, over a painting (seen, not sampled) |
| Safari | The Privacy Report panel keeps its macOS shadow (about 22 px) and a 1 px line, because that shadow is part of the real panel |
| Firefox | A drawn window with a light frame over the purple background (seen, not sampled) |

A shadow is common but not needed: Brave, Arc, Vivaldi and Firefox separate the window without one, by a line, a frame
or a change of tone. Recommendation for Sadim, whose site allows no gradients or shadows:

- The window gets a 1 px line in the site's line colour and sits on a page tone that differs from the window frame's
  tone (light and dark each checked for contrast of the line, 3:1 against the page where it is the only edge).
- Panels drawn inside a scene (the SShield panel, a menu) get the same 1 px line and the page's surface with no
  shadow, as `docs/DESIGN.md` already specifies for the new tab's engine menu ("8 px radius, 1 px line, the page's
  surface, no shadow"). Firefox draws a shadow under its panels on some systems; leaving it out of the site's drawing
  is a small, deliberate departure, the same one the browser makes.
- No gradient anywhere in a scene. A page shown inside the window (the before and after for SShield) is drawn in flat
  tones.

## 7. Limits of this study

- One visit per page on one day, from one network, in headless Chromium without a GPU. A page can serve other content
  to other regions, browsers or visitors (for example A/B tests).
- The scroll was ten steps of 600 or 500 px with 700 ms each; slower or faster scrolling can show other frames, and
  long pages (Apple's product page is 37,000 px tall) were seen only in their first 5,000 to 7,200 px.
- Cookie banners: the script dismissed Cloudflare's ("Reject All"); 1Password's stayed on screen; the others showed
  none to a US-English visitor.
- Library detection reads script URLs, globals and known strings in script bodies. A library that is renamed and
  minified beyond those strings would be missed; the computed `animation-timeline` check does not depend on that.
- Weight counts bytes on the wire during the visit. Video that a page streams later, or only on play, is not in it.
