// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The waitlist page is the page for everyone (owner, app chat 2026-12-21 10:57 EET: no page of its own for Arc, a
// parameter only). When the address carries the Arc parameter the Arc note appears in place on that page: no second
// address, no second button, nothing drawn inside a picture. The note is in the HTML either way, so a search for
// Arc alternatives reads it, and it stays out of the reader's way until the parameter asks for it.
const q = new URLSearchParams(location.search);
const asked = `${q.get("source") ?? ""} ${q.get("from") ?? ""} ${q.get("ref") ?? ""}`.toLowerCase();
if (asked.includes("arc")) {
  for (const el of document.querySelectorAll("[data-arc-note]")) el.hidden = false;
}
