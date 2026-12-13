#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Move Sadim to another Firefox ESR version and report what no longer fits.
#
# Writes the version to upstream.txt, downloads that release's source and
# checks Mozilla's GPG signatures and sha256 (scripts/fetch-source.sh), fetches
# Mozilla's translations for Sadim's locales at the release's commit
# (scripts/fetch-l10n.sh), then dry-runs every patch, the theme/ and l10n/
# overlays and scripts/apply.sh on it (scripts/rebase-check.py). Nothing is
# built. The procedure around it is in docs/RELEASING.md; the method follows
# SadimBrowser-internal/docs/research/firefox-forks.md, "Rebase procedure".
#
# Usage: scripts/rebase.sh [--report FILE] [--source DIR] <esr-version>
#   esr-version  153.10.0esr or 153.10.0
#   --report     also write the Markdown report to FILE
#   --source     extract into DIR and keep it (default: a temporary directory,
#                removed at the end); about 4 GB
# Exit status: 0 when everything applies (warnings allowed), 1 when something
# failed, 2 on a usage error.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
usage() { echo "usage: scripts/rebase.sh [--report FILE] [--source DIR] <esr-version>" >&2; exit 2; }

report="" source="" version=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --report) report="${2:?}"; shift 2 ;;
    --source) source="${2:?}"; shift 2 ;;
    -h|--help) usage ;;
    -*) usage ;;
    *) [ -z "$version" ] || usage; version="$1"; shift ;;
  esac
done
[ -n "$version" ] || usage

# Mozilla's ESR versions: 153.0esr, 153.10.0esr, 153.5.1esr.
version="${version%esr}"
[[ "$version" =~ ^[0-9]+\.[0-9]+(\.[0-9]+)?$ ]] || { echo "error: '$version' is not an ESR version such as 153.10.0esr" >&2; exit 2; }
version="${version}esr"
old="$(tr -d '[:space:]' < "$repo/upstream.txt")"
[ -z "$report" ] || report="$(cd "$(dirname "$report")" && pwd)/$(basename "$report")"

if [ -n "$source" ]; then
  src="$source"
else
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  src="$work/firefox"
fi

title="Firefox ${old} to ${version}"
[ "$old" != "$version" ] || title="Firefox ${version} (the pinned version)"

# The backticks are Markdown, not command substitution.
# shellcheck disable=SC2016
fail_early() {
  # The source or translations could not be fetched: report that and stop.
  local text
  text="$(printf '## %s\n\n**FAIL**: %s\n\n```text\n%s\n```\n' "$title" "$1" "$2")"
  [ -z "$report" ] || printf '%s\n' "$text" > "$report"
  printf '%s\n' "$text"
  exit 1
}

echo "upstream.txt: $old -> $version"
printf '%s\n' "$version" > "$repo/upstream.txt"

if ! log="$("$repo/scripts/fetch-source.sh" "$src" 2>&1)"; then
  fail_early "Mozilla's source for ${version} could not be fetched or did not verify." "$log"
fi
echo "$log"

# Every locale Sadim overlays other than en-US, which is in the source tree.
locales=()
for dir in "$repo"/l10n/*/; do
  locale="$(basename "$dir")"
  [ "$locale" = en-US ] || locales+=("$locale")
done
log=""
if [ "${#locales[@]}" -gt 0 ] && ! log="$("$repo/scripts/fetch-l10n.sh" "$src" "${locales[@]}" 2>&1)"; then
  fail_early "Mozilla's translations (${locales[*]}) for ${version} could not be fetched." "$log"
fi
[ -z "$log" ] || echo "$log"

args=("$src" --title "$title")
[ -z "$report" ] || args+=(--report "$report")
python3 "$repo/scripts/rebase-check.py" "${args[@]}"
