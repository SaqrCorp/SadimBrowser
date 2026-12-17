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

  // A phone cannot run Sadim: the home page's download gives way to a line
  // that says what it runs on and a way to send the link to a computer. The
  // send button opens the phone's share sheet where there is one, else it
  // stays the new email its address already is; the copy button shows only
  // where the clipboard can be written. A share sheet that fails to open
  // (not one the reader closed) says so, and the next tap is the email; a
  // copy that fails says so and can be tried again.
  function phone() {
    const say = (el, text) => {
      const label = el.querySelector("span");
      if (label) label.textContent = text;
    };
    for (const el of document.querySelectorAll("[data-computer]")) el.hidden = true;
    for (const el of document.querySelectorAll("[data-phone]")) el.hidden = false;
    for (const link of document.querySelectorAll("[data-share]")) {
      if (typeof navigator.share !== "function") continue;
      let failed = false;
      link.addEventListener("click", (event) => {
        if (failed) return;
        event.preventDefault();
        navigator.share({ title: link.dataset.shareTitle, url: link.dataset.share }).catch((error) => {
          if (error?.name === "AbortError") return;
          failed = true;
          say(link, link.dataset.shareFailed);
        });
      });
    }
    if (!navigator.clipboard?.writeText) return;
    for (const button of document.querySelectorAll("[data-copy]")) {
      button.hidden = false;
      button.addEventListener("click", () => {
        navigator.clipboard.writeText(button.dataset.copy).then(
          () => say(button, button.dataset.copied),
          () => say(button, button.dataset.copyFailed),
        );
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const os = system();
    if (!os) return;
    if (os === "android" || os === "ios") phone();

    // The button for the reader's system, where it has files. A computer
    // without files (a Mac) keeps the buttons and is told so.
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
