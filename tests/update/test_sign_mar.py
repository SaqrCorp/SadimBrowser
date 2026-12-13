# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Unit tests for scripts/sign-mar.sh and the test tools in updatetools.py.

Every key here is made in a temporary directory and deleted with it; none is
committed and none signs anything outside the test.
"""

import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from updatetools import REPO, make_mar, make_package, make_test_keys, mux, replace_certs, respin

SIGN = str(REPO / "scripts" / "sign-mar.sh")
CERTS = REPO / "updates" / "certs"


class SignMarTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        # A fake repository: the real scripts with throwaway certificates in
        # updates/certs/, so the key matches a "committed" certificate.
        cls.repo = cls.tmp / "repo"
        (cls.repo / "scripts").mkdir(parents=True)
        (cls.repo / "updates" / "certs").mkdir(parents=True)
        shutil.copy(SIGN, cls.repo / "scripts")
        cls.key, cls.cert = make_test_keys(cls.tmp / "keys", CERTS / "release_primary.der")
        other_key, other_cert = make_test_keys(cls.tmp / "keys2", CERTS / "release_primary.der")
        cls.other_key = other_key
        shutil.copy(cls.cert, cls.repo / "updates" / "certs" / "release_primary.der")
        shutil.copy(other_cert, cls.repo / "updates" / "certs" / "release_secondary.der")
        cls.mar = make_mar(make_package(cls.tmp / "pkg"), cls.tmp / "unsigned.mar", "sadim-dev")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def sign(self, *args, key=None):
        env = {**os.environ, "PYTHON": sys.executable}
        env.pop("SADIM_MAR_KEY_FILE", None)
        if key is not None:
            env["SADIM_MAR_KEY_FILE"] = str(key)
        return subprocess.run([str(self.repo / "scripts" / "sign-mar.sh"), *args], capture_output=True, text=True, env=env)

    def test_sign_and_verify(self):
        out = self.tmp / "signed.mar"
        r = self.sign("sign", str(self.mar), str(out), key=self.key)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("Verified: signed.mar against release_primary.der", r.stdout)
        facts = mux.inspect(out, "sadim-dev")
        self.assertEqual(facts["signatures"], 1)
        # Same files, same product information as the unsigned MAR.
        self.assertEqual(facts["buildID"], mux.inspect(self.mar, "sadim-dev")["buildID"])
        r = self.sign("verify", str(out), str(self.repo / "updates" / "certs" / "release_primary.der"))
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_secondary_key_signs_and_verifies(self):
        out = self.tmp / "signed2.mar"
        r = self.sign("sign", str(self.mar), str(out), key=self.other_key)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("release_secondary.der", r.stdout)
        # Verifying against the primary alone fails; the default pair passes.
        self.assertNotEqual(self.sign("verify", str(out), str(self.repo / "updates" / "certs" / "release_primary.der")).returncode, 0)
        self.assertEqual(self.sign("verify", str(out)).returncode, 0)

    def test_no_key_means_no_signature(self):
        r = self.sign("sign", str(self.mar), str(self.tmp / "never.mar"))
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("SADIM_MAR_KEY_FILE is not set", r.stderr)
        self.assertFalse((self.tmp / "never.mar").exists())

    def test_key_not_matching_a_committed_certificate_is_refused(self):
        stray, _ = make_test_keys(self.tmp / "stray", CERTS / "release_primary.der")
        r = self.sign("sign", str(self.mar), str(self.tmp / "stray.mar"), key=stray)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("matches neither", r.stderr)

    def test_small_key_is_refused(self):
        small = self.tmp / "small.pem"
        subprocess.run(["openssl", "genpkey", "-quiet", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", str(small)], check=True)
        r = self.sign("sign", str(self.mar), str(self.tmp / "small.mar"), key=small)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("4096-bit RSA", r.stderr)

    def test_unsigned_and_tampered_mars_fail_verification(self):
        self.assertNotEqual(self.sign("verify", str(self.mar)).returncode, 0)
        out = self.tmp / "tamper.mar"
        self.assertEqual(self.sign("sign", str(self.mar), str(out), key=self.key).returncode, 0)
        data = bytearray(out.read_bytes())
        data[-40] ^= 0xFF  # inside the index, covered by the signature
        out.write_bytes(bytes(data))
        self.assertNotEqual(self.sign("verify", str(out)).returncode, 0)

    def test_committed_placeholders_verify_nothing(self):
        """A test key's signature never verifies against the committed certificates (Sadim's own since 2026-12-12)."""
        out = self.tmp / "ph.mar"
        self.assertEqual(self.sign("sign", str(self.mar), str(out), key=self.key).returncode, 0)
        r = self.sign("verify", str(out), str(CERTS / "release_primary.der"), str(CERTS / "release_secondary.der"))
        self.assertNotEqual(r.returncode, 0)

    def test_respin_changes_only_the_build_id(self):
        out, changed = respin(self.mar, self.tmp / "respin.mar", "20261210120000")
        self.assertEqual(sorted(changed), ["application.ini", "platform.ini"])
        before, after = mux.read_mar(self.mar), mux.read_mar(out)
        self.assertEqual(before["entries"].keys(), after["entries"].keys())
        self.assertEqual(mux.app_info(after), {"version": "153.9.0", "buildID": "20261210120000"})
        self.assertEqual(after["channel"], "sadim-dev")
        for name in before["entries"]:
            if not name.endswith(".ini"):
                self.assertEqual(mux.read_member(before, name), mux.read_member(after, name), name)

    def test_respin_changes_the_compiled_build_id(self):
        """The running build ID is compiled into the binaries, so a respin that
        only edits application.ini would be offered again after it installs
        (found on the CI Linux build, 2026-12-10)."""
        root = self.tmp / "compiled"
        app = make_package(root, build_id="20261202012535")
        (app / "libxul.so").write_bytes(b"\0lib\0" + b"20261202012535" + b"\0" + b"20261201000000" + b"\0")
        (app / "omni.ja").write_bytes(b"PK zip 20261202012535")
        mar = make_mar(app, self.tmp / "compiled.mar", "sadim-dev")
        out, changed = respin(mar, self.tmp / "compiled-respin.mar", "20261210120000", ["20261201000000"])
        self.assertIn("libxul.so", changed)
        after = mux.read_mar(out)
        self.assertEqual(mux.read_member(after, "libxul.so"), b"\0lib\0" + b"20261210120000" + b"\0" + b"20261210120000" + b"\0")
        self.assertEqual(mux.read_member(after, "omni.ja"), b"PK zip 20261202012535")
        with self.assertRaises(ValueError):
            respin(mar, self.tmp / "bad.mar", "2026121012")

    def test_replace_certs(self):
        binary = self.tmp / "updater"
        old = (CERTS / "release_primary.der").read_bytes()
        binary.write_bytes(b"head" + old + b"tail")
        replace_certs(binary, [(old, self.cert.read_bytes())])
        self.assertEqual(binary.read_bytes(), b"head" + self.cert.read_bytes() + b"tail")
        with self.assertRaises(ValueError):
            replace_certs(binary, [(old, self.cert.read_bytes())])


if __name__ == "__main__":
    unittest.main()
