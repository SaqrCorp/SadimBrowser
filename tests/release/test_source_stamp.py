# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""A package says which commit it was built from, and the build proves it.

application.ini and platform.ini carry SourceStamp, filled from
MOZ_SOURCE_CHANGESET. Until 2026-12-21 no build set it, so every artifact of
every commit carried the value the upstream source tree shipped - two builds of
different commits both said f358a201 - and an audit that ties a binary to a
commit through that stamp was tied to nothing.

These tests hold the two halves of the fix: both build workflows set the stamp
from the commit before configure, and both check the packaged files against it
before the package leaves the job. The checker itself is tested on synthetic
packages, so a wrong stamp fails here rather than in a build.

Run: python3 -m unittest discover -s tests/release
"""

import io
import subprocess
import sys
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
WORKFLOWS = REPO / ".github" / "workflows"
CHECKER = REPO / "scripts" / "check-source-stamp.py"
SHA = "fb92f5f0d0f9c0b1a2c3d4e5f60718293a4b5c6d"


def steps(workflow):
    """(name, start offset) for every step in the file, in file order."""
    text = (WORKFLOWS / workflow).read_text(encoding="utf-8")
    found = []
    for line in text.splitlines(keepends=True):
        marker = "      - name: "
        if line.startswith(marker):
            found.append((line[len(marker):].strip(), text.index(line)))
    return text, found


def step_body(text, name):
    start = text.index(f"      - name: {name}\n")
    rest = text[start + len(f"      - name: {name}\n"):]
    end = rest.find("\n      - name: ")
    return rest if end == -1 else rest[:end]


def ini(stamp):
    return (
        "[App]\nName=Sadim\nVersion=153.9.0.1a0\nBuildID=20261220232520\n"
        f"SourceStamp={stamp}\n"
    )


class Workflows(unittest.TestCase):
    def test_both_workflows_stamp_the_commit_before_configure(self):
        for workflow in ("build-linux.yml", "build-windows.yml"):
            with self.subTest(workflow=workflow):
                text, names = steps(workflow)
                order = [name for name, _ in names]
                self.assertIn("Source stamp", order)
                self.assertLess(
                    order.index("Source stamp"),
                    order.index("Configure"),
                    "the stamp has to be set before configure reads it",
                )
                body = step_body(text, "Source stamp")
                self.assertIn('MOZ_SOURCE_CHANGESET=$GITHUB_SHA', body)
                self.assertIn("sourcestamp.txt", body)

    def test_both_workflows_check_the_package(self):
        for workflow in ("build-linux.yml", "build-windows.yml"):
            with self.subTest(workflow=workflow):
                text, names = steps(workflow)
                order = [name for name, _ in names]
                self.assertIn("Source stamp in the package", order)
                self.assertLess(order.index("Package"), order.index("Source stamp in the package"))
                body = step_body(text, "Source stamp in the package")
                self.assertIn("scripts/check-source-stamp.py", body)
                self.assertIn('--expect "$GITHUB_SHA"', body)
                self.assertIn("steps.package.outputs.file", body)


class Checker(unittest.TestCase):
    def run_checker(self, package, expect=SHA):
        return subprocess.run(
            [sys.executable, str(CHECKER), "--expect", expect, str(package)],
            capture_output=True,
            text=True,
        )

    def package(self, directory, stamp, kind):
        path = Path(directory) / ("sadim-153.9.0.1a0." + ("win64.zip" if kind == "zip" else "linux-x86_64.tar.xz"))
        if kind == "zip":
            with zipfile.ZipFile(path, "w") as archive:
                for name in ("application.ini", "platform.ini"):
                    archive.writestr(f"sadim/{name}", ini(stamp))
        else:
            with tarfile.open(path, "w:xz") as archive:
                for name in ("application.ini", "platform.ini"):
                    data = ini(stamp).encode()
                    info = tarfile.TarInfo(f"sadim/{name}")
                    info.size = len(data)
                    archive.addfile(info, io.BytesIO(data))
        return path

    def test_a_matching_stamp_passes_in_both_formats(self):
        with tempfile.TemporaryDirectory() as directory:
            for kind in ("zip", "tar"):
                with self.subTest(kind=kind):
                    result = self.run_checker(self.package(directory, SHA, kind))
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("SourceStamp " + SHA, result.stdout)

    def test_another_commit_fails_and_names_the_file(self):
        with tempfile.TemporaryDirectory() as directory:
            result = self.run_checker(self.package(directory, "f358a201" * 5, "tar"))
            self.assertEqual(result.returncode, 1)
            self.assertIn("application.ini says SourceStamp f358a201", result.stderr)

    def test_an_empty_stamp_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            result = self.run_checker(self.package(directory, "", "zip"))
            self.assertEqual(result.returncode, 1)
            self.assertIn("(empty)", result.stderr)


if __name__ == "__main__":
    unittest.main()
