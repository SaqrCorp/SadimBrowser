# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The hunk rule scripts/check-patches.py applies to every patch.

scripts/apply.sh applies with --fuzz=0, so a hunk header that disagrees with the lines it carries stops the build
rather than warning. That happened on 2026-12-21 to patches/0032 while its own added block grew by two lines, and no
check caught it: the patch set was read for its reasons and its a/ b/ form only.

Run: python3 -m unittest discover -s tests/rebase
"""

import importlib.util
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("check_patches", REPO / "scripts/check-patches.py")
cp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cp)

GOOD = """--- a/browser/components/moz.build
+++ b/browser/components/moz.build
@@ -1,2 +1,4 @@
 one
 two
+three
+four
"""

BAD = """--- a/browser/components/moz.build
+++ b/browser/components/moz.build
@@ -1,2 +1,3 @@
 one
 two
+three
+four
"""


class Hunks(unittest.TestCase):
    def test_a_hunk_that_carries_what_it_says_passes(self):
        self.assertEqual(cp.hunk_problems(GOOD), [])

    def test_a_hunk_whose_count_is_off_fails(self):
        problems = cp.hunk_problems(BAD)
        self.assertEqual(len(problems), 1)
        self.assertIn("says 2/3", problems[0])
        self.assertIn("carries 2/4", problems[0])

    def test_removed_lines_are_counted_on_the_old_side(self):
        text = """--- a/x
+++ b/x
@@ -1,3 +1,2 @@
 one
-two
 three
"""
        self.assertEqual(cp.hunk_problems(text), [])

    def test_every_patch_in_the_tree_passes(self):
        # The real patch set: one bad header is a build that stops at the patch step.
        for patch in sorted(cp.PATCHES.glob("*.patch")):
            self.assertEqual(cp.hunk_problems(patch.read_text(encoding="utf-8", errors="replace")), [],
                             f"patches/{patch.name}")


if __name__ == "__main__":
    unittest.main()
