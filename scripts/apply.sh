#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Turn an extracted Firefox source tree into Sadim's: branding, icons, preferences,
# the search configuration, new tab site icons, built-in add-ons, string
# overlays, patches and the mozconfig for one platform.
#
# Usage: scripts/apply.sh <firefox-source> <platform>
#   platform: a file name in mozconfigs/, for example windows-x86_64
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
src="$(cd "${1:?usage: scripts/apply.sh <firefox-source> <platform>}" && pwd)"
platform="${2:?usage: scripts/apply.sh <firefox-source> <platform>}"
[ -f "$repo/mozconfigs/$platform" ] || { echo "error: no mozconfigs/$platform" >&2; exit 1; }

echo "Patches"
# Fuzz is off (docs/AUDIT-2026-12.md U4). GNU patch's default fuzz applies a
# hunk whose context no longer matches, a few lines from where the patch's
# author put it, and the protection it adds can then miss its target without
# a word: on Firefox 162.0 that is how 0140 landed in the wrong place. With
# --fuzz=0 a patch that no longer fits fails here, and the fix is to refresh
# it (docs/ENGINEERING.md, "Refresh a patch"). An offset on its own is not
# fuzz: a hunk that moved still applies.
# --no-backup-if-mismatch because GNU patch's default is the opposite: a hunk
# that lands with an offset leaves a .orig beside the file, and the new tab's
# jar glob packages its whole lib/ directory, so the backup shipped inside
# browser/omni.ja (2026-12-21: AboutPreferences.sys.mjs.orig and
# TopSitesFeed.sys.mjs.orig, the two files whose patches apply with an offset).
for p in "$repo"/patches/*.patch; do
  [ -e "$p" ] || continue
  echo "  $(basename "$p")"
  patch --directory="$src" --strip=1 --forward --fuzz=0 --silent --no-backup-if-mismatch < "$p"
done

echo "Private window with Tor: components/tor"
# Sadim's Tor window, built as browser/components/sadimtor (listed by
# patches/0060), with tor itself checked and unpacked by scripts/fetch-tor.sh
# and its strings in English and every built-in locale.
target="$src/browser/components/sadimtor"
[ ! -e "$target" ] || { echo "error: Firefox already has browser/components/sadimtor" >&2; exit 1; }
mkdir -p "$target"
for f in moz.build jar.mn components.conf SadimTor.manifest modules content profile; do
  cp -R "$repo/components/tor/$f" "$target/"
done
"$repo/scripts/fetch-tor.sh" "$src" "$platform"
cp "$repo/components/tor/locales/en-US/sadimTor.ftl" "$src/browser/locales/en-US/browser/sadimTor.ftl"
for dir in "$repo"/components/tor/locales/*/; do
  locale="$(basename "$dir")"
  if [ "$locale" = en-US ] || [ ! -d "$src/l10n-base/$locale" ]; then
    continue
  fi
  mkdir -p "$src/l10n-base/$locale/browser/browser"
  cp "$dir/sadimTor.ftl" "$src/l10n-base/$locale/browser/browser/sadimTor.ftl"
  echo "  sadimTor.ftl ($locale)"
done

# --- VPN handler (internal vpn-handler notes) ------------------------------
# Sadim's VPN component, new in Firefox's tree as browser/components/sadimvpn
# and added to the build by patches/0070. It runs before the branding step, so
# scripts/check-prefs.py finds the sadim.vpn.* names it reads. The WireGuard
# bridge (wireproxy) is downloaded for this platform and must match the sha256
# pinned in vpn/wireproxy.json.
echo "VPN handler: vpn/"
vpn="$src/browser/components/sadimvpn"
[ ! -e "$vpn" ] || { echo "error: Firefox already has browser/components/sadimvpn" >&2; exit 1; }
mkdir -p "$vpn"
cp -R "$repo/vpn/." "$vpn/"
rm -rf "$vpn/locales" "$vpn/wireproxy.json"
python3 - "$repo/vpn/wireproxy.json" "$platform" "$vpn/bin" <<'PY'
import hashlib, io, json, os, sys, tarfile, time, urllib.request
pin = json.load(open(sys.argv[1], encoding="utf-8"))
p = pin["platforms"].get(sys.argv[2])
if not p:
    sys.exit(f"error: vpn/wireproxy.json has no wireproxy build for {sys.argv[2]}")
for attempt in range(3):
    try:
        data = urllib.request.urlopen(p["url"], timeout=120).read()
        break
    except OSError as e:
        if attempt == 2:
            sys.exit(f"error: cannot download {p['url']}: {e}")
        time.sleep(5)
got = hashlib.sha256(data).hexdigest()
if got != p["sha256"]:
    sys.exit(f"error: {p['url']} has sha256 {got}, vpn/wireproxy.json pins {p['sha256']}")
with tarfile.open(fileobj=io.BytesIO(data)) as tar:
    member = tar.getmember(p["member"])
    if not member.isfile():
        sys.exit(f"error: {p['member']} in the wireproxy archive is not a file")
    body = tar.extractfile(member).read()
os.makedirs(sys.argv[3], exist_ok=True)
out = os.path.join(sys.argv[3], p["target"])
with open(out, "wb") as f:
    f.write(body)
os.chmod(out, 0o755)
print(f"  wireproxy {pin['version']}, {len(body)} bytes, as {p['target']}")
PY
# Strings: en-US in the source tree, other locales in their l10n checkout.
cp "$repo/vpn/locales/en-US/sadim-vpn.ftl" "$src/browser/locales/en-US/browser/sadim-vpn.ftl"
for dir in "$repo"/vpn/locales/*/; do
  locale="$(basename "$dir")"
  [ "$locale" = en-US ] && continue
  [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
  cp "$dir/sadim-vpn.ftl" "$src/l10n-base/$locale/browser/browser/sadim-vpn.ftl"
done
# --- end of VPN handler ------------------------------------------------------

echo "Components: components/"
# Sadim's own browser components, new folders in Firefox's tree, each listed in
# browser/components/moz.build by its patch (patches/README.md). A folder Firefox
# adds under the same name fails here. A component's Fluent strings,
# components/<name>/locales/<locale>/*.ftl, become browser/sadim/*.ftl.
# components/tor/ has its own block above (built as browser/components/sadimtor
# with tor fetched for the platform), so this loop skips it.
for dir in "$repo"/components/*/; do
  name="$(basename "$dir")"
  [ "$name" = tor ] && continue
  target="$src/browser/components/$name"
  [ ! -e "$target" ] || { echo "error: components/$name would replace a Firefox folder" >&2; exit 1; }
  mkdir -p "$target"
  (cd "$dir" && find . -type f -not -path './locales/*' | sort) | while read -r f; do
    mkdir -p "$(dirname "$target/$f")"
    cp "$dir/$f" "$target/$f"
  done
  for locale_dir in "$dir"locales/*/; do
    [ -d "$locale_dir" ] || continue
    locale="$(basename "$locale_dir")"
    if [ "$locale" = en-US ]; then
      strings="$src/browser/locales/en-US/browser/sadim"
    else
      [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
      strings="$src/l10n-base/$locale/browser/browser/sadim"
    fi
    mkdir -p "$strings"
    for ftl in "$locale_dir"*.ftl; do
      [ ! -e "$strings/$(basename "$ftl")" ] || { echo "error: browser/sadim/$(basename "$ftl") exists twice" >&2; exit 1; }
      cp "$ftl" "$strings/"
    done
  done
  echo "  browser/components/$name"
done

echo "Branding: browser/branding/sadim"
branding="$src/browser/branding/sadim"
rm -rf "$branding"
# Start from Mozilla's unofficial branding for its build files (moz.build,
# jar.mn), then replace every text and image with Sadim's.
cp -R "$src/browser/branding/unofficial" "$branding"
cp -R "$repo/branding/sadim/." "$branding/"
cp "$repo/settings/prefs.js" "$branding/pref/firefox-branding.js"

# The updater's icon. Firefox's art shows in the Windows updater program and as
# the Linux package's icons/updater.png (which comes with the branding copy
# above); both are Sadim's mark here.
cp "$repo/branding/sadim/updater.ico" "$src/toolkit/mozapps/update/updater/updater.ico"

# --- Windows installer window (patches/0026, internal redesign notes round 3) --
# Sadim's one-window installer and uninstaller: the NSIS side, the page, its
# icons, fonts and mark, into nsis/sadim/ (Makefile.in and moz.build list
# them), and Sadim's icon for setup.exe and helper.exe over Firefox's.
echo "Installer window: packaging/windows/installer/"
installer="$src/browser/installer/windows/nsis/sadim"
[ ! -e "$installer" ] || { echo "error: Firefox already has browser/installer/windows/nsis/sadim" >&2; exit 1; }
mkdir -p "$installer"
cp "$repo"/packaging/windows/installer/* "$installer/"
cp "$repo/branding/sadim/setup.ico" "$src/toolkit/mozapps/installer/windows/nsis/setup.ico"
# --- end of Windows installer window --------------------------------------------

echo "First run: settings/firstrun.json"
# The first-run screens (about:welcome) as one preference string, appended to
# the branding prefs. JSON that does not parse fails here. Round 3 (internal redesign notes): each
# "sadim-art:<name>.svg" address becomes the SVG in settings/firstrun-art/ as a data: address, which
# about:welcome's img-src allows, so the art needs no jar manifest line; a name with no file fails here.
python3 - "$repo/settings/firstrun.json" "$repo/settings/firstrun-art" >> "$branding/pref/firefox-branding.js" <<'EOF'
import json, re, sys, urllib.parse
from pathlib import Path
screens = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
value = json.dumps(screens, ensure_ascii=True, separators=(",", ":"))
def art(m):
    svg = re.sub(r"<!--.*?-->\s*", "", (Path(sys.argv[2]) / m.group(1)).read_text(encoding="utf-8"), flags=re.S)
    return json.dumps("data:image/svg+xml," + urllib.parse.quote(" ".join(svg.split()), safe=" =:/;,"))[1:-1]
value = re.sub(r"sadim-art:([a-z0-9-]+\.svg)", art, value)
print()
print("// Sadim's first-run screens, from settings/firstrun.json (scripts/apply.sh).")
print(f"pref(\"browser.aboutwelcome.screens\", {json.dumps(value)});")
EOF

# --- Safe Browsing (docs/SECURITY.md H1, section 6) --------------------------
# Only with the key file that release.yml's builds write, which
# mozconfigs/common passes to configure: turn on the checks settings/prefs.js
# leaves off for builds without a key. Sharing data with Google stays off.
if [ -n "${SADIM_SAFEBROWSING_KEYFILE:-}" ]; then
  if [ ! -s "$SADIM_SAFEBROWSING_KEYFILE" ]; then
    echo "SADIM_SAFEBROWSING_KEYFILE names a missing or empty file" >&2
    exit 1
  fi
  echo "Safe Browsing: on (key file set)"
  cat >> "$branding/pref/firefox-branding.js" <<'EOF'

// Safe Browsing, on in builds with Sadim's key (scripts/apply.sh, docs/SECURITY.md H1).
pref("browser.safebrowsing.malware.enabled", true);
pref("browser.safebrowsing.phishing.enabled", true);
pref("browser.safebrowsing.downloads.enabled", true);
pref("browser.safebrowsing.downloads.remote.enabled", true);
pref("browser.safebrowsing.provider.google4.dataSharing.enabled", false);
EOF
fi
# --- end of Safe Browsing ------------------------------------------------------

# --- Locked preferences (docs/SECURITY.md, "Locked defaults") ---------------
# settings/locked-prefs.js goes after the defaults in the same branding prefs
# file, so its `locked` values win and nobody can change them from the profile.
# Sadim ships no policies.json: any active policy makes Settings say the
# browser is managed by an organisation. Every pref name in both files must
# exist in this Firefox source, or the lock would silently do nothing; the
# check runs at the end, once every Sadim module that reads a sadim.* pref is
# in the tree.
echo "Locked preferences: settings/locked-prefs.js"
{
  echo
  cat "$repo/settings/locked-prefs.js"
} >> "$branding/pref/firefox-branding.js"
# --- end of locked preferences -----------------------------------------------

echo "Icons: theme/"
# Saqr Icons over the Firefox files they replace (scripts/sync-icons.mjs). Each
# target must exist, so a file Firefox renames fails here, not silently.
(cd "$repo/theme" && find . -type f -name '*.svg' -not -path '*/sadim/*' | sort) | while read -r f; do
  [ -f "$src/$f" ] || { echo "error: theme/${f#./} replaces a file Firefox no longer has" >&2; exit 1; }
  cp "$repo/theme/$f" "$src/$f"
  echo "  ${f#./}"
done

echo "Theme: theme/**/sadim/"
# Sadim's own theme files (tokens, styles, the Arabic font, the Wasl mark), new
# in Firefox's tree and registered by patches/0002-sadim-theme.patch. Each
# target must not exist yet, so a file Firefox adds under the same name fails
# here.
(cd "$repo/theme" && find . -type f -path '*/sadim/*' | sort) | while read -r f; do
  [ ! -e "$src/$f" ] || { echo "error: theme/${f#./} would replace a Firefox file" >&2; exit 1; }
  mkdir -p "$(dirname "$src/$f")"
  cp "$repo/theme/$f" "$src/$f"
  echo "  ${f#./}"
done
# The Sadim mark for the new tab (content.css, the gradient mark and its
# lifted copy for dark pages) and its tab icon (the auto mark), from
# brand/sadim/, never a copy kept by hand; registered by
# patches/0048-newtab-mark.patch and, the auto mark, by
# patches/0152-sadim-fonts.patch.
for f in sadim-mark.svg sadim-mark-dark.svg sadim-mark-auto.svg; do
  target="$src/toolkit/themes/shared/sadim/$f"
  [ ! -e "$target" ] || { echo "error: toolkit/themes/shared/sadim/$f would replace a Firefox file" >&2; exit 1; }
  cp "$repo/brand/sadim/$f" "$target"
  echo "  toolkit/themes/shared/sadim/$f (brand/sadim/)"
done

# --- Privacy: the site panel's controls and their strings (privacy/) --------
# The window script and module that patches/0080 packages, and their Fluent
# file in each built-in locale. Every target is new, so a Firefox file with the
# same name fails here. Arabic needs scripts/fetch-l10n.sh first.
echo "Privacy: privacy/"
privacy_chrome="$src/browser/base/content/sadim/privacy"
[ ! -e "$privacy_chrome" ] || { echo "error: browser/base/content/sadim/privacy already exists" >&2; exit 1; }
mkdir -p "$privacy_chrome"
cp "$repo"/privacy/chrome/* "$privacy_chrome/"
for dir in "$repo"/privacy/locales/*/; do
  locale="$(basename "$dir")"
  if [ "$locale" = en-US ]; then
    target="$src/browser/locales/en-US/browser/sadim"
  else
    [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
    target="$src/l10n-base/$locale/browser/browser/sadim"
  fi
  [ ! -e "$target/privacy.ftl" ] || { echo "error: $locale already has browser/sadim/privacy.ftl" >&2; exit 1; }
  mkdir -p "$target"
  cp "$dir/privacy.ftl" "$target/privacy.ftl"
  echo "  $locale: browser/sadim/privacy.ftl"
done
# --- end of privacy --------------------------------------------------------

echo "Features: features/ to browser/components/sadimfeatures"
# Sadim's own chrome code (address bar actions, F2, Hijri dates, the reader's
# date line), listed in Firefox's build by patches/0090 to 0094. Its strings
# are new files in each locale, read as browser/sadim/features.ftl; Arabic
# needs scripts/fetch-l10n.sh first. A target that exists fails here.
target="$src/browser/components/sadimfeatures"
[ ! -e "$target" ] || { echo "error: browser/components/sadimfeatures already exists in Firefox" >&2; exit 1; }
mkdir -p "$target"
cp "$repo"/features/moz.build "$repo"/features/jar.mn "$repo"/features/*.mjs \
   "$repo"/features/*.css "$repo"/features/*.html "$target/"
for dir in "$repo"/features/locales/*/; do
  locale="$(basename "$dir")"
  if [ "$locale" = en-US ]; then
    ftl="$src/browser/locales/en-US/browser/sadim/features.ftl"
  else
    [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
    ftl="$src/l10n-base/$locale/browser/browser/sadim/features.ftl"
  fi
  [ ! -e "$ftl" ] || { echo "error: ${ftl#"$src"/} already exists" >&2; exit 1; }
  mkdir -p "$(dirname "$ftl")"
  cp "$dir/features.ftl" "$ftl"
  echo "  features.ftl ($locale)"
done

# --- Arc import (arcimport/, internal arc-import notes) ---------------------
# The Arc migrator, new in Firefox's tree as browser/components/migration/sadim
# and added to the build by patches/0140. Its Fluent file is read by the
# import wizard (patches/0142); Arabic needs scripts/fetch-l10n.sh first. A
# target that exists fails here.
echo "Arc import: arcimport/ to browser/components/migration/sadim"
arc="$src/browser/components/migration/sadim"
[ ! -e "$arc" ] || { echo "error: browser/components/migration/sadim already exists in Firefox" >&2; exit 1; }
mkdir -p "$arc"
cp "$repo"/arcimport/moz.build "$repo"/arcimport/*.sys.mjs "$arc/"
for dir in "$repo"/arcimport/locales/*/; do
  locale="$(basename "$dir")"
  if [ "$locale" = en-US ]; then
    ftl="$src/browser/locales/en-US/browser/sadim/arc-import.ftl"
  else
    [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
    ftl="$src/l10n-base/$locale/browser/browser/sadim/arc-import.ftl"
  fi
  [ ! -e "$ftl" ] || { echo "error: ${ftl#"$src"/} already exists" >&2; exit 1; }
  mkdir -p "$(dirname "$ftl")"
  cp "$dir/arc-import.ftl" "$ftl"
  echo "  arc-import.ftl ($locale)"
done
# --- end of Arc import --------------------------------------------------------

echo "Default bookmarks: none"
# Firefox puts a "Mozilla Firefox" folder of Mozilla links in every new
# profile, with no pref to skip it; Sadim's file has the same heading and no
# bookmarks (internal redesign notes, round 2).
target="$src/browser/base/content/default-bookmarks.html"
[ -f "$target" ] || { echo "error: Firefox no longer has browser/base/content/default-bookmarks.html" >&2; exit 1; }
cp "$repo/settings/default-bookmarks.html" "$target"

echo "Firefox art: the Sadim mark"
# Firefox's logo in a window (Settings, Home), Lockwise's logo (about:protections'
# passwords card) and the sidebar's pin promo fox (foxy.svg). The gradient mark
# takes their place (internal redesign notes, round 2). The empty about:logins
# and the empty History draw Sadim's illustrations instead (branding/firefox-art.tsv).
for f in browser/themes/shared/icons/window-firefox.svg browser/base/content/logos/lockwise.svg \
  browser/themes/shared/sidebar/foxy.svg; do
  target="$src/$f"
  [ -f "$target" ] || { echo "error: Firefox no longer has $f" >&2; exit 1; }
  cp "$repo/brand/sadim/sadim-mark-auto.svg" "$target"
  echo "  $f"
done

echo "Illustrations: the Sadim mark for Mozilla's mascot"
# Firefox shows its fox mascot (Kit, a Mozilla mark) in Settings' default
# browser card and the PDF viewer's promo. The gradient mark takes its place,
# with lifted stops on a dark page and no tile (internal redesign notes, round 2).
for f in kit-happy kit-concerned kit-in-circle; do
  target="$src/toolkit/themes/shared/illustrations/$f.svg"
  [ -f "$target" ] || { echo "error: Firefox no longer has illustrations/$f.svg" >&2; exit 1; }
  cp "$repo/brand/sadim/sadim-mark-auto.svg" "$target"
  echo "  $f.svg"
done

echo "Default theme: Sadim's pictures"
# The default theme is Sadim's own colours (named Sadim by the l10n overlays of
# appExtensionFields.ftl); its card in Add-ons and themes and its icon show them,
# drawn from components/sadimaddons/palettes.json by scripts/make-theme-art.mjs.
for f in preview.svg icon.svg; do
  target="$src/toolkit/mozapps/extensions/default-theme/$f"
  [ -f "$target" ] || { echo "error: Firefox no longer has default-theme/$f" >&2; exit 1; }
  cp "$repo/components/sadimaddons/themes/sadim/$f" "$target"
  echo "  toolkit/mozapps/extensions/default-theme/$f"
done
echo "Mark: Firefox's in-app uses of the app tile"
# The address bar, Settings, dialogs and about: pages draw the app icon; they
# get the gradient mark instead (scripts/plain-mark.py).
python3 "$repo/scripts/plain-mark.py" "$src"
# Settings' About and language sections and the sidebar's promo show Firefox's
# logo as an icon. The Sadim gradient mark takes its place.
target="$src/browser/themes/shared/sidebar/firefox.svg"
[ -f "$target" ] || { echo "error: Firefox no longer has browser/themes/shared/sidebar/firefox.svg" >&2; exit 1; }
cp "$repo/brand/sadim/sadim-mark-auto.svg" "$target"
echo "  sidebar/firefox.svg"

echo "Firefox art: branding/firefox-art.tsv"
# The rest of Firefox's and Mozilla's art: Sadim's illustration where the
# picture says something (an error, an empty list; docs/design/ILLUSTRATIONS.md),
# the mark where Firefox shows its own logo, an empty picture of the same format
# where the art is a promo Sadim turns off or a decoration.
# scripts/check-package-names.py fails a package that still has one of them.
grep -v '^#' "$repo/branding/firefox-art.tsv" | while IFS=$'\t' read -r f kind _; do
  target="$src/$f"
  [ -f "$target" ] || { echo "error: branding/firefox-art.tsv: Firefox no longer has $f" >&2; exit 1; }
  case "$kind" in
    mark) cp "$repo/brand/sadim/sadim-mark-auto.svg" "$target" ;;
    blank) cp "$repo/branding/blank/blank.${f##*.}" "$target" ;;
    illustration:*)
      art="$repo/theme/toolkit/themes/shared/sadim/illustrations/${kind#illustration:}.svg"
      [ -f "$art" ] || { echo "error: branding/firefox-art.tsv: no ${art#"$repo"/} for $f" >&2; exit 1; }
      [ "${f##*.}" = svg ] || { echo "error: branding/firefox-art.tsv: $f is not an SVG" >&2; exit 1; }
      cp "$art" "$target" ;;
    *) echo "error: branding/firefox-art.tsv: '$kind' for $f is not mark, blank or illustration:NAME" >&2; exit 1 ;;
  esac
  echo "  $kind $f"
done

echo "Windows manifests: sadim.exe and plugin-container.exe"
# config/create_rc.py embeds <program>.manifest from the program's folder, so
# the browser's manifest must be named after sadim.exe or the program ships
# with none (no Windows 10 compatibility entry, no common controls 6). It is
# Firefox's own, with Sadim's name; the content process's names no product.
manifest="$src/browser/app/firefox.exe.manifest"
[ -f "$manifest" ] || { echo "error: Firefox no longer has browser/app/firefox.exe.manifest" >&2; exit 1; }
sed -e 's/name="Firefox"/name="SaqrTech.Sadim"/' -e 's|<description>Firefox</description>|<description>Sadim</description>|' \
  "$manifest" > "$src/browser/app/sadim.exe.manifest"
manifest="$src/ipc/app/plugin-container.exe.manifest"
[ -f "$manifest" ] || { echo "error: Firefox no longer has ipc/app/plugin-container.exe.manifest" >&2; exit 1; }
sed -i 's|<description>Firefox Runtime</description>|<description>Sadim content process</description>|' "$manifest"
if grep -qi 'firefox' "$src/browser/app/sadim.exe.manifest" "$manifest"; then
  echo "error: a Windows manifest still names Firefox; Firefox changed it" >&2
  exit 1
fi
echo "  browser/app/sadim.exe.manifest, ipc/app/plugin-container.exe.manifest"

echo "Search: search/"
# Nour as the default engine and the source of suggestions, in Firefox's own
# search configuration (patches/0043-nour-search-config.patch reads it).
python3 "$repo/scripts/make-search-config.py" "$src"

echo "New tab: newtab/tippytop/"
# Icons for the default and Saqr Tech shortcuts, added to Firefox's list of
# bundled site icons so no tile is a letter or a screenshot. A domain or file
# Firefox already has fails here.
python3 - "$repo/newtab/tippytop" "$src/browser/components/topsites/content/tippytop" <<'PY'
import json, shutil, sys
from pathlib import Path
ours, theirs = Path(sys.argv[1]), Path(sys.argv[2])
sites = json.loads((theirs / "top_sites.json").read_text())
known = {d for site in sites for d in site["domains"]}
for site in json.loads((ours / "sites.json").read_text()):
    if known & set(site["domains"]):
        sys.exit(f"error: Firefox already has an icon for {site['domains']}")
    for key in ("image_url", "favicon_url"):
        if (theirs / site[key]).exists():
            sys.exit(f"error: {site[key]} would replace a Firefox file")
        shutil.copyfile(ours / site[key], theirs / site[key])
    sites.append(site)
    print("  " + ", ".join(site["domains"]))
(theirs / "top_sites.json").write_text(json.dumps(sites, indent=2) + "\n")
PY

echo "Built-in add-ons: extensions/"
# Sadim's own add-ons (the Wasl panel, the one Wasl in Sadim), installed like
# Firefox's from the omni jar and listed in browser/extensions/moz.build by
# patches/0041. The panel carries the Arabic font itself: an add-on page cannot
# load chrome:// files.
for dir in "$repo"/extensions/*/; do
  name="$(basename "$dir")"
  target="$src/browser/extensions/$name"
  [ ! -e "$target" ] || { echo "error: extensions/$name would replace a Firefox add-on" >&2; exit 1; }
  mkdir -p "$target"
  cp "$dir/moz.build" "$dir/jar.mn" "$target/"
  cp -R "$dir/extension" "$target/extension"
  # The licence and notice ship inside the add-on, as Apache-2.0 asks.
  for f in LICENSE NOTICE; do [ ! -f "$dir/$f" ] || cp "$dir/$f" "$target/extension/$f"; done
  echo "  $name"
done
# The Wasl panel's Arabic face is the copy in browser/fonts below (patches/0136), found with local().

echo "Home page: homepage/"
# The new tab's blocks (internal home-page notes). The files go to
# newtab/sadim/, which patches/0120 packages as data/sadim/: the page loads them
# from chrome://newtab/content/sadim/ (module scripts need chrome://), the
# parent from resource://newtab/data/sadim/. The strings join the new tab's
# newtab.ftl in each built-in locale. A folder or string id Firefox already has
# fails here.
target="$src/browser/extensions/newtab/sadim"
[ ! -e "$target" ] || { echo "error: homepage/lib would replace Firefox's newtab/sadim" >&2; exit 1; }
cp -R "$repo/homepage/lib" "$target"
echo "  newtab/sadim/"
for dir in "$repo"/homepage/locales/*/; do
  locale="$(basename "$dir")"
  if [ "$locale" = en-US ]; then
    target="$src/browser/locales/en-US/browser/newtab/newtab.ftl"
  else
    [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
    target="$src/l10n-base/$locale/browser/browser/newtab/newtab.ftl"
  fi
  [ -f "$target" ] || { echo "error: no newtab.ftl for $locale at $target" >&2; exit 1; }
  for id in $(grep -oE '^[a-zA-Z][a-zA-Z0-9_-]* *=' "$dir/newtab.ftl" | tr -d ' ='); do
    if grep -qE "^$id *=" "$target"; then
      echo "error: $id is already in $target" >&2
      exit 1
    fi
  done
  cat "$dir/newtab.ftl" >> "$target"
  echo "  $locale: newtab.ftl"
done

echo "Tab layouts: tabs/ to browser/components/sadimtabs"
# The horizontal and Arc-style sidebar layouts and spaces, listed in Firefox's
# build by patches/0150 and 0151. Their icons come with theme/ above. Strings
# are new files read as browser/sadim/tabs.ftl; Arabic needs
# scripts/fetch-l10n.sh first. A target that exists fails here.
target="$src/browser/components/sadimtabs"
[ ! -e "$target" ] || { echo "error: browser/components/sadimtabs already exists in Firefox" >&2; exit 1; }
mkdir -p "$target"
cp "$repo"/tabs/moz.build "$repo"/tabs/jar.mn "$repo"/tabs/*.mjs "$repo"/tabs/tabs.css "$target/"
for dir in "$repo"/tabs/locales/*/; do
  locale="$(basename "$dir")"
  if [ "$locale" = en-US ]; then
    ftl="$src/browser/locales/en-US/browser/sadim/tabs.ftl"
  else
    [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
    ftl="$src/l10n-base/$locale/browser/browser/sadim/tabs.ftl"
  fi
  [ ! -e "$ftl" ] || { echo "error: ${ftl#"$src"/} already exists" >&2; exit 1; }
  mkdir -p "$(dirname "$ftl")"
  cp "$dir/tabs.ftl" "$ftl"
  echo "  tabs.ftl ($locale)"
done

echo "Strings"
python3 "$repo/scripts/apply-l10n.py" "$src" --locale en-US
# Built-in locales other than en-US, fetched by scripts/fetch-l10n.sh.
for dir in "$repo"/l10n/*/; do
  locale="$(basename "$dir")"
  [ "$locale" = en-US ] && continue
  [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; }
  python3 "$repo/scripts/apply-l10n.py" "$src" --l10n-root "$src/l10n-base" --locale "$locale"
  # Sadim's brand names in that locale, read by branding/sadim/locales/jar.mn.
  mkdir -p "$src/l10n-base/$locale/browser/branding/sadim"
  cp "$repo/branding/sadim/locales/$locale/"* "$src/l10n-base/$locale/browser/branding/sadim/"
done

echo "Update certificates: updates/certs/"
# Sadim's public MAR certificates over Mozilla's; patches/0031 makes every
# channel compile these two (docs/RELEASING-UPDATES.md).
for f in release_primary.der release_secondary.der; do
  target="$src/toolkit/mozapps/update/updater/$f"
  [ -f "$target" ] || { echo "error: Firefox no longer has toolkit/mozapps/update/updater/$f" >&2; exit 1; }
  cp "$repo/updates/certs/$f" "$target"
  echo "  $f"
done

echo "Sponsored shortcut: sponsored/"
# Sadim's sponsored shortcut (internal monetization notes). Its modules join the new
# tab's lib/ (resource://newtab/lib/), where patches/0110 to 0112 load them,
# and its strings join the new tab's newtab.ftl in each built-in locale. A
# file or string id Firefox already has fails here.
for f in SadimSponsored.sys.mjs SadimSponsoredRules.mjs; do
  target="$src/browser/extensions/newtab/lib/$f"
  [ ! -e "$target" ] || { echo "error: sponsored/$f would replace a Firefox file" >&2; exit 1; }
  cp "$repo/sponsored/$f" "$target"
  echo "  $f"
done
for dir in "$repo"/sponsored/locales/*/; do
  locale="$(basename "$dir")"
  if [ "$locale" = en-US ]; then
    target="$src/browser/locales/en-US/browser/newtab/newtab.ftl"
  else
    target="$src/l10n-base/$locale/browser/browser/newtab/newtab.ftl"
  fi
  [ -f "$target" ] || { echo "error: no newtab.ftl for $locale at $target" >&2; exit 1; }
  for id in $(grep -oE '^[a-z][a-z0-9-]* *=' "$dir/newtab.ftl" | tr -d ' ='); do
    if grep -qE "^$id *=" "$target"; then
      echo "error: $id is already in $target" >&2
      exit 1
    fi
  done
  cat "$dir/newtab.ftl" >> "$target"
  echo "  $locale: newtab.ftl"
done

echo "International: international/"
# Sadim's own files for languages and regions (Franco-Arabic help, Settings'
# Regional group, their strings), new in Firefox's tree at the same paths and
# listed in its build by patches/0133 and 0134. Arabic strings go to
# l10n-base, so scripts/fetch-l10n.sh runs first. A target that exists fails
# here.
(cd "$repo/international" && find . -type f | sort) | while read -r f; do
  f="${f#./}"
  case "$f" in
    l10n-base/*)
      locale="${f#l10n-base/}"; locale="${locale%%/*}"
      [ -d "$src/l10n-base/$locale" ] || { echo "error: run scripts/fetch-l10n.sh $1 $locale first" >&2; exit 1; } ;;
  esac
  [ ! -e "$src/$f" ] || { echo "error: international/$f would replace a Firefox file" >&2; exit 1; }
  mkdir -p "$(dirname "$src/$f")"
  cp "$repo/international/$f" "$src/$f"
  echo "  $f"
done
# Mozilla's Arabic dictionary in every build (patches/0135).
hunspell="$src/l10n-base/ar/extensions/spellcheck/hunspell"
if [ ! -f "$hunspell/ar.aff" ] || [ ! -f "$hunspell/ar.dic" ]; then
  echo "error: no Arabic dictionary; run scripts/fetch-l10n.sh $1 ar first" >&2
  exit 1
fi
mkdir -p "$src/extensions/spellcheck/locales/sadim"
cp "$hunspell/ar.aff" "$hunspell/ar.dic" "$src/extensions/spellcheck/locales/sadim/"
echo "  extensions/spellcheck/locales/sadim/ar.{aff,dic}"
# IBM Plex Sans Arabic for web pages (patches/0136), the theme's copy.
mkdir -p "$src/browser/fonts/sadim"
cp "$repo"/theme/toolkit/themes/shared/sadim/fonts/IBMPlexSansArabic-{Regular,Bold}.ttf "$src/browser/fonts/sadim/"
echo "  browser/fonts/sadim/IBMPlexSansArabic-{Regular,Bold}.ttf"

# Sadim's additions to about:license (patches/0162): the page, and the notices it
# includes, which keep their own files so the texts are never copied by hand.
echo "About:license"
licdir="$src/toolkit/content"
[ -f "$licdir/license.html" ] || { echo "error: Firefox no longer has toolkit/content/license.html" >&2; exit 1; }
if [ -e "$licdir/sadim-licenses.html" ] || [ -e "$licdir/sadim-licenses" ]; then
  echo "error: toolkit/content/sadim-licenses would replace a Firefox file" >&2
  exit 1
fi
cp "$repo/licenses/sadim-licenses.html" "$licdir/sadim-licenses.html"
mkdir -p "$licdir/sadim-licenses"
cp "$repo"/theme/LICENSE-* "$repo/theme/NOTICE" "$repo"/theme/toolkit/themes/shared/sadim/fonts/*-OFL.txt \
  "$repo/homepage/lib/adhan-LICENSE.txt" "$licdir/sadim-licenses/"
echo "  toolkit/content/sadim-licenses.html and sadim-licenses/"

echo "Preference names"
# Every name in settings/prefs.js and settings/locked-prefs.js must be one this
# Firefox source or a Sadim file copied above reads (docs/SECURITY.md).
python3 "$repo/scripts/check-prefs.py" "$src" "$repo/settings/prefs.js" "$repo/settings/locked-prefs.js"

echo "Font policy"
# No page that loads Firefox's skin may block Sadim's fonts (patches/0157).
python3 "$repo/scripts/check-font-csp.py" "$src"

# Sadim's version (scripts/sadim-version.py): version.txt with the channel's
# suffix, written where mozconfigs/common's --with-version-file-path reads it.
# The build workflows set SADIM_VERSION; without it a build is a test build.
sadim_version="${SADIM_VERSION:-$(python3 "$repo/scripts/sadim-version.py" plan --channel test | sed -n 's/^version=//p')}"
echo "version: $sadim_version"
python3 "$repo/scripts/sadim-version.py" stamp --source "$src" --version "$sadim_version"

echo "mozconfig: $platform"
cp "$repo/mozconfigs/common" "$src/mozconfig-common"
cp "$repo/mozconfigs/$platform" "$src/mozconfig"
