// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The home page's clips (pages.mjs clip): each sits over the still of its
// last frame, which is all a reader sees without this script or with reduced
// motion. As a clip nears the screen it loads in the page's scheme (the
// system's, or the header's theme button), plays muted while it is on
// screen and stops when it leaves; the button pauses and plays it, and a
// paused clip stays paused. A change of scheme shows the still again and
// loads the other file when the clip next plays. Nothing here
// moves the page: the clip only shows once it plays.

(() => {
  const clips = [...document.querySelectorAll("[data-clip]")];
  if (!clips.length || !("IntersectionObserver" in window)) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const state = new Map(clips.map((el) => [el, { seen: false, paused: false }]));

  // The still that shows is the page's scheme.
  const scheme = (el) => (getComputedStyle(el.querySelector(".shot-dark")).display === "none" ? "light" : "dark");

  function sync(el) {
    const video = el.querySelector("video");
    const button = el.querySelector("[data-clip-toggle]");
    const s = state.get(el);
    button.hidden = reduce.matches;
    const run = s.seen && !s.paused && !reduce.matches;
    // A new file shows the still again until it plays.
    const src = video.dataset[scheme(el)];
    if (video.getAttribute("src") && video.getAttribute("src") !== src) {
      delete el.dataset.playing;
      video.removeAttribute("src");
      video.load();
    }
    if (run) {
      if (!video.getAttribute("src")) video.src = src;
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    if (reduce.matches) delete el.dataset.playing;
    button.setAttribute("aria-label", s.paused ? button.dataset.play : button.dataset.pause);
    button.toggleAttribute("data-paused", s.paused);
  }

  const watch = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        state.get(entry.target).seen = entry.isIntersecting;
        sync(entry.target);
      }
    },
    { rootMargin: "200px 0px" },
  );

  for (const el of clips) {
    const video = el.querySelector("video");
    video.addEventListener("playing", () => {
      el.dataset.playing = "";
    });
    el.querySelector("[data-clip-toggle]").addEventListener("click", () => {
      const s = state.get(el);
      s.paused = !s.paused;
      sync(el);
    });
    watch.observe(el);
  }

  const all = () => clips.forEach(sync);
  reduce.addEventListener("change", all);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", all);
  new MutationObserver(all).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();
