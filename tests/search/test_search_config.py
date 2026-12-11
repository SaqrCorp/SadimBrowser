# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Sadim's search configuration: Nour the default, DuckDuckGo the fallback.

scripts/make-search-config.py runs on a small copy of Firefox's dumps, and
the default is picked the way Firefox's selector picks it
(third_party/application-services/components/search/src/filter.rs,
determine_default_engines: the last specific default whose environment
matches wins, else the global default). Owner, 2026-12-11.
Run: python3 -m unittest discover -s tests/search
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]

DDG = {
    "identifier": "ddg",
    "recordType": "engine",
    "base": {
        "name": "DuckDuckGo",
        "partnerCode": "ffab",
        "urls": {
            "search": {
                "base": "https://duckduckgo.com/",
                "params": [{"name": "t", "value": "{partnerCode}"}],
                "searchTermParamName": "q",
            },
            "suggestions": {
                "base": "https://ac.duckduckgo.com/ac/",
                "params": [{"name": "type", "value": "list"}],
                "searchTermParamName": "q",
            },
        },
    },
    "variants": [
        {
            "environment": {"allRegionsAndLocales": True},
            "subVariants": [{"environment": {"channels": ["esr"]}, "partnerCode": "ftsa"}],
        }
    ],
}


def matches(env, locale):
    """Firefox's matches_region_and_locale for a locale, any region."""
    if locale in env.get("excludedLocales", []):
        return False
    if env.get("allRegionsAndLocales"):
        return True
    return locale in env.get("locales", [])


class SearchConfig(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        main = Path(tmp.name) / "services/settings/dumps/main"
        (main / "search-config-icons").mkdir(parents=True)
        records = [
            DDG,
            {"recordType": "defaultEngines", "globalDefault": "google", "specificDefaults": []},
            {"recordType": "engineOrders", "orders": []},
        ]
        (main / "search-config-v2.json").write_text(json.dumps({"data": records, "timestamp": 1}))
        (main / "search-config-overrides-v2.json").write_text(json.dumps({"data": [], "timestamp": 1}))
        (main / "search-config-icons.json").write_text(json.dumps({"data": [], "timestamp": 1}))
        (main / "moz.build").write_text("")
        subprocess.run([sys.executable, str(REPO / "scripts/make-search-config.py"), tmp.name], check=True,
                       capture_output=True)
        data = json.loads((main / "sadim-search-config-v2.json").read_text())["data"]
        cls.engines = {r["identifier"]: r for r in data if r.get("recordType") == "engine"}
        cls.defaults = next(r for r in data if r.get("recordType") == "defaultEngines")
        cls.orders = next(r for r in data if r.get("recordType") == "engineOrders")["orders"]

    def default_for(self, locale):
        for rule in reversed(self.defaults["specificDefaults"]):
            if matches(rule["environment"], locale):
                return rule["default"]
        return self.defaults["globalDefault"]

    def test_nour_is_the_default_where_it_serves_the_language(self):
        for locale in ("en-US", "en-GB", "en-CA"):
            self.assertEqual(self.default_for(locale), "nour", locale)
        self.assertEqual(self.default_for("ar"), "nour-ar")
        self.assertEqual(self.defaults["globalDefault"], "nour")

    def test_duckduckgo_is_the_default_for_other_languages(self):
        for locale in ("fr", "de", "tr", "ur", "fa"):
            self.assertEqual(self.default_for(locale), "ddg", locale)

    def test_duckduckgo_comes_right_after_nour(self):
        order = [o["order"] for o in self.orders if o["environment"].get("allRegionsAndLocales")]
        self.assertEqual(order, [["nour", "nour-ar", "ddg"]])

    def test_duckduckgo_uses_its_own_addresses_with_no_partner_code(self):
        ddg = self.engines["ddg"]
        self.assertNotIn("{partnerCode}", json.dumps(ddg))
        self.assertNotIn("partnerCode", json.dumps(ddg))
        urls = ddg["base"]["urls"]
        self.assertEqual(urls["search"]["base"], "https://duckduckgo.com/")
        self.assertNotIn("params", urls["search"])
        self.assertEqual(urls["suggestions"]["base"], "https://ac.duckduckgo.com/ac/")

    def test_nour_keeps_its_ids_and_names(self):
        # Firefox keeps a user's default by engine id, so the ids and names must not change with Nour's host.
        for ident, name, hl in (("nour", "Nour", "en"), ("nour-ar", "نور", "ar")):
            engine = self.engines[ident]
            self.assertEqual(engine["base"]["name"], name)
            urls = engine["base"]["urls"]
            self.assertEqual(urls["search"]["base"], NOUR + "/search")
            self.assertEqual(urls["search"]["params"], [{"name": "hl", "value": hl}])
            self.assertEqual(urls["suggestions"]["base"], NOUR + "/api/v1/suggest")


# Nour's canonical host, on Nour's own Cloudflare account (2026-12-11).
NOUR = "https://search.nourengine.workers.dev"
# A host Nour used for part of 2026-12-11; it answers 301 to NOUR, so no runtime file may call it.
RETIRED_HOST = "nour" + ".sqr" + ".workers.dev"


class NourHost(unittest.TestCase):
    def test_no_runtime_file_references_the_retired_host(self):
        files = subprocess.run(["git", "ls-files", "-z"], cwd=REPO, check=True, capture_output=True,
                               text=True).stdout.split("\0")
        found = []
        for name in filter(None, files):
            if name.startswith(("docs/", ".agents/")) or name.endswith(".md"):
                continue
            path = REPO / name
            if path.is_file() and RETIRED_HOST in path.read_text(encoding="utf-8", errors="ignore"):
                found.append(name)
        self.assertEqual(found, [])


if __name__ == "__main__":
    unittest.main()
