# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""scripts/check-prefs.py on small fake Firefox trees.

The check runs at the end of scripts/apply.sh, after settings/prefs.js has been
copied into the tree as the branding prefs. A pref that only Sadim's own pref
files name must still fail, or the check passes every name it is given.
Run: python3 -m unittest discover -s tests/rebase
"""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]


def write(root, rel, text):
    path = root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


class CheckPrefs(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.src = self.root / "src"
        write(self.src, "modules/libpref/init/StaticPrefList.yaml", "- name: app.static.pref\n  type: bool\n")
        write(self.src, "browser/modules/Reader.sys.mjs", 'Services.prefs.getBoolPref("app.read.pref");\n')

    def run_check(self, prefs):
        write(self.root, "prefs.js", "".join(f'pref("{name}", false);\n' for name in prefs))
        return subprocess.run(
            [sys.executable, str(REPO / "scripts/check-prefs.py"), str(self.src), str(self.root / "prefs.js")],
            capture_output=True, text=True,
        )

    def test_read_pref_passes(self):
        self.assertEqual(self.run_check(["app.read.pref", "app.static.pref"]).returncode, 0)

    def test_definitions_are_not_reads(self):
        for rel in ("browser/branding/sadim/pref/firefox-branding.js",
                    "browser/components/sadimtor/profile/tor-window-prefs.js",
                    "browser/app/profile/firefox.js",
                    "modules/libpref/init/all.js"):
            write(self.src, rel, 'pref("app.dead.pref", false);\n')
        result = self.run_check(["app.read.pref", "app.dead.pref"])
        self.assertEqual(result.returncode, 1)
        self.assertIn("app.dead.pref", result.stderr + result.stdout)
        self.assertNotIn("app.read.pref is not", result.stderr + result.stdout)

    def test_branch_and_built_names(self):
        write(self.src, "browser/modules/ContentCrashHandlers.sys.mjs",
              'XPCOMUtils.defineLazyPreferenceGetter(this, "x", "browser.tabs.crashReporting.", "requestEmail");\n'
              'getBoolPref(`browser.migrate.${key}.enabled`);\n'
              'getCharPref(`browser.backup.template.fallback-download.${updateChannel}`);\n')
        write(self.src, "gfx/thebes/gfxPlatformFontList.cpp", 'const char* k = "font.name-list.";\n')
        result = self.run_check(["browser.tabs.crashReporting.requestEmail", "browser.migrate.arc.enabled",
                                 "browser.backup.template.fallback-download.release", "font.name-list.serif.ar"])
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)


if __name__ == "__main__":
    unittest.main()
