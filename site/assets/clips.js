// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The home page's clips (pages.mjs clip): each sits over the still of its
// last frame, which is all a reader sees without this script or with reduced
// motion. A clip shows the product working once (site.css, Motion): as it
// nears the screen it loads in the page's scheme (the system's, or the
// header's theme button); when it comes into view it plays once from the
// start, muted, a little faster than recorded so the task is told within
// five seconds, and rests on its last frame, which is the still. It plays
// again only when it comes back into view. A change of scheme shows the
// still again and loads the other file. Nothing here moves the page: the
// clip only shows once it plays.

(() => {
  const clips = [...document.querySelectorAll("[data-clip]")];
  if (!clips.length || !("IntersectionObserver" in window)) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  // The recorded count settles after about 5.5 s; at 1.25 it settles in
  // about 4.4 s.
  const RATE = 1.25;
  // near: within 200 px of the screen, so the file loads. seen: past the
  // bottom 8% of the screen, so it plays. shown: any of it on screen; once
  // none is, it may play again. played: it has played since it came back.
  const state = new Map(clips.map((el) => [el, { near: false, seen: false, shown: false, played: false }]));

  // The still that shows is the page's scheme.
  const scheme = (el) => (getComputedStyle(el.querySelector(".shot-dark")).display === "none" ? "light" : "dark");

  function sync(el) {
    const video = el.querySelector("video");
    const s = state.get(el);
    if (reduce.matches) {
      video.pause();
      delete el.dataset.playing;
      // A clip cut short plays again once motion is allowed; one that
      // finished stays on its last frame.
      if (!video.ended) s.played = false;
      return;
    }
    // A new file shows the still again until it plays.
    const src = video.dataset[scheme(el)];
    if (video.getAttribute("src") && video.getAttribute("src") !== src) {
      delete el.dataset.playing;
      video.removeAttribute("src");
      video.load();
      s.played = false;
    }
    if ((s.seen || s.near) && !video.getAttribute("src")) video.src = src;
    if (s.seen && !s.played) {
      s.played = true;
      video.currentTime = 0;
      video.playbackRate = RATE;
      // Where the browser will not play without a click, the still stays.
      video.play().catch(() => {});
    } else if (!s.shown) {
      video.pause();
      s.played = false;
    }
  }

  const observe = (key, rootMargin) =>
    new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          state.get(entry.target)[key] = entry.isIntersecting;
          sync(entry.target);
        }
      },
      { rootMargin },
    );
  const near = observe("near", "200px 0px");
  const watch = observe("seen", "0px 0px -8% 0px");
  const shown = observe("shown", "0px");

  for (const el of clips) {
    const video = el.querySelector("video");
    video.addEventListener("playing", () => {
      el.dataset.playing = "";
    });
    near.observe(el);
    watch.observe(el);
    shown.observe(el);
  }

  const all = () => clips.forEach(sync);
  reduce.addEventListener("change", all);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", all);
  new MutationObserver(all).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();
