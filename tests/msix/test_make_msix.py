# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.
"""Tests for scripts/make-msix.py, the Microsoft Store package step.

No Windows and no browser build are needed: the version mapping, the
identity checks, the staged file layout and the rendered manifest are all
plain Python. The packaging itself (makeappx) runs on Windows in
.github/workflows/build-msix.yml.

Run: python3 -m unittest discover -s tests/msix
"""

import importlib.util
import json
import shutil
import tempfile
import unittest
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SCRIPT = REPO / "scripts" / "make-msix.py"


def load():
    """Load scripts/make-msix.py, whose name has a dash and cannot be imported."""
    spec = importlib.util.spec_from_file_location("make_msix", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class VersionTest(unittest.TestCase):
    def setUp(self):
        self.msix = load()

    def test_build_number_moves_to_the_third_part(self):
        # The Store reserves the fourth part of an MSIX version and requires
        # it to be 0, so Sadim's build number moves one place left.
        self.assertEqual(self.msix.msix_version("153.9.0.1"), "153.9.1.0")
        self.assertEqual(self.msix.msix_version("153.9.0.2"), "153.9.2.0")

    def test_an_esr_move_still_increases(self):
        # The Store requires each submission's version to be higher than the
        # last one's. The highest a 153.9 build can reach is 153.9.65535.0,
        # and the next ESR's first build is 153.10.1.0, which is higher.
        self.assertGreater(
            tuple(int(p) for p in self.msix.msix_version("153.10.0.1").split(".")),
            tuple(int(p) for p in self.msix.msix_version("153.9.0.2").split(".")),
        )

    def test_betas_are_refused(self):
        # The Store takes four numbers and nothing else. A beta reaches it
        # only as a package flight of a release number (docs/STORE.md).
        for version in ("153.9.0.1b4", "153.9.0.1a1", "153.9.0.1rc1"):
            with self.subTest(version=version), self.assertRaises(SystemExit):
                self.msix.msix_version(version)

    def test_a_version_that_does_not_fit_is_refused(self):
        for version in ("153.9.0", "153.9.1.1", "153.9.0.0", "0.9.0.1", "153.9.0.65536"):
            with self.subTest(version=version), self.assertRaises(SystemExit):
                self.msix.msix_version(version)


class IdentityTest(unittest.TestCase):
    def setUp(self):
        self.msix = load()
        self.work = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.work, True)

    def write(self, **overrides):
        data = {
            "name": "SaqrTech.SadimBrowser",
            "publisher": "CN=8A1B2C3D-0000-0000-0000-000000000000",
            "publisherDisplayName": "Saqr Tech",
            "displayName": "Sadim",
            "description": "Sadim, a web browser that blocks ads and trackers",
        }
        data.update(overrides)
        path = self.work / "identity.json"
        path.write_text(json.dumps(data), encoding="utf-8")
        return path

    def test_a_filled_identity_is_read(self):
        identity = self.msix.read_identity(self.write(), allow_placeholder=False)
        self.assertEqual(identity["name"], "SaqrTech.SadimBrowser")

    def test_the_placeholder_publisher_is_refused(self):
        path = self.write(publisher="CN=REPLACE-FROM-PARTNER-CENTER")
        with self.assertRaises(SystemExit):
            self.msix.read_identity(path, allow_placeholder=False)
        # A local test package may use it.
        self.msix.read_identity(path, allow_placeholder=True)

    def test_a_package_name_the_store_would_reject_is_refused(self):
        for name in ("SadimBrowser", "Saqr Tech.Sadim", "A" * 51 + ".Sadim"):
            with self.subTest(name=name):
                with self.assertRaises(SystemExit):
                    self.msix.read_identity(self.write(name=name), allow_placeholder=False)


class StagingTest(unittest.TestCase):
    """The staged folder: the browser's files, the policy that turns the
    updater off, and the manifest that Windows reads."""

    def setUp(self):
        self.msix = load()
        self.work = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.work, True)
        self.zip = self.work / "sadim-153.9.0.1.en-US.win64.zip"
        with zipfile.ZipFile(self.zip, "w") as package:
            for name in ("sadim.exe", "xul.dll", "notificationserver.dll", "browser/omni.ja"):
                package.writestr(f"sadim/{name}", b"test")

    def stage(self):
        staging = self.work / "stage"
        app = self.msix.unpack(self.zip, staging)
        self.msix.disable_updater(app)
        self.msix.write_manifest(
            staging,
            {
                "name": "SaqrTech.SadimBrowser",
                "publisher": "CN=8A1B2C3D-0000-0000-0000-000000000000",
                "publisherDisplayName": "Saqr Tech",
                "displayName": "Sadim",
                "description": "Sadim, a web browser that blocks ads and trackers",
            },
            "153.9.1.0",
        )
        return staging, app

    def test_files_land_in_the_packages_program_files_folder(self):
        _, app = self.stage()
        self.assertTrue((app / "sadim.exe").is_file())
        self.assertTrue((app / "browser" / "omni.ja").is_file())
        self.assertEqual(app.name, "Sadim")

    def test_the_updater_is_turned_off_without_losing_other_policies(self):
        app = self.work / "app"
        (app / "distribution").mkdir(parents=True)
        (app / "distribution" / "policies.json").write_text(
            json.dumps({"policies": {"DisableTelemetry": True}}), encoding="utf-8"
        )
        path = self.msix.disable_updater(app)
        policies = json.loads(path.read_text(encoding="utf-8"))["policies"]
        self.assertTrue(policies["DisableAppUpdate"])
        self.assertTrue(policies["DisableTelemetry"])

    def test_the_manifest_is_well_formed_and_fully_filled(self):
        staging, _ = self.stage()
        text = (staging / "AppxManifest.xml").read_text(encoding="utf-8")
        self.assertNotIn("@APPX", text)
        root = ET.parse(staging / "AppxManifest.xml").getroot()
        namespace = {"f": "http://schemas.microsoft.com/appx/manifest/foundation/windows10"}
        identity = root.find("f:Identity", namespace)
        self.assertEqual(identity.get("Name"), "SaqrTech.SadimBrowser")
        self.assertEqual(identity.get("Version"), "153.9.1.0")
        self.assertEqual(identity.get("ProcessorArchitecture"), "x64")

    def test_a_zip_that_is_not_sadims_package_is_refused(self):
        broken = self.work / "sadim-153.9.0.1.en-US.win64.zip"
        with zipfile.ZipFile(broken, "w") as package:
            package.writestr("firefox/firefox.exe", b"test")
        with self.assertRaises(SystemExit):
            self.msix.unpack(broken, self.work / "stage2")

    def test_a_zip_with_two_top_folders_is_refused(self):
        broken = self.work / "sadim-153.9.0.2.en-US.win64.zip"
        with zipfile.ZipFile(broken, "w") as package:
            package.writestr("sadim/sadim.exe", b"test")
            package.writestr("extra/file", b"test")
        with self.assertRaises(SystemExit):
            self.msix.unpack(broken, self.work / "stage3")


if __name__ == "__main__":
    unittest.main()
