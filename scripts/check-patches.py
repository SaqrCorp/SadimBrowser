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
- a patch is not in the a/ b/ form scripts/apply.sh applies with -p1;
- a hunk's header does not match the lines under it, which `patch` refuses with
  "malformed patch" only when a build gets that far (2026-12-24: a hand edit to
  0197 left the header claiming twelve lines where it added eleven, and the
  Linux build died at "Apply Sadim's files" after this script had passed).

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



def hunk_problems(name, text):
    """Every hunk whose header count disagrees with the lines under it."""
    found = []
    old_left = new_left = None
    start = 0
    for number, line in enumerate(text.splitlines(), 1):
        if old_left is not None:
            # A hunk ends when both of its counts are used up.
            if old_left <= 0 and new_left <= 0:
                if old_left or new_left:
                    found.append(
                        f"patches/{name}: the hunk at line {start} has more lines than its header says"
                    )
                old_left = None
            elif line.startswith("\\"):
                continue  # "\ No newline at end of file" belongs to neither side
            elif line.startswith("+"):
                new_left -= 1
                continue
            elif line.startswith("-"):
                old_left -= 1
                continue
            elif line.startswith(" ") or line == "":
                # A blank context line is written " " by git and sometimes left
                # empty by hand; both count as one line on each side.
                old_left -= 1
                new_left -= 1
                continue
            else:
                found.append(
                    f"patches/{name}: the hunk at line {start} ends {old_left} old and {new_left} new lines short"
                )
                old_left = None
        m = HUNK.match(line)
        if m:
            start = number
            old_left = int(m.group(2)) if m.group(2) is not None else 1
            new_left = int(m.group(4)) if m.group(4) is not None else 1
    if old_left is not None and (old_left or new_left):
        found.append(f"patches/{name}: the hunk at line {start} ends {old_left} old and {new_left} new lines short")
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
        found.extend(hunk_problems(name, text))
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
