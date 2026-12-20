# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Tests for scripts/launch-hosts.py on small made-up repositories.

Sample hosts end in .example and .test, never in a suffix launch/hosts.json
watches, so this file never trips the real check. Standard library only:
  python3 -m unittest discover -s tests/launch -v
"""

import copy
import importlib.util
import json
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("launch_hosts", REPO / "scripts/launch-hosts.py")
lh = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lh)

OLD = {
    "hosts": {"site": "site.old.example", "crash": "site.old.example", "nour": "nour.old.example"},
    "contact": "owner@mail.example",
    "operator": {"en": "Trade", "ar": "تجاري"},
    "operatorPlaces": [{"file": "NOTICE", "text": "Copyright {en}"}],
    "watch": ["old.example", "mail.example"],
    "allowed": ["old.example"],
    "skip": {"samples": ["tests/*"], "keep": ["launch/hosts.json"], "upstream": []},
}


def moved(**hosts):
    new = copy.deepcopy(OLD)
    new["hosts"].update(hosts)
    return new


class Check(unittest.TestCase):
    def test_declared_hosts_pass_and_an_undeclared_one_fails(self):
        files = {
            "a.js": 'fetch("https://site.old.example/crash/submit");\n',
            "b.md": "Write to owner@mail.example or see old.example.\n",
            "NOTICE": "Copyright Trade\n",
            "c.test.mjs": r'assert.match(p, /https:\/\/nour\.old\.example\/x/);' + "\n",
        }
        report, problems = lh.check(OLD, files)
        self.assertEqual(problems, [])
        self.assertIn("hosts.crash = site.old.example/crash: 1 lines in 1 files", report)
        self.assertIn("  c.test.mjs:1", report)

        files["d.txt"] = "stray.old.example and other@mail.example\n"
        _, problems = lh.check(OLD, files)
        self.assertEqual(len(problems), 2)
        self.assertTrue(all(p.startswith("d.txt:1: ") for p in problems))

    def test_a_missing_operator_place_fails(self):
        _, problems = lh.check(OLD, {"NOTICE": "Copyright Someone\n"})
        self.assertEqual(len(problems), 1)
        self.assertIn("operator place", problems[0])


class Rewrite(unittest.TestCase):
    FILES = {
        "mozconfig": "--with-crashreporter-url=https://site.old.example/crash\n",
        "prefs.js": 'pref("a", "https://site.old.example/?x");\npref("b", "https://nour.old.example/api");\n',
        "re.test.mjs": r"/nour\.old\.example\/api/" + "\n",
        "built.test.mjs": r"new RegExp(`https://nour\\.old\\.example/${x}`)" + "\n",
        "other.txt": "x-site.old.example site.old.example.org site.old.examples\n",
        "tests/sample.mjs": 'const HOST = "https://site.old.example";\n',
        "NOTICE": "Copyright Trade\n",
    }

    def test_site_and_crash_move_apart(self):
        new = moved(site="sadim.saqr.test", crash="crash.saqr.test", nour="nour.saqr.test")
        out = lh.rewrite(OLD, new, self.FILES)
        self.assertEqual(out["mozconfig"], "--with-crashreporter-url=https://crash.saqr.test/crash\n")
        self.assertIn('"https://sadim.saqr.test/?x"', out["prefs.js"])
        self.assertIn('"https://nour.saqr.test/api"', out["prefs.js"])
        self.assertEqual(out["re.test.mjs"], r"/nour\.saqr\.test\/api/" + "\n")
        self.assertEqual(out["built.test.mjs"], r"new RegExp(`https://nour\\.saqr\\.test/${x}`)" + "\n")
        self.assertNotIn("other.txt", out)
        self.assertNotIn("tests/sample.mjs", out)
        self.assertNotIn("NOTICE", out)

    def test_an_unmoved_crash_url_stays_when_the_site_moves(self):
        out = lh.rewrite(OLD, moved(site="sadim.saqr.test"), self.FILES)
        self.assertNotIn("mozconfig", out)
        self.assertIn("https://sadim.saqr.test/?x", out["prefs.js"])

    def test_the_operator_changes_only_in_its_places(self):
        new = copy.deepcopy(OLD)
        new["operator"] = {"en": "Trade Registered", "ar": "تجاري مسجل"}
        out = lh.rewrite(OLD, new, {"NOTICE": "Copyright Trade\n", "README": "Copyright Trade\n"})
        self.assertEqual(out, {"NOTICE": "Copyright Trade Registered\n"})

    def test_one_old_value_cannot_go_two_ways(self):
        old = moved(nour="site.old.example")
        with self.assertRaises(ValueError):
            lh.rewrite(old, moved(site="a.saqr.test", nour="b.saqr.test"), {})

    def test_the_next_config_still_allows_the_old_hosts(self):
        config = lh.next_config(OLD, moved(site="sadim.saqr.test"))
        self.assertEqual(config["hosts"]["site"], "sadim.saqr.test")
        self.assertIn("site.old.example", config["allowed"])


class RealConfig(unittest.TestCase):
    def test_launch_hosts_json_has_every_key(self):
        config = json.loads((REPO / lh.CONFIG).read_text(encoding="utf-8"))
        self.assertEqual(
            set(config["hosts"]),
            # sync: the storage server sync/ deploys (sync/wrangler.toml, its
            # workflow, and the token contract name it).
            {"site", "crash", "nour", "wasl", "saqrId", "sync", "shield", "shieldReport", "icons"},
        )
        self.assertEqual(set(config["operator"]), {"en", "ar"})
        self.assertTrue(config["contact"] and config["watch"])


if __name__ == "__main__":
    unittest.main()
