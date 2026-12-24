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
  }

  systemDark.addEventListener("change", sync);

  // One menu open at a time, as a menu bar does: opening one closes the
  // others, and a click outside or Escape closes it.
  const menus = () => document.querySelectorAll("details[data-menu][open]");
  // While a menu is open the page behind it does not scroll: on a phone the sheet is the screen, and the hero moving
  // under it is the page, not the menu (owner's phone, 2026-12-23). site.css holds the lock at phone widths.
  const lock = () => root.classList.toggle("menu-open", menus().length > 0);
  function closeMenus(except = null) {
    for (const menu of menus()) if (menu !== except) menu.open = false;
    lock();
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
        lock();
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
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const arrive = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting && !(entry.boundingClientRect.top < innerHeight * 1.15)) continue;
          entry.target.classList.add("is-in");
          arrive.unobserve(entry.target);
        }
      },
      { rootMargin: "120px 0px 80px 0px", threshold: 0.01 },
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
    for (const part of document.querySelectorAll("[data-reveal]")) arrive.observe(part);
    for (const story of document.querySelectorAll("[data-story]")) {
      enter.observe(story);
      leave.observe(story);
    }

    // Header scroll state & hero multi-plane pointer parallax. The bar turns
    // cream when the dark ground is behind it, and the dark ground is the stage:
    // the hero and the window in its plate. Measured on the hero section alone,
    // the bar went cream while the window still stood on the night; measured
    // from the stage's top, it turns when the bar's own bottom reaches the end
    // of the ground, and not a bar's height of dark later.
    const hero = document.querySelector(".a-stage") ?? document.querySelector(".a-hero");
    const barH = document.querySelector(".bar")?.offsetHeight || 64;
    const heroLayers = hero ? [...hero.querySelectorAll(".hero-layer[data-depth]")] : [];
    let scrollRaf = 0;
    const updateScroll = () => {
      scrollRaf = 0;
      const y = window.scrollY || 0;
      document.body.classList.toggle("is-scrolled", y > 24);
      if (hero) {
        const heroH = hero.offsetHeight || window.innerHeight;
        document.body.classList.toggle("past-hero", y + barH >= heroH);
      }
    };
    updateScroll();
    window.addEventListener("scroll", () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(updateScroll);
    }, { passive: true });

    const nebLayers = hero ? [...hero.querySelectorAll(".neb-layer[data-depth]")] : [];
    if (hero && (heroLayers.length || nebLayers.length) && matchMedia("(pointer: fine)").matches) {
      let tx = 0;
      let ty = 0;
      let cx = 0;
      let cy = 0;
      let pRaf = 0;
      const tick = () => {
        cx += (tx - cx) * 0.08;
        cy += (ty - cy) * 0.08;
        for (const layer of heroLayers) {
          const d = Number(layer.dataset.depth || 0);
          layer.setAttribute("transform", `translate(${(cx * d * 26).toFixed(2)} ${(cy * d * 16).toFixed(2)})`);
        }
        for (const neb of nebLayers) {
          const d = Number(neb.dataset.depth || 0);
          neb.style.translate = `${(cx * d * 42).toFixed(1)}px ${(cy * d * 28).toFixed(1)}px`;
        }
        if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
          pRaf = requestAnimationFrame(tick);
        } else {
          pRaf = 0;
        }
      };
      const scheduleTick = () => {
        if (!still.matches && !pRaf) pRaf = requestAnimationFrame(tick);
      };
      hero.addEventListener("pointermove", (e) => {
        if (still.matches) return;
        const r = hero.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
        scheduleTick();
      }, { passive: true });
      hero.addEventListener("pointerleave", () => {
        tx = 0;
        ty = 0;
        scheduleTick();
      }, { passive: true });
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
  });
})();
