# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Tests for scripts/sadim-version.py: Firefox's version order, the version
each channel's build gets, and which update files offer what to whom.

Run: python3 -m unittest discover -s tests/update -p 'test_*.py'
"""

import importlib.util
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, REPO / "scripts" / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sv = load("sadim_version", "sadim-version.py")
mux = load("make_update_xml_v", "make-update-xml.py")

# xpcom/tests/unit/test_versioncomparator.js at 153.9.0esr: ascending, none equal.
MOZILLA_ASCENDING = [
    "pre", str(0x1F0000000), "0.9", "0.9.1", "1.0pre1", "1.0pre2", "1.0", "1.1pre", "1.1pre1a", "1.1pre1",
    "1.1pre10a", "1.1pre10", "1.1", "1.1.0.1", "1.1.1", "1.1.*", "1.*", "2.0", "2.1", "3.0.-1", "3.0",
]
MOZILLA_EQUAL = ["1.1pre", "1.1pre0", "1.0+"]

# The order Sadim's builds must have, oldest first.
SADIM_ASCENDING = [
    "153.9.0", "153.9.0.1a0", "153.9.0.1a1", "153.9.0.1b1", "153.9.0.1b2", "153.9.0.1b10", "153.9.0.1",
    "153.9.0.2a0", "153.9.0.2a1", "153.9.0.2b1", "153.9.0.2", "153.10.0.1a1", "153.10.0.1", "160.1.0.1",
]

# Which MAR channel IDs a build accepts (mozconfigs/common ACCEPTED_MAR_CHANNEL_IDS).
ACCEPTS = {
    "dev": {"sadim-dev"},
    "beta": {"sadim-beta", "sadim-release"},
    "release": {"sadim-release"},
    "test": {"sadim-test"},
}


class CompareTest(unittest.TestCase):
    def assert_ascending(self, versions):
        for i, a in enumerate(versions):
            for j, b in enumerate(versions):
                expected = (i > j) - (i < j)
                self.assertEqual(sv.compare(a, b), expected, f"compare({a!r}, {b!r})")

    def test_mozilla_vectors(self):
        self.assert_ascending(MOZILLA_ASCENDING)
        for a in MOZILLA_EQUAL:
            for b in MOZILLA_EQUAL:
                self.assertEqual(sv.compare(a, b), 0, (a, b))

    def test_sadim_order(self):
        self.assert_ascending(SADIM_ASCENDING)

    def test_command_line(self):
        r = subprocess.run(["python3", str(REPO / "scripts" / "sadim-version.py"), "compare", "153.9.0.1b1", "153.9.0.1"],
                           capture_output=True, text=True, check=True)
        self.assertEqual(r.stdout.strip(), "-1")


class PlanTest(unittest.TestCase):
    def test_committed_version_matches_upstream(self):
        core = sv.core_version()
        esr = (REPO / "upstream.txt").read_text().strip().removesuffix("esr")
        self.assertTrue(core.startswith(esr + "."), core)

    def test_each_channel(self):
        p = lambda channel, tags=(): sv.plan(channel, tags, core="153.9.0.1", esr="153.9.0esr")  # noqa: E731
        self.assertEqual((p("release")["version"], p("release")["tag"], p("release")["prerelease"]),
                         ("153.9.0.1", "v153.9.0.1", "false"))
        self.assertEqual((p("beta")["version"], p("beta")["tag"]), ("153.9.0.1b1", "v153.9.0.1b1"))
        self.assertEqual(p("beta", ["v153.9.0.1b1", "v153.9.0.1b2", "v153.9.0.0b9", "dev"])["version"], "153.9.0.1b3")
        self.assertEqual((p("dev")["version"], p("dev")["tag"]), ("153.9.0.1a1", "v153.9.0.1a1"))
        self.assertEqual((p("test")["version"], p("test")["tag"]), ("153.9.0.1a0", ""))
        for channel in sv.CHANNELS:
            plan = p(channel)
            self.assertEqual(plan["display"], sv.display_version(plan["version"]))
            self.assertTrue(plan["display"].endswith("esr"), plan["display"])
            self.assertEqual(plan["mar_channel_id"], f"sadim-{channel}")
            self.assertEqual(plan["prerelease"], "false" if channel == "release" else "true")

    def test_refusals(self):
        with self.assertRaisesRegex(ValueError, "already released"):
            sv.plan("beta", ["v153.9.0.1"], core="153.9.0.1", esr="153.9.0esr")
        with self.assertRaisesRegex(ValueError, "upstream.txt pins"):
            sv.plan("release", core="153.8.0.4", esr="153.9.0esr")
        for bad in ("153.9.0", "153.9.0.0", "153.9.0.1b1", "153.9.0-1"):
            with self.assertRaisesRegex(ValueError, "version.txt"):
                sv.plan("release", core=bad, esr="153.9.0esr")
        with self.assertRaises(ValueError):
            sv.plan("nightly", core="153.9.0.1", esr="153.9.0esr")

    def test_stamp(self):
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp)
        sv.stamp(tmp, "153.9.0.1b2")
        self.assertEqual((tmp / "sadim/config/version.txt").read_text(), "153.9.0.1b2\n")
        self.assertEqual((tmp / "sadim/config/version_display.txt").read_text(), "153.9.0.1b2esr\n")
        for bad in ("153.9.0-1", "x", "153.9.0.1rc1"):
            with self.assertRaises(ValueError):
                sv.stamp(tmp, bad)

    def test_display_keeps_esr_and_release_config(self):
        # build/moz.configure/init.configure milestone(): MOZ_ESR comes from the
        # display version ending in "esr"; NIGHTLY_BUILD and RELEASE_OR_BETA
        # come from config/milestone.txt, which Sadim does not change.
        for channel in sv.CHANNELS:
            display = sv.plan(channel, core="153.9.0.1", esr="153.9.0esr")["display"]
            self.assertTrue(display.endswith("esr"))
            self.assertFalse(any(x in display.removesuffix("esr") for x in "+-"))


def release(version, build_id, channel_id):
    url = f"https://github.com/SaqrCorp/SadimBrowser/releases/download/v{version}/sadim.complete.mar"
    return {"appVersion": version, "displayVersion": version, "buildID": build_id, "channelID": channel_id,
            "detailsURL": "https://sadimbrowser.sqr.workers.dev/update-log/", "url": url, "size": 1,
            "hashFunction": "sha512", "hashValue": "aa"}


def offered(client, xml):
    """What Firefox would install from an update file: the update, or None.

    UpdateService.sys.mjs: an update not newer than the client (a lower version,
    or the same version and build ID) is skipped; the updater then refuses a MAR
    whose channel ID the build does not accept and any version downgrade.
    """
    m = re.search(r'appVersion="([^"]+)" buildID="(\d+)"', xml)
    if not m:
        return None
    version, build_id = m.groups()
    order = sv.compare(version, client["version"])
    if order < 0 or (order == 0 and build_id == client["buildID"]):
        return None
    mar_id = client["published"][(version, build_id)]
    if mar_id not in ACCEPTS[client["channel"]]:
        raise AssertionError(f"{client['channel']} build offered a {mar_id} MAR")
    return version, build_id


class OfferTest(unittest.TestCase):
    """A year of releases through the update files, checked at every step."""

    def test_every_channel_moves_forward_only(self):
        config = {"product": "Sadim", "channels": {"beta": {"halt": False, "targets": {}},
                                                   "release": {"halt": False, "targets": {}}}}
        target = "Linux_x86_64-gcc3"
        published = {}
        clients = {c: {"channel": c, "version": f"153.9.0.1{s}", "buildID": "20261201000000", "published": published}
                   for c, s in (("beta", "b1"), ("release", ""), ("test", "a0"))}
        # Profiles still on a build from before the first numbered one.
        clients["release"]["version"] = clients["beta"]["version"] = "153.9.0"
        dev_xml = mux.update_xml(None)
        build = 20261210000000
        history = {c: [] for c in clients}

        def ship(channel, core, kind):
            nonlocal build, dev_xml
            build += 1000000
            tags = [f"v{v}" for v, _ in published]
            plan = sv.plan(channel, tags, core=core, esr="153.9.0esr")
            r = release(plan["version"], str(build), plan["mar_channel_id"])
            published[(r["appVersion"], r["buildID"])] = plan["mar_channel_id"]
            if channel == "dev":
                dev_xml = mux.update_xml(r)
                return
            names = ["beta", "release"] if channel == "release" else ["beta"]
            for name in names:
                mux.record_release(config, name, target, dict(r))

        def check_all():
            files = mux.manifests(config)
            for name, client in clients.items():
                xml = dev_xml if name == "dev" else files[f"{name}-{target}.xml"]
                got = offered(client, xml)
                if got:
                    self.assertGreaterEqual(sv.compare(got[0], client["version"]), 0)
                    client["version"], client["buildID"] = got
                    history[name].append(got[0])

        clients["dev"] = {"channel": "dev", "version": "153.9.0.1a1", "buildID": "20261201000000", "published": published}
        history["dev"] = []
        steps = [("dev", "153.9.0.1"), ("beta", "153.9.0.1"), ("dev", "153.9.0.1"), ("beta", "153.9.0.1"),
                 ("release", "153.9.0.1"), ("dev", "153.9.0.2"), ("beta", "153.9.0.2"), ("release", "153.9.0.2"),
                 ("release", "153.9.0.3")]
        for channel, core in steps:
            ship(channel, core, channel)
            check_all()
            check_all()  # a second check offers nothing new

        self.assertEqual(history["release"], ["153.9.0.1", "153.9.0.2", "153.9.0.3"])
        self.assertEqual(history["beta"], ["153.9.0.1b1", "153.9.0.1b2", "153.9.0.1", "153.9.0.2b1", "153.9.0.2", "153.9.0.3"])
        # Dev builds are numbered now, so the second 153.9.0.1 dev build is a2
        # and the installed a1 takes it: that is the update path 1.0 relies on.
        self.assertEqual(history["dev"], ["153.9.0.1a1", "153.9.0.1a2", "153.9.0.2a1"])
        self.assertEqual(history["test"], [])
        for name, versions in history.items():
            for a, b in zip(versions, versions[1:]):
                self.assertLessEqual(sv.compare(a, b), 0, (name, a, b))

    def test_halt_stops_offers_and_downgrades_are_refused(self):
        config = {"product": "Sadim", "channels": {"release": {"halt": False, "targets": {}}}}
        target = "WINNT_x86_64-msvc-x64"
        mux.record_release(config, "release", target, release("153.9.0.2", "20261220000000", "sadim-release"))
        with self.assertRaisesRegex(ValueError, "not newer"):
            mux.record_release(config, "release", target, release("153.9.0.1", "20261230000000", "sadim-release"))
        with self.assertRaisesRegex(ValueError, "not newer"):
            mux.record_release(config, "release", target, release("153.9.0.2b9", "20261230000000", "sadim-release"))
        client = {"channel": "release", "version": "153.9.0.1", "buildID": "1",
                  "published": {("153.9.0.2", "20261220000000"): "sadim-release"}}
        self.assertEqual(offered(client, mux.manifests(config)[f"release-{target}.xml"]), ("153.9.0.2", "20261220000000"))
        mux.set_halt(config, "release", True)
        self.assertIsNone(offered(client, mux.manifests(config)[f"release-{target}.xml"]))
        # A rollback is the old code rebuilt with a higher version and newer build ID.
        mux.set_halt(config, "release", False)
        client["published"][("153.9.0.3", "20261221000000")] = "sadim-release"
        mux.record_release(config, "release", target, release("153.9.0.3", "20261221000000", "sadim-release"))
        self.assertEqual(offered(client, mux.manifests(config)[f"release-{target}.xml"])[0], "153.9.0.3")


if __name__ == "__main__":
    unittest.main()
