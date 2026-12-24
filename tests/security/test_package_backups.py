# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""A package that carries a patch's or an editor's backup fails.

The b3 package shipped AboutPreferences.sys.mjs.orig and TopSitesFeed.sys.mjs.orig
inside browser/omni.ja: patch's --backup-if-mismatch left them in the tree and the
new tab's jar glob packaged its lib/ whole (2026-12-21). The cause is fixed in
scripts/apply.sh; this is the check that a package cannot carry one again.
Run: python3 -m unittest discover -s tests/security
"""

import importlib.util
import io
import sys
import tempfile
import unittest
from pathlib import Path

try:
    import tomllib  # noqa: F401 - what check-package-names.py imports
    del tomllib
except ModuleNotFoundError:  # Python 3.10 and older; CI runs 3.12
    raise unittest.SkipTest("check-package-names.py imports tomllib, which this Python does not have")

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "check-package-names.py"
ALLOW = Path(__file__).resolve().parents[2] / "scripts" / "package-names-allow.toml"

spec = importlib.util.spec_from_file_location("check_package_names", SCRIPT)
check_package_names = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_package_names)


def run_check(package):
    """check() on one package, with the real allow list, and nothing printed."""
    allow = check_package_names.Allow(ALLOW)
    out, err = io.StringIO(), io.StringIO()
    stdout, stderr = check_package_names.sys.stdout, check_package_names.sys.stderr
    check_package_names.sys.stdout, check_package_names.sys.stderr = out, err
    try:
        return check_package_names.check([package], allow, None), err.getvalue()
    finally:
        check_package_names.sys.stdout, check_package_names.sys.stderr = stdout, stderr


class Backups(unittest.TestCase):
    def package(self, names):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        for name in names:
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("x", encoding="utf-8")
        return root

    def test_each_kind_of_backup_fails(self):
        for name in (
            "browser/builtin-addons/newtab/lib/AboutPreferences.sys.mjs.orig",
            "browser/builtin-addons/newtab/lib/TopSitesFeed.sys.mjs.rej",
            "browser/omni.ja.bak",
            "scripts/apply.sh.swp",
            "README.md~",
        ):
            with self.subTest(name=name):
                status, errors = run_check(self.package([name, "browser/readme.txt"]))
                self.assertEqual(status, 1, errors)
                self.assertIn("backup:", errors)

    def test_a_clean_package_passes(self):
        root = self.package([
            "browser/builtin-addons/newtab/lib/AboutPreferences.sys.mjs",
            "browser/readme.txt",
            "README.md",
        ])
        status, errors = run_check(root)
        self.assertEqual(status, 0, errors)

    def test_a_name_that_only_mentions_a_backup_passes(self):
        # ".orig" inside a name, not at its end, is not a backup.
        status, errors = run_check(self.package(["browser/original.css", "browser/rejoin.js"]))
        self.assertEqual(status, 0, errors)


if __name__ == "__main__":
    unittest.main()
