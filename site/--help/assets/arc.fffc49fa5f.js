// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The waitlist page is the page for everyone (owner, app chat 2026-12-21 10:57 EET: no page of its own for Arc, a
// parameter only). When the address carries the Arc parameter the Arc note appears in place on that page: no second
// address, no second button, nothing drawn inside a picture. The note's words are not in the page at all (owner,
// 2026-12-21: Arc appears nowhere except behind its own parameter, and a word on a page for a crawler is still a
// word on the page): this script loads them from the generated module and draws them only when asked.
const q = new URLSearchParams(location.search);
const asked = `${q.get("source") ?? ""} ${q.get("from") ?? ""} ${q.get("ref") ?? ""}`.toLowerCase();
const box = document.querySelector("[data-arc-note]");
if (box && asked.includes("arc")) {
  // Arc closes on 22 December 2026; from that day the note speaks in the past.
  const when = Date.now() >= Date.parse("2026-12-22T00:00:00Z") ? "after" : "before";
  const lang = document.documentElement.lang === "ar" ? "ar" : "en";
  import(box.dataset.arcNoteSrc)
    .then(({ default: notes }) => {
      const note = notes[lang][when];
      const title = document.createElement("h2");
      title.id = "arc-note-title";
      title.textContent = note.title;
      box.replaceChildren(title, ...note.body.map((line) => {
        const p = document.createElement("p");
        p.textContent = line;
        return p;
      }));
      box.setAttribute("aria-labelledby", "arc-note-title");
      box.hidden = false;
    })
    .catch(() => {
      // No note rather than a broken page.
    });
}
