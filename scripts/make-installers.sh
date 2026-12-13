#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Build Sadim's Windows installers, one in English and one in Arabic, from the
# zip that `./mach package-multi-locale` made. Both install the same files
# (both languages; the interface follows the system or the first-run choice);
# they differ in the installer's own language and in the uninstaller's.
#
# Run after ./mach build and ./mach package-multi-locale, in CI. It follows
# Mozilla's `installer` target (browser/installer/windows/Makefile.in), with
# Sadim's tag (Mozilla's app.tag says "Mozilla Firefox") and, for Arabic, the
# Arabic uninstaller and brand names (distribution/setup.ini, which the
# installer and uninstaller read through SetBrandNameVars).
#
# Usage: scripts/make-installers.sh <firefox-source> <zip> <out-dir> [<programs-dir>]
# Prints one line per installer: <file> <bytes>. With <programs-dir>, also
# copies the programs packed inside the installers there (setup.<locale>.exe and
# the Arabic helper.ar.exe), for scripts/check-package-names.py.
set -euo pipefail

src="$(cd "${1:?usage: scripts/make-installers.sh <firefox-source> <zip> <out-dir>}" && pwd)"
zip="$(realpath "${2:?usage: scripts/make-installers.sh <firefox-source> <zip> <out-dir>}")"
out="$(mkdir -p "${3:?usage: scripts/make-installers.sh <firefox-source> <zip> <out-dir>}" && cd "$3" && pwd)"

obj="$src/obj-sadim"
inst="$obj/browser/installer/windows"
[ -d "$inst" ] || { echo "error: no $inst; build first" >&2; exit 1; }

# sadim-153.9.0.en-US.win64.zip holds both languages; the name keeps Mozilla's
# pattern. The installers are named for their own language.
base="$(basename "$zip" .zip)"
version="${base#sadim-}"
version="${version%%.en-US.win64}"
sfx="other-licenses/7zstub/firefox/7zSD.Win32.sfx"
scripts="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
programs="${4:-}"
[ -z "$programs" ] || mkdir -p "$programs"

# The 7-Zip self-extractor's tag: the title on its "Extracting" window.
tag() {
  printf ';!@Install@!UTF-8!\nTitle="%s"\nRunProgram="setup.exe"\n;!@InstallEnd@!' "$1" > "$work/$2.tag"
}

# installer <locale> <title> <package zip>
installer() {
  local locale="$1" title="$2" package="$3"
  local exe="$out/sadim-$version.$locale.win64.installer.exe"
  tag "$title" "$locale"
  # Sadim's self-extractor: Sadim's icon, file details and words in place of
  # Firefox's (scripts/sadim-sfx.py; docs/RELEASE_ENGINEERING.md section 7).
  python3 "$scripts/sadim-sfx.py" "$src/$sfx" "$src/browser/branding/sadim/firefox.ico" "$locale" \
    "$work/$locale.sfx"
  (cd "$src" && ./mach repackage installer -o "$exe" --package-name sadim --package "$package" \
    --tag "$work/$locale.tag" --setupexe "$inst/instgen-$locale/setup.exe" --sfx-stub "$work/$locale.sfx" --use-upx) >&2
  [ -z "$programs" ] || cp "$inst/instgen-$locale/setup.exe" "$programs/setup.$locale.exe"
  echo "$(basename "$exe") $(stat -c %s "$exe")"
}

echo "English setup.exe" >&2
make -C "$inst" CONFIG_DIR=instgen-en-US AB_CD=en-US instgen-en-US/setup.exe >&2
installer en-US "Sadim" "$zip"

echo "Arabic helper.exe and setup.exe" >&2
# Mozilla's language repack arguments: Arabic strings from the merged
# translation when the build made one, then l10n-base/ar, then English for a
# string the translation lacks.
ar=(AB_CD=ar IS_LANGUAGE_REPACK=1 REAL_LOCALE_MERGEDIR="$obj/browser/locales/merge-dir/ar")
[ -d "$obj/browser/locales/merge-dir/ar" ] || echo "note: no merge-dir/ar; using l10n-base/ar and en-US" >&2
# The helper.exe rule and the setup.exe rule both start from an empty
# instgen-ar, so keep the helper aside.
make -C "$inst" CONFIG_DIR=instgen-ar "${ar[@]}" instgen-ar/helper.exe >&2
cp "$inst/instgen-ar/helper.exe" "$work/helper-ar.exe"
[ -z "$programs" ] || cp "$work/helper-ar.exe" "$programs/helper.ar.exe"
make -C "$inst" CONFIG_DIR=instgen-ar "${ar[@]}" instgen-ar/setup.exe >&2

# The Arabic package: the same zip with the Arabic uninstaller and the Arabic
# brand names. setup.ini is UTF-16LE with a byte order mark, as NSIS reads it.
mkdir -p "$work/ar/sadim/uninstall" "$work/ar/sadim/distribution"
cp "$work/helper-ar.exe" "$work/ar/sadim/uninstall/helper.exe"
printf '[Branding]\r\nBrandShortName=سديم\r\nBrandFullName=سديم\r\n' \
  | iconv -f UTF-8 -t UTF-16LE | { printf '\xff\xfe'; cat; } > "$work/ar/sadim/distribution/setup.ini"
cp "$zip" "$work/ar.zip"
# Info-ZIP's zip reads default options from $ZIP and $ZIPOPT: a file name
# there becomes the archive it writes, and ar.zip stays unchanged.
(cd "$work/ar" && env -u ZIP -u ZIPOPT zip -q -X "$work/ar.zip" sadim/uninstall/helper.exe sadim/distribution/setup.ini)
if ! unzip -p "$work/ar.zip" sadim/uninstall/helper.exe | cmp -s - "$work/helper-ar.exe" \
  || ! unzip -p "$work/ar.zip" sadim/distribution/setup.ini | cmp -s - "$work/ar/sadim/distribution/setup.ini"; then
  echo "error: the Arabic package lacks the Arabic helper.exe or setup.ini" >&2
  exit 1
fi
installer ar "سديم" "$work/ar.zip"
