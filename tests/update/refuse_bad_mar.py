#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""A built updater must refuse an unsigned MAR and a wrongly signed one.

S11 (docs/AUDIT-2026-12.md): CI never checked this. A person proved it by hand
once, on 2026-12-11, and docs/SECURITY.md R4.3 records the result (an unsigned
MAR, refused with error 19). This does the same to a real build, so a rebase
that dropped the signature check fails in CI instead of in someone's install.

    refuse_bad_mar.py --build <unpacked package> [--channel sadim-test]

`--build` is the folder holding `updater` and `sadim`, as the Linux package
unpacks. Each case runs the updater on a copy in a temporary folder; nothing
outside it is written, and the build is never changed.

Two things must hold for each MAR, or the run fails:

- the updater refused it: a non-zero exit status, or "failed: <n>" in the
  log or in update.status;
- it refused it for the signature, not for a version or channel it did not
  like: error 19 (the code docs/SECURITY.md records) or the word "signature"
  in the log. A refusal for another reason would leave the signature check
  itself untested;
- the install is untouched: application.ini is byte for byte the same, so the
  MAR was not staged or applied first.

Needs the Python `mar` tool (scripts/requirements-updates.txt) and openssl.
Exit status 0 when both cases were refused, 1 otherwise.
"""

import argparse
import configparser
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from updatetools import REPO, make_mar, make_package, make_test_keys  # noqa: E402

SIGNATURE_ERROR = 19  # docs/SECURITY.md R4.3, a Linux build, 2026-12-11


def mardor(*args):
    return subprocess.run(
        [sys.executable, "-c", "import sys; from mardor.cli import main; sys.exit(main(sys.argv[1:]))", *args],
        capture_output=True, text=True)


def sign(mar_in, mar_out, key):
    """The hash-only flow scripts/sign-mar.sh uses, with a throwaway key."""
    hashed = mardor("--hash", "sha384", str(mar_in))
    if hashed.returncode != 0:
        sys.exit(f"error: mar --hash failed: {hashed.stderr.strip()}")
    import base64
    digest = base64.b64decode(hashed.stdout.strip())
    if len(digest) != 48:
        sys.exit(f"error: mar --hash returned {len(digest)} bytes, not 48")
    with tempfile.NamedTemporaryFile() as h, tempfile.NamedTemporaryFile() as s:
        Path(h.name).write_bytes(digest)
        run = subprocess.run(["openssl", "pkeyutl", "-sign", "-inkey", str(key), "-pkeyopt", "digest:sha384",
                              "-in", h.name, "-out", s.name], capture_output=True, text=True)
        if run.returncode != 0:
            sys.exit(f"error: openssl could not sign the hash: {run.stderr.strip()}")
        added = mardor("--add-signature", str(mar_in), str(mar_out), s.name)
    if added.returncode != 0:
        sys.exit(f"error: mar --add-signature failed: {added.stderr.strip()}")


def version_of(ini):
    cfg = configparser.ConfigParser(interpolation=None)
    cfg.read(ini, encoding="utf-8")
    return cfg["App"]["Version"]


def channel_of(build, fallback):
    ini = build / "update-settings.ini"
    if not ini.is_file():
        return fallback
    text = ini.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"^ACCEPTED_MAR_CHANNEL_IDS=(.+)$", text, re.M)
    return m.group(1).split(",")[0].strip() if m else fallback


def bumped(version):
    """The next version up, so the updater refuses the MAR on its signature and
    not as a downgrade."""
    parts = version.split(".")
    parts[-1] = str(int(parts[-1]) + 1)
    return ".".join(parts)


def run_updater(install, mar, log):
    if log.exists():
        log.unlink()
    status = install / "update.status"
    if status.exists():
        status.unlink()
    run = subprocess.run([str(install / "updater"), str(install), str(log), str(mar)],
                         capture_output=True, text=True, timeout=600)
    text = (run.stdout or "") + (run.stderr or "")
    for path in (log, status):
        if path.is_file():
            text += path.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"failed:\s*(\d+)", text)
    return run.returncode, (int(m.group(1)) if m else None), text.strip()


def case(name, build, mar, work):
    install = work / name
    shutil.copytree(build, install, symlinks=True)
    before = (install / "application.ini").read_bytes()
    code, status, text = run_updater(install, mar, work / f"{name}.log")
    after = (install / "application.ini").read_bytes()
    print(f"== {name}")
    print(f"exit status {code}, error {status if status is not None else 'not recorded'}")
    for line in text.splitlines()[-8:]:
        print(f"  {line}")
    problems = []
    if code == 0 and status is None:
        problems.append("the updater accepted it")
    if not (status == SIGNATURE_ERROR or "signature" in text.lower()):
        problems.append(f"it was refused for something other than the signature (error {status})")
    if after != before:
        problems.append("application.ini changed, so the MAR was staged before the signature was checked")
    return problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--build", type=Path, required=True)
    ap.add_argument("--channel", default="sadim-test")
    a = ap.parse_args()
    build = a.build.resolve()
    if not (build / "updater").is_file():
        sys.exit(f"error: no updater in {build}")
    version = bumped(version_of(build / "application.ini"))
    channel = channel_of(build, a.channel)
    print(f"build {build}, MAR channel {channel}, stand-in version {version}")

    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        package = make_package(work / "pkg", version=version, build_id="20991231000000")
        unsigned = make_mar(package, work / "unsigned.mar", channel, version=version)
        keys = work / "keys"
        key, _ = make_test_keys(keys, REPO / "updates/certs/release_primary.der")
        wrong = work / "wrongly-signed.mar"
        sign(unsigned, wrong, key)

        problems = {}
        problems["unsigned"] = case("unsigned", build, unsigned, work)
        problems["wrongly-signed"] = case("wrongly-signed", build, wrong, work)

    failed = {k: v for k, v in problems.items() if v}
    for name, found in failed.items():
        for line in found:
            print(f"::error title=The updater did not refuse the {name} MAR::{line}")
    if failed:
        return 1
    print(f"Both MARs were refused for their signature, with error {SIGNATURE_ERROR} or the same word in the log.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
