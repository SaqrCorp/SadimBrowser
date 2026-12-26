#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Download the tor expert bundle pinned in components/tor/tor-bundle.txt for
# one platform, check the Tor Browser Developers signature and the pinned
# sha256, and unpack the files Sadim ships into
# <firefox-source>/browser/components/sadimtor/bundle/, with the
# bundle.mozbuild that lists them for the build.
#
# Usage: scripts/fetch-tor.sh <firefox-source> <platform>
#   platform: linux-x86_64 or windows-x86_64 (a file name in mozconfigs/)
# TOR_BUNDLE_DIR=<folder> uses the tarball and .asc already in that folder
# instead of downloading them; both are still checked.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091 # the path is built at run time
source "$repo/scripts/gpg-status.sh"
src="$(cd "${1:?usage: scripts/fetch-tor.sh <firefox-source> <platform>}" && pwd)"
platform="${2:?usage: scripts/fetch-tor.sh <firefox-source> <platform>}"
pins="$repo/components/tor/tor-bundle.txt"

# Tor Browser Developers signing key, primary fingerprint, as published on
# https://support.torproject.org/tbb/how-to-verify-signature/. A signature
# counts only if it was made by this key or one of its subkeys.
tor_fpr="EF6E286DDA85EA2A4BA7DE684E2C6E8793298290"

case "$platform" in
  linux-x86_64 | windows-x86_64) ;;
  *) echo "error: no tor bundle for platform $platform" >&2; exit 1 ;;
esac
version="$(awk '$1 == "version" { print $2 }' "$pins")"
expected="$(awk -v p="$platform" '$1 == "sha256" && $2 == p { print $3 }' "$pins")"
[[ "$version" =~ ^[0-9]+(\.[0-9]+)+$ ]] || { echo "error: no version in $pins" >&2; exit 1; }
[[ "$expected" =~ ^[0-9a-f]{64}$ ]] || { echo "error: no sha256 for $platform in $pins" >&2; exit 1; }

tarball="tor-expert-bundle-${platform}-${version}.tar.gz"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

fetch() {
  curl --fail --location --silent --show-error --retry 3 --proto '=https' --proto-redir '=https' --tlsv1.2 --output "$2" "$1"
}

if [ -n "${TOR_BUNDLE_DIR:-}" ]; then
  cp "$TOR_BUNDLE_DIR/$tarball" "$TOR_BUNDLE_DIR/$tarball.asc" "$work/"
else
  echo "Fetching tor expert bundle ${version} for ${platform}"
  for base in "https://dist.torproject.org/torbrowser/${version}" \
              "https://archive.torproject.org/tor-package-archive/torbrowser/${version}"; do
    if fetch "$base/$tarball" "$work/$tarball" && fetch "$base/$tarball.asc" "$work/$tarball.asc"; then
      break
    fi
    rm -f "$work/$tarball" "$work/$tarball.asc"
  done
  [ -f "$work/$tarball" ] || { echo "error: could not download $tarball" >&2; exit 1; }
fi

export GNUPGHOME="$work/gnupg"
mkdir -m 700 "$GNUPGHOME"
gpg --batch --quiet --import "$repo/scripts/keys/tor-browser-developers.asc"
status="$(gpg --batch --status-fd 1 --verify "$work/$tarball.asc" "$work/$tarball" 2>/dev/null || true)"
if ! signed_by "$status" "$tor_fpr"; then
  echo "error: $tarball is not signed by the Tor Browser Developers key ${tor_fpr}" >&2
  exit 1
fi
echo "Signature good: $tarball"

actual="$(sha256sum "$work/$tarball" | cut -d' ' -f1)"
if [ "$expected" != "$actual" ]; then
  echo "error: sha256 of $tarball is $actual, components/tor/tor-bundle.txt says $expected" >&2
  exit 1
fi
echo "sha256 matches the pin: $actual"

mkdir "$work/x"
tar -xzf "$work/$tarball" -C "$work/x" --no-same-owner

# What ships: tor, the libraries it loads (Linux), lyrebird (obfs4, meek,
# webtunnel and Snowflake in one program), pt_config.json (the built-in
# bridges) and the licence texts. Left out: conjure-client (not offered),
# the geoip files (tor runs without them; Sadim shows no relay countries),
# tor-gencert (for relay operators) and the debug symbols.
if [ "$platform" = windows-x86_64 ]; then
  files=(tor/tor.exe tor/pluggable_transports/lyrebird.exe)
else
  files=(tor/tor tor/libcrypto.so.3 tor/libssl.so.3 tor/libevent-2.1.so.7 tor/pluggable_transports/lyrebird)
fi
files+=(tor/pluggable_transports/pt_config.json)
mapfile -t docs < <(cd "$work/x" && find docs -maxdepth 1 -name '*.txt' ! -name conjure.txt | sort)
[ "${#docs[@]}" -gt 0 ] || { echo "error: $tarball has no licence texts in docs/" >&2; exit 1; }
files+=("${docs[@]}")

bundle="$src/browser/components/sadimtor/bundle"
rm -rf "$bundle"
mkdir -p "$bundle/files"
for f in "${files[@]}"; do
  [ -f "$work/x/$f" ] || { echo "error: $tarball has no $f" >&2; exit 1; }
  mkdir -p "$bundle/files/$(dirname "$f")"
  cp -p "$work/x/$f" "$bundle/files/$f"
done
# The tarball's modes are 0700; an install shared by several users needs
# every file readable and the programs and libraries executable.
chmod -R u=rwX,go=rX "$bundle/files"
find "$bundle/files/tor" -type f ! -name '*.json' -exec chmod 0755 {} +

# The build lists every file by name. Paths in <install>/browser/tor/:
#   tor, libraries   -> tor/
#   lyrebird, json   -> tor/pluggable_transports/
#   licence texts    -> tor/docs/
{
  echo "# Generated by scripts/fetch-tor.sh from $tarball. Do not edit."
  echo "# sha256 $actual"
  for dest in tor tor/pluggable_transports docs; do
    target="tor"
    [ "$dest" = tor/pluggable_transports ] && target="tor.pluggable_transports"
    [ "$dest" = docs ] && target="tor.docs"
    list="$(cd "$bundle/files" && find "$dest" -maxdepth 1 -type f | sort)"
    [ -n "$list" ] || continue
    echo "FINAL_TARGET_FILES.${target} += ["
    while read -r f; do echo "    \"files/$f\","; done <<<"$list"
    echo "]"
  done
} > "$bundle/bundle.mozbuild"
echo "Unpacked $(find "$bundle/files" -type f | wc -l) files ($(du -sh "$bundle/files" | cut -f1)) to browser/components/sadimtor/bundle/"
