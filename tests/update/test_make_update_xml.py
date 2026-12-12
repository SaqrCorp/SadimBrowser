# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Unit tests for scripts/make-update-xml.py.

Run: python3 -m unittest discover -s tests/update -p 'test_*.py'
"""

import copy
import hashlib
import json
import shutil
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

from updatetools import REPO, make_mar, make_package, mux, respin

URL = "https://github.com/SaqrCorp/SadimBrowser/releases/download/v153.9.0.1/sadim-153.9.0.1.linux-x86_64.complete.mar"
DETAILS = "https://sadimbrowser.sqr.workers.dev/update-log/153.9.0.1/"


def empty_channels(path=None):
    """The committed channels.json with no build in it, written to `path` when given."""
    config = json.loads((REPO / "updates" / "channels.json").read_text())
    for channel in config["channels"].values():
        channel["targets"] = {}
    if path:
        path.write_text(json.dumps(config))
    return config


class MakeUpdateXmlTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        self.mar = make_mar(make_package(self.tmp / "pkg"), self.tmp / "u.mar", "sadim-release")

    def run_script(self, *args):
        return subprocess.run(
            ["python3", str(REPO / "scripts" / "make-update-xml.py"), *args],
            capture_output=True,
            text=True,
        )

    def test_inspect_reads_the_mar(self):
        facts = mux.inspect(self.mar, "sadim-release")
        data = self.mar.read_bytes()
        self.assertEqual(facts["appVersion"], "153.9.0")
        self.assertEqual(facts["buildID"], "20261202012535")
        self.assertEqual(facts["signatures"], 0)
        self.assertEqual(facts["size"], len(data))
        self.assertEqual(facts["hashValue"], hashlib.sha512(data).hexdigest())

    def test_wrong_channel_is_refused(self):
        with self.assertRaisesRegex(mux.MarError, "sadim-dev"):
            mux.inspect(self.mar, "sadim-dev")

    def test_version_mismatch_is_refused(self):
        bad = make_mar(self.tmp / "pkg" / "sadim", self.tmp / "bad.mar", "sadim-release", version="153.8.0")
        with self.assertRaisesRegex(mux.MarError, "application.ini says 153.9.0"):
            mux.inspect(bad, "sadim-release")

    def test_not_a_mar(self):
        junk = self.tmp / "junk.mar"
        junk.write_bytes(b"PK\x03\x04" + b"\0" * 64)
        with self.assertRaises(mux.MarError):
            mux.read_mar(junk)

    def test_write_produces_mozilla_update_xml(self):
        out = self.tmp / "update.xml"
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL,
            "--display-version", "153.9.0.1", "--details-url", DETAILS, "--output", str(out),
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        root = ET.parse(out).getroot()
        self.assertEqual(root.tag, "updates")
        (update,) = root
        self.assertEqual(update.get("appVersion"), "153.9.0")
        self.assertEqual(update.get("buildID"), "20261202012535")
        self.assertEqual(update.get("displayVersion"), "153.9.0.1")
        self.assertEqual(update.get("type"), "minor")
        self.assertEqual(update.get("detailsURL"), DETAILS)
        (patch,) = update
        self.assertEqual(patch.get("type"), "complete")
        self.assertEqual(patch.get("URL"), URL)
        self.assertEqual(int(patch.get("size")), self.mar.stat().st_size)

    def test_http_url_is_refused(self):
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", "http://example.org/a.mar",
            "--display-version", "1", "--details-url", DETAILS,
        )
        self.assertEqual(r.returncode, 1)
        self.assertIn("https", r.stderr)

    def test_channels_json_records_current_and_previous(self):
        channels = self.tmp / "channels.json"
        empty_channels(channels)
        args = ["--channel-id", "sadim-release", "--url", URL, "--display-version", "153.9.0.1", "--details-url", DETAILS,
                "--channels", str(channels), "--channel", "release", "--target", "Linux_x86_64-gcc3", "--output", str(self.tmp / "x.xml")]
        self.assertEqual(self.run_script("write", "--mar", str(self.mar), *args).returncode, 0)
        data = json.loads(channels.read_text())
        slots = data["channels"]["release"]["targets"]["Linux_x86_64-gcc3"]
        self.assertEqual(slots["current"]["buildID"], "20261202012535")
        self.assertIsNone(slots["previous"])
        self.assertFalse(data["channels"]["release"]["halt"])

        # A respin: same version, newer build ID. The old one becomes previous.
        newer, _ = respin(self.mar, self.tmp / "respin.mar", "20261210120000")
        self.assertEqual(self.run_script("write", "--mar", str(newer), *args).returncode, 0)
        slots = json.loads(channels.read_text())["channels"]["release"]["targets"]["Linux_x86_64-gcc3"]
        self.assertEqual(slots["current"]["buildID"], "20261210120000")
        self.assertEqual(slots["previous"]["buildID"], "20261202012535")

        # The same build again, or an older one, is refused: no downgrades.
        r = self.run_script("write", "--mar", str(self.mar), *args)
        self.assertEqual(r.returncode, 1)
        self.assertIn("not newer", r.stderr)

    def test_committed_channels_json_is_valid(self):
        config = json.loads((REPO / "updates" / "channels.json").read_text())
        mux.validate_channels(config)
        self.assertEqual(sorted(config["channels"]), ["beta", "release"])
        self.assertFalse(any(c["halt"] for c in config["channels"].values()))

    def test_validate_rejects_rollout_unknown_targets_and_http(self):
        config = empty_channels()
        c = copy.deepcopy(config)
        c["channels"]["release"]["rollout"] = 25
        with self.assertRaisesRegex(ValueError, "other than halt"):
            mux.validate_channels(c)
        release = {"appVersion": "153.9.0", "displayVersion": "x", "buildID": "20261202012535", "detailsURL": DETAILS,
                   "url": "http://x/a.mar", "size": 1, "hashFunction": "sha512", "hashValue": "aa"}
        c = copy.deepcopy(config)
        c["channels"]["beta"]["targets"]["Linux_x86_64-gcc3"] = {"current": release, "previous": None}
        with self.assertRaisesRegex(ValueError, "url must be https"):
            mux.validate_channels(c)
        c["channels"]["beta"]["targets"]["Linux_x86_64-gcc3"]["current"] = dict(release, url=URL, detailsURL="http://x/")
        with self.assertRaisesRegex(ValueError, "detailsURL must be https"):
            mux.validate_channels(c)
        c = copy.deepcopy(config)
        c["channels"]["beta"]["targets"]["Darwin_aarch64-gcc3"] = {"current": dict(release, url=URL), "previous": None}
        with self.assertRaisesRegex(ValueError, "is not one of"):
            mux.validate_channels(c)

    def test_open_url_asks_for_the_update_log(self):
        out = self.tmp / "update.xml"
        page = "https://sadimbrowser.sqr.workers.dev/update-log/153.9.0.1/?from=%OLD_VERSION%"
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL,
            "--display-version", "153.9.0.1", "--details-url", DETAILS, "--open-url", page, "--output", str(out),
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        (update,) = ET.parse(out).getroot()
        self.assertEqual(update.get("actions"), "showURL")
        self.assertEqual(update.get("openURL"), page)
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL,
            "--display-version", "1", "--details-url", DETAILS, "--open-url", "http://example.org/",
        )
        self.assertEqual(r.returncode, 1)
        self.assertIn("--open-url must be https", r.stderr)

    def test_one_release_recorded_in_two_channels(self):
        channels = self.tmp / "channels.json"
        empty_channels(channels)
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL, "--display-version", "153.9.0.1",
            "--details-url", DETAILS, "--open-url", "https://sadimbrowser.sqr.workers.dev/update-log/153.9.0.1/",
            "--channels", str(channels), "--channel", "beta", "--channel", "release", "--target", "Linux_x86_64-gcc3",
            "--output", str(self.tmp / "x.xml"),
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        data = json.loads(channels.read_text())["channels"]
        for name in ("beta", "release"):
            current = data[name]["targets"]["Linux_x86_64-gcc3"]["current"]
            self.assertEqual(current["buildID"], "20261202012535")
            self.assertTrue(current["openURL"].endswith("/153.9.0.1/"))

    def test_downloads_are_recorded_with_size_and_sha256(self):
        channels = self.tmp / "channels.json"
        empty_channels(channels)
        installer = self.tmp / "sadim-153.9.0.ar.win64.installer.exe"
        installer.write_bytes(b"MZ installer")
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL, "--display-version", "153.9.0.1",
            "--details-url", DETAILS, "--download", str(installer), "--channels", str(channels), "--channel", "release",
            "--target", "WINNT_x86_64-msvc-x64", "--output", str(self.tmp / "x.xml"),
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        current = json.loads(channels.read_text())["channels"]["release"]["targets"]["WINNT_x86_64-msvc-x64"]["current"]
        self.assertEqual(current["downloads"], [{
            "name": installer.name,
            "url": URL.rsplit("/", 1)[0] + "/" + installer.name,
            "size": 12,
            "sha256": hashlib.sha256(b"MZ installer").hexdigest(),
        }])
        self.assertNotIn("installer", (self.tmp / "x.xml").read_text())

    def test_validate_rejects_bad_downloads(self):
        config = empty_channels()
        good = {"name": "a.exe", "url": "https://x/a.exe", "size": 1, "sha256": "ab" * 32}
        release = {"appVersion": "153.9.0", "displayVersion": "x", "buildID": "20261202012535", "detailsURL": DETAILS,
                   "url": URL, "size": 1, "hashFunction": "sha512", "hashValue": "aa"}
        for bad in ({}, [dict(good, url="http://x/a.exe")], [dict(good, sha256="AB" * 32)], [dict(good, size=True)],
                    [dict(good, sha256="ab")], [{k: v for k, v in good.items() if k != "name"}]):
            c = copy.deepcopy(config)
            c["channels"]["release"]["targets"]["Linux_x86_64-gcc3"] = {"current": dict(release, downloads=bad), "previous": None}
            with self.assertRaisesRegex(ValueError, "downloads"):
                mux.validate_channels(c)
        c = copy.deepcopy(config)
        c["channels"]["release"]["targets"]["Linux_x86_64-gcc3"] = {"current": dict(release, downloads=[good]), "previous": None}
        mux.validate_channels(c)

    def test_halt_changes_one_channel_and_validates(self):
        channels = self.tmp / "channels.json"
        empty_channels(channels)
        r = self.run_script("halt", "--channels", str(channels), "--channel", "release", "on")
        self.assertEqual(r.returncode, 0, r.stderr)
        data = json.loads(channels.read_text())["channels"]
        self.assertEqual((data["release"]["halt"], data["beta"]["halt"]), (True, False))
        self.run_script("halt", "--channels", str(channels), "--channel", "release", "off")
        self.assertFalse(json.loads(channels.read_text())["channels"]["release"]["halt"])
        before = channels.read_text()
        r = self.run_script("halt", "--channels", str(channels), "--channel", "nightly", "on")
        self.assertEqual(r.returncode, 1)
        self.assertIn("error:", r.stderr)
        self.assertEqual(channels.read_text(), before)

    def test_manifests_cover_every_channel_and_target(self):
        channels = self.tmp / "channels.json"
        empty_channels(channels)
        args = ["--channel-id", "sadim-release", "--url", URL, "--display-version", "153.9.0.1", "--details-url", DETAILS,
                "--channels", str(channels), "--channel", "beta", "--channel", "release", "--target", "Linux_x86_64-gcc3",
                "--output", str(self.tmp / "x.xml")]
        self.assertEqual(self.run_script("write", "--mar", str(self.mar), *args).returncode, 0)
        out = self.tmp / "manifests"
        r = self.run_script("manifests", "--channels", str(channels), "--out", str(out))
        self.assertEqual(r.returncode, 0, r.stderr)
        names = sorted(p.name for p in out.iterdir())
        self.assertEqual(names, sorted(f"{c}-{t}.xml" for c in ("beta", "release", "test") for t in mux.TARGETS))
        self.assertEqual((out / "test-Linux_x86_64-gcc3.xml").read_text(), mux.update_xml(None))
        linux = (out / "release-Linux_x86_64-gcc3.xml").read_text()
        self.assertEqual(linux, (self.tmp / "x.xml").read_text())
        self.assertEqual((out / "release-WINNT_x86_64-msvc-x64.xml").read_text(), mux.update_xml(None))

        # A halted channel, in channels.json or by --halt, offers nothing; --halt dev adds dev's files.
        r = self.run_script("manifests", "--channels", str(channels), "--out", str(out), "--halt", "release", "--halt", "dev")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual((out / "release-Linux_x86_64-gcc3.xml").read_text(), mux.update_xml(None))
        self.assertEqual((out / "dev-Linux_x86_64-gcc3.xml").read_text(), mux.update_xml(None))
        self.assertIn("153.9.0", (out / "beta-Linux_x86_64-gcc3.xml").read_text())

    def test_validate_rejects_bad_halt_and_open_url(self):
        config = empty_channels()
        for bad in (None, 0, "false"):
            c = copy.deepcopy(config)
            c["channels"]["beta"]["halt"] = bad
            with self.assertRaisesRegex(ValueError, "halt"):
                mux.validate_channels(c)
        release = {"appVersion": "153.9.0", "displayVersion": "x", "buildID": "20261202012535", "detailsURL": DETAILS,
                   "url": URL, "size": 1, "hashFunction": "sha512", "hashValue": "aa", "openURL": "http://x/"}
        c = copy.deepcopy(config)
        c["channels"]["beta"]["targets"]["Linux_x86_64-gcc3"] = {"current": release, "previous": None}
        with self.assertRaisesRegex(ValueError, "openURL"):
            mux.validate_channels(c)

    def test_versions(self):
        self.assertEqual(mux.compare_versions("153.10.0", "153.9.0"), 1)
        self.assertEqual(mux.compare_versions("153.9", "153.9.0"), 0)
        self.assertEqual(mux.compare_versions("153.9.0.1b2", "153.9.0.1"), -1)
        self.assertTrue(mux.is_newer({"appVersion": "153.9.0", "buildID": "2"}, "153.9.0", "1"))
        self.assertFalse(mux.is_newer({"appVersion": "153.8.0", "buildID": "9"}, "153.9.0", "1"))
        self.assertTrue(mux.is_newer({"appVersion": "153.9.0.1", "buildID": "1"}, "153.9.0.1b3", "9"))


if __name__ == "__main__":
    unittest.main()
