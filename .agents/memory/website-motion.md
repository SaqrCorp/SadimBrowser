# The website's scroll scenes

Decision: owner, 2026-12-13 (the website rebuild, "scroll-driven scenes of Sadim's real interface").

- The home page (`site/`) tells each feature as a scroll scene: a drawing of Sadim's window in HTML and CSS
  (`site/lib/scenes.mjs`) that changes one step at a time as the step's text passes the middle of the screen. It is
  the one place the "no animation by default" rule in `docs/DESIGN.md` (Motion) does not apply; the browser's own
  motion rule is unchanged.
- How it moves: CSS `animation-timeline` with a named `view-timeline` per step, inside
  `@supports (animation-timeline: view()) and (timeline-scope: --a)`. Elsewhere `site/assets/motion.js` adds
  `js io` and an IntersectionObserver sets `s2`, `s3`, `s4` on the scene. No library.
- Only `transform` and `opacity` animate. The steps' text never fades (it failed contrast when it did).
- The markup is each picture's last step: parts that leave are `[data-out]` and drawn at opacity 0 by a static rule,
  so with reduced motion, without script or without scroll timelines the reader sees the final state.
- Sadim itself is on ESR 153, which has scroll timelines only behind `layout.css.scroll-driven-animations.enabled`,
  so Sadim's users get the IntersectionObserver path until a newer ESR. Turning that preference on is the owner's
  call (`docs/research/website-motion.md`).
- Budgets: Lighthouse mobile performance and accessibility at least 95 in both languages; at most 250 KB brotli per
  home page (HTML, styles, scripts, fonts), checked by `site/tests/build.test.mjs`.
- The pictures draw only what exists in Sadim or in an open pull request; a stand-in (an icon not yet on main) is
  named in the pull request that adds it. SShield's gold mark comes from `components/sadimshield/content/sshield-icon.svg`
  when that file exists (`OPTIONAL_CSS_IMAGES` in `site/build.mjs`), else the shield-check icon.
