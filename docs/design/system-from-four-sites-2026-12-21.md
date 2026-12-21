# What the four browser sites are built with, and the numbers they use

Read on 2026-12-21 from the served HTML and the served CSS, not from screenshots. Geometry is measured in the shipped
browser, headless, DPR 1, from getBoundingClientRect after the page settled: 1440x900 for the desktop column and
480x814 for the narrow column, because 480 CSS px is the narrowest a real Sadim window goes. Anything narrower needs
device emulation and is not in this document.

## What produces them

| site | built with | the thing that moves |
| --- | --- | --- |
| zen-browser.app | Astro, per-component script chunks, Tailwind v4 with its scale as CSS variables (--text-6xl: 3.75rem) | a video in the hero: the first figure at 480 is a VIDEO element, 436x293 |
| arc.net | Next.js, one 67 KB stylesheet, --display-size and --title-leading tokens | canvas (7 references), not CSS transitions |
| brave.com | server-rendered, one minified 431 KB stylesheet plus a fonts sheet | Lottie (16 references) |
| diabrowser.com | Next.js, one 282 KB stylesheet, html font-size 62.5% | Lenis smooth scroll, Lottie (11), and a full-bleed hero image or video: 1334x651 at 1440, 468x814 at 480 |

Not one of the four gets its life from a CSS transition. Two use a video hero, two use Lottie, one a canvas, one smooth
scroll. That is the first decision this changes for us.

## The type, as measured

| site | h1 at 1440 | line-height | letter-spacing | weight | h1 width | h1 at 480 |
| --- | --- | --- | --- | --- | --- | --- |
| zen | 128px | 128px (1.00) | normal | 600 | 828 | 48px / 48px |
| arc | 76px | 86.6px (1.14) | -4.33px (-0.057em) | 600 | 535 | not measured |
| brave | 80px | 75px (0.94) | -1.6px (-0.02em) | 500 | 1270 | 54px / 50px |
| dia | 29px, its hero is media and the h1 is not the display type | 32px (1.10) | -1.16px (-0.04em) | 500 | 1334 | 28px / 30.8px |

Three of the four set the display line at or under 1.0, and all tighten tracking as the size grows. Our headline is
1.45 in Arabic and looser in English.

## Their scales, from the stylesheets

- zen: 12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 128 px; spacing unit 4 px; containers 640, 768, 1024, 1280, 1536.
- brave: 18, 20, 24, 30, 40, 70, 80, 100 px; containers 1266 to 1270 as measured.
- dia: root 10 px, so its rem scale is 10, 11, 14, 16, 18, 20, 22, 24, 48 px; containers 600, 620, 800, 900, 1000, 1200.
- arc: 11.5, 12, 13, 15, 16, 17, 18, 20, 22 px for text, and a display clamp of 48px rising to 64px with the viewport,
  leading 1.14, tracking -0.057em.

## The rhythm

| site | first section at 1440 | its padding | at 480 |
| --- | --- | --- | --- |
| zen | 1032 px, the fold is 900 | 144 px top and bottom | 665 px, 48 px |
| arc | 560 px | 0 in the hero, 108.35 px on the sections under it | not measured |
| brave | 205 px for the headline block, 368 px for the one under it | 0, then 48 and 80.75 px lower down | 266 px |
| dia | 651 px | 0, the hero is full-bleed media | 814 px, the whole viewport |

Two of the four run the first section past the fold, and both do it with a video or a full-bleed picture inside it. The
two with a 200 to 560 px first block put the picture in the section under it.

## The figures

- zen: 1216 x 835 inside a 1280 container: the figure is the container's width, about 1.46 to 1.
- brave: 1401 x 387, which is 131 px wider than the 1270 text column on each side. The figure bleeds past the column.
- dia: 1334 x 651 at 1440 and 468 x 814 at 480: full-bleed, and on the narrow column the figure is the whole viewport.
- arc: no large hero figure in the measured page; it uses small marks, 63 to 100 px.

## The breakpoints, from their media queries

zen 640 / 768 / 1024 / 1280 / 1536. arc 641 / 800 / 1000 / 1100. brave 640 / 744 / 1024 / 1280 / 1536.
dia 600 / 768 / 800 / 1000 / 1200 / 1300 and more.

## What this settles for our page

1. The display line sits at 0.94 to 1.14 of its size, not at our 1.45, and the tracking tightens as the size grows. Our
   Arabic 1.45 is a paragraph rule that has been applied to a headline.
2. The first section is either taller than the fold with a video or a full-bleed picture in it, or a short 200 to 560 px
   block with the picture under it. Ours is neither: it is a headline and a button beside a still.
3. A figure is the container's width or wider, never narrower than the text column, and its caption belongs to the
   figure's block.
4. The motion is one thing, and it is video, Lottie or canvas, not a transition.
5. Our breakpoints should follow the same set: 640, 768, 1024, 1280, 1536.
