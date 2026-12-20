# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Tests for scripts/crash-summary.py. Run: python3 -m unittest discover -s tests/crash"""

import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SCRIPT = REPO / "scripts" / "crash-summary.py"
spec = importlib.util.spec_from_file_location("crash_summary", SCRIPT)
cs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cs)

XUL_ID = "0123456789ABCDEF0123456789ABCDEF0"
XUL_SYM = """MODULE windows x86_64 0123456789ABCDEF0123456789ABCDEF0 xul.pdb
FILE 0 hg:hg.mozilla.org/releases/mozilla-esr153:dom/base/Example.cpp:abc
FUNC 1000 20 0 MOZ_Crash()
FUNC m 1020 40 0 mozilla::dom::Example::Method(int)
1020 10 12 0
FUNC 1060 30 0 sadim::tabs::Something()
PUBLIC 2000 0 mozilla::PublicOnly
PUBLIC m 3000 0 mozilla::PublicLater
"""


def counts(rows, day="2026-12-11"):
    return {"day": day, "rows": rows}


def row(frames, count=1, version="153.9.0.1", channel="release", os="Windows NT"):
    return {"version": version, "build_id": "20261211101010", "channel": channel, "os": os, "arch": "amd64",
            "process": "main", "crash_type": "EXCEPTION_ACCESS_VIOLATION_READ", "frames": frames, "count": count}


def xul(offset):
    return f"xul.pdb|{XUL_ID}|{offset}"


class SummaryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        with zipfile.ZipFile(self.dir / "sadim-153.9.0.1.en-US.win64.crashreporter-symbols.zip", "w") as z:
            z.writestr(f"xul.pdb/{XUL_ID}/xul.sym", XUL_SYM)
        self.symbols = cs.Symbols(self.dir)

    def tearDown(self):
        self.tmp.cleanup()

    def test_lookup_func_public_and_m_flag(self):
        sym = self.symbols.get("xul.pdb", XUL_ID)
        self.assertEqual(sym.lookup(0x1025), "mozilla::dom::Example::Method(int)")
        self.assertEqual(sym.lookup(0x1060), "sadim::tabs::Something()")
        self.assertEqual(sym.lookup(0x2500), "mozilla::PublicOnly")
        self.assertEqual(sym.lookup(0x3001), "mozilla::PublicLater")
        self.assertIsNone(sym.lookup(0x10))

    def test_signature_skips_the_crash_macro_and_uses_return_addresses(self):
        # Frame 0 is exact; frame 2's return address 0x1060 is the call in 0x105f, Method.
        frames = [xul("0x1005"), xul("0x1030"), xul("0x1060"), xul("0x1061"), xul("0x1070")]
        self.assertEqual(cs.signature(frames, self.symbols, 1),
                         "mozilla::dom::Example::Method(int) | sadim::tabs::Something()")

    def test_other_modules_are_hidden_until_enough_reports(self):
        frames = [f"evil.pdb|{'F' * 33}|0x10", xul("0x1025")]
        self.assertEqual(cs.signature(frames, self.symbols, cs.SHOW_MODULE_AT - 1),
                         "<other module> | mozilla::dom::Example::Method(int)")
        self.assertEqual(cs.signature(frames, self.symbols, cs.SHOW_MODULE_AT),
                         "evil.pdb | mozilla::dom::Example::Method(int)")

    def test_unknown_frames_and_symbols_without_a_function(self):
        self.assertEqual(cs.signature(["?"], self.symbols, 1), "<unknown>")
        self.assertEqual(cs.signature([xul("0x10")], self.symbols, 1), "xul.pdb@0x10")
        self.assertEqual(cs.signature([], self.symbols, 1), "<unknown>")

    def test_summarise_merges_rows_with_the_same_signature_and_drops_build_details(self):
        record = cs.summarise(counts([
            row([xul("0x1025")], 2),
            row([xul("0x1030")], 3),
            row([xul("0x1060")], 1, channel="beta", version="153.9.0.2b1"),
        ]), self.symbols)
        self.assertEqual(record["date"], "2026-12-11")
        self.assertEqual(record["schema"], 1)
        self.assertEqual(record["rows"][0], {"signature": "mozilla::dom::Example::Method(int)",
                                             "version": "153.9.0.1", "channel": "release", "os": "Windows NT", "count": 5})
        self.assertEqual(len(record["rows"]), 2)
        for r in record["rows"]:
            self.assertEqual(set(r), {"signature", "version", "channel", "os", "count"})

    def test_release_tags(self):
        # A dev build is tagged like any other since dev builds are numbered (SadimBrowser #153): its symbols sit on its
        # own release, v153.9.0.1a1, not on one rolling `dev` prerelease.
        self.assertEqual(cs.release_tag("dev", "153.9.0.1a1"), "v153.9.0.1a1")
        self.assertEqual(cs.release_tag("dev", "153.9.0.1a2"), "v153.9.0.1a2")
        self.assertEqual(cs.release_tag("beta", "153.9.0.1b2"), "v153.9.0.1b2")

    def test_command_line(self):
        src = self.dir / "counts.json"
        src.write_text(json.dumps(counts([row([xul("0x1025")], 1), row([xul("0x1025")], 1, channel="dev", version="153.9.0.1a1")])))
        tags = subprocess.run([sys.executable, SCRIPT, "tags", "--input", src], capture_output=True, text=True, check=True)
        self.assertEqual(tags.stdout.split(), ["v153.9.0.1", "v153.9.0.1a1"])
        out = self.dir / "crashes" / "2026-12-11.json"
        subprocess.run([sys.executable, SCRIPT, "summarise", "--input", src, "--symbols", self.dir, "--output", out],
                       capture_output=True, text=True, check=True)
        self.assertEqual(sum(r["count"] for r in json.loads(out.read_text())["rows"]), 2)


if __name__ == "__main__":
    unittest.main()
