# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Tests for scripts/check-patches.py: that a hunk's header is counted against
the lines under it, because scripts/apply.sh applies with --fuzz=0 and `patch`
refuses a mismatch only when a build gets that far. The guard came from the
feature line (ffa3265, 2026-12-21) and had no tests until 2026-12-24.

Run: python3 -m unittest discover -s tests/patches -p 'test_*.py'
"""

import importlib.util
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]


def load():
    spec = importlib.util.spec_from_file_location("check_patches", REPO / "scripts/check-patches.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


GOOD = """--- a/browser/base/content/x.xhtml
+++ b/browser/base/content/x.xhtml
@@ -531,6 +531,11 @@
       </box>
     </toolbarbutton>

+    <toolbarbutton id="wasl-button"
+                   class="toolbarbutton-1 chromeclass-toolbar-additional"
+                   removable="false"
+                   data-l10n-id="sadim-wasl-button"/>
+
     <toolbaritem id="PanelUI-button"
                  removable="false">
       <toolbarbutton id="PanelUI-menu-button"
"""


class HunkCounts(unittest.TestCase):
    def test_a_hunk_that_matches_its_header_is_accepted(self):
        self.assertEqual(load().hunk_problems(GOOD), [])

    def test_a_header_claiming_one_line_too_many_is_refused(self):
        broken = GOOD.replace("@@ -531,6 +531,11 @@", "@@ -531,6 +531,12 @@")
        found = load().hunk_problems(broken)
        self.assertTrue(found, "a hunk adding one line fewer than its header says passed")
        self.assertIn("-531", found[0])

    def test_a_hunk_ending_short_is_refused(self):
        short = GOOD.replace("@@ -531,6 +531,11 @@", "@@ -531,6 +531,10 @@")
        self.assertTrue(load().hunk_problems(short))

    def test_no_newline_marker_does_not_count(self):
        marked = GOOD + "\\ No newline at end of file\n"
        self.assertEqual(load().hunk_problems(marked), [])

    def test_the_repositorys_patches_all_count(self):
        module = load()
        found, files = module.problems()
        self.assertEqual(found, [], "\n".join(found))
        self.assertGreater(len(files), 100)


if __name__ == "__main__":
    unittest.main()
