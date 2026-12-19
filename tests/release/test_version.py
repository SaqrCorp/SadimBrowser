# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Tests for scripts/sadim-version.py on small made-up repositories.

The version a build carries and the version a person sees are two different
things (docs/RELEASE_ENGINEERING.md, Versions), and both are silent when they
break: a build with no "esr" on its display stops being an ESR build, and a
release name that leaks into version.txt changes what the updater compares.
Standard library only:
  python3 -m unittest discover -s tests/release -v
"""

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("sadim_version", REPO / "scripts/sadim-version.py")
sv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sv)


class VersionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name)
        (self.path / "upstream.txt").write_text("153.9.0esr\n", encoding="utf-8")
        (self.path / "version.txt").write_text("153.9.0.1\n", encoding="utf-8")
        self.names({"153.9.0.1": "1.0"})
        self.old = sv.REPO
        sv.REPO = str(self.path)
        self.addCleanup(setattr, sv, "REPO", self.old)

    def names(self, mapping):
        (self.path / "release-names.json").write_text(json.dumps(mapping), encoding="utf-8")

    def test_a_release_keeps_its_build_version_and_shows_its_name(self):
        plan = sv.plan("release")
        self.assertEqual(plan["version"], "153.9.0.1")
        self.assertEqual(plan["tag"], "v153.9.0.1")
        self.assertEqual(plan["display"], "1.0esr")

    def test_a_dev_build_takes_the_next_free_alpha(self):
        # An installed dev build has to have a higher version to update to, so
        # dev numbers climb with the tags that exist (153.9.0.1a1, a2, ...).
        plan = sv.plan("dev", tags={"v153.9.0.1a1", "v153.9.0.1a2"})
        self.assertEqual(plan["version"], "153.9.0.1a3")
        self.assertEqual(plan["tag"], "v153.9.0.1a3")
        self.assertEqual(plan["display"], "153.9.0.1a3esr")
        self.assertEqual(plan["mar_channel_id"], "sadim-dev")
        self.assertEqual(plan["prerelease"], "true")
        self.assertEqual(sv.plan("dev")["version"], "153.9.0.1a1")

    def test_a_beta_shows_its_build_version(self):
        plan = sv.plan("beta", tags=["v153.9.0.1b1", "v153.9.0.1b2", "v153.9.0.1b3"])
        self.assertEqual(plan["version"], "153.9.0.1b4")
        self.assertEqual(plan["display"], "153.9.0.1b4esr")

    def test_a_test_build_shows_its_build_version(self):
        self.assertEqual(sv.plan("test")["display"], "153.9.0.1a0esr")

    def test_stamp_writes_the_build_version_and_the_display(self):
        sv.stamp(str(self.path), "153.9.0.1")
        config = self.path / "sadim" / "config"
        self.assertEqual((config / "version.txt").read_text(encoding="utf-8").strip(), "153.9.0.1")
        self.assertEqual((config / "version_display.txt").read_text(encoding="utf-8").strip(), "1.0esr")

    def test_the_esr_suffix_is_added_once(self):
        self.names({"153.9.0.1": "1.0esr"})
        with self.assertRaises(ValueError):
            sv.plan("release")

    def test_a_name_is_numbers_and_dots(self):
        self.names({"153.9.0.1": "1.0 beta"})
        with self.assertRaises(ValueError):
            sv.plan("release")

    def test_a_version_with_no_name_shows_its_number(self):
        self.names({})
        self.assertEqual(sv.plan("release")["display"], "153.9.0.1esr")

    def test_no_file_at_all_is_no_names(self):
        (self.path / "release-names.json").unlink()
        self.assertEqual(sv.plan("release")["display"], "153.9.0.1esr")

    def test_version_txt_must_match_the_pinned_esr(self):
        (self.path / "version.txt").write_text("153.10.0.1\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            sv.plan("release")

    def test_a_released_tag_is_refused(self):
        with self.assertRaises(ValueError):
            sv.plan("release", tags=["v153.9.0.1"])


if __name__ == "__main__":
    unittest.main()
