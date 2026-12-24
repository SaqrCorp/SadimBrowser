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

from updatetools import REPO, make_mar, make_package, make_partial_mar, mux, respin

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
        self.assertEqual(sorted(config["channels"]), ["beta", "dev", "release"])
        self.assertFalse(any(c["halt"] for c in config["channels"].values()))
        # dev is declared for its stop switch; its update files are release.yml's, written from the build itself.
        self.assertEqual(config["channels"]["dev"], {"written_by": "release.yml", "halt": False, "targets": {}})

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

    def test_no_page_to_open_in_the_update_file(self):
        # Sadim opens the update log itself after an update (components/sadimupdate), so the file names no page.
        out = self.tmp / "update.xml"
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL,
            "--display-version", "153.9.0.1", "--details-url", DETAILS, "--output", str(out),
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        (update,) = ET.parse(out).getroot()
        self.assertIsNone(update.get("actions"))
        self.assertIsNone(update.get("openURL"))
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL,
            "--display-version", "1", "--details-url", DETAILS, "--open-url", "https://example.org/",
        )
        self.assertEqual(r.returncode, 2)

    def test_one_release_recorded_in_two_channels(self):
        channels = self.tmp / "channels.json"
        empty_channels(channels)
        r = self.run_script(
            "write", "--mar", str(self.mar), "--channel-id", "sadim-release", "--url", URL, "--display-version", "153.9.0.1",
            "--details-url", DETAILS,
            "--channels", str(channels), "--channel", "beta", "--channel", "release", "--target", "Linux_x86_64-gcc3",
            "--output", str(self.tmp / "x.xml"),
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        data = json.loads(channels.read_text())["channels"]
        for name in ("beta", "release"):
            current = data[name]["targets"]["Linux_x86_64-gcc3"]["current"]
            self.assertEqual(current["buildID"], "20261202012535")
            self.assertNotIn("openURL", current)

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

    def test_dev_is_declared_but_its_files_are_release_yml_s(self):
        # dev is in channels.json for its stop switch; its update files come from release.yml, which writes them from
        # the build itself. A file written here from the empty dev entry would clobber them on every merge that
        # touches channels.json, so manifests writes none until someone halts dev.
        channels = self.tmp / "channels.json"
        empty_channels(channels)
        out = self.tmp / "manifests"
        r = self.run_script("manifests", "--channels", str(channels), "--out", str(out))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual([p.name for p in out.iterdir() if p.name.startswith("dev-")], [])
        r = self.run_script("manifests", "--channels", str(channels), "--out", str(out), "--halt", "dev")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual((out / "dev-Linux_x86_64-gcc3.xml").read_text(), mux.update_xml(None))

    def test_validate_rejects_a_written_by_that_is_not_release_yml(self):
        config = empty_channels()
        config["channels"]["dev"]["written_by"] = "publish-updates.yml"
        with self.assertRaisesRegex(ValueError, "written_by"):
            mux.validate_channels(config)

    def test_validate_rejects_bad_halt(self):
        config = empty_channels()
        for bad in (None, 0, "false"):
            c = copy.deepcopy(config)
            c["channels"]["beta"]["halt"] = bad
            with self.assertRaisesRegex(ValueError, "halt"):
                mux.validate_channels(c)

    def test_versions(self):
        self.assertEqual(mux.compare_versions("153.10.0", "153.9.0"), 1)
        self.assertEqual(mux.compare_versions("153.9", "153.9.0"), 0)
        self.assertEqual(mux.compare_versions("153.9.0.1b2", "153.9.0.1"), -1)
        self.assertTrue(mux.is_newer({"appVersion": "153.9.0", "buildID": "2"}, "153.9.0", "1"))
        self.assertFalse(mux.is_newer({"appVersion": "153.8.0", "buildID": "9"}, "153.9.0", "1"))
        self.assertTrue(mux.is_newer({"appVersion": "153.9.0.1", "buildID": "1"}, "153.9.0.1b3", "9"))


LINUX = "Linux_x86_64-gcc3"
BASE = "https://github.com/SaqrCorp/SadimBrowser/releases/download/v153.9.0.2/"


class PartialUpdateTest(unittest.TestCase):
    """Partial MARs: planned before `write`, recorded by `add-partial`, offered before the complete MAR."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        self.channels = self.tmp / "channels.json"
        empty_channels(self.channels)
        # 153.9.0.1 is on offer; 153.9.0.2 follows it.
        self.old = make_mar(make_package(self.tmp / "a", "153.9.0.1", "20261210120000"),
                            self.tmp / "sadim-153.9.0.1.en-US.linux-x86_64.complete.mar", "sadim-release")
        self.new = make_mar(make_package(self.tmp / "b", "153.9.0.2", "20261217120000"),
                            self.tmp / "sadim-153.9.0.2.en-US.linux-x86_64.complete.mar", "sadim-release")
        self.partial = make_partial_mar(self.tmp / "p.mar", "sadim-release", "153.9.0.2")

    def run_script(self, *args):
        return subprocess.run(["python3", str(REPO / "scripts" / "make-update-xml.py"), *args], capture_output=True, text=True)

    def write(self, mar, *channels):
        args = ["write", "--mar", str(mar), "--channel-id", "sadim-release", "--url", BASE + mar.name,
                "--display-version", "x", "--details-url", DETAILS, "--channels", str(self.channels),
                "--target", LINUX, "--output", str(self.tmp / "x.xml")]
        for channel in channels:
            args += ["--channel", channel]
        r = self.run_script(*args)
        self.assertEqual(r.returncode, 0, r.stderr)

    def add_partial(self, partial, from_mar, *channels, url=BASE + "sadim-153.9.0.1-153.9.0.2.en-US.linux-x86_64.partial.mar"):
        args = ["add-partial", "--mar", str(partial), "--channel-id", "sadim-release", "--url", url,
                "--from-mar", str(from_mar), "--channels", str(self.channels), "--target", LINUX]
        for channel in channels:
            args += ["--channel", channel]
        return self.run_script(*args)

    def slots(self, channel="beta"):
        return json.loads(self.channels.read_text())["channels"][channel]["targets"][LINUX]

    def test_inspect_partial_reads_the_product_information(self):
        facts = mux.inspect_partial(self.partial, "sadim-release")
        data = self.partial.read_bytes()
        self.assertEqual(facts["appVersion"], "153.9.0.2")
        self.assertNotIn("buildID", facts)
        self.assertEqual((facts["size"], facts["signatures"]), (len(data), 0))
        self.assertEqual(facts["hashValue"], hashlib.sha512(data).hexdigest())
        with self.assertRaisesRegex(mux.MarError, "expected 'sadim-beta'"):
            mux.inspect_partial(self.partial, "sadim-beta")
        with self.assertRaisesRegex(mux.MarError, "is a complete update"):
            mux.inspect_partial(self.new, "sadim-release")
        # write, info and partials take complete MARs only.
        with self.assertRaisesRegex(mux.MarError, "is a partial update"):
            mux.inspect(self.partial, "sadim-release")

    def test_update_xml_offers_the_partial_first(self):
        release = {"appVersion": "153.9.0.2", "buildID": "20261217120000", "detailsURL": DETAILS, "displayVersion": "x",
                   "url": BASE + "c.mar", "size": 9, "hashFunction": "sha512", "hashValue": "c" * 128,
                   "partial": {"from": {"appVersion": "153.9.0.1", "buildID": "20261210120000"}, "url": BASE + "p.mar",
                               "size": 2, "hashFunction": "sha512", "hashValue": "p" * 128}}
        (update,) = ET.fromstring(mux.update_xml(release))
        self.assertEqual([(p.get("type"), p.get("URL"), p.get("size")) for p in update],
                         [("partial", BASE + "p.mar", "2"), ("complete", BASE + "c.mar", "9")])
        self.assertEqual(update[0].get("hashValue"), "p" * 128)
        self.assertNotIn("from", mux.update_xml(release))

    def test_partials_plans_one_per_release_on_offer(self):
        self.write(self.old, "beta", "release")
        r = self.run_script("partials", "--mar", str(self.new), "--channel-id", "sadim-release",
                            "--channels", str(self.channels), "--channel", "beta", "--channel", "release", "--target", LINUX)
        self.assertEqual(r.returncode, 0, r.stderr)
        (plan,) = [json.loads(line) for line in r.stdout.splitlines()]
        self.assertEqual(plan["name"], "sadim-153.9.0.1-153.9.0.2.en-US.linux-x86_64.partial.mar")
        self.assertEqual(plan["channels"], ["beta", "release"])
        self.assertEqual((plan["target"], plan["to"]), (LINUX, self.new.name))
        self.assertEqual(plan["from"], {"appVersion": "153.9.0.1", "buildID": "20261210120000",
                                        "url": BASE + self.old.name, "size": self.old.stat().st_size,
                                        "hashValue": hashlib.sha512(self.old.read_bytes()).hexdigest()})

    def test_plan_partials_rules(self):
        config = empty_channels()
        to = mux.inspect(self.new, "sadim-release")
        # Nothing on offer yet: no partial.
        self.assertEqual(mux.plan_partials(config, ["beta", "release"], LINUX, self.new.name, to), [])
        # A target Sadim does not ship is a mistake, not a channel with nothing on offer.
        with self.assertRaisesRegex(ValueError, "Linux_x86_64-gcc4 is not one of"):
            mux.plan_partials(config, ["beta", "release"], "Linux_x86_64-gcc4", self.new.name, to)
        old = {"appVersion": "153.9.0.1", "buildID": "20261210120000", "url": BASE + "o.mar", "size": 5, "hashValue": "o" * 128}
        beta = dict(old, appVersion="153.9.0.2b1", buildID="20261214120000", hashValue="b" * 128)
        config["channels"]["release"]["targets"][LINUX] = {"current": old}
        config["channels"]["beta"]["targets"][LINUX] = {"current": beta}
        plans = mux.plan_partials(config, ["beta", "release"], LINUX, self.new.name, to)
        self.assertEqual([(p["name"], p["channels"]) for p in plans], [
            ("sadim-153.9.0.2b1-153.9.0.2.en-US.linux-x86_64.partial.mar", ["beta"]),
            ("sadim-153.9.0.1-153.9.0.2.en-US.linux-x86_64.partial.mar", ["release"]),
        ])
        # Two builds of one version would share a file name.
        config["channels"]["beta"]["targets"][LINUX] = {"current": dict(old, buildID="20261211120000", hashValue="r" * 128)}
        with self.assertRaisesRegex(ValueError, "same partial file name"):
            mux.plan_partials(config, ["beta", "release"], LINUX, self.new.name, to)
        with self.assertRaisesRegex(ValueError, "not newer"):
            mux.plan_partials(config, ["release"], LINUX, self.old.name, mux.inspect(self.old, "sadim-release"))
        with self.assertRaisesRegex(ValueError, "is not named"):
            mux.plan_partials(config, ["release"], LINUX, "sadim.mar", to)
        with self.assertRaisesRegex(ValueError, "no channel 'nightly'"):
            mux.plan_partials(config, ["nightly"], LINUX, self.new.name, to)

    def test_add_partial_records_it_and_the_update_file_offers_it(self):
        self.write(self.old, "beta")
        self.write(self.new, "beta")
        r = self.add_partial(self.partial, self.old, "beta")
        self.assertEqual(r.returncode, 0, r.stderr)
        current = self.slots()["current"]
        self.assertEqual(current["partial"], {
            "from": {"appVersion": "153.9.0.1", "buildID": "20261210120000"},
            "url": BASE + "sadim-153.9.0.1-153.9.0.2.en-US.linux-x86_64.partial.mar",
            "size": self.partial.stat().st_size,
            "hashFunction": "sha512",
            "hashValue": hashlib.sha512(self.partial.read_bytes()).hexdigest(),
        })
        out = self.tmp / "manifests"
        self.assertEqual(self.run_script("manifests", "--channels", str(self.channels), "--out", str(out)).returncode, 0)
        (update,) = ET.parse(out / f"beta-{LINUX}.xml").getroot()
        self.assertEqual([p.get("type") for p in update], ["partial", "complete"])

        # The next release moves it to previous with the rest of the record.
        newest = make_mar(make_package(self.tmp / "c", "153.9.0.3", "20261224120000"),
                          self.tmp / "sadim-153.9.0.3.en-US.linux-x86_64.complete.mar", "sadim-release")
        self.write(newest, "beta")
        self.assertNotIn("partial", self.slots()["current"])
        self.assertEqual(self.slots()["previous"]["partial"]["from"]["appVersion"], "153.9.0.1")

    def test_add_partial_takes_the_hash_the_plan_printed(self):
        self.write(self.old, "beta")
        self.write(self.new, "beta")
        args = ["add-partial", "--mar", str(self.partial), "--channel-id", "sadim-release", "--url", BASE + "p.mar",
                "--channels", str(self.channels), "--channel", "beta", "--target", LINUX]
        r = self.run_script(*args, "--from-sha512", "AB" * 64)
        self.assertEqual(r.returncode, 1)
        self.assertIn("128 lowercase hex digits", r.stderr)
        r = self.run_script(*args, "--from-sha512", hashlib.sha512(self.old.read_bytes()).hexdigest())
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.slots()["current"]["partial"]["from"]["buildID"], "20261210120000")

    def test_add_partial_refuses_what_does_not_fit(self):
        self.write(self.old, "beta")
        self.write(self.new, "beta")
        before = self.channels.read_text()
        for args, message in (
            ((self.partial, self.new, "beta"), "not made from the previous release"),
            ((make_partial_mar(self.tmp / "q.mar", "sadim-release", "153.9.0.3"), self.old, "beta"), "is not 153.9.0.3"),
            ((self.partial, self.old, "release"), "is not 153.9.0.2"),
            ((self.new, self.old, "beta"), "is a complete update"),
        ):
            r = self.add_partial(*args)
            self.assertEqual(r.returncode, 1, message)
            self.assertIn(message, r.stderr)
        r = self.add_partial(self.partial, self.old, "beta", url="http://example.org/p.mar")
        self.assertEqual(r.returncode, 1)
        self.assertIn("--url must be https", r.stderr)
        self.assertEqual(self.channels.read_text(), before)

    def test_validate_rejects_bad_partials(self):
        config = empty_channels()
        previous = {"appVersion": "153.9.0.1", "displayVersion": "x", "buildID": "20261210120000", "detailsURL": DETAILS,
                    "url": URL, "size": 1, "hashFunction": "sha512", "hashValue": "aa"}
        partial = {"from": {"appVersion": "153.9.0.1", "buildID": "20261210120000"}, "url": BASE + "p.mar", "size": 1,
                   "hashFunction": "sha512", "hashValue": "e" * 128}
        current = dict(previous, appVersion="153.9.0.2", buildID="20261217120000", partial=partial)

        def check(current, previous=previous):
            c = copy.deepcopy(config)
            c["channels"]["beta"]["targets"][LINUX] = {"current": current, "previous": previous}
            mux.validate_channels(c)

        check(current)
        for bad, message in (
            (dict(partial, url="http://x/p.mar"), "partial.url must be https"),
            (dict(partial, hashValue="E" * 128), "sha512 hashValue"),
            (dict(partial, hashFunction="sha256"), "sha512 hashValue"),
            (dict(partial, size=True), "partial.size must be int"),
            (dict(partial, **{"from": {"appVersion": "153.9.0.1"}}), "must name an appVersion and a buildID"),
            (dict(partial, **{"from": {"appVersion": "153.9.0.3", "buildID": "20261210120000"}}), "older than the release"),
            (dict(partial, **{"from": {"appVersion": "153.9.0.1", "buildID": "20261211120000"}}), "made from the previous release"),
            ("p.mar", "must be an object"),
        ):
            with self.assertRaisesRegex(ValueError, message):
                check(dict(current, partial=bad))
        with self.assertRaisesRegex(ValueError, "made from the previous release"):
            check(current, previous=None)


if __name__ == "__main__":
    unittest.main()
