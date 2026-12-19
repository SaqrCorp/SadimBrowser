#!/usr/bin/env bash
set -euo pipefail
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Make a partial MAR: only what changed from one complete MAR to the next, so
# a client on the older build downloads the changes instead of the whole
# browser (docs/RELEASING-UPDATES.md, Partial updates). It follows Firefox's
# release automation (taskcluster/docker/funsize-update-generator in the
# Firefox source): unpack both complete MARs, then run
# tools/update-packaging/make_incremental_update.sh, which stores each
# changed file as a binary diff (mbsdiff) or, when that is not smaller, whole.
#
# Usage:
#   scripts/make-partial-mar.sh tools <firefox-source> <out-dir>
#       Compiles Mozilla's `mar` and `mbsdiff` into <out-dir> from the Firefox
#       source that scripts/fetch-source.sh checked against Mozilla's
#       signature, with gcc, g++ and libbz2. Mozilla publishes these tools
#       beside a release (mar-tools/), but its signed SHA256SUMS does not list
#       them, so Sadim compiles its own from the signed source.
#   scripts/make-partial-mar.sh make <firefox-source> <from.mar> <to.mar> <partial.mar>
#       Needs MAR and MBSDIFF, the two tools above. Both MARs must name the
#       same MAR channel ID, or sadim-beta and sadim-release, which follow
#       each other on the beta channel; the partial gets to.mar's channel ID
#       and version and is unsigned, for scripts/sign-mar.sh. Prints the
#       partial's size beside to.mar's.
#
# The client tries a partial first and falls back to the complete MAR in the
# same update file when the partial does not fit what it has installed (for
# example a build two releases behind), so a partial never strands a client
# (UpdateService.sys.mjs, handleFallbackToCompleteUpdate).

die() {
  echo "error: $*" >&2
  exit 1
}

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

tools() {
  local src="$1" out="$2"
  [ -f "$src/modules/libmar/tool/mar.c" ] || die "$src is not a Firefox source tree"
  mkdir -p "$out"
  local obj="$work/obj"
  mkdir "$obj"
  # As tools/update-packaging builds them (modules/libmar/tool/moz.build,
  # other-licenses/bsdiff/moz.build): mar without signing support, which
  # scripts/sign-mar.sh adds, and mbsdiff with libbz2's CRC table.
  local inc=(-I"$src/modules/libmar/src" -I"$src/other-licenses/nsis/Contrib/CityHash/cityhash")
  gcc -O2 -DNO_SIGN_VERIFY -DMAR_CHANNEL_ID='"unused"' -DMOZ_APP_VERSION='"unused"' "${inc[@]}" \
    -c "$src/modules/libmar/tool/mar.c" -o "$obj/mar.o"
  local f
  for f in mar_create mar_extract mar_read; do
    gcc -O2 "${inc[@]}" -c "$src/modules/libmar/src/$f.c" -o "$obj/$f.o"
  done
  g++ -O2 "${inc[@]}" -c "$src/other-licenses/nsis/Contrib/CityHash/cityhash/city.cpp" -o "$obj/city.o"
  g++ -o "$out/mar" "$obj"/*.o
  gcc -O2 -I"$src/toolkit/mozapps/update/updater" -I"$src/toolkit/mozapps/update/updater/bspatch" \
    "$src/other-licenses/bsdiff/bsdiff.c" -o "$out/mbsdiff" -lbz2
  echo "Built $out/mar and $out/mbsdiff from $src"
}

# A MAR's product information block, as Mozilla's `mar -T` prints it.
mar_field() {
  "$MAR" -T "$1" | sed -n "s/^ *- $2: //p"
}

# Unpack a complete MAR into a folder laid out as the installed browser.
unwrap() {
  local mar dir="$2" f
  # mar -C changes folder before it opens the archive
  mar="$(realpath "$1")"
  mkdir -p "$dir"
  "$MAR" -C "$dir" -x "$mar"
  rm -f "$dir/updatev2.manifest" "$dir/updatev3.manifest"
  while IFS= read -r -d '' f; do
    if [ "$(head -c 6 "$f" | od -An -tx1 | tr -d ' \n')" = fd377a585a00 ]; then
      xz --decompress --stdout "$f" > "$f.unxz"
      chmod --reference="$f" "$f.unxz"
      mv "$f.unxz" "$f"
    fi
  done < <(find "$dir" -type f -print0)
  [ -f "$dir/precomplete" ] || die "$mar has no precomplete file; it is not a complete MAR"
}

make_partial() {
  local src="$1" from="$2" to="$3" out="$4"
  local script="$src/tools/update-packaging/make_incremental_update.sh"
  [ -f "$script" ] || die "$src has no tools/update-packaging/make_incremental_update.sh"
  [ -x "${MAR:-}" ] || die "MAR must name Mozilla's mar tool (scripts/make-partial-mar.sh tools)"
  [ -x "${MBSDIFF:-}" ] || die "MBSDIFF must name Mozilla's mbsdiff tool (scripts/make-partial-mar.sh tools)"
  local channel from_channel version
  channel="$(mar_field "$to" "MAR channel name")"
  from_channel="$(mar_field "$from" "MAR channel name")"
  version="$(mar_field "$to" "Product version")"
  if [ -z "$channel" ] || [ -z "$version" ]; then die "$to has no product information block"; fi
  # A release build goes to beta clients too (mozconfigs/common), so on the
  # beta channel a sadim-release MAR follows a sadim-beta one and the next
  # beta follows it; any other mix is a mistake.
  case "$from_channel:$channel" in
    "$channel:$channel" | sadim-beta:sadim-release | sadim-release:sadim-beta) ;;
    *) die "$from is for MAR channel $from_channel, $to for $channel" ;;
  esac
  unwrap "$from" "$work/from"
  unwrap "$to" "$work/to"
  local app
  app="$(sed -n 's/^Name=//p' "$work/to/application.ini" | head -n 1 | tr '[:upper:]' '[:lower:]')"
  [ -n "$app" ] || die "$to has no application name in application.ini"
  # BCJ for x86 code, as funsize sets it for x86 and x86_64 builds.
  LC_ALL=C MAR_CHANNEL_ID="$channel" MOZ_PRODUCT_VERSION="$version" BCJ_OPTIONS=--x86 \
    bash "$script" -q "$work/partial.mar" "$work/from" "$work/to" "$app" > "$work/log" 2>&1 \
    || { cat "$work/log" >&2; die "make_incremental_update.sh failed"; }
  # Checked before it replaces anything at $out.
  [ "$(mar_field "$work/partial.mar" "MAR channel name")" = "$channel" ] || die "the partial is not for $channel"
  mv "$work/partial.mar" "$out"
  local size full
  size="$(stat -c %s "$out")"
  full="$(stat -c %s "$to")"
  echo "Partial: $(basename "$out"), $size bytes, $(awk -v s="$size" -v f="$full" 'BEGIN { printf "%.1f", s * 100 / f }')% of the complete MAR's $full bytes"
}

case "${1:-}" in
  tools)
    [ $# -eq 3 ] || die "usage: scripts/make-partial-mar.sh tools <firefox-source> <out-dir>"
    tools "$2" "$3"
    ;;
  make)
    [ $# -eq 5 ] || die "usage: scripts/make-partial-mar.sh make <firefox-source> <from.mar> <to.mar> <partial.mar>"
    make_partial "$2" "$3" "$4" "$5"
    ;;
  *)
    die "usage: scripts/make-partial-mar.sh tools|make ..."
    ;;
esac
