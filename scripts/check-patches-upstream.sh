#!/bin/bash
# Apply the whole patch series, in order, to Mozilla's own source, and report what actually lands.
#
#   scripts/check-patches-upstream.sh <firefox-153.9.0esr.source.tar.xz> [--strict]
#
# Why this exists: two patch failures reached builds today (2026-12-21). 0202's moz.build hunk had four lines of
# context, which stopped being enough once 0150 put `DIRS += ["sadimtabs"]` above the SShield block, so it applied at
# an offset here and failed in the build; and an earlier hunk header was two lines short. `scripts/check-patches.py`
# cannot see either: it checks that a patch has a reason and a header, not that its context exists in Mozilla's source.
# `scripts/check-patch-upstream.sh` does see it, but one patch at a time, and nothing ran it over the series.
#
# What it does: extracts from the tarball only the files the patches touch, then applies every patch in
# `patches/*.patch` in name order with the flags `scripts/apply.sh` uses (--forward --fuzz=0). A rejected hunk or a
# fuzz match is a failure; an offset is a warning, because it applies today and breaks on the next rebase (--strict
# makes it a failure too).
set -euo pipefail

usage() {
  echo "usage: $0 <firefox-<version>.source.tar.xz> [--strict]" >&2
  exit 2
}

[ $# -ge 1 ] || usage
tarball="$1"
strict=0
if [ "${2:-}" = "--strict" ]; then strict=1; fi
[ -f "$tarball" ] || { echo "error: no such tarball: $tarball" >&2; exit 2; }

repo="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# The paths every patch touches, as they sit inside the tarball's top directory.
grep -h '^+++ b/' "$repo"/patches/*.patch | sed 's|^+++ b/||' | sort -u > "$work/paths"
# The top directory is named for the version in upstream.txt: 153.9.0esr is firefox-153.9.0 in the tarball.
version="$(tr -d "[:space:]" < "$repo/upstream.txt")"
top="firefox-${version%esr}"
sed "s|^|$top/|" "$work/paths" > "$work/patterns"
tar -xJf "$tarball" -C "$work" --wildcards -T "$work/patterns"
src="$work/$top"
echo "extracted $(find "$src" -type f | wc -l) of $(wc -l < "$work/paths") paths from $top"

cd "$src"
applied=0; failed=0; fuzz=0; offsets=0
: > "$work/log"
for p in "$repo"/patches/*.patch; do
  out=$(patch -p1 --forward --fuzz=0 --no-backup-if-mismatch < "$p" 2>&1) && rc=0 || rc=$?
  printf '== %s rc=%s\n%s\n' "$(basename "$p")" "$rc" "$out" >> "$work/log"
  if [ "$rc" -eq 0 ]; then applied=$((applied + 1)); else failed=$((failed + 1)); fi
  if grep -q 'with fuzz' <<<"$out"; then fuzz=$((fuzz + 1)); fi
  if grep -q 'offset' <<<"$out"; then offsets=$((offsets + 1)); fi
done

echo "patches applied=$applied failed=$failed with_fuzz=$fuzz with_offset=$offsets"
if [ "$failed" -ne 0 ] || [ "$fuzz" -ne 0 ] || { [ "$strict" -eq 1 ] && [ "$offsets" -ne 0 ]; }; then
  grep -B3 -E 'FAILED|with fuzz' "$work/log" | head -40
  echo "error: the series does not apply to Mozilla's source as it stands" >&2
  exit 1
fi
if [ "$offsets" -ne 0 ]; then
  echo "warning: $offsets patches landed at an offset; each one breaks the next time its context moves" >&2
  grep -E '^== .*offset|offset [0-9-]+ lines' "$work/log" | head -30
fi
