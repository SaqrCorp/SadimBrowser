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
