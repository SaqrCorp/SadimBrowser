// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The reader's two choices on the website: light or dark, and the language.
// A classic script in <head>, so the stored theme is on <html> before the
// first paint and the page never flashes the other one. Without script the
// page follows the system's light or dark setting and the theme button stays
// hidden; the language link is a plain link either way.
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
  });

  // The language link remembers the choice and keeps the reader's place.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[data-lang-switch]") : null;
    if (!link) return;
    save(LANG_KEY, link.hreflang);
    if (location.hash) link.hash = location.hash;
  });
})();
