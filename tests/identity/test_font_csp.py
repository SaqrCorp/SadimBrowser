# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""scripts/check-font-csp.py: a page that loads Firefox's skin allows chrome: fonts.

Run with
  python3 -m unittest discover -s tests/identity -v
"""

import importlib.util
import re
import tempfile
import unittest
from pathlib import Path

from test_identity import REPO

spec = importlib.util.spec_from_file_location("check_font_csp", REPO / "scripts/check-font-csp.py")
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)

PAGE = """<!DOCTYPE html>
<html><head>
<meta http-equiv="Content-Security-Policy"
  content="{policy}">
{link}
</head></html>
"""
SKIN = '<link rel="stylesheet" href="chrome://global/skin/in-content/common.css">'


class FontPolicy(unittest.TestCase):
    def tree(self, pages):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        for rel, text in pages.items():
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_text(text, encoding="utf-8")
        return root

    def test_blocking_page_found(self):
        root = self.tree({
            "browser/a/blocked.html": PAGE.format(policy="default-src 'none'; style-src chrome:;", link=SKIN),
            "browser/a/allowed.html": PAGE.format(policy="default-src 'none'; font-src chrome:;", link=SKIN),
            "browser/a/chrome-default.html": PAGE.format(policy="default-src chrome:;", link=SKIN),
            "browser/a/no-skin.html": PAGE.format(policy="default-src 'none';", link=""),
            "browser/a/tests/blocked.html": PAGE.format(policy="default-src 'none';", link=SKIN),
            "toolkit/b/font-none.xhtml": PAGE.format(policy="default-src chrome:; font-src 'none';", link=SKIN),
        })
        self.assertEqual(check.problems(root), ["browser/a/blocked.html", "toolkit/b/font-none.xhtml"])

    def test_meta_attributes_in_any_order(self):
        root = self.tree({
            "browser/a/reversed.html": f"""<meta content="default-src 'none'" http-equiv="Content-Security-Policy">{SKIN}""",
            "browser/a/single.html": f"""<meta http-equiv='content-security-policy' content="default-src 'none'">{SKIN}""",
            "browser/a/allowed.html": f"""<meta content="default-src 'none'; font-src chrome:" http-equiv=Content-Security-Policy>{SKIN}""",
        })
        self.assertEqual(check.problems(root), ["browser/a/reversed.html", "browser/a/single.html"])

    def test_first_directive_wins(self):
        self.assertTrue(check.blocks_chrome_fonts("font-src 'none'; font-src chrome:"))
        self.assertFalse(check.blocks_chrome_fonts("font-src chrome:; font-src 'none'"))

    def test_sources(self):
        for source in ("chrome:", "CHROME:", "chrome://global", "chrome://global/", "chrome://GLOBAL/skin/",
                       "chrome://global/skin/sadim/fonts/", "chrome://*", "*"):
            self.assertFalse(check.blocks_chrome_fonts(f"font-src {source}"), source)
        for source in ("chrome://browser/", "chrome://global/content/", "chrome://global/skin/sadim/fonts",
                       "chrome://global/Skin/", "resource:", "'self'", "'none'"):
            self.assertTrue(check.blocks_chrome_fonts(f"font-src {source}"), source)

    def test_patch_covers_every_page_it_names(self):
        patch = (REPO / "patches/0157-sadim-page-font-src.patch").read_text(encoding="utf-8")
        files = re.findall(r"^\+\+\+ b/(\S+)", patch, re.M)
        self.assertGreaterEqual(len(files), 10)
        added = [line for line in patch.splitlines() if line.startswith("+") and not line.startswith("+++")]
        self.assertEqual(len(added), len(files))
        for line in added:
            self.assertIn("default-src 'none'; font-src chrome:;", line)

    def test_apply_runs_it(self):
        self.assertIn("scripts/check-font-csp.py", (REPO / "scripts/apply.sh").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
