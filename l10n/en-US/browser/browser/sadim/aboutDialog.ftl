# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's own strings in the About window (Help, About Sadim), loaded by
# patches/0172-sadim-about-dialog.patch. Firefox's own strings there are
# changed in l10n/<locale>/browser/browser/aboutDialog.ftl.

# The wordmark beside the mark, set as text in Sadim's faces until the owner
# draws a wordmark (internal identity notes row I14).
sadim-about-wordmark = { -brand-short-name }

# Shown under the wordmark: Sadim is built on Firefox's Extended Support
# Release. Firefox leaves this line in English in every language.
sadim-about-release-esr = Extended Support Release

# The update line when there is nothing to check against: a test build's channel carries an empty update file
# (docs/RELEASING-UPDATES.md), so "up to date" would claim more than is known
# (patches/0199-sadim-update-state.patch).
aboutdialog-update-not-checked = Not checked: this build does not receive updates.

# MPL 2.0 section 3.2: recipients are told how to obtain the source, and the
# About window is where they look for it (patches/0207-sadim-about-source.patch).
sadim-about-source = Get the source code
