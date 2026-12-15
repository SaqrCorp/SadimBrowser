# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Settings, Privacy and Security: the data collection section says what Sadim sends: a crash summary, only when the
# user allows it. patches/0042-data-collection-section.patch hides the switches for reporting this build does not have.

data-collection =
    .label = { -brand-short-name } data collection
    .description = { -brand-short-name } sends no technical or interaction data, usage pings or studies. It sends a crash summary only when you allow it.
    .searchkeywords = telemetry

data-collection-backlogged-crash-reports =
    .label = Send crash summaries without asking
    .description = A summary holds the version, the system and where in { -brand-short-name }’s code it crashed. No page addresses, nothing from memory.
    .accesskey = c

collection-backlogged-crash-reports2 =
    .label = Send crash summaries without asking
    .accesskey = c
collection-backlogged-crash-reports-description = A summary holds the version, the system and where in { -brand-short-name }’s code it crashed. No page addresses, nothing from memory.

# Settings' first section holds the default browser, import, backup and profiles. Sadim has no accounts, so it is
# General, not "Account and sync" (patches/0045-settings-general.patch).

account-sync-section =
    .heading = General

pane-account-sync-title2 = General
    .title = General

# Settings, General: the default browser row says it plainly.

is-default-browser-2 =
    .message = { -brand-short-name } is your default browser.

is-not-default-browser-2 =
    .message = { -brand-short-name } is not your default browser.

# Sadim names Firefox's Enhanced Tracking Protection "tracking protection", its
# own words, and says it is protecting you (as the site panel does).

content-blocking-enhanced-tracking-protection = Tracking protection

security-privacy-status-ok-header = { -brand-short-name } is protecting you

security-privacy-status-ok-label = Tracking protection is on

preferences-etp-status-header =
    .label = Tracking protection
    .description = Sites use trackers to follow you from site to site. { -brand-short-name } blocks them as you browse.

preferences-etp-header =
    .heading = Tracking protection

preferences-etp-manage-exceptions-button =
    .label = Manage exceptions
    .description = Manage websites where tracking protection is disabled.

# The privacy card's update line: the About window's words, without Firefox's "safest", which no build can show.

security-privacy-status-up-to-date-label = { -brand-short-name } is up to date

# The protections dashboard row in plain words: no "sneaky", no "personalized".

preferences-etp-status-protections-dashboard-link =
    .label = View your protections dashboard
    .description = See which trackers { -brand-short-name } has blocked: social media trackers, fingerprinters and cryptominers.

# Settings, Search: section headings in sentence case, as every other heading on the page.

addressbar-header-1 =
    .label = Address bar
    .description = Choose which suggestions appear in your address bar.

# DNS over HTTPS: Sadim turns off Mozilla's rollout by region (doh-rollout.enabled, docs/NETWORK.md), so "Default"
# uses the system's DNS until the user chooses Custom. Firefox's "in regions where it's available" is not true here.

preferences-doh-overview-default =
    .label = Default
    .description = Use your system’s DNS. { -brand-short-name } uses secure DNS only when you choose Custom.

preferences-doh-radio-default =
    .label = Default
    .description = Use your system’s DNS. { -brand-short-name } uses secure DNS only when you choose Custom
