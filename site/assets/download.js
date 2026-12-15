// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Picks the reader's system for the download button. Without this script
// the button is the first system with files (Windows) and the download page
// lists every system; nothing else changes. Nothing is stored or sent.

(() => {
  // "windows", "linux", "macos", "android", "ios" or null, from what the
  // browser says about itself. Android before Linux: its user agent names
  // both. "Darwin" holds "win", so Windows is matched by its own names only.
  function system() {
    const hint = navigator.userAgentData?.platform ?? "";
    const text = `${hint} ${navigator.platform ?? ""} ${navigator.userAgent ?? ""}`;
    if (/android/i.test(text)) return "android";
    if (/iphone|ipad|ipod/i.test(text)) return "ios";
    if (/\bcros\b/i.test(text)) return null;
    if (/\bwindows\b|\bwin(32|64)\b/i.test(text)) return "windows";
    if (/\bmac/i.test(text)) return "macos";
    if (/linux|x11/i.test(text)) return "linux";
    return null;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const os = system();
    if (!os) return;

    // The button for the reader's system, where it has files. A system
    // without files (a phone, a Mac) keeps the buttons and is told so.
    for (const pick of document.querySelectorAll("[data-os-pick]")) {
      const choices = [...pick.querySelectorAll("[data-os]")];
      if (!choices.some((el) => el.dataset.os === os)) {
        for (const el of document.querySelectorAll("[data-no-files]")) el.hidden = false;
        continue;
      }
      for (const el of choices) el.hidden = el.dataset.os !== os;
    }

    // The download page names the system and marks its card.
    const note = document.querySelector("[data-detected]");
    const card = document.querySelector(`.dl-card[data-platform="${os}"]`);
    if (note && card) {
      note.textContent = note.dataset.template.replace("{os}", card.dataset.name);
      note.hidden = false;
      card.dataset.yours = "";
    } else if (note) {
      note.textContent = note.dataset.other;
      note.hidden = false;
    }
  });
})();
