#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check that every patch in patches/ has its reason in patches/README.md.

The patch set stays small only if each patch says why it exists
(internal firefox-forks notes, "Patch-set discipline"). This fails when:

- a patches/*.patch file has no row in the README's table, or its reason is
  empty;
- a row names a patch that is not in patches/;
- two patches share a number, or a name is not NNNN-lowercase-words.patch;
- a patch is not in the a/ b/ form scripts/apply.sh applies with -p1.

Usage: scripts/check-patches.py
"""

import re
import sys
from pathlib import Path

PATCHES = Path(__file__).resolve().parent.parent / "patches"
NAME = re.compile(r"^(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*\.patch$")
ROW = re.compile(r"^\|\s*`([^`]+\.patch)`\s*\|(.*)\|\s*$")
HEADER = re.compile(r"^(---|\+\+\+) (\S+)")
HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")


def hunk_problems(text):
    """Every hunk whose header disagrees with the lines it carries.

    scripts/apply.sh applies with --fuzz=0, so a hunk header off by a line is not a warning: the patch does not apply
    and the build stops. It is easy to get wrong by hand, because adding a line to a patch's own added block moves the
    count and not the header, and this catches it in a second rather than after a Firefox source checkout.
    """
    found = []
    lines = text.splitlines()
    index = 0
    while index < len(lines):
        match = HUNK.match(lines[index])
        if not match:
            index += 1
            continue
        old_start, old_count, new_start, new_count = match.groups()
        old_count = int(old_count) if old_count is not None else 1
        new_count = int(new_count) if new_count is not None else 1
        index += 1
        old_seen = new_seen = 0
        while index < len(lines) and not lines[index].startswith(("@@", "--- ", "diff --git")):
            line = lines[index]
            if line.startswith("+"):
                new_seen += 1
            elif line.startswith("-"):
                old_seen += 1
            elif line.startswith(" ") or line == "":
                old_seen += 1
                new_seen += 1
            index += 1
        if (old_seen, new_seen) != (old_count, new_count):
            found.append(
                f"hunk at -{old_start} +{new_start} says {old_count}/{new_count} lines and carries "
                f"{old_seen}/{new_seen}"
            )
    return found


def problems():
    """Return the list of problems and the patch file names."""
    found, rows = [], {}
    for line in (PATCHES / "README.md").read_text(encoding="utf-8").splitlines():
        m = ROW.match(line)
        if m:
            name, reason = m.group(1), m.group(2).strip()
            if name in rows:
                found.append(f"patches/README.md: {name} has two rows")
            rows[name] = reason
    files = sorted(p.name for p in PATCHES.glob("*.patch"))
    numbers = {}
    for name in files:
        m = NAME.match(name)
        if not m:
            found.append(f"patches/{name}: name is not NNNN-lowercase-words.patch")
        else:
            numbers.setdefault(m.group(1), []).append(name)
        if name not in rows:
            found.append(f"patches/{name}: no row in patches/README.md; add one with its reason")
        elif not rows[name]:
            found.append(f"patches/README.md: {name} has an empty reason")
        text = (PATCHES / name).read_text(encoding="utf-8", errors="replace")
        paths = [m.group(2) for m in map(HEADER.match, text.splitlines()) if m]
        if not paths:
            found.append(f"patches/{name}: no ---/+++ file headers; is it a unified diff?")
        for path in paths:
            if path != "/dev/null" and not path.startswith(("a/", "b/")):
                found.append(f"patches/{name}: '{path}' is not a/ or b/ (scripts/apply.sh uses -p1)")
        for problem in hunk_problems(text):
            found.append(f"patches/{name}: {problem}; scripts/apply.sh applies with --fuzz=0")
    for number, names in sorted(numbers.items()):
        if len(names) > 1:
            found.append(f"patches/: {', '.join(names)} share the number {number}")
    for name in sorted(set(rows) - set(files)):
        found.append(f"patches/README.md: {name} is not in patches/")
    return found, files


def main():
    found, files = problems()
    for line in found:
        print(f"error: {line}", file=sys.stderr)
    if found:
        sys.exit(1)
    print(f"{len(files)} patches, each with its reason in patches/README.md")


if __name__ == "__main__":
    main()
