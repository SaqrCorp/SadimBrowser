#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Check out Mozilla's translations for the given locales into
# <firefox-source>/l10n-base/<locale>, at the firefox-l10n commit the pinned
# ESR release was built with (browser/locales/l10n-changesets.json). The
# commit id pins the content.
#
# Usage: scripts/fetch-l10n.sh <firefox-source> <locale>...
set -euo pipefail

src="$(cd "${1:?usage: scripts/fetch-l10n.sh <firefox-source> <locale>...}" && pwd)"
shift
[ "$#" -gt 0 ] || { echo "usage: scripts/fetch-l10n.sh <firefox-source> <locale>..." >&2; exit 1; }
base="$src/l10n-base"
changesets="$src/browser/locales/l10n-changesets.json"

for locale in "$@"; do
  rev="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))[sys.argv[2]]["revision"])' "$changesets" "$locale")"
  echo "firefox-l10n $locale at $rev"
  work="$(mktemp -d)"
  # Remove the checkout on any exit, so a failed fetch leaves nothing behind.
  trap 'rm -rf "$work"' EXIT
  git -C "$work" init --quiet
  git -C "$work" remote add origin https://github.com/mozilla-l10n/firefox-l10n.git
  git -C "$work" sparse-checkout set --no-cone "/$locale/"
  git -C "$work" fetch --quiet --depth 1 --filter=blob:none origin "$rev"
  git -C "$work" checkout --quiet FETCH_HEAD
  [ "$(git -C "$work" rev-parse HEAD)" = "$rev" ] || { echo "error: got $(git -C "$work" rev-parse HEAD), wanted $rev" >&2; exit 1; }
  mkdir -p "$base"
  rm -rf "${base:?}/$locale"
  mv "$work/$locale" "$base/$locale"
  rm -rf "$work"
done
