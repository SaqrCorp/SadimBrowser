# Research: motion graphics for the site, against the best explainers

Written 2026-12-19 for the pull request that adds this study, the shared rules in `docs/design/MOTION-GRAPHICS.md`
and three samples in `docs/design/motion-samples/`. The owner finds the site's motion graphics weak: outline
wireframes with a little motion. He wants explainers in the class of Kurzgesagt's, in Saqr's own look, simple and
mature, and every picture right in light and dark. Nothing on the site changes here: the samples are files to judge,
not a build.

Every claim about another studio or site names its source or the run it comes from; every claim about Sadim names the
file. Ideas are taken, never copied: the samples hold no other studio's drawing or code.

## 1. How this was done

- **Today's site.** A local build of `main` at 16e5252, English, light and dark, in Playwright's Chromium at 1216 by
  728, recorded at 30 fps while each of the home page's three feature scenes played. The `count` clip was read frame
  by frame.
- **Examples.** Each one watched in the same Chromium: videos played and sampled into contact sheets with FFmpeg
  6.1.1, web pages scrolled with their transfer counted, and each making-of read. Frames stayed outside the
  repository.
- **Samples.** Inline SVG and a small timeline engine (`motion.js`), stepped frame by frame by `render.mjs` and
  encoded with FFmpeg's libx264.
- **Bytes.** Brotli at quality 11 in Node 24, the way `site/tests/build.test.mjs:1736` weighs the home page.

## 2. What is wrong today

The three feature scenes are `requests`, `tabs-fold` and `relays` (`site/drawings/`, `docs/design/ILLUSTRATIONS.md`
section 10). Each is a 560 by 480 outline drawing around a slot for the browser's real screenshot, and the first also
plays the `count` clip of the site panel. Stills and recordings of each are in section 5.

### 2.1 Craft

- **Nothing leads the eye.** Every shape is the same 3 px steel outline over the same 10% tint. The violet that
  carries the meaning is a line of the same weight, so the meaning barely outranks the frame around it.
- **Icons, not illustration.** The glyphs are the interface's icon set drawn large. They read as UI, not as a picture
  of an idea.
- **Empty frames.** Without its screenshot, each scene is a window outline around a hole. The drawing holds no idea of
  its own.
- **Two languages in one picture.** A full colour screenshot sits inside a two colour sketch, at a different scale
  from the drawn window around it.
- **Fake depth.** The lit trapezoid floors under `changes` and `download` draw a perspective that the flat line has
  nowhere else.

### 2.2 Does each scene explain its idea

| Scene | The idea | What it shows | Explains |
| --- | --- | --- | --- |
| `requests` and `count` | SShield stops what a page asks for before it loads | The ads and trackers drawn already on the page, then struck through one by one while the clip counts beside them. That says they loaded and were crossed out afterwards, the opposite of the idea. Nothing travels, and two things move at once | No |
| `tabs-fold` | One switch moves the tabs between the strip and a sidebar, and spaces keep their own tabs | Arrows instead of motion: the chosen tab never moves, the arrow back points at the wrong tab, and there are no spaces | Partly |
| `relays` | Tor sends the request through three relays, and the site sees the last one, not you | A zigzag like lightning, drawn before the relays it joins, ending at your own window. No site, and nothing about what the site sees | No |

### 2.3 Pacing

- Every beat is the same arrival: a fade and a 1rem rise, 320 ms after the one before (`data-step`,
  `docs/design/ILLUSTRATIONS.md` section 10). A line rises into place instead of drawing along its way.
- The payoff (the shield filling, the tab arriving, the path reaching the window) weighs the same as every beat before
  it, so the story has no end.

### 2.4 Consistency

- The drawn windows are 540, 380 and 374 units wide in three scenes of the same 560 units, so the product changes size
  from row to row.
- Right to left is a second, mirrored file for each drawing: three scenes, six files.
- The `count` clip is a screen capture, not motion design: 920 by 820, 30 fps, 6.8 s, 63,992 to 77,511 B
  (`site/assets/clips/`). The panel's layout jumps as its list grows, the address and the headline are cut at the left,
  the panel's foot is cut off, and its text is about 6 px tall where the clip shows about 410 css px wide.

## 3. What the best explainers do

### 3.1 The Tor Project, "Tor Animation" (2015)

- **Watched:** the English HQ file, 137 s ([media.torproject.org](https://media.torproject.org/video/2015-03-animation/HQ/Tor_Animation_en.mp4),
  also on [YouTube](https://www.youtube.com/watch?v=JWII85UlzKw)).
- **Made by:** KAJART with Nima Fatemi, Karsten Loesing coordinating the translations, released 2015-03-17
  ([Tor blog](https://blog.torproject.org/releasing-tor-animation/), [KAJART](https://www.kajart.com/portfolio/tor-project-educational-animation-english/),
  [mrphs/tor-animation](https://github.com/mrphs/tor-animation): 6 subtitle files, `srtlint.py`, CC BY-NC-SA 4.0, no
  animation sources). Voiced in Arabic, English, Farsi, French, German and Spanish, subtitled in 20 languages, with a
  version without voice for new dubs. Voices were taken in only 11 languages because processing each costs money. The
  animation tools are not published (UNVERIFIED).
- **Measured:** HD English 99,769,103 B, HQ English 14,469,592 B; 35 subtitle cues; 10 cuts at an FFmpeg scene
  threshold of 0.35, a median shot of 3.4 s and one continuous stretch of 66 s.
- **In their words:** "Translate the text, not literally, but with focus on timing." The film's own line: "Tor secures
  your connection with three layers of encryption and passes it through three voluntarily operated servers around the
  world".
- **Take:** flat fields of colour; one ringed object leads the eye; shapes transform into the next idea instead of
  cutting; the onion's layers peel at each server.
- **Leave:** landmarks and a grey crowd: scenery that Sadim's pictures never draw.

### 3.2 Kurzgesagt

- **Watched:** "How to Make a Kurzgesagt Video in 1200 Hours", 2020-02-16, 407 s
  ([YouTube](https://www.youtube.com/watch?v=uFk0mgljtns)), and the studio's own page
  ([kurzgesagt.org](https://kurzgesagt.org/what-we-do?visit=videos)). Captions read from YouTube's player.
- **Made with:** Illustrator and After Effects, with Cinema 4D being tried at the time; narration by Steve Taylor,
  music by Epic Mountain. The stages: research, script, sketching (metaphors and transitions), illustration, narration, animation,
  music, sound. The narration sets the timing. Their storyboards and animatics are not shown (UNVERIFIED).
- **Numbers:** at least 1,200 hours a video, about 200 panels, 2 to 3 illustrators for 8 to 12 weeks, 2 to 3 animators
  for 8 to 10 weeks, about a dozen script drafts.
- **In their words:** "We try to think of visual metaphors, transitions between ideas, and decide which scenes need the
  most attention." And: "Writing is the bottleneck for our videos, and very hard to speed up."
- **Take:** flat shapes with no outlines, a light rim and a dark side for volume, one large subject a scene, a small
  palette. The idea is written before anything is drawn.
- **Leave:** the hours. Sadim's scenes are seconds long and must be made by one person in a day.

### 3.3 3Blue1Brown

- **Watched:** the Fourier series video ([YouTube](https://www.youtube.com/watch?v=spUNpyF58BY)).
- **Made with:** ManimGL, Grant Sanderson's own Python library on FFmpeg and OpenGL, LaTeX optional, scenes edited live
  from Sublime Text, cut in Final Cut, rendered in 4K
  ([How I animate 3Blue1Brown](https://3blue1brown.substack.com/p/how-i-animate-3blue1brown), 2024-10-12, and its
  [video](https://www.youtube.com/watch?v=rbu7Zu5X1zI), 3,220 s; [3b1b/manim](https://github.com/3b1b/manim);
  [manim demo](https://www.3blue1brown.com/lessons/manim-demo/)).
- **Method:** "anything can transform into anything"; a smooth ease, linear only when the motion is the data; colour as
  distinct hues or shades of one hue; one symbol coloured or flashed to point at it; labels fixed to the frame;
  "ninety nine scenes out of one hundred" are 2D.
- **In his words:** "pedagogically you want it to feel like a blackboard. Only go up to 3D if you really need to."
- **Take:** one colour means one thing; what is not in play is dimmed; things become the next thing.
- **Leave:** voice and length. A site scene has neither.

### 3.4 Stripe Connect

- **Read:** [Connect: behind the front-end experience](https://stripe.com/blog/connect-front-end-experience), Benjamin
  De Cock, 2017-06-19.
- **Made with:** the Web Animations API in code, custom cubic Bezier curves defined once, transform and opacity only,
  started by an IntersectionObserver once the animation is fully in view and then disconnected, decorative motion off
  under `prefers-reduced-motion`. "The whole Express animation is about 5KB all included: scripts, images, etc." On
  duration: "in most cases you'll want to stay under 500 milliseconds."
- **Watched:** stripe.com on 2026-12-19: a looping ribbon, a running counter and a marquee; 2,850 KB on load and 3,998
  KB after one scroll. The Connect page's hero is a still diagram.
- **Take:** a scene in code costs kilobytes, not megabytes; it plays when seen, once.
- **Leave:** loops. Today's stripe.com breaks its own 2017 advice.

### 3.5 GitHub's home page

- **Globe:** [How we built the GitHub globe](https://github.blog/engineering/how-we-built-the-github-globe/), Tobias
  Ahlin, 2020-12-21: three.js, every arc a real pull request, an SVG placeholder that crossfades to the globe in 600
  ms, quality lowered below 55.5 fps. Watched the post's 4.47 MB GIF; the globe is gone from github.com (2026-12-19).
- **Speed:** [Making GitHub's new homepage fast and performant](https://github.blog/engineering/user-experience/making-githubs-new-homepage-fast-and-performant/),
  2021-01-29: product animations are H.264 MP4 (`loop muted playsinline preload="none"`, the first frame as poster),
  played only while in view; scroll motion is a class that transitions opacity and transform (0.6 s, a 10 px rise);
  pictures are lossy WebP with transparency. Lazy videos saved "several megabytes". In their words: "only animate the
  transform and opacity properties, since these properties are easier for browsers to animate".
- **Illustration:** [How we illustrate at GitHub](https://github.blog/engineering/user-experience/how-we-illustrate-at-github/),
  Tony Jaramillo, 2021-02-04: art painted by João Ribeiro, model sheets, the lines of a git graph as the shape
  language, a triad palette and colour scripts: "we developed color scripts to treat the page as a narrative arc to
  carry the viewer throughout." How they handle reduced motion is not stated (UNVERIFIED).
- **Take:** a page's scenes share one palette and one shape language; video waits until it is seen.
- **Leave:** loops and a WebGL globe for a browser's site.

### 3.6 Apple, AirPods Pro: the counterexample

- **Watched:** [apple.com/airpods-pro](https://www.apple.com/airpods-pro/) on 2026-12-19: renders scrubbed by the
  scroll; 8,167 KB on load and 19,270 KB after one pass down the page.
- **How it is made:** a canvas that draws one of many stills for each scroll position
  ([CSS-Tricks](https://css-tricks.com/lets-make-one-of-those-fancy-scrolling-animations-used-on-apple-product-pages/),
  Jurn van Wissen, 2020-05-22): 148 frames, the first 31 KB; a page with several such scenes made 1,609 requests,
  55.8 MB and took 30.45 s. A reader's comment set 90 frames at 56 MB against a 3 s video at 1.92 MB. In their words:
  "loading hundreds of images will always result in a bloated page."
- **Leave:** all of it. Scroll scrubbing is banned on Saqr's sites (`docs/DESIGN.md`, Motion), and this is why.

### 3.7 What they share

1. **The idea is written first.** Kurzgesagt rewrites a script a dozen times; the Tor film translates for timing. A
   scene starts as one sentence.
2. **Fills, not outlines.** Flat shapes, a small palette, one large subject. Outlines are for icons.
3. **One colour, one meaning,** and what is not in play is dimmed (3Blue1Brown, Tor).
4. **Transform, do not cut.** The request becomes the next state; the tab travels; the layer peels.
5. **The web's rules hold.** Play when seen, play once, respect reduced motion, spend kilobytes (Stripe, GitHub).
   Apple shows the bill for ignoring them.

### 3.8 Runtimes weighed

| Runtime | File | Raw | Brotli |
| --- | --- | --- | --- |
| lottie-web 5.13.0 | `lottie_light.min.js` | 168,394 B | 40,345 B |
| lottie-web 5.13.0 | `lottie.min.js` | 305,704 B | 63,744 B |
| @rive-app/canvas 2.61.0 | `rive.js` | 689,067 B | 133,884 B |
| @rive-app/canvas 2.61.0 | `rive.wasm` | 2,438,421 B | 805,526 B |
| The samples' engine | `motion.js` | 9,154 B (5,215 B without comments and spaces) | 2,018 B |

Rive's script and WebAssembly come to 939,410 B, about 23 times Lottie's light player, and `rive.js` fetches its
WebAssembly from unpkg unless told otherwise (its own comment: the default path "works for testing only"). Lottie
needs After Effects and the Bodymovin export to author. Three scenes do not need either: a 2 KB engine on inline SVG
does the same work with the site's own tokens, in both schemes, with nothing fetched from another host.

## 4. The samples

Each is one HTML file in `docs/design/motion-samples/`, 1120 by 960 units, with no text, so the English and Arabic
versions differ only in direction. Each plays once and rests; its story is over within 5 s, and each clip holds the
last frame to 7 s. Open a file to play it; `?scheme=dark` and `?dir=rtl` show the other versions.

### 4.1 SShield stops what a page asks for before it loads (`sshield.html`)

A close crop of a Sadim window: the address field with its shield, and the page's edge.

| Time | Beat |
| --- | --- |
| 0.15 to 0.89 s | The page's own parts arrive in place, 80 ms apart, the site's arrive motion |
| 1.2, 1.9, 2.6 s | An ad, then two trackers, rush in from outside (440 ms, ease in). A violet shield rises on the page's edge 120 ms before contact, takes the hit and gives 8 units; the attacker squashes for 70 ms, falls back (600 ms) and dims to 40%. Each tracker looks at the page on the way in and away once stopped |
| 3.5 s | The shield in the address field fills violet and draws its check (360 ms). Rest from 3.92 s |

- **True to the product:** SShield checks a page's requests in Firefox's classifier pass, before the connection
  opens, and stops the ones its lists name (`docs/SHIELD.md` section 4.1). The field's shield is the identity block's
  Saqr "shield" (`theme/browser/themes/shared/identity-block/tracking-protection.svg`), and the state Firefox draws
  once it has blocked something on the page is Saqr's "shield-check" (`tracking-protection-active.svg`), so the scene
  ends on the check the browser draws. There is no count badge, as in `docs/SHIELD.md:401`.
- **Emphasis only:** the violet tint behind the field's shield (the browser draws none) and the shields on the page's
  edge, a metaphor for a check the reader never sees. `docs/SHIELD.md:401` keeps the browser itself free of any
  animation beyond the panel opening; this is the site explaining it.

### 4.2 Tabs above the address bar or in a sidebar, and spaces (`tabs.html`)

A Sadim window with its tabs above the address bar, under a two way switch.

| Time | Beat |
| --- | --- |
| 0.2 to 1.08 s | The pointer comes in and presses the sidebar side of the switch; the knob answers in 150 ms, as a control does |
| 1.26 s | The tabs fly into the sidebar one after another (90 ms apart, 520 ms each, the drop settling), passing under the toolbar; the page makes room and the address bar rises to the top, where it stays in both layouts |
| 1.98 s | The spaces arrive at the sidebar's foot |
| 2.88 s | The pointer picks the second space; its disc moves in 150 ms and the sidebar swipes to that space's own tabs (420 ms). The pointer leaves at 3.5 s; rest from 3.8 s |

- **True to the product:** tabs above the address bar by default, the sidebar one switch away, spaces at the
  sidebar's foot from the second space on (`docs/DESIGN.md:71` to `75`, `tabs/`).
- **Emphasis only:** the switch above the window stands for Settings' choice and the menus that offer it; the pointer
  stands for the reader. The "+ New Tab" row is left out.

### 4.3 The private window through Tor (`tor.html`)

You, in the private window with Tor (its violet band and globe lock), a field of relays, and a site.

| Time | Beat |
| --- | --- |
| 0.3 to 0.88 s | Three relays of the field light up, 140 ms apart: the circuit |
| 0.9 s | Your request appears at the window's edge in three violet layers |
| 1.15 to 4.09 s | It hops relay to relay (600 ms a hop, 180 ms at each), the route drawing behind it. At each relay one layer peels and the relay keeps a violet disc |
| 4.09 s | The bare request reaches the site, whose visitor badge shows the last relay, not you. Rest from 4.49 s |

- **True to the product:** the Tor window runs the bundled tor in its own process and profile (`components/tor/`);
  tor's circuit has three relays and three layers, one removed at each, as the Tor Project's own film says (3.1); the
  site sees the exit relay's address.
- **Emphasis only:** the "you" badge on the window and the visitor badge on the site.

### 4.4 How they are built

- **Fills from tokens.** `scene.css` names the site's and the browser's colours as `light-dark()` pairs: the plate
  (the site's tint), the browser's frame, deck, page and muted surfaces, ink, muted ink, steel and violet. One file
  draws both schemes.
- **One colour, one meaning.** Violet is what Sadim does for you or what you chose (the shields, the check, the knob,
  the chosen tab, the circuit). Steel is the product's own parts and the page's content. Muted ink is outsiders (the
  ad, the trackers). A space keeps its own colour, as in the product. What is done is dimmed.
- **Saqr Icons glyphs** at their own stroke (1.75 on the 24 grid, square caps, mitred joins), scaled as a group.
- **The engine** (`motion.js`, 2,018 B brotli) steps a list of tweens `[part, at, duration, curve, values]` over
  transform, opacity, a stroke's drawn length and a position along a path. Its curves are the site's ease out and
  standard, an ease in, and `settle`, which passes its mark by 2.5% at 80% of its time and comes back, for things that
  land in a scene, never a control.
- **The markup is the last frame.** Without script, with reduced motion and at rest the reader sees the same picture;
  the engine warns when a timeline ends anywhere else, and `render.mjs` stops on the warning.
- **When it plays:** as the site's stories (`site/assets/prefs.js:93` to `133`): once 60% of it shows, or 60% of the
  screen where it is taller, then again only after none of it has shown.
- **Right to left:** `?dir=rtl` mirrors the world with `matrix(-1 0 0 1 1120 0)`; the check and the pointer keep their
  side (`data-keep`).
- **Clips:** `render.mjs` steps the page at 30 fps in Chromium and encodes H.264 (yuv420p, CRF 23, `-tune animation`,
  no audio track, faststart), keeping the last frame as PNG and WebP.

### 4.5 What they cost, and how they fit

Clips and stills, as `render.mjs` writes them (MP4 B / WebP B):

| Sample | Light, English | Light, Arabic | Dark, English | Dark, Arabic |
| --- | --- | --- | --- | --- |
| SShield | 70,641 / 10,522 | 69,790 / 10,610 | 68,979 / 9,576 | 67,884 / 9,562 |
| Tabs | 52,855 / 7,026 | 57,002 / 7,112 | 50,593 / 6,678 | 51,175 / 6,666 |
| Tor | 52,827 / 11,492 | 52,816 / 11,534 | 45,766 / 9,756 | 46,158 / 9,636 |

The largest clip is 35% of the site's 200,000 B cap for a clip and the largest still 10% of its 120,000 B cap for a
picture (`site/tests/build.test.mjs:1753` to `1779`). At CRF 20 the SShield clip grows to 85,743 B and at CRF 30 it
shrinks to 48,307 B; the resting frame looks the same at both, and 23 sits between.

The same scenes drawn in the page, brotli at quality 11, comments and spaces taken out:

| Part | Brotli |
| --- | --- |
| SShield's SVG and timeline | 1,748 B |
| Tabs' SVG and timeline | 1,933 B |
| Tor's SVG and timeline | 1,739 B |
| The engine, once a page | 2,018 B |
| The class rules | 187 B |
| All three with one engine, as one block | 6,844 B |

The home page may transfer 250,000 B (`site/tests/build.test.mjs:1736` to `1751`); `main` today weighs 227,712 B in
Arabic and 227,198 B in English, leaving 22,288 B and 22,802 B. Today's three drawings weigh 1,291 B (1,359 B right to
left), so the samples add about 5.5 KB and leave about 16.8 KB.

What the three feature rows fetch today, English light at the widest size: the `count` still 34,908 B and clip
72,895 B, the tabs screenshot 92,480 B and the Tor window's 30,432 B, 230,715 B in all. The samples as clips fetch
176,323 B of video and 29,040 B of stills; drawn in the page, 6,844 B.

Two ways to ship them:

- **Drawn in the page (recommended).** Sharp at every size and density, both schemes from one file, about 6.8 KB. The
  site's policy has `script-src 'self'` (`site/build.mjs:67`), so each timeline goes in a file beside the engine
  rather than an inline script; the engine reads the page's `dir` instead of `?dir=`, and the build writes the mirror
  into the Arabic page so it holds without script. The site's motion test lets no script animate
  (`site/tests/build.test.mjs:815` to `820`: no `requestAnimationFrame`, IntersectionObserver only in `clips.js` and
  `prefs.js`), so the rule must name the engine as the one script that may, `prefs.js`'s observer starts a scene in
  place of the engine's own, and a new check reads each timeline: every tween ends by 5,000 ms and nothing repeats.
- **As clips.** No engine and no new test: the files already fit `<video class="clip-video" ...>`
  (`site/tests/build.test.mjs:1053`) with one file for each language and scheme. `site/assets/clips.js:23` plays every
  clip at 1.25 times speed, which suits a screen recording; these are timed at normal speed, so they need a rate of
  their own or their beats come out a fifth shorter.

### 4.6 Rules the samples break

| Rule | Where | What the samples do | Why |
| --- | --- | --- | --- |
| One keyframe, `arrive`; beats only rise or fly in | `docs/DESIGN.md:131` to `147`, `site/tests/build.test.mjs:761` to `766` | Travel, squash, settle, pop, dim, draw and swipe, from a script | Arrival alone cannot show a cause and its effect; the idea is in the movement |
| No script animates | `site/tests/build.test.mjs:815` to `820` | `motion.js` steps the frames with `requestAnimationFrame` and watches its scene with its own IntersectionObserver | A timeline in script lets one SVG tell a story with several moving parts. On the site `prefs.js` would start it, and the rule would name the engine as the one script that animates |
| Opacity and transform only | `docs/DESIGN.md:151` | The Tor route draws its stroke (`stroke-dashoffset`), a paint property | The route shows where the request went. Inside an inline SVG a transform or opacity change is not handed to the compositor either: the browser repaints the changed area, so the real limit is the scene's size and its number of moving parts |
| No overshoot (the browser's rule; the site's curves have none) | `docs/DESIGN.md:107` to `108` | `settle` passes its mark by 2.5% | Weight on landing. Capped, in scenes only, never on a control |
| Four colours, outline drawings | `docs/design/ILLUSTRATIONS.md` sections 3 and 4 | Flat fills in the site's and the browser's tokens; outlines only for glyphs and the route | Fills let one subject lead; the frame's own tokens make the window read as Sadim's |
| A site drawing has no script, weighs at most 4 KB and leaves a slot for a screenshot | `docs/design/ILLUSTRATIONS.md` section 10 | A timeline script; 4.6 to 5.8 KB of SVG without comments and spaces (1.7 to 1.9 KB brotli with its timeline); no screenshot | The scene explains; the screenshot proves, beside it or on the features page `[CONFIRM]` |
| A drawing that points a way has a second file for right to left | `docs/design/ILLUSTRATIONS.md` section 10 | One file, mirrored when it runs | Same picture as a mirrored file, half the files |

Not broken: each story ends within 5 s, nothing loops, reduced motion and no script show the last frame, and nothing
moves on hover or with the scroll. The pointer and the emphasis in 4.1 to 4.3 are devices of the explainer, named
there.

## 5. Today beside the samples

Each still links to its clip. Today's are recordings of the live build's feature rows, not site files.

| Story | Today, light | Sample, light | Today, dark | Sample, dark |
| --- | --- | --- | --- | --- |
| SShield | [![Today: requests and count, light](https://backend.blacksmith.sh/api/attachments/01a28c75-109d-70ea-8cea-663e4ca1d0b3.fa9fba561c34301e)](https://backend.blacksmith.sh/api/attachments/01a28c56-36c2-71ff-b6f5-5901b9f4e39c.9fcc40dbff7558a1) | [![Sample: SShield, light](https://backend.blacksmith.sh/api/attachments/01a28c75-526b-7256-9a1b-1a4a2b67cbc7.53f8b80bfa0f78e5)](https://backend.blacksmith.sh/api/attachments/01a28c75-4e0a-720b-b245-f367e63f1aac.a8e02d274c6fbaa4) | [![Today: requests and count, dark](https://backend.blacksmith.sh/api/attachments/01a28c75-1b9d-707f-a3bc-e69acf6ce5c4.f20215b6e5021981)](https://backend.blacksmith.sh/api/attachments/01a28c75-1741-7219-bb70-bbdbe465c463.ad40c1299bbf10af) | [![Sample: SShield, dark](https://backend.blacksmith.sh/api/attachments/01a28c75-5d72-717a-be1b-efe2469dfe4f.76be528d73e5bccc)](https://backend.blacksmith.sh/api/attachments/01a28c75-5913-70cb-86c6-8eea51ff8150.18dcedb3b57b6b9c) |
| Tabs and spaces | [![Today: tabs-fold, light](https://backend.blacksmith.sh/api/attachments/01a28c75-2740-7351-8b89-48d6816204de.41a9a23d2fbe0ab6)](https://backend.blacksmith.sh/api/attachments/01a28c75-2225-73fb-8067-a54538e1f66d.35f154246b9e00de) | [![Sample: tabs, light](https://backend.blacksmith.sh/api/attachments/01a28c75-7332-7082-a1ec-c0101145dc53.aa79bac37134b772)](https://backend.blacksmith.sh/api/attachments/01a28c75-6e9b-71de-9a71-5fa109ee2455.fa521038eedf53ea) | [![Today: tabs-fold, dark](https://backend.blacksmith.sh/api/attachments/01a28c75-31ee-7023-9095-5c2430b5c000.958cbffb8614537d)](https://backend.blacksmith.sh/api/attachments/01a28c75-2d6e-70aa-b505-ff27ba609e99.ce8cabaef81c4609) | [![Sample: tabs, dark](https://backend.blacksmith.sh/api/attachments/01a28c75-7f28-72c0-bd72-0e034619a433.28ac306e93cea231)](https://backend.blacksmith.sh/api/attachments/01a28c75-7ac1-71b2-a10b-33e50855005f.e1734778af535308) |
| Tor | [![Today: relays, light](https://backend.blacksmith.sh/api/attachments/01a28c75-3c9f-7266-9ab5-9ae5a831c162.7f554164ff7bb264)](https://backend.blacksmith.sh/api/attachments/01a28c75-3839-70c8-9cb4-3d943097efa0.bc682fac936b9042) | [![Sample: Tor, light](https://backend.blacksmith.sh/api/attachments/01a28c75-9642-7135-87d7-08f5fac1c2bc.d89f414951592f3f)](https://backend.blacksmith.sh/api/attachments/01a28c75-8fd2-7132-bd15-e49a30e03ac3.dadab54db9bb78b2) | [![Today: relays, dark](https://backend.blacksmith.sh/api/attachments/01a28c75-4728-7379-9fe5-809559ea5925.af5d4a955fbc07aa)](https://backend.blacksmith.sh/api/attachments/01a28c75-42f7-7288-bc4c-84c4148cee81.b3fbb3b09d305a8f) | [![Sample: Tor, dark](https://backend.blacksmith.sh/api/attachments/01a28c75-a1c3-7277-8cfa-30bdc4abe856.c857ffd7b66d8998)](https://backend.blacksmith.sh/api/attachments/01a28c75-9c68-70cc-8858-ace5860eb2ce.3a420e4a69c233cc) |

Right to left, light:

| SShield | Tabs and spaces | Tor |
| --- | --- | --- |
| [![Sample: SShield, right to left](https://backend.blacksmith.sh/api/attachments/01a28c75-683a-711c-9189-af3ac2796afe.a003f775c302a769)](https://backend.blacksmith.sh/api/attachments/01a28c75-63c6-7131-bb72-edac25ef885d.a0aa4ef6c633d349) | [![Sample: tabs, right to left](https://backend.blacksmith.sh/api/attachments/01a28c75-89d0-703e-8858-199b65a5c498.de60578848789c3f)](https://backend.blacksmith.sh/api/attachments/01a28c75-8542-7002-8e2c-0e8519322d6f.707759b714dbcb61) | [![Sample: Tor, right to left](https://backend.blacksmith.sh/api/attachments/01a28c75-ac4c-7328-b9bf-31b7551cbe73.2eeba17643e0179d)](https://backend.blacksmith.sh/api/attachments/01a28c75-a7f8-7358-b88c-691fefd1dbe1.469635798286e3ba) |

## 6. Recommendation

1. Review `docs/design/MOTION-GRAPHICS.md`; once agreed, take it upstream to SaqrCorp/Wasl's
   `SAQR_AGENT_INSTRUCTIONS.md` and SaqrCorp/saqrcorp.github.io, and change `docs/DESIGN.md` (Motion),
   `docs/design/ILLUSTRATIONS.md` (section 10) and the site's motion test to match.
2. Ship the three scenes drawn in the page, in place of `requests`, `tabs-fold` and `relays`, with the changes in 4.5.
   `[CONFIRM]` drawn in the page or as clips.
3. Move the real screenshots and the `count` clip to the features page, where they prove what the home page explains.
   `[CONFIRM]`
4. Redraw the stage's `trackers` and `stack` in the same fills next, so the home page speaks one language.

## 7. Sources

- The Tor Project: [Tor Animation, English HQ](https://media.torproject.org/video/2015-03-animation/HQ/Tor_Animation_en.mp4),
  [YouTube](https://www.youtube.com/watch?v=JWII85UlzKw), [release post](https://blog.torproject.org/releasing-tor-animation/),
  [subtitles repository](https://github.com/mrphs/tor-animation), [KAJART](https://www.kajart.com/portfolio/tor-project-educational-animation-english/).
- Kurzgesagt: [How to Make a Kurzgesagt Video in 1200 Hours](https://www.youtube.com/watch?v=uFk0mgljtns),
  [what we do](https://kurzgesagt.org/what-we-do?visit=videos).
- 3Blue1Brown: [Fourier series](https://www.youtube.com/watch?v=spUNpyF58BY),
  [How I animate 3Blue1Brown](https://3blue1brown.substack.com/p/how-i-animate-3blue1brown) and its
  [video](https://www.youtube.com/watch?v=rbu7Zu5X1zI), [manim](https://github.com/3b1b/manim),
  [manim demo](https://www.3blue1brown.com/lessons/manim-demo/).
- Stripe: [Connect: behind the front-end experience](https://stripe.com/blog/connect-front-end-experience).
- GitHub: [the globe](https://github.blog/engineering/how-we-built-the-github-globe/),
  [the fast home page](https://github.blog/engineering/user-experience/making-githubs-new-homepage-fast-and-performant/),
  [how we illustrate](https://github.blog/engineering/user-experience/how-we-illustrate-at-github/),
  [the globe GIF](https://github.blog/wp-content/uploads/2020/12/102573836-33a1fb80-40a4-11eb-8c77-e2d328f0a570.gif).
- Apple: [AirPods Pro](https://www.apple.com/airpods-pro/);
  [CSS-Tricks on scroll scenes](https://css-tricks.com/lets-make-one-of-those-fancy-scrolling-animations-used-on-apple-product-pages/).
- Runtimes: lottie-web 5.13.0 and @rive-app/canvas 2.61.0 from npm, weighed 2026-12-19.
