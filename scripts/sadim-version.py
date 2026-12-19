#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Sadim's version numbers: what a build is called, and how Firefox orders them.

    sadim-version.py plan  --channel dev|beta|release|test [--tags FILE]
    sadim-version.py stamp --source DIR --version V
    sadim-version.py compare A B

The core version is in version.txt: the Firefox ESR version from upstream.txt
plus Sadim's build number, for example 153.9.0.1. Each channel names a build
from it the way Mozilla names its own (docs/RELEASE_ENGINEERING.md, Versions):

    release  153.9.0.1      tag v153.9.0.1     a release
    beta     153.9.0.1b2    tag v153.9.0.1b2   a prerelease; 2 is the next free number
    dev      153.9.0.1a1    tag v153.9.0.1a1   a dev prerelease; 1 is the next free number
    test     153.9.0.1a0    no tag             pull request and hand builds; their
                                               update file is always empty

Firefox compares these with nsVersionComparator: 153.9.0.1a0 < 153.9.0.1a1 <
153.9.0.1b1 < 153.9.0.1b2 < 153.9.0.1 < 153.9.0.2a1. A plus sign or a
suffix-free number never appears, so every build orders as its channel says.

`plan` prints shell lines (KEY=value) for $GITHUB_OUTPUT. `--tags` is a file
with the repository's tags, one per line, to pick the beta number and to
refuse a release tag that exists. `stamp` writes the build's version files to
sadim/config/ in a Firefox tree, which mozconfigs/common names with
--with-version-file-path; the display version ends in "esr" so the build
stays an ESR build (MOZ_ESR, build/moz.configure/init.configure milestone()).

Standard library only.
"""

import argparse
import json
import os
import re
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHANNELS = ("dev", "beta", "release", "test")
CORE_RE = re.compile(r"^(\d+\.\d+(?:\.\d+)?)\.([1-9]\d*)$")
INT32_MAX = 2**31 - 1

# The version a person sees ends in "esr": that suffix is what makes the build
# an ESR build (MOZ_ESR, build/moz.configure/init.configure milestone()), so it
# is written once here and appended, never typed into a version by hand.
ESR_SUFFIX = "esr"

# The name a release build shows, from release-names.json at the root of the
# repository: a build version to the name people see. A version with no name
# shows its build version, so a beta, a dev build and a test build are
# unchanged. The binary's version (version.txt, what the updater compares) is
# always the build version: only the display changes. site/lib/release-names.mjs
# reads the same file, so the site and About cannot disagree.
RELEASE_NAMES_FILE = "release-names.json"


def release_names():
    """release-names.json, or nothing when the file is not there."""
    path = os.path.join(REPO, RELEASE_NAMES_FILE)
    try:
        with open(path, encoding="utf-8") as f:
            names = json.load(f)
    except FileNotFoundError:
        return {}
    if not isinstance(names, dict) or not all(
        isinstance(k, str) and isinstance(v, str) for k, v in names.items()
    ):
        raise ValueError(f"{RELEASE_NAMES_FILE} must map a build version to a name, both strings")
    return names


# nsVersionComparator (xpcom/base/nsVersionComparator.cpp), ported line for
# line: the updater and the update service order versions with it.
def _strtol(text):
    """C strtol in base 10 clamped as ns_strtol does: (value, rest)."""
    m = re.match(r"\s*[+-]?\d+", text)
    if not m:
        return 0, text
    value = int(m.group(0))
    if not -(2**31) <= value <= INT32_MAX:
        value = 0
    return value, text[m.end() :]


def _parse_part(part):
    if part == "*":
        return [INT32_MAX, "", 0, None]
    num_a, rest = _strtol(part)
    str_b, num_c, extra_d = None, 0, None
    if rest:
        if rest[0] == "+":
            num_a += 1
            str_b = "pre"
        else:
            m = re.search(r"[0-9+-]", rest)
            if not m:
                str_b = rest
            else:
                str_b = rest[: m.start()]
                num_c, extra = _strtol(rest[m.start() :])
                extra_d = extra or None
    return [num_a, str_b, num_c, extra_d]


def _cmp_num(a, b):
    return (a > b) - (a < b)


def _cmp_str(a, b):
    # Any string comes before no string.
    if a is None:
        return 0 if b is None else 1
    if b is None:
        return -1
    return (a > b) - (a < b)


def compare(a, b):
    """-1, 0 or 1, as Services.vc.compare(a, b) orders them."""
    pa, pb = a.split(".") if a else [], b.split(".") if b else []
    # A trailing dot ends the version, as in ParseVP.
    while pa and pa[-1] == "" and len(pa) > 1:
        pa.pop()
    while pb and pb[-1] == "" and len(pb) > 1:
        pb.pop()
    for i in range(max(len(pa), len(pb))):
        va = _parse_part(pa[i]) if i < len(pa) else [0, None, 0, None]
        vb = _parse_part(pb[i]) if i < len(pb) else [0, None, 0, None]
        for x, y, f in zip(va, vb, (_cmp_num, _cmp_str, _cmp_num, _cmp_str)):
            r = f(x, y)
            if r:
                return r
    return 0


def read_text(name):
    with open(os.path.join(REPO, name), encoding="utf-8") as f:
        return f.read().strip()


def core_version(esr=None, core=None):
    """version.txt, checked against upstream.txt."""
    esr = (esr if esr is not None else read_text("upstream.txt")).removesuffix("esr")
    core = core if core is not None else read_text("version.txt")
    m = CORE_RE.match(core)
    if not m:
        raise ValueError(f"version.txt is {core!r}, not <ESR version>.<Sadim build>, for example 153.9.0.1")
    if m.group(1) != esr:
        raise ValueError(f"version.txt is {core} but upstream.txt pins {esr}esr; reset the build number to {esr}.1")
    return core


def display_version(version):
    """The version a person sees: the release's name when it has one, then the ESR suffix."""
    name = release_names().get(version)
    if name is not None:
        if name.endswith(ESR_SUFFIX):
            raise ValueError(f"release name {name!r} already ends in {ESR_SUFFIX!r}")
        if not re.fullmatch(r"\d+(\.\d+)*", name):
            raise ValueError(f"release name {name!r} is not numbers and dots, for example 1.0")
    else:
        name = version
    return name + ESR_SUFFIX


def plan(channel, tags=(), core=None, esr=None):
    """The version, tag and release kind a channel's build of version.txt gets."""
    if channel not in CHANNELS:
        raise ValueError(f"channel must be one of {', '.join(CHANNELS)}")
    core = core_version(esr, core)
    tags = set(tags)
    if f"v{core}" in tags:
        raise ValueError(f"v{core} is already released; raise the build number in version.txt first")
    if channel == "release":
        version, tag = core, f"v{core}"
    elif channel == "beta":
        used = [int(t[len(f"v{core}b") :]) for t in tags if re.fullmatch(rf"v{re.escape(core)}b\d+", t)]
        version = f"{core}b{max(used, default=0) + 1}"
        tag = f"v{version}"
    elif channel == "dev":
        # A dev build is numbered like a beta, from the tags that exist, so an
        # installed a1 has an a2 above it to update to. A fixed a1 would leave
        # every dev build offering its own version and updating to nothing.
        used = [int(t[len(f"v{core}a") :]) for t in tags if re.fullmatch(rf"v{re.escape(core)}a\d+", t)]
        version = f"{core}a{max(used, default=0) + 1}"
        tag = f"v{version}"
    else:
        version, tag = f"{core}a0", ""
    return {
        "channel": channel,
        "core": core,
        "version": version,
        "display": display_version(version),
        "tag": tag,
        "prerelease": "false" if channel == "release" else "true",
        "mar_channel_id": f"sadim-{channel}",
    }


def stamp(source, version):
    if not re.fullmatch(r"\d+(\.\d+)+(a[01]|b\d+)?", version):
        raise ValueError(f"{version!r} is not a Sadim version")
    folder = os.path.join(source, "sadim", "config")
    os.makedirs(folder, exist_ok=True)
    for name, text in (("version.txt", version), ("version_display.txt", display_version(version))):
        with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
            f.write(text + "\n")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("plan")
    p.add_argument("--channel", required=True, choices=CHANNELS)
    p.add_argument("--tags", help="file with the repository's tags, one per line")
    s = sub.add_parser("stamp")
    s.add_argument("--source", required=True)
    s.add_argument("--version", required=True)
    c = sub.add_parser("compare")
    c.add_argument("a")
    c.add_argument("b")
    args = parser.parse_args(argv)
    try:
        if args.command == "plan":
            tags = []
            if args.tags:
                with open(args.tags, encoding="utf-8") as f:
                    tags = [line.strip() for line in f if line.strip()]
            for key, value in plan(args.channel, tags).items():
                print(f"{key}={value}")
        elif args.command == "stamp":
            stamp(args.source, args.version)
        else:
            print(compare(args.a, args.b))
    except (ValueError, OSError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
