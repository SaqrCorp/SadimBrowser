// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The reader's choices on the website: light or dark, the language, and a
// closed waitlist panel. A classic script in <head>, so the stored theme is
// on <html> before the first paint and the page never flashes the other one,
// nor a panel the reader closed. Without script the page follows the system's
// light or dark setting, the theme button and the panel's close button stay
// hidden, and the panel shows; the language link is a plain link either way.
//
// All three live in localStorage on this site only. The language is read
// by route.js on the addresses that have none (/, /update-log/).
//
// A classic script shares the page's global scope with walkthrough.js and
// download.js, so everything here stays inside one function.

(() => {
  const THEME_KEY = "sadim-theme";
  const LANG_KEY = "sadim-lang";
  // When the reader closed the waitlist panel (pages.mjs waitlistPanel), in
  // milliseconds; it stays closed for 30 days from then.
  const PANEL_KEY = "sadim-waitlist-panel-closed";
  const PANEL_DAYS = 30;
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

  // site.css hides the panel while <html> says it is closed. A time ahead of
  // the clock (the clock was set back) counts as not closed.
  const closedAt = Number(read(PANEL_KEY));
  const closedFor = Date.now() - closedAt;
  if (closedAt > 0 && closedFor >= 0 && closedFor < PANEL_DAYS * 24 * 60 * 60 * 1000) root.dataset.waitlistPanel = "closed";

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
    // Closing the panel moves focus to the page, so it is not lost with the
    // button.
    for (const button of document.querySelectorAll("[data-waitlist-panel-close]")) {
      button.hidden = false;
      button.addEventListener("click", () => {
        root.dataset.waitlistPanel = "closed";
        save(PANEL_KEY, String(Date.now()));
        document.getElementById("main")?.focus({ preventScroll: true });
      });
    }
  });

  // The language link remembers the choice and keeps the reader's place.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[data-lang-switch]") : null;
    if (!link) return;
    save(LANG_KEY, link.hreflang);
    if (location.hash) link.hash = location.hash;
  });
})();
