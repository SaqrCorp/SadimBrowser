# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's controls for one site in the site panel (privacy/chrome/sitePanel.js).
# scripts/apply.sh installs this file as browser/sadim/privacy.ftl.

sadim-privacy-site-header = This site

sadim-privacy-scripts =
    .label = Scripts
    .description = Turn off to stop this site’s scripts. Many sites need them to work.
sadim-privacy-https =
    .label = Secure connection only
    .description = Opens this site over HTTPS, and warns you first if it can’t.
sadim-privacy-forget =
    .label = Forget this site when { -brand-short-name } closes
    .description = Deletes its cookies and site data when you close { -brand-short-name }.

# Variables:
#   $count (Number) - Permissions this site has, such as camera or location; picks the plural form.
#   $shown (String) - The same number, already in the reader's digits (privacy/chrome/sitePanel.js).
sadim-privacy-permissions =
    .label =
        { $count ->
            [0] No site permissions
            [one] One site permission
           *[other] { $shown } site permissions
        }

sadim-privacy-reset =
    .label = Reset this site
sadim-privacy-reset-done = This site is back to { -brand-short-name }’s defaults.
sadim-privacy-forget-on = { -brand-short-name } will delete this site’s data when it closes.
sadim-privacy-forget-off = { -brand-short-name } will keep this site’s data.
sadim-privacy-save-error = Couldn’t save. Try again.
