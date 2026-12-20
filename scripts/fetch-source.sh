#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Download the Firefox ESR source tarball named in upstream.txt, check Mozilla's
# signature on it and on SHA256SUMS, then extract it into the given directory.
#
# Usage: scripts/fetch-source.sh <destination>
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091 # the path is built at run time
source "$repo/scripts/gpg-status.sh"
dest="${1:?usage: scripts/fetch-source.sh <destination>}"
version="$(tr -d '[:space:]' < "$repo/upstream.txt")"

# Mozilla Software Releases signing key, primary fingerprint. The key file in
# scripts/keys/ is Mozilla's KEY from archive.mozilla.org; a signature counts
# only if it was made by this key or one of its subkeys.
mozilla_fpr="14F26682D0916CDD81E37B6D61B7B526D98F0353"

base="https://archive.mozilla.org/pub/firefox/releases/${version}"
tarball="firefox-${version}.source.tar.xz"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# https only, on the first request and after any redirect, and TLS 1.2 or
# newer: a source tarball and Mozilla's signature on it are not worth fetching
# over anything else (audit B5).
fetch() {
  curl --fail --location --silent --show-error --retry 3 \
    --proto '=https' --proto-redir '=https' --tlsv1.2 --output "$2" "$1"
}

echo "Fetching Firefox ${version} source"
fetch "$base/source/$tarball" "$work/$tarball"
fetch "$base/source/$tarball.asc" "$work/$tarball.asc"
fetch "$base/SHA256SUMS" "$work/SHA256SUMS"
fetch "$base/SHA256SUMS.asc" "$work/SHA256SUMS.asc"

export GNUPGHOME="$work/gnupg"
mkdir -m 700 "$GNUPGHOME"
gpg --batch --quiet --import "$repo/scripts/keys/mozilla-software-releases.asc"

verify() {
  local status
  status="$(gpg --batch --status-fd 1 --verify "$1" "$2" 2>/dev/null || true)"
  if ! signed_by "$status" "$mozilla_fpr"; then
    echo "error: $2 is not signed by Mozilla's release key ${mozilla_fpr}" >&2
    exit 1
  fi
  echo "Signature good: $(basename "$2")"
}

verify "$work/$tarball.asc" "$work/$tarball"
verify "$work/SHA256SUMS.asc" "$work/SHA256SUMS"

expected="$(awk -v f="source/$tarball" '$2 == f { print $1 }' "$work/SHA256SUMS")"
actual="$(sha256sum "$work/$tarball" | cut -d' ' -f1)"
if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
  echo "error: sha256 of $tarball is $actual, SHA256SUMS says '${expected}'" >&2
  exit 1
fi
echo "sha256 matches SHA256SUMS: $actual"

# Emptied rather than removed: on a GitHub-hosted runner the folder is a
# mount point (scripts/ci-disk.sh).
mkdir -p "$dest"
find "$dest" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
tar -xJf "$work/$tarball" -C "$dest" --strip-components=1
echo "Extracted to $dest"
