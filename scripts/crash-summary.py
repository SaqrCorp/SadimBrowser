#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Turn a day of crash summary counts into Sadim's public crash record.

The Worker (worker/src/crash.js) counts the crash summaries users chose to
send, per day and stack, with each frame as "debug_file|debug_id|0xoffset".
This script names the functions from the Breakpad symbols zips that
release.yml attaches to each release, builds a signature from the first
frames in Sadim's own code, and writes crashes/YYYY-MM-DD.json:

    {"date": ..., "schema": 1, "rows": [
      {"signature", "version", "channel", "os", "count"}, ...]}

A module Sadim has no symbols for is a system or third-party library. Its
name says what else is installed on the user's machine, so it shows as
"<other module>" unless SHOW_MODULE_AT or more reports share that row
[CONFIRM] (internal crash-reports notes, Public record).

Usage:
  crash-summary.py summarise --input counts.json --symbols DIR --output FILE
  crash-summary.py tags --input counts.json     (release tags whose symbols are needed)

Standard library only.
"""

import argparse
import bisect
import json
import sys
import zipfile
from pathlib import Path

SCHEMA = 1
# Frames from Sadim's code that make the signature.
SIGNATURE_FRAMES = 3
# [CONFIRM] reports in a row before a module Sadim did not build is named.
SHOW_MODULE_AT = 5
OTHER = "<other module>"
UNKNOWN = "<unknown>"
# Frames that only say a crash was raised on purpose; the signature starts
# after them, as Mozilla's crash stats do with its prefix list.
SKIP = (
    "MOZ_Crash",
    "MOZ_CrashSequence",
    "mozalloc_abort",
    "mozalloc_handle_oom",
    "abort",
    "raise",
    "__GI_raise",
    "__GI_abort",
    "__pthread_kill_implementation",
    "RtlpCallVectoredHandlers",
    "RtlDispatchException",
    "KiUserExceptionDispatcher",
    "NS_DebugBreak",
)


def release_tag(channel, version):
    """The release whose symbols match a build: v<version>, on every channel.

    A dev build is tagged like any other now (v153.9.0.1a1, a2, ...), so its
    symbols sit on its own release rather than on one rolling `dev` prerelease.
    """
    return f"v{version}"


class SymFile:
    """FUNC and PUBLIC records of one Breakpad .sym file, for address lookups."""

    def __init__(self, lines):
        funcs, publics = [], []
        for raw in lines:
            line = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else raw
            # FUNC [m] <address> <size> <parameter size> <name>
            # PUBLIC [m] <address> <parameter size> <name>
            if line.startswith("FUNC "):
                rest = line.rstrip("\r\n")[5:]
                if rest.startswith("m "):
                    rest = rest[2:]
                address, size, _params, name = rest.split(" ", 3)
                funcs.append((int(address, 16), int(size, 16), name))
            elif line.startswith("PUBLIC "):
                rest = line.rstrip("\r\n")[7:]
                if rest.startswith("m "):
                    rest = rest[2:]
                address, _params, name = rest.split(" ", 2)
                publics.append((int(address, 16), name))
        funcs.sort()
        publics.sort()
        self.funcs = funcs
        self.func_starts = [f[0] for f in funcs]
        self.publics = publics
        self.public_starts = [p[0] for p in publics]

    def lookup(self, offset):
        i = bisect.bisect_right(self.func_starts, offset) - 1
        if i >= 0:
            start, size, name = self.funcs[i]
            if start <= offset < start + size:
                return name
        i = bisect.bisect_right(self.public_starts, offset) - 1
        if i >= 0:
            return self.publics[i][1]
        return None


class Symbols:
    """Every *.crashreporter-symbols.zip in a folder, read one module at a time."""

    def __init__(self, folder):
        self.index = {}
        for path in sorted(Path(folder).glob("*.zip")):
            with zipfile.ZipFile(path) as z:
                for name in z.namelist():
                    parts = name.split("/")
                    if len(parts) == 3 and parts[2].endswith(".sym"):
                        self.index[(parts[0], parts[1])] = (path, name)
        self.loaded = {}

    def has(self, debug_file, debug_id):
        return (debug_file, debug_id) in self.index

    def get(self, debug_file, debug_id):
        key = (debug_file, debug_id)
        if key not in self.loaded:
            found = self.index.get(key)
            if found is None:
                self.loaded[key] = None
            else:
                path, name = found
                with zipfile.ZipFile(path) as z, z.open(name) as f:
                    self.loaded[key] = SymFile(f)
        return self.loaded[key]


def frame_name(frame, position, symbols, count):
    """A frame's function, or a placeholder; position 0 is the crash, later ones are return addresses."""
    if frame == "?":
        return UNKNOWN
    debug_file, debug_id, offset = frame.split("|")
    sym = symbols.get(debug_file, debug_id)
    if sym is None:
        return debug_file if count >= SHOW_MODULE_AT else OTHER
    address = int(offset, 16)
    # A return address points after the call; the call is one byte earlier.
    name = sym.lookup(address if position == 0 else max(address - 1, 0))
    return name or f"{debug_file}@{offset}"


def signature(frames, symbols, count):
    names = [frame_name(f, i, symbols, count) for i, f in enumerate(frames)]
    while names and (names[0] in SKIP or names[0].split("(")[0] in SKIP):
        names.pop(0)
    picked = []
    for name in names:
        if picked and name == picked[-1]:
            continue
        picked.append(name)
        if len(picked) == SIGNATURE_FRAMES:
            break
    return " | ".join(picked) or UNKNOWN


def summarise(counts, symbols):
    merged = {}
    for row in counts["rows"]:
        sig = signature(row["frames"], symbols, row["count"])
        key = (sig, row["version"], row["channel"], row["os"])
        merged[key] = merged.get(key, 0) + row["count"]
    rows = [
        {"signature": s, "version": v, "channel": c, "os": o, "count": n}
        for (s, v, c, o), n in merged.items()
    ]
    rows.sort(key=lambda r: (-r["count"], r["signature"], r["version"], r["channel"], r["os"]))
    return {"date": counts["day"], "schema": SCHEMA, "rows": rows}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("summarise")
    p.add_argument("--input", required=True, help="the Worker's /crash/aggregate answer")
    p.add_argument("--symbols", required=True, help="folder of *.crashreporter-symbols.zip")
    p.add_argument("--output", required=True)
    p = sub.add_parser("tags")
    p.add_argument("--input", required=True)
    args = parser.parse_args(argv)

    counts = json.loads(Path(args.input).read_text())
    if args.command == "tags":
        for tag in sorted({release_tag(r["channel"], r["version"]) for r in counts["rows"]}):
            print(tag)
        return 0
    record = summarise(counts, Symbols(args.symbols))
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n")
    print(f"{out}: {len(record['rows'])} rows, {sum(r['count'] for r in record['rows'])} reports")
    return 0


if __name__ == "__main__":
    sys.exit(main())
