// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The home page's motion that CSS cannot do alone. The page is complete
// without it: every number, word and section is in the HTML, and site.css
// hides nothing unless <html> has the class "js", which this file sets.
//
// - [data-reveal]: "is-in" once it comes into view (site.css fades it up),
//   "is-live" while it is in view (its looping demo runs only then).
// - [data-count]: counts up to its number, the hero's when SShield blocks the
//   ads, the others when they come into view.
// - [data-type]: Wasl's answer in the hero, written word by word. Hidden
//   words keep their place, so nothing moves.
//
// With prefers-reduced-motion, sections show at once and nothing counts or
// types. Nothing here changes size or position, so nothing shifts the layout.

const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// The moments of the hero's play, in ms after load (site.css, hero timeline).
const HERO_BLOCK = 2300;
const HERO_TYPE = 3900;
const WORD_MS = 90;
const COUNT_MS = 1100;

const inView = (el) => {
  const r = el.getBoundingClientRect();
  return r.top < innerHeight && r.bottom > 0;
};

function countUp(el, delay) {
  const to = Number(el.dataset.count);
  if (!Number.isFinite(to)) return;
  const format = new Intl.NumberFormat(root.lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB");
  const final = el.textContent;
  el.textContent = format.format(0);
  setTimeout(() => {
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      el.textContent = p < 1 ? format.format(Math.round(to * (1 - (1 - p) ** 3))) : final;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, delay);
}

function typeOut(el, delay) {
  const words = el.textContent.split(/(\s+)/);
  el.textContent = "";
  const spans = words.map((word) => {
    const span = document.createElement("span");
    span.textContent = word;
    if (word.trim()) span.className = "w";
    el.append(span);
    return span;
  }).filter((s) => s.className);
  el.classList.add("is-typing");
  spans.forEach((span, i) => setTimeout(() => span.classList.add("w-on"), delay + i * WORD_MS));
}

function start() {
  const reveals = [...document.querySelectorAll("[data-reveal]")];
  const counted = new WeakSet();
  const reveal = (el) => {
    el.classList.add("is-in");
    if (still) return;
    for (const n of el.querySelectorAll("[data-count]")) {
      if (!counted.has(n)) {
        counted.add(n);
        countUp(n, 150);
      }
    }
  };
  // What is on screen at load shows at once; the rest when it comes in.
  const show = (el) => {
    reveal(el);
    el.classList.add("is-live");
  };
  reveals.filter(inView).forEach(show);
  root.classList.add("js");
  if ("IntersectionObserver" in window) {
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          e.target.classList.toggle("is-live", e.isIntersecting);
          if (e.isIntersecting) reveal(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    reveals.forEach((el) => watch.observe(el));
  } else {
    reveals.forEach(show);
  }
  if (still) return;
  for (const el of document.querySelectorAll(".pic-hero [data-count]")) countUp(el, HERO_BLOCK);
  for (const el of document.querySelectorAll(".pic-hero [data-type]")) typeOut(el, HERO_TYPE);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
