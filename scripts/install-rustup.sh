#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Install rustup on a Linux x64 machine that lacks it, from a pinned
# rustup-init whose sha256 is checked here, instead of piping a script from
# the network into a shell. rustup then checks every toolchain it installs
# against the sha256 in the Rust release manifest.
#
# Usage: scripts/install-rustup.sh   (then add ~/.cargo/bin to PATH)
set -euo pipefail

# rustup 1.29.3 (2026-11-02); the sha256 is the one published beside the file
# (rustup-init.sha256) and was checked against a download on 2026-12-10.
version="1.29.3"
sha256="b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55"

if command -v rustup >/dev/null; then
  echo "rustup already installed: $(rustup --version 2>/dev/null | head -n1)"
  exit 0
fi
[ "$(uname -sm)" = "Linux x86_64" ] || { echo "error: only Linux x86_64 is supported" >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
curl --proto '=https' --tlsv1.2 --fail --location --silent --show-error --retry 3 \
  --output "$work/rustup-init" \
  "https://static.rust-lang.org/rustup/archive/${version}/x86_64-unknown-linux-gnu/rustup-init"
echo "${sha256}  $work/rustup-init" | sha256sum --check --strict --quiet
chmod +x "$work/rustup-init"
"$work/rustup-init" -y --no-modify-path --profile minimal --default-toolchain none
echo "Installed rustup ${version}"
