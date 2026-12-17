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
// A classic script shares the page's global scope with walkthrough.js and
// download.js, so everything here stays inside one function.

(() => {
  const THEME_KEY = "sadim-theme";
  const LANG_KEY = "sadim-lang";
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
  });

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
    // The language link remembers the choice and keeps the reader's place.
    const link = target?.closest("a[data-lang-switch]");
    if (!link) return;
    save(LANG_KEY, link.hreflang);
    if (location.hash) link.hash = location.hash;
  });
})();
