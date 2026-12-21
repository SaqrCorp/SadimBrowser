# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The address an update check goes to: Sadim's own, and what it says about the install.

Row ص6, from Brave's client configuration (brave-core 611e6833,
browser/extensions/updater/brave_update_client_config.cc, GetNetworkFetcherFactory: the update request sends no
cookies) and from what this tree already does: the address names the channel and the build target, where Mozilla's
names the version, the build ID, the locale, the OS version, the system capabilities and the distribution too. This is
the check that would catch a change to patches/0030 that made an update check name the install.

Run: python3 -m unittest discover -s tests/update -p 'test_*.py'
"""

import re
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
PATCH = REPO / "patches/0030-sadim-update-host.patch"
NETWORK = REPO / "docs/NETWORK.md"

# The placeholders Firefox fills in an update address, and which of them name the install rather than the build.
# %CHANNEL% and %BUILD_TARGET% are the build's; the rest are this copy of it, and two of them (the OS version and the
# system capabilities) describe the machine.
NAMED = ["%PRODUCT%", "%VERSION%", "%BUILD_ID%", "%LOCALE%", "%OS_VERSION%", "%SYSTEM_CAPABILITIES%",
         "%DISTRIBUTION%", "%DISTRIBUTION_VERSION%"]


def added_url():
    """The URL line patches/0030 adds, as the browser compiles it."""
    for line in PATCH.read_text(encoding="utf-8").splitlines():
        if line.startswith("+URL="):
            return line[1:]
    raise AssertionError("patches/0030 adds no URL line")


class UpdateAddress(unittest.TestCase):
    def test_the_host_is_github_and_the_path_is_the_updates_tag(self):
        patch = PATCH.read_text(encoding="utf-8")
        self.assertIn('+    appini_defines["MOZ_APPUPDATE_HOST"] = "github.com"', patch)
        self.assertNotIn("aus5.mozilla.org", added_url())
        self.assertIn("/SaqrCorp/SadimBrowser/releases/download/updates/", added_url())

    def test_the_address_names_the_channel_and_the_target_only(self):
        url = added_url()
        for placeholder in ("%CHANNEL%", "%BUILD_TARGET%"):
            self.assertIn(placeholder, url)
        for placeholder in NAMED:
            self.assertNotIn(placeholder, url, f"{placeholder} names the install in an update check")
        # One file per channel and platform, which is what publish-updates.yml writes.
        self.assertTrue(url.endswith("/%CHANNEL%-%BUILD_TARGET%.xml"), url)

    def test_the_browser_sends_nothing_else(self):
        # The address is all the updater sends: no query, no fragment, nothing carried over from the profile.
        url = added_url()
        self.assertNotIn("?", url)
        self.assertNotIn("#", url)

    def test_the_network_note_says_so(self):
        note = NETWORK.read_text(encoding="utf-8")
        row = next(line for line in note.splitlines() if "releases/download/updates/" in line)
        self.assertIn("No identifier", row)
        self.assertIn("patches/0030-sadim-update-host.patch", row)


if __name__ == "__main__":
    unittest.main()
