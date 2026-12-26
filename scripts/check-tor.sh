#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Report whether the Tor Project has published a stable Tor Browser release
# newer than the tor bundle pinned in components/tor/tor-bundle.txt. tor gets
# security releases; ship them like Firefox's (docs/RELEASING.md).
#
# Usage: scripts/check-tor.sh [--update]
#   exit 0   the pin is the newest stable release
#   exit 10  a newer release exists (printed)
#   --update also rewrites the pin from that release's signed
#            sha256sums-signed-build.txt, after checking its signature
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091 # the path is built at run time
source "$repo/scripts/gpg-status.sh"
pins="$repo/components/tor/tor-bundle.txt"
tor_fpr="EF6E286DDA85EA2A4BA7DE684E2C6E8793298290"
base="https://dist.torproject.org/torbrowser"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

fetch() {
  curl --fail --location --silent --show-error --retry 3 --proto '=https' --proto-redir '=https' --tlsv1.2 --output "$2" "$1"
}

current="$(awk '$1 == "version" { print $2 }' "$pins")"
fetch "$base/" "$work/index.html"
# Stable releases are plain numbers; alphas carry a letter (15.0a4).
latest="$(grep -oE 'href="[0-9]+(\.[0-9]+)+/"' "$work/index.html" | grep -oE '[0-9]+(\.[0-9]+)+' | sort -V | tail -n 1)"
[ -n "$latest" ] || { echo "error: no release listed at $base/" >&2; exit 1; }

if [ "$(printf '%s\n%s\n' "$current" "$latest" | sort -V | tail -n 1)" = "$current" ]; then
  echo "tor bundle $current is the newest stable release"
  exit 0
fi
echo "newer tor bundle: $latest (pinned: $current)"
[ "${1:-}" = "--update" ] || exit 10

sums="sha256sums-signed-build.txt"
fetch "$base/$latest/$sums" "$work/$sums"
fetch "$base/$latest/$sums.asc" "$work/$sums.asc"
export GNUPGHOME="$work/gnupg"
mkdir -m 700 "$GNUPGHOME"
gpg --batch --quiet --import "$repo/scripts/keys/tor-browser-developers.asc"
status="$(gpg --batch --status-fd 1 --verify "$work/$sums.asc" "$work/$sums" 2>/dev/null || true)"
if ! signed_by "$status" "$tor_fpr"; then
  echo "error: $sums for $latest is not signed by the Tor Browser Developers key" >&2
  exit 1
fi

{
  sed -n '/^#/p' "$pins"
  echo "version $latest"
  for platform in linux-x86_64 windows-x86_64; do
    sum="$(awk -v f="tor-expert-bundle-${platform}-${latest}.tar.gz" '$2 == f { print $1 }' "$work/$sums")"
    [[ "$sum" =~ ^[0-9a-f]{64}$ ]] || { echo "error: $sums has no $platform bundle" >&2; exit 1; }
    echo "sha256 $platform $sum"
  done
} > "$work/pins"
mv "$work/pins" "$pins"
echo "updated components/tor/tor-bundle.txt to $latest; review the bundle, then commit the pin"
exit 10
