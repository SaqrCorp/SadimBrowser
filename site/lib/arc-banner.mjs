// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The band at the top of the waitlist page about Arc closing (owner, app chat
// chatevent-01MAAAE65C0000000000000000, 20 December 2026 20:12 EET: an exception to the rule that the site
// names no other browser, under a special display band, as a rescue for Arc
// users, opening with that we are sorry to hear it). Arc for macOS and Windows stops working on
// 22 December 2026 and the last day to ask Arc for a copy of an account's
// data was 15 December, so the profile left on the PC is what Sadim's import
// reads (arcimport/).
//
// It comes down on its own: after ARC_BANNER.until nothing is rendered, and
// the site is rebuilt on every deploy, so the first deploy past that date
// serves pages without it. Setting ARC_BANNER.on to false takes it down at
// the next deploy without waiting for the date, and deleting this file and
// its two lines in lib/pages.mjs removes it for good. The words live in
// lib/copy.mjs with every other word the site says.

import { COPY } from "./copy.mjs";
import { esc } from "./html.mjs";

/**
 * `closingOn` is the day Arc stops working and `until` the last day the band is served, UTC, both YYYY-MM-DD. The band
 * says "stops working" until that day and "stopped working" from the day after, so it is not describing the past in the
 * present tense for the three weeks it stays up.
 */
export const ARC_BANNER = { on: true, closingOn: "2026-12-22", until: "2027-01-15" };

export function arcBanner(lang, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  if (!ARC_BANNER.on || today > ARC_BANNER.until) return "";
  const t = COPY[lang];
  const after = today > ARC_BANNER.closingOn;
  return `<section class="arc-band" aria-labelledby="arc-band-title">
<div class="wrap-wide">
<h2 id="arc-band-title">${esc(after ? t.waitlistArcTitleAfter : t.waitlistArcTitle)}</h2>
<p>${esc(after ? t.waitlistArcBodyAfter : t.waitlistArcBody)}</p>
</div>
</section>`;
}
