// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The reader's choices on the website: light or dark, the language, and a
// closed panel; and the panel under the header itself. A classic script in
// <head>, so the stored theme is on <html> before the first paint and the
// page never flashes the other one. Without script the page follows the
// system's light or dark setting, the theme button stays hidden and no panel
// shows; the language link is a plain link either way.
//
// The panel's words are the owner's, served by Wasl (pages.mjs
// waitlistPanel): this script asks for them as soon as it runs, with no
// cookie and no referrer, and fills the hidden frame once the page is read.
// A failed, slow (over 4 seconds) or odd answer, or one with no "sadim"
// panel, leaves it hidden. The panel shows only after the answer, so it
// moves the page down by its height when it appears.
//
// The three choices live in localStorage on this site only. The language is
// read by route.js on the addresses that have none (/, /update-log/).
//
// A classic script shares the page's global scope with walkthrough.js and
// download.js, so everything here stays inside one function.

(() => {
  const THEME_KEY = "sadim-theme";
  const LANG_KEY = "sadim-lang";
  // Which version of the panel the reader closed, and when, in milliseconds:
  // "<version>:<ms>". That version stays closed for 30 days from then; one
  // the owner edits since (a higher version) shows again.
  const PANEL_KEY = "sadim-waitlist-panel-closed";
  const PANEL_DAYS = 30;
  const PANEL_ID = "sadim";
  const PANEL_TIMEOUT = 4000;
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

  // A time ahead of the clock (the clock was set back) counts as not closed.
  function closed(version) {
    const match = /^(\d{1,15}):(\d{1,15})$/.exec(read(PANEL_KEY) ?? "");
    if (!match || Number(match[1]) !== version) return false;
    const closedFor = Date.now() - Number(match[2]);
    return closedFor >= 0 && closedFor < PANEL_DAYS * 24 * 60 * 60 * 1000;
  }

  // A string of 1 to `max` characters once trimmed, else null.
  function words(value, max) {
    if (typeof value !== "string") return null;
    const text = value.trim();
    return text && text.length <= max ? text : null;
  }

  // The panel's link as an address to use, or null: a path on this site
  // ("/..." but not "//" or "/\", which browsers read as another host), or
  // an https address on one of the hosts <html> names (data-panel-hosts) or
  // their subdomains, with no user name, password or port. No backslash,
  // space or control character anywhere, so the browser reads the address
  // as it is checked here.
  function panelLink(value) {
    const link = words(value, 2000);
    if (!link || /[\u0000-\u0020\u007f\\]/.test(link)) return null;
    let url;
    try {
      url = new URL(link, location.origin);
    } catch {
      return null;
    }
    if (link.startsWith("/")) return !link.startsWith("//") && url.origin === location.origin ? url.href : null;
    if (!link.startsWith("https://") || url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const hosts = (root.dataset.panelHosts ?? "").split(" ").filter(Boolean);
    return hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)) ? url.href : null;
  }

  // Wasl's answer as { version, text, label, link } in the page's language,
  // or null. Only panels that are on are listed.
  function readPanel(body) {
    const panels = body && typeof body === "object" ? body.panels : null;
    if (!Array.isArray(panels)) return null;
    const panel = panels.find((p) => p && typeof p === "object" && p.id === PANEL_ID);
    if (!panel || !Number.isSafeInteger(panel.version) || panel.version < 0) return null;
    const lang = root.lang;
    const inLang = (field) => (field && typeof field === "object" && Object.hasOwn(field, lang) ? field[lang] : null);
    const text = words(inLang(panel.text), 400);
    if (!text) return null;
    const label = words(inLang(panel.label), 80);
    const link = label ? panelLink(inLang(panel.link)) : null;
    return { version: panel.version, text, label: link ? label : null, link };
  }

  // Asked now, while the page loads; only pages with the panel name the list.
  async function fetchPanel(url) {
    let timer;
    try {
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), PANEL_TIMEOUT);
      const res = await fetch(url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal });
      if (!res.ok) return null;
      const body = await res.text();
      return body.length <= 65536 ? readPanel(JSON.parse(body)) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const panelData = root.dataset.panels ? fetchPanel(root.dataset.panels) : Promise.resolve(null);

  // Fills the frame with textContent only, never markup, and shows it.
  function showPanel(frame, data) {
    if (!data || closed(data.version)) return;
    const text = frame.querySelector("[data-waitlist-panel-text]");
    const link = frame.querySelector("[data-waitlist-panel-link]");
    if (!text) return;
    text.textContent = data.text;
    if (link && data.link) {
      link.href = data.link;
      link.textContent = data.label;
      link.hidden = false;
    }
    // Closing moves focus to the page, so it is not lost with the button.
    frame.querySelector("[data-waitlist-panel-close]")?.addEventListener("click", () => {
      frame.hidden = true;
      save(PANEL_KEY, `${data.version}:${Date.now()}`);
      document.getElementById("main")?.focus({ preventScroll: true });
    });
    frame.hidden = false;
  }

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
    const frame = document.querySelector("[data-waitlist-panel]");
    if (frame) panelData.then((data) => showPanel(frame, data));
  });

  // The language link remembers the choice and keeps the reader's place.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[data-lang-switch]") : null;
    if (!link) return;
    save(LANG_KEY, link.hreflang);
    if (location.hash) link.hash = location.hash;
  });
})();
