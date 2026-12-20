#!/bin/bash
# Apply one patch to pristine Firefox source, and fail if it does not land exactly where it says.
#
#   scripts/check-patch-upstream.sh patches/0197-sadim-wasl-button.patch ../firefox-153.9.0esr
#
# Why this exists: a patch written against our built tree applies to our tree and can still be nonsense to Mozilla's
# source - browser.xhtml is assembled from includes at build time, so a hunk anchored on the assembled file's line
# numbers has no anchor in the source at all. That is how 0197 reached a 14-commit series without ever being applied to
# upstream (owner, 2026-12-20). Run this before a new patch enters a series.
#
# Fails on a rejected hunk or a fuzz match (context that does not really match); reports an offset (the context
# matched, at a different line) as a warning, because it applies today and breaks on the next rebase. --strict makes an
# offset a failure too.
#
# `patch` is expected to fail here: that is one of its two answers, and this script's job is to report it. So every call
# to it is wrapped and its status read at the call site, rather than left to `set -e` to end the script silently
# (owner, 2026-12-20).
set -euo pipefail

usage() {
  echo "usage: $0 [--strict] PATCH SOURCE_DIR" >&2
  exit 2
}

strict=0
if [ "${1:-}" = "--strict" ]; then
  strict=1
  shift
fi
if [ "$#" -ne 2 ]; then
  usage
fi

patch_file=$1
source_dir=$2
if [ ! -f "$patch_file" ]; then
  echo "no such patch: $patch_file" >&2
  exit 2
fi
if [ ! -d "$source_dir" ]; then
  echo "no such source directory: $source_dir" >&2
  exit 2
fi
# Absolute before the copy below changes directory
patch_file=$(cd "$(dirname "$patch_file")" && pwd)/$(basename "$patch_file")
source_dir=$(cd "$source_dir" && pwd)

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# patch writes nothing under --dry-run, but a copy keeps a stray .rej or a retried run out of the real source
if ! cp -a "$source_dir/." "$work/"; then
  echo "could not copy $source_dir to a working directory" >&2
  exit 2
fi

# The one call whose failure is a result, not an accident
status=0
output=$(cd "$work" && patch -p1 --dry-run --force --batch < "$patch_file" 2>&1) || status=$?

fuzzed=$(printf '%s\n' "$output" | grep -E "with fuzz" || true)
offsets=$(printf '%s\n' "$output" | grep -E "with offset" || true)
rejected=$(printf '%s\n' "$output" | grep -E "FAILED|can't find file|malformed patch" || true)

if [ "$status" -ne 0 ] || [ -n "$rejected" ]; then
  printf '%s\n' "$output" >&2
  echo "FAIL: $patch_file does not apply to $source_dir" >&2
  exit 1
fi
if [ -n "$fuzzed" ]; then
  printf '%s\n' "$fuzzed" >&2
  echo "FAIL: $patch_file applies with fuzz - its context does not really match $source_dir" >&2
  exit 1
fi
if [ -n "$offsets" ]; then
  printf '%s\n' "$offsets" >&2
  if [ "$strict" -eq 1 ]; then
    echo "FAIL: $patch_file applies with an offset or fuzz" >&2
    exit 1
  fi
  echo "WARN: $patch_file applies, with an offset - fine today, fragile on a rebase" >&2
fi
echo "OK: $patch_file applies to $source_dir with no fuzz"
