// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The home page's stage after load (site.css, The stage's calm life; owner,
// 2026-12-17). The drawings act once on load in CSS alone; this marks the
// stage live so they keep a calm life (a few pixels of breathing, the site
// panel floating, the story of what it stopped coming round again), and
// shows the pause button that stops it (WCAG 2.2.2). The stage is live only
// while it is on screen, the tab is shown, the reader has not asked for
// reduced motion and has not pressed pause; otherwise every part rests where
// it ended. Without this script nothing moves after load.

(() => {
  const stage = document.querySelector("[data-stage]");
  if (!stage || !("IntersectionObserver" in window)) return;
  const button = stage.querySelector("[data-motion-toggle]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let seen = true;
  let paused = false;

  function sync() {
    button.hidden = reduce.matches;
    button.toggleAttribute("data-paused", paused);
    button.setAttribute("aria-label", paused ? button.dataset.play : button.dataset.pause);
    stage.toggleAttribute("data-live", seen && !paused && !document.hidden && !reduce.matches);
  }

  button.addEventListener("click", () => {
    paused = !paused;
    sync();
  });
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    sync();
  }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  reduce.addEventListener("change", sync);
  sync();
})();
