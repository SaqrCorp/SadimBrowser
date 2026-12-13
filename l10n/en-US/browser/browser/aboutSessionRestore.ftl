# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# The page shown after the browser closes unexpectedly twice in a row (about:sessionrestore), and after a
# refresh (about:welcomeback), in Sadim's words: what happened, what is kept, what to press
# (SadimBrowser-internal/docs/research/behaviour.md section 10). The restore logic is Firefox's, unchanged.

restore-page-tab-title = Restore tabs
restore-page-error-title = { -brand-short-name } closed unexpectedly.
restore-page-problem-desc = Your tabs from last time are saved. Select Restore tabs to open them again.
restore-page-try-this = If { -brand-short-name } closes again when you restore, one of the tabs may be the cause. View the tabs, clear the ones you do not need, then restore.

restore-page-hide-tabs = Hide tabs
restore-page-show-tabs = View tabs

# Variables:
#    $windowNumber: Progressive number associated to each window
restore-page-window-label = Window { $windowNumber }

restore-page-restore-header =
    .label = Restore

restore-page-list-header =
    .label = Windows and tabs

restore-page-try-again-button =
    .label = Restore tabs
    .accesskey = R

restore-page-close-button =
    .label = Start without them
    .accesskey = S

welcome-back-tab-title = Refresh complete
welcome-back-page-title = Refresh complete
welcome-back-page-info = { -brand-short-name } is ready.

welcome-back-restore-button =
    .label = Continue
    .accesskey = C

welcome-back-restore-all-label = Restore all windows and tabs
welcome-back-restore-some-label = Restore only the ones you choose

welcome-back-page-info-link = Your add-ons and customizations were removed and your settings are back to their defaults. If this did not fix the problem, <a data-l10n-name="link-more">see what else you can try.</a>
