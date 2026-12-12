# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The benchmark's own logic, without a browser: python3 -m unittest tests/bench/test_bench.py
(needs selenium from tests/bench/requirements.txt, which bench.py imports)."""
import sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bench  # noqa: E402


class TabPages(unittest.TestCase):
    def test_fifty_distinct_pages_alternate_languages(self):
        self.assertEqual(len(bench.TAB_PAGES), 50)
        self.assertEqual(len(set(bench.TAB_PAGES)), 50)
        arabic = {site["url"] for site in bench.SITES["arabic"]}
        self.assertEqual([url in arabic for url in bench.TAB_PAGES[:4]], [False, True, False, True])

    def test_every_tab_count_fits_the_list(self):
        self.assertLessEqual(max(bench.TAB_COUNTS), len(bench.TAB_PAGES))


class NewTab(unittest.TestCase):
    def test_every_reported_number_is_returned_by_the_page_script(self):
        for key in bench.NEWTAB_KEYS:
            self.assertIn(f"{key}:", bench.NEWTAB_JS)


class Sets(unittest.TestCase):
    def test_values_are_json_else_strings(self):
        self.assertEqual(bench.parse_sets(["a:x.count=1", "a:x.on=false", "b:x.mode=lowbattery"]),
                         {"a": {"x.count": 1, "x.on": False}, "b": {"x.mode": "lowbattery"}})

    def test_a_malformed_item_fails(self):
        for item in ("a", "a:x", ":x=1", "a:=1"):
            with self.assertRaises(ValueError, msg=item):
                bench.parse_sets([item])


class Spread(unittest.TestCase):
    def test_median_and_quartiles(self):
        self.assertEqual(bench.spread([5, 1, 3, 2, 4]), {"median": 3, "q1": 2.0, "q3": 4.0, "n": 5})

    def test_one_value_has_no_quartiles(self):
        self.assertEqual(bench.spread([7]), {"median": 7, "q1": None, "q3": None, "n": 1})


if __name__ == "__main__":
    unittest.main()
