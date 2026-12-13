#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Makes room for a Firefox build on a GitHub-hosted runner, whose / has about
# 14 GB free (internal architecture notes section 11). Deletes the SDKs the build
# never uses and the cached Docker images, prints df before and after, then
# puts the source tree (and so the object directory inside it), the
# toolchains and the sccache directory on whichever of / and /mnt has more
# free space. /mnt is bind-mounted at the source folder's path, so the
# workflows' relative paths (../out, ../scripts) stay as they are.
#
# Builds users get (SADIM_SYMBOLS) carry debug information, and the Linux one
# links with LTO; on the runner's 16 GB of memory that ran out and the runner
# was lost mid-build, so those builds also get a 16 GB swap file there.
#
# Usage: scripts/ci-disk.sh <source folder>
# Writes MOZBUILD_STATE_PATH and SADIM_SPACE (where sccache keeps its
# .cache/sccache) to $GITHUB_ENV when it is set.
set -euo pipefail

engine="${1:?usage: scripts/ci-disk.sh <source folder>}"

show() { df -h / /mnt 2>/dev/null || df -h /; }
avail() { df --output=avail -B1 "$1" | tail -n 1 | tr -d ' '; }

echo "Before:"
show
sudo rm -rf /usr/share/dotnet /usr/local/lib/android /opt/ghc /opt/hostedtoolcache/CodeQL
if command -v docker > /dev/null; then
  sudo docker image prune --all --force > /dev/null
fi
echo "After:"
show

mnt=0
if mountpoint -q /mnt; then
  mnt="$(avail /mnt)"
fi
if [ "$mnt" -gt "$(avail /)" ]; then
  space=/mnt/sadim
  sudo mkdir -p "$space"
  sudo chown "$(id -u):$(id -g)" "$space"
  mkdir -p "$space/engine" "$engine"
  sudo mount --bind "$space/engine" "$engine"
else
  space="$HOME"
fi
mkdir -p "$space/.mozbuild" "$space/.cache/sccache"
if [ -n "${SADIM_SYMBOLS:-}" ]; then
  sudo fallocate -l 16G "$space/swapfile"
  sudo chmod 600 "$space/swapfile"
  sudo mkswap "$space/swapfile" > /dev/null
  sudo swapon "$space/swapfile"
  free -h
fi
echo "Build space: $space, $(df -h --output=avail "$space" | tail -n 1 | tr -d ' ') free"

if [ -n "${GITHUB_ENV:-}" ]; then
  {
    echo "MOZBUILD_STATE_PATH=$space/.mozbuild"
    echo "SADIM_SPACE=$space"
  } >> "$GITHUB_ENV"
fi
