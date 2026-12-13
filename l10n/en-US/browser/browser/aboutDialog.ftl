# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# The About dialog credits Mozilla in words only, and drops the links that
# present Mozilla as Sadim's maker.

community-exp = { -brand-short-name } is made by { -vendor-short-name } from Mozilla Firefox source code, the work of a <label data-l10n-name="community-exp-creditsLink">global community</label>.

community-2 = { -brand-short-name } is made by { -vendor-short-name } from Mozilla Firefox source code, the work of a <label data-l10n-name="community-creditsLink">global community</label>.

# No link to the Mozilla Foundation's donation page or Firefox's contribute page: a message without the two
# named labels drops them from the dialog (owner, 2026-12-12; internal redesign notes, round 2).
helpus = { -brand-short-name } is open source, under the Mozilla Public License 2.0, the same license as Firefox.

# patches/0040-about-dialog-links.patch drops Mozilla's terms of use link and points this one at Sadim's own
# privacy settings.
bottom-links-privacy = Privacy settings

# The update channel in words (docs/RELEASING-UPDATES.md section 2). A release
# build hides the line (aboutDialog.js), so release has no variant here.
# Variables:
#   $channel (String): the build's update channel (test, dev, beta, nightly)
aboutdialog-channel-description =
    { $channel ->
        [test] This is a test build. It does not receive updates.
        [dev] Development channel: early builds for testers, updated often.
        [beta] Beta channel: new versions arrive here first.
        [nightly] Nightly channel: a new build every day.
       *[other] This build receives updates from a channel of its own.
    }

aboutdialog-help-user = { -brand-product-name } help
aboutdialog-submit-feedback = Send feedback
releaseNotes-link = What’s new

# Variables:
#   $version (String): Sadim's version, e.g. 153.9.0.1
#   $bits (Number): bits of the architecture (32 or 64)
aboutDialog-version = Version { $version } ({ $bits }-bit)
# Variables:
#   $version (String): the version of a test or dev build, e.g. 153.9.0.1a0
#   $isodate (String): the build date in ISO format, e.g. 2026-12-12
#   $bits (Number): bits of the architecture (32 or 64)
aboutDialog-version-nightly = Version { $version } (built { $isodate }, { $bits }-bit)
# Variables:
#   $version (String): Sadim's version, e.g. 153.9.0.1
#   $arch (String): name of the architecture (arm, aarch64, etc.)
aboutdialog-version-arch = Version { $version } ({ $arch })
# Variables:
#   $version (String): the version of a test or dev build, e.g. 153.9.0.1a0
#   $isodate (String): the build date in ISO format, e.g. 2026-12-12
#   $arch (String): name of the architecture (arm, aarch64, etc.)
aboutdialog-version-arch-nightly = Version { $version } (built { $isodate }, { $arch })

bottomLinks-license = Licensing information
update-updateButton =
    .label = Restart to update { -brand-shorter-name }
    .accesskey = R

# No dash in the progress line (Sadim's writing rule).
# Variables:
#   $transfer (string) - Transfer progress.
aboutdialog-update-downloading = Downloading update (<label data-l10n-name="download-status">{ $transfer }</label>)
