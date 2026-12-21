// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The reader's choices on the website: light or dark, and the language. A
// classic script in <head>, so the stored theme is on <html> before the
// first paint and the page never flashes the other one. Without script the
// page follows the system's light or dark setting, the theme button stays
// hidden, and the menus (the language menu and the phone's menu, each a
// <details>) still open and close on their own button.
//
// Both choices live in localStorage on this site only. The language is read
// by route.js on the addresses that have none (/, /update-log/).
//
// It also starts the site's motion (site.css, Motion): where
// IntersectionObserver exists it marks <html> .js before the first paint, so
// the parts that arrive are hidden only when this script will show them. A
// part marked data-reveal is marked is-in the first time it comes into view
// and is then left alone; a picture marked data-story is marked is-playing
// once enough of it shows and loses it once it is wholly out of view, so it
// plays its task once each time it comes back (motion.js plays a scene with
// it). With reduced motion site.css and motion.js ignore both, and the page
// is whole and still.
//
// A classic script shares the page's global scope with walkthrough.js and
// download.js, so everything here stays inside one function.

(() => {
  const THEME_KEY = "sadim-theme";
  const root = document.documentElement;

  // Storage can be off (a private window, a blocked site); the choice then
  // lasts until the page closes.
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Kept on the page only.
    }
  }

  const watch = "IntersectionObserver" in window;
  if (watch) root.classList.add("js");

  const stored = read(THEME_KEY);
  if (stored === "light" || stored === "dark") root.dataset.theme = stored;

  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => (root.dataset.theme ?? (systemDark.matches ? "dark" : "light")) === "dark";

  function sync() {
    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
      button.setAttribute("aria-pressed", String(isDark()));
    }
    syncHero();
  }

  // The hero screenshot is one <picture> that follows the system's setting
  // (lib/pages.mjs, heroShot). A theme the reader picked, stored or from the
  // button, decides it instead: the dark sources go off, or past the system's
  // setting, so the page fetches the screenshot it shows.
  function syncHero() {
    for (const source of document.querySelectorAll("picture[data-hero] > source[data-dark]")) {
      source.media = isDark() ? source.dataset.media : "not all";
    }
  }

  systemDark.addEventListener("change", sync);

  // One menu open at a time, as a menu bar does: opening one closes the
  // others, and a click outside or Escape closes it.
  const menus = () => document.querySelectorAll("details[data-menu][open]");
  function closeMenus(except = null) {
    for (const menu of menus()) if (menu !== except) menu.open = false;
  }

  document.addEventListener("DOMContentLoaded", () => {
    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
      button.hidden = false;
      button.addEventListener("click", () => {
        root.dataset.theme = isDark() ? "light" : "dark";
        save(THEME_KEY, root.dataset.theme);
        sync();
      });
    }
    sync();
    for (const menu of document.querySelectorAll("details[data-menu]")) {
      menu.addEventListener("toggle", () => {
        if (menu.open) closeMenus(menu);
      });
    }
    if (watch) motion();
  });

  // A part counts as in view once it is past the bottom 8% of the screen. The
  // first screen arrives on load, all of it, even a part only just showing at
  // its foot: the observer's first report marks every part whose top is on
  // the screen. That report comes once the page has been drawn with the parts
  // hidden; marked any sooner, a part can appear at once with nothing to move
  // from. A picture starts once the height of it that shows reaches 60% of
  // its own height, or of the screen's where the picture is taller (a scene
  // on a phone held sideways), so its story plays where it can be seen; the
  // observer reports each 5% of it that comes into view. It leaves only when
  // none of it shows, so it never restarts in sight.
  function motion() {
    let first = true;
    const arrive = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting && !(first && entry.boundingClientRect.top < innerHeight)) continue;
          entry.target.classList.add("is-in");
          arrive.unobserve(entry.target);
        }
        first = false;
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    const enter = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const room = Math.min(entry.boundingClientRect.height, entry.rootBounds?.height ?? innerHeight);
          if (entry.isIntersecting && entry.intersectionRect.height >= 0.6 * room) entry.target.classList.add("is-playing");
        }
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    const leave = new IntersectionObserver((entries) => {
      for (const entry of entries) if (!entry.isIntersecting) entry.target.classList.remove("is-playing");
    });
    // The hero clip (owner, 2026-12-20 23:0x): silent, looping, and never fetched until it is wanted. The poster is
    // the picture until the clip is in view, and it stays the picture for a reader who asked for reduced motion -
    // the clip is not even loaded for them, so nothing moves and nothing is spent.
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    for (const box of document.querySelectorAll("[data-clip]")) {
      const video = box.querySelector("video");
      if (!video) continue;
      const start = () => {
        if (still.matches) return;
        box.classList.add("is-playing");
        video.play().catch(() => {});
      };
      const stop = () => {
        box.classList.remove("is-playing");
        video.pause();
      };
      const near = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) (entry.isIntersecting ? start : stop)();
        },
        { rootMargin: "200px 0px", threshold: 0.01 },
      );
      near.observe(box);
      document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
      still.addEventListener("change", () => (still.matches ? stop() : start()));
    }
    for (const part of document.querySelectorAll("[data-reveal]")) arrive.observe(part);
    for (const story of document.querySelectorAll("[data-story]")) {
      enter.observe(story);
      leave.observe(story);
    }
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const open = [...menus()];
    if (!open.length) return;
    closeMenus();
    open[0].querySelector("summary")?.focus();
  });

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    // A click outside every open menu closes them; a link inside one closes
    // it too, so an in-page link (#download) does not leave it open.
    if (!target?.closest("details[data-menu]") || target.closest("details[data-menu] a")) closeMenus();
    // The language link keeps the reader's place. It remembers nothing: the address decides the language
    // (owner, 2026-12-21 13:17 EET), so there is no choice to store.
    const link = target?.closest("a[data-lang-switch]");
    if (!link) return;
    if (location.hash) link.hash = location.hash;
  });
})();

// The home page's marginal rail: the claim you are passing takes full
// contrast and the others stay back (owner via main, 2026-12-20). This is the
// one script that watches the screen, so the rail is marked here; it changes
// colour, never layout.
if (watch) {
  const chapters = document.querySelectorAll("[data-chapter]");
  const rail = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const chapter of chapters) chapter.removeAttribute("data-active");
        entry.target.setAttribute("data-active", "");
      }
    },
    { rootMargin: "-45% 0px -45% 0px" },
  );
  for (const chapter of chapters) rail.observe(chapter);
}
