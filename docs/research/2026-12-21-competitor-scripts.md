# What the four sites actually ship, in files (scraped 2026-12-21)

Scraped 2026-12-21 from the four home pages, saved under /workspace/competitor-scrape/ (this machine, not in the repo). One directory per site:
`<site>/` holds every script the page asks for, `deep-*` holds the chunks those bundles name, `inline/` holds the
inline blocks, `fonts/` the faces, `json/` the Lottie files. `scrape.json` is the per-file manifest (URL, path, bytes)
and `analysis.json` the library and config sweep.

| site | scripts | script bytes | inline blocks | faces | face bytes | libraries found | motion config recovered |
| --- | --- | --- | --- | --- | --- | --- | --- |
| zen | 5 | 14,876 | 6 (7,396 bytes) | 20 | 279,984 | none: no GSAP, no Lottie, no Rive, no Lenis, no Three | none in script: the five inline blocks only bind clicks (5 x addEventListener("click")). Its hero motion is a `<video>`, so there is no config to recover |
| arc | 9 | 594,294 | 2 (340 bytes) | 17 | 1,109,460 | no named library; 12 x requestAnimationFrame and 2 x canvas in its own bundles | an rAF loop drawing to canvas; no timings in configuration form |
| brave | 18 | 467,586 | 2 (2,599 bytes) | 24 | 548,788 | lottie-player (a web component) | five Lottie files, table below |
| dia | 22 | 985,411 | 1 (45,518 bytes) | 13 | 1,762,852 | Lenis (in `_app-65eeaeaf2a4475ad.js`) | durations .2 to 1.6 s and ease/easeOut in the bundle; the Lenis instance's own config is not in the bundle text |

## Brave's five Lottie files, read from the JSON

All 60 fps, all 740x836, all looping panels.

| file | seconds | frames | layers | bytes |
| --- | --- | --- | --- | --- |
| built-in-security.json | 6.50 | 0-390 | 39 | 253,254 |
| switching-is-easy.json | 7.27 | 5-441 | 15 | 470,932 |
| web-without-annoyances.json | 10.00 | 0-600 | 93 | 970,428 |
| unparalleled-privacy.json | 10.80 | 0-648 | 35 | 112,197 |
| brave-saves-battery.json | 11.53 | 0-692 | 2 | 1,089,495 |

## What this means, stated plainly

- Nobody in the four uses a timeline library. There is no GSAP, no ScrollTrigger, no Framer Motion anywhere in the
  files: a grep for those names across every downloaded byte returns nothing.
- Two of the four carry their motion as prerendered media: zen a video, brave five Lottie files at 60 fps and 6.5 to
  11.5 seconds each, one of them nearly a megabyte.
- Arc draws with a requestAnimationFrame loop on a canvas.
- Dia smooths scroll with Lenis and animates UI with CSS transitions of .2 to 1.6 s.
- So the life on these pages is either prerendered (video, Lottie) or a per-frame loop (canvas). It is never a CSS
  transition doing the work of a hero.

## Licensing note

These files are other companies' code and artwork. They are on disk for inspection only and must not be copied into
this repository or served from our site.
