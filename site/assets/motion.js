// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The home page's motion where CSS cannot do it alone. Where the browser has
// scroll-driven animations (animation-timeline), site.css moves the scenes
// and reveals the sections itself and this file does nothing. Elsewhere it
// marks the page "js io" and follows the scroll with an IntersectionObserver:
//
// - when a scene's step reaches the middle of the screen, its
//   ".scene-body" gets s2, s3 and s4 up to that step, so site.css shows the
//   picture's parts for it. The steps' text never fades;
// - [data-reveal] gets "is-in" once it comes into view.
//
// The page is complete without it: every word is in the HTML and each
// picture's markup is its last step. With prefers-reduced-motion nothing
// moves, so nothing here runs. Nothing changes size or position.

const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollDriven = window.CSS?.supports?.("animation-timeline: view()") && CSS.supports("timeline-scope: --a");

function showStep(li) {
  const body = li.closest(".scene-body");
  const at = Number(li.dataset.step);
  for (let k = 2; k <= 4; k++) body.classList.toggle(`s${k}`, k <= at);
}

function start() {
  if (still || scrollDriven || !("IntersectionObserver" in window)) return;
  root.classList.add("js", "io");
  // A band across the middle of the screen: the step in it is the one shown.
  const steps = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) showStep(e.target);
    },
    { rootMargin: "-45% 0px -45% 0px" },
  );
  for (const li of document.querySelectorAll(".scene-steps [data-step]")) steps.observe(li);
  const reveals = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-in");
        reveals.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  for (const el of document.querySelectorAll("[data-reveal]")) reveals.observe(el);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
