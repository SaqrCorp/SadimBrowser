# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# SShield, the content blocker: its section of the site panel
# (content/panel.js), the bar that asks whether a site works after SShield is
# turned off on it, and Settings, Privacy and Security (content/settings.mjs).
# Arabic: ../ar/shield.ftl.

# The feature's name, the same Latin word in every language (owner, 2026-12-11).
-sshield-brand = SShield

## Site panel

sadim-shield-header = { -sshield-brand }

sadim-shield-site-on =
    .label = { -sshield-brand } on this site
    .description = Blocks ads, trackers and harmful sites.
sadim-shield-site-on-strict =
    .label = { -sshield-brand } on this site
    .description = Strict: also hides cookie notices and pop-ups. Some sites may break.
sadim-shield-site-off =
    .label = { -sshield-brand } on this site
    .description = Off. Ads and trackers on this site load.

# Variables:
#   $time (number) - When SShield turns back on, as a time of day
sadim-shield-paused-until = Off until { DATETIME($time, hour: "numeric", minute: "numeric") }.
sadim-shield-off-here = Off on this site until you turn it back on.
sadim-shield-off-everywhere = { -sshield-brand } is off in Settings.
sadim-shield-no-lists = { -sshield-brand } has no lists yet. It downloads them shortly after { -brand-short-name } starts.
# The protection area's status line: everything SShield stopped on the page,
# the number on its button. No plural forms, since $count comes formatted.
# Variables:
#   $count (string) - The total, already in the reader's digits (content/panel.js)
sadim-shield-blocked = Blocked on this page: { $count }
sadim-shield-nothing = Nothing blocked on this page.
sadim-shield-save-error = Could not save. Try again.
# Under the counts: addresses SShield cleaned of tracking parameters on the
# page. Cleaning is not blocking, so it is not in the status line's count.
# Variables:
#   $count (string) - How many, already in the reader's digits (content/panel.js)
sadim-shield-cleaned = Addresses cleaned of tracking: { $count }

sadim-shield-category-ads = Ads
sadim-shield-category-trackers = Trackers
sadim-shield-category-harmful = Harmful sites
sadim-shield-category-annoyances = Annoyances
sadim-shield-category-fixes = Site fixes
sadim-shield-category-dangerous = Dangerous sites

# Variables:
#   $count (string) - How many requests SShield stopped in one category, already
#   in the reader's digits (content/panel.js)
sadim-shield-count = { $count }

sadim-shield-hosts =
    .aria-label = Sites blocked on this page

sadim-shield-keep-off =
    .label = Keep { -sshield-brand } off on this site
# The third per-site state: the exception this site has is refused, and the
# lists decide here again. Shown only while the site is off.
sadim-shield-filter-anyway =
    .label = Filter this site anyway
sadim-shield-filtered-here = Filtered here on purpose: you refused the exception for this site.
# A weak password on a sign-up form (content/panel.js is not involved: the
# login actors show these). One per reason accounts/password.mjs gives.
sadim-shield-password-too_short = This password is too short. A longer one is much harder to guess.
sadim-shield-password-too_long = This password is too long for some sites and will be cut short. Use a shorter one.
sadim-shield-password-predictable = This password follows a pattern that guessing tools try first. Choose a different one.
sadim-shield-password-context = This password is built from the site's own name or address, which guessing tools try first. Choose a different one.
sadim-shield-password-reused = This password is already saved for another site. If one site leaks it, every account that shares it is exposed.
sadim-shield-password-ok =
    .label = OK
# Brings back the elements the person hid on this site with "Hide this element".
# Variables:
#   $count (string) - How many, already in the reader's digits (content/panel.js)
sadim-shield-show-hidden =
    .label = Show hidden elements ({ $count })
sadim-shield-settings =
    .label = { -sshield-brand } settings

## The bar after SShield is turned off on a site

sadim-shield-working = Is the site working now?
sadim-shield-working-yes =
    .label = Yes
    .accesskey = Y
sadim-shield-working-no =
    .label = No, turn { -sshield-brand } back on
    .accesskey = N

## Settings, Privacy and Security

sadim-shield-group =
    .label = { -sshield-brand }
    .description = Blocks ads, trackers and harmful sites before they load. Its lists update on their own, without a restart.

sadim-shield-enabled =
    .label = Block ads, trackers and harmful sites

sadim-shield-level =
    .label = Level
sadim-shield-level-standard =
    .label = Standard
    .description = Recommended. Blocks ads, trackers and harmful sites.
sadim-shield-level-strict =
    .label = Strict
    .description = Also hides cookie notices, pop-ups and other annoyances. Some sites may break.

# Variables:
#   $date (number) - When the lists in use were published
#   $lists (number) - How many lists are in use
sadim-shield-status-current =
    .label = Lists from { DATETIME($date, dateStyle: "medium") }
    .description =
        { $lists ->
            [one] { $lists } list in use
           *[other] { $lists } lists in use
        }
sadim-shield-status-stale =
    .label = Lists from { DATETIME($date, dateStyle: "medium") }
    .description = The last check failed. { -sshield-brand } keeps using these lists.
sadim-shield-status-expired =
    .label = Lists from { DATETIME($date, dateStyle: "medium") }
    .description = These lists are old. { -sshield-brand } keeps using them until new ones arrive.
sadim-shield-status-none =
    .label = No lists yet
    .description = { -sshield-brand } downloads them shortly after { -brand-short-name } starts.
sadim-shield-status-failed =
    .label = No lists yet
    .description = The download failed. { -sshield-brand } tries again.
sadim-shield-status-off =
    .label = { -sshield-brand } is off
sadim-shield-status-checking =
    .label = Checking for new lists

sadim-shield-check-now =
    .label = Check now

# Variables:
#   $count (number) - How many sites are on the list
sadim-shield-exceptions =
    .label = Sites where { -sshield-brand } is off
    .description =
        { $count ->
            [0] No sites yet
            [one] { $count } site
           *[other] { $count } sites
        }

sadim-shield-exceptions-window =
    .title = Sites where { -sshield-brand } is off
sadim-shield-exceptions-desc = { -sshield-brand } blocks nothing on these sites. Sites you paused for an hour are on the list until the hour ends.

## Dangerous sites (docs/SHIELD.md section 12): the Settings switch, and the
## words on the deceptive-site page for a page on SShield's dangerous lists
## (patches/0163-sadim-dangerous-page.patch). The page keeps its own buttons,
## "Go back" and "See details". Honest words only: the list is public reports.

sadim-shield-dangerous =
    .label = Warn me about dangerous sites
    .description = Before a page on { -sshield-brand }'s list of phishing sites opens, a warning page asks first. The list comes from public reports, is checked on this device and can miss new sites.

sadim-shield-dangerous-page-title = Dangerous site ahead
sadim-shield-dangerous-page-short-desc = { -brand-short-name } stopped this page because it was reported as a phishing site: a site that pretends to be a bank, a shop or an account you use, to take your passwords or card numbers.

# Variables:
#   $sitename (string) - The blocked site's host, for example example.com
sadim-shield-dangerous-page-details = <span data-l10n-name='sitename'>{ $sitename }</span> is on { -sshield-brand }'s list of dangerous sites. The list comes from public reports, so it can be wrong, and it can miss new sites. <a data-l10n-name='report_detection'>This site is safe: report a mistake</a>. Or <a data-l10n-name='ignore_warning_link'>continue anyway</a>, and { -brand-short-name } will not warn you about this site again until it restarts.
# Variables:
#   $sitename (string) - The blocked site's host, for example example.com
sadim-shield-dangerous-page-details-no-override = <span data-l10n-name='sitename'>{ $sitename }</span> is on { -sshield-brand }'s list of dangerous sites. The list comes from public reports, so it can be wrong, and it can miss new sites. <a data-l10n-name='report_detection'>This site is safe: report a mistake</a>.
sadim-shield-dangerous-page-learn-more = The list is Phishing.Database, and { -brand-short-name } checks it on this device: the addresses you open are not sent anywhere to be checked. <a data-l10n-name='learn_more_link'>About the list</a>

## Look-alike sign-in pages (docs/SHIELD.md section 12.7): the Settings switch
## and the bar over a page that asks for a password or a card number on an
## address that imitates a well known brand. The check runs on this device.

sadim-shield-lookalike =
    .label = Warn me about look-alike sign-in pages
    .description = When a page asks for a password or a card number on an address that imitates a well known bank, service or shop, { -sshield-brand } shows a bar first. The check runs on this device, from a list that comes with { -brand-short-name }: nothing is sent anywhere. It can be wrong, and it can miss imitations.

# Variables:
#   $brand (string) - The brand the address imitates, for example PayPal
#   $domain (string) - The page's own host, for example paypa1.com
# No article before the brand: "a Absher address" read wrong for every brand
# that starts with a vowel.
sadim-shield-lookalike-bar = { $domain } does not belong to { $brand }, but it looks like it does, and this page asks for a password or a card number. Check the address before you type anything.
sadim-shield-lookalike-back =
    .label = Go back
    .accesskey = B
sadim-shield-lookalike-trust =
    .label = I trust this site
    .accesskey = T

# The page's context menu: hide the element under the pointer on this site from now on.
sadim-shield-hide-element =
    .label = Hide this element
    .accesskey = H
## Clear browsing data and the clear history when closed settings (patches/0168)

sadim-shield-sanitize-count =
    .label = { -sshield-brand }’s blocked count
sadim-shield-sanitize-count-description = The number on the new tab’s { -sshield-brand } card, kept on this device only

## Fingerprinting protection (docs/SHIELD.md section 13): the Settings switch,
## off by default, and its switch for one site in the site panel. Made-up
## details only for what tells one device from another; never phone or
## computer, language, time zone or region, so sites work as before.

sadim-shield-fingerprinting =
    .label = Fingerprinting protection
    .description = Sites and trackers get made-up details about your screen, window, graphics card, fonts and processor, so this device is harder to recognise from site to site. Whether you use a phone or a computer, your language, time zone and region stay as they are. If a site does not work, you can turn it off for that site from the address bar.
sadim-shield-fingerprinting-site =
    .label = Fingerprinting protection on this site
    .description = This site gets made-up details about your device.
sadim-shield-fingerprinting-site-off =
    .label = Fingerprinting protection on this site
    .description = Off on this site until you turn it back on.

## The Tor window resists fingerprinting itself, so the protection never applies
## there (SadimShieldFingerprinting.sys.mjs, TOR_PREF): the site panel says that
## instead of claiming the site is covered or offering a switch that would
## change nothing.

sadim-shield-fingerprinting-tor =
    .label = Fingerprinting protection in Tor windows
    .description = Off here: the Tor window already makes every window look the same to the sites you visit, so this switch does not apply in it.

# The shield panel's own rows (owner, 2026-12-21): the panel answers one question, and this opens the rest.
sadim-shield-advanced =
    .label = Advanced options
# The last line of the shield panel: what to do when a site breaks with the shield up.
sadim-shield-broken-hint = If this site seems broken, turn { -sshield-brand } off for it. Ads and trackers on it will load.
sadim-shield-popup-close =
    .aria-label = Close
