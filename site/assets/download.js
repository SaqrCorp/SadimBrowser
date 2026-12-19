// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Picks the reader's system for the download button, shows what to do once
// a download finishes, and copies a link or a command at a press. Without
// this script the button is the first system with files (Windows), the
// download page lists every system with its install steps, and the commands
// are there to select; nothing else changes. Nothing is stored or sent.

(() => {
  // Puts `text` in a button's or a link's label, its first <span>.
  const say = (el, text) => {
    const label = el.querySelector("span");
    if (label) label.textContent = text;
  };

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
  // stays the new email its address already is. A share sheet that fails to
  // open (not one the reader closed) says so, and the next tap is the email.
  function phone() {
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
  }

  // The copy buttons (the phone's link, the download page's commands) show
  // only where the browser has navigator.clipboard.writeText. The one pressed
  // says it copied, or, if the browser refuses the write, how to copy by
  // hand, until another is pressed; the others go back to their own words.
  function copies() {
    if (!navigator.clipboard?.writeText) return;
    const buttons = [...document.querySelectorAll("[data-copy]")];
    const labels = new Map(buttons.map((button) => [button, button.querySelector("span")?.textContent ?? ""]));
    let latest = null;
    for (const button of buttons) {
      button.hidden = false;
      button.addEventListener("click", () => {
        const press = {};
        latest = press;
        for (const [other, label] of labels) if (other !== button) say(other, label);
        navigator.clipboard.writeText(button.dataset.copy).then(
          () => latest === press && say(button, button.dataset.copied),
          () => latest === press && say(button, button.dataset.copyFailed),
        );
      });
    }
  }

  // Each download link has its next step beside it, hidden inside a status
  // region: pressing the link shows the step, and a screen reader reads it.
  // A Windows file's check command, just after the region, shows with it.
  function nextSteps() {
    for (const step of document.querySelectorAll(".next-step")) {
      const link = step.parentElement.querySelector(":scope > a[href]");
      const check = step.nextElementSibling?.matches(".next-check") ? step.nextElementSibling : null;
      link?.addEventListener("click", () => {
        step.firstElementChild.hidden = false;
        if (check) check.hidden = false;
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    copies();
    nextSteps();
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
