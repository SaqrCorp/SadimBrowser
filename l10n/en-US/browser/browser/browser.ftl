# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/browser.ftl: the site panel (trust panel)
# speaks plainly about what it does, with no mascot voice ("on guard",
# "off-duty"). internal privacy-security notes, "The site panel".

trustpanel-header-enabled = { -brand-product-name } is protecting you
trustpanel-etp-description-disabled = Turn protections on to block trackers on this site.
trustpanel-description-disabled = Protections are off for this site. Turn them back on to block trackers here.

# The address bar (round 3, internal redesign notes; internal urlbar notes).
# Group labels say what is in the group, not a product name; the open tab row
# says where Enter goes; "Not secure" in sentence case, as every Sadim label.

urlbar-group-firefox-suggest =
    .label = History, bookmarks and tabs
urlbar-group-quickactions =
    .label = Actions
urlbar-result-action-switch-tab = Go to open tab
urlbar-switch-to-tab =
    .value = Go to open tab:
urlbar-trust-icon-notsecure-label = Not secure

# Sadim names Firefox's Enhanced Tracking Protection "tracking protection", its
# own words. In the site panel it is a quiet row under SShield's switch, so its
# label is the name only and the switch beside it shows on or off
# (components/sadimshield/content/panel.js; owner, 2026-12-15).

trustpanel-etp-label-enabled = Tracking protection

trustpanel-etp-label-disabled = Tracking protection

trustpanel-etp-toggle-on =
  .aria-label = Tracking protection: On for { $host }

trustpanel-etp-toggle-off =
  .aria-label = Tracking protection: Off for { $host }
