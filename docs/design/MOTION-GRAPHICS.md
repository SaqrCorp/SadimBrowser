# Motion graphics for Saqr's sites

**Adopted for Sadim's site, 2026-12-19 (Karim).** Sadim's home page draws its three feature scenes this way, and its
tests check sections 4 and 5 (see In Sadim, below). Once Karim has reviewed it for the other sites, this page goes
upstream to SaqrCorp/Wasl's `SAQR_AGENT_INSTRUCTIONS.md` and to SaqrCorp/saqrcorp.github.io; until then it binds
Sadim's site only. The research and the three samples behind it: `docs/research/2026-12-19-motion-study.md` and
`docs/design/motion-samples/`.

It covers the explainer scene: a short animated picture on a website that shows how something works. Interface
motion (a part arriving, a menu opening) keeps each site's own rules (Sadim's: `docs/DESIGN.md`, Motion). Screenshots
and screen recordings prove a feature; a scene explains it.

## 1. The idea

- **One scene, one sentence** a reader could repeat: "SShield stops what a page asks for before it loads". Write the
  sentence before drawing anything. A sentence that needs "and" is two scenes.
- **Show the cause moving.** Things travel, meet, stop and change state. An arrow never stands in for a motion.
- **The last frame says the sentence alone.** It is what reduced motion, no script, the poster and a glance show.
- **True to the product.** Every part maps to something the product does. Emphasis the product does not draw (a
  tint, a pointer, a metaphor) is allowed only when the scene's notes name it.

## 2. Look

- **Fills first.** Flat shapes; no outline round a fill, no gradient, shadow, texture or perspective. A line is for a
  route, a trail or an icon's glyph. A pointer may carry an edge in the page's colour so it shows on any surface.
- **Colours are the site's tokens**, as `light-dark()` pairs, and nothing else: the site's tint as the plate, the
  product's own surfaces (Sadim: frame, deck, page, muted), text and muted text, the primary and the accent. Check
  every scene in light and dark.
- **One colour, one meaning,** across every scene of a site. The accent (Sadim: violet) is what the product does for
  you or what you chose; the primary (Sadim: steel) is the product and the page's content; muted text is outsiders. A
  thing keeps its own colour where the product gives it one (a space). What is done, or not in play, is dimmed to 30
  to 40%.
- **One large subject.** Crop close to the part of the product that matters. One window a scene, at one scale.
- **Icons are Saqr Icons glyphs** at their own stroke (1.75 on the 24 grid, square caps, mitred joins), scaled as a
  group.
- **No text,** so one scene serves every language. Right to left mirrors the world; a check mark or a pointer keeps
  its side.

## 3. Timing

| Curve | Value | For |
| --- | --- | --- |
| Ease out | `cubic-bezier(0.215, 0.61, 0.355, 1)` | Arriving, landing, a reaction |
| Standard | `cubic-bezier(0.4, 0, 0.2, 1)` | Moving between places, a control's answer, the pointer |
| Ease in | `cubic-bezier(0.4, 0, 1, 1)` | Rushing into contact, leaving |
| Settle | `cubic-bezier(0.2, 0.6, 0.35, 1.15)` | Landing with weight: 2.5% past the mark and back. In scenes only, never on a control |
| Linear | `linear` | Only where the motion is the data |

- **Durations.** 150 ms for anything that acts as a control (a switch, a picked space); 70 to 120 ms for contact (a
  squash, a press); 500 ms to arrive; 300 to 800 ms to travel, the longer for a longer way.
- **Spacing.** Siblings 80 ms apart (the site's `--stagger`), 30 ms for a group that moves as one, up to 150 ms for a
  sequence meant to be counted. A beat repeats 500 to 800 ms after the last, at most three times.
- **One focal motion at a time.** The next beat may start in the last one's follow through, never during its main
  move. The payoff comes last, on its own: nothing else starts while it plays.
- **The pointer** moves on the standard curve, presses by shrinking to 86% for 90 ms and settling back, and leaves once
  the choice is made.

## 4. On the page

- **Plays once** when 60% of it shows, or 60% of the screen's height where it is taller; rests on its last frame; plays
  again only after it has left the screen and come back.
- **Done within 5 s,** or it needs a pause control (WCAG 2.2.2). No loops, no scroll scrubbing, no motion on hover, no
  sound.
- **Reduced motion and no script show the last frame** at once: the markup draws it.
- **The words beside a scene carry its meaning,** so the scene is hidden from screen readers; a scene that stands
  alone is one `role="img"` with a label.

## 5. Build and budget

- **Drawn in the page** (the default): inline SVG and one shared timeline engine. HTML layers move by transform and
  opacity only, which the compositor runs. Inside an inline SVG the browser repaints whatever changes, transform and
  opacity included, so a scene may also draw a stroke or move a part along a path; keep it to 30 named parts or fewer
  and no wider than its column. A clip path that never moves is allowed; an animated one is not.
- **Weight.** A scene's SVG and timeline at most 3 KB brotli, the engine at most 2.5 KB once a page, all of it inside
  the page's own budget (Sadim's home page: 250,000 B).
- **As a clip,** where script is not wanted: rendered from the same scene, never a screen recording. H.264, yuv420p,
  30 fps, CRF about 23 with `-tune animation`, no audio track, faststart; at most 200,000 B a file, one for each
  language and scheme; a WebP poster of the last frame at most 120,000 B; `muted playsinline preload="none"`, played
  at the speed it was timed for.

## 6. Before it ships

1. The sentence is written, and the last frame says it alone.
2. Light and dark, left to right and right to left, each watched to the end.
3. Each part maps to the product, and the notes name every emphasis.
4. One focal motion at a time, the story done within 5 s, the payoff last.
5. Reduced motion and no script show the last frame.
6. Within its bytes, measured.

## In Sadim

The home page's three features are scenes drawn in the page (Karim, 2026-12-19): `site/scenes/<name>.svg` is the
last frame, with notes that name every emphasis, and `site/scenes/<name>.js` is its timeline. `site/assets/motion.js`
is the engine, the one script on the site that animates; `site/build.mjs` joins it and the timelines into one
deferred script, and `scene()` in `site/lib/icons.mjs` puts a scene in its row and mirrors it for Arabic, keeping
each part marked `data-keep` on its side. `site/tests/build.test.mjs` runs each timeline as the engine does and
checks that every part ends where the markup draws it, that the story ends by 5,000 ms or its row has a pause control,
and the weights in section 5. `docs/DESIGN.md` (Motion) names the explainer scene as the way the site shows the
product working; the line drawings of `docs/design/ILLUSTRATIONS.md` section 10 stay for the rest of the site. No
scene ships as a clip.

Learned from the Tor Project's film, Kurzgesagt, 3Blue1Brown, Stripe and GitHub; Apple's scroll scenes show the
cost of ignoring section 4 (the study, section 3).
