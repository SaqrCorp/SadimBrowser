#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check that a package says which commit it was built from.

application.ini and platform.ini carry SourceStamp, which the packager fills
from MOZ_SOURCE_CHANGESET (build/moz.build, build/application.ini.in). A build
that does not set it keeps whatever the upstream source tree shipped, and then
two artifacts of different commits claim the same source: found on 2026-12-21,
when a build of fb92f5f and a build of an earlier commit both said
f358a201fbf6d2eac0fbb60c7b3cc5a44a864fc2. Every audit that ties a binary to a
commit through that stamp was tied to nothing.

Usage: scripts/check-source-stamp.py --expect <sha> <package>...
Exit 0 when every package's two stamp files carry the expected commit, 1 when
any does not, with the file and the value it holds.
"""

import argparse
import sys
import tarfile
import zipfile

STAMP_FILES = ("application.ini", "platform.ini")


def ini_value(text, key):
    for line in text.splitlines():
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip()
    return None


def read_from_tar(path):
    found = {}
    with tarfile.open(path) as tar:
        for member in tar:
            name = member.name.rsplit("/", 1)[-1]
            if name in STAMP_FILES and name not in found and member.isfile():
                handle = tar.extractfile(member)
                if handle is not None:
                    found[name] = handle.read().decode("utf-8", "replace")
    return found


def read_from_zip(path):
    found = {}
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            base = name.rsplit("/", 1)[-1]
            if base in STAMP_FILES and base not in found:
                found[base] = archive.read(name).decode("utf-8", "replace")
    return found


def read_package(path):
    if zipfile.is_zipfile(path):
        return read_from_zip(path)
    return read_from_tar(path)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--expect", required=True, help="the commit the build was made from")
    parser.add_argument("packages", nargs="+", help="a package: .tar.xz, .tar.gz or .zip")
    args = parser.parse_args(argv)

    expect = args.expect.strip().lower()
    failed = False
    for package in args.packages:
        found = read_package(package)
        missing = [name for name in STAMP_FILES if name not in found]
        if missing:
            print(f"error: {package} has no {', '.join(missing)}", file=sys.stderr)
            failed = True
            continue
        for name in STAMP_FILES:
            stamp = ini_value(found[name], "SourceStamp")
            if stamp != expect:
                print(
                    f"error: {package}: {name} says SourceStamp {stamp or '(empty)'}, "
                    f"and this build was made from {expect}",
                    file=sys.stderr,
                )
                failed = True
            else:
                print(f"{package}: {name} SourceStamp {stamp}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
