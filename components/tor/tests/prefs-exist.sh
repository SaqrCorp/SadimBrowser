#!/usr/bin/env bash
# Checks that every preference in components/tor/profile/tor-window-prefs.js,
# and every preference the security levels set (SECURITY_LEVEL_PREFS and
# settingsUserJS in modules/TorConfig.sys.mjs), exists in the pinned Firefox
# source, so a rename on rebase cannot silently
# turn a protection off. Sadim's own sadim.* names are skipped. A name counts
# when the source declares a default for it or its code reads it by name.
#
# Usage: components/tor/tests/prefs-exist.sh <extracted Firefox source>
set -euo pipefail

src=${1:?usage: prefs-exist.sh <firefox source>}
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
prefs="$here/../profile/tor-window-prefs.js"
config="$here/../modules/TorConfig.sys.mjs"
yaml="$src/modules/libpref/init/StaticPrefList.yaml"
js_files=("$src/modules/libpref/init/all.js" "$src/browser/app/profile/firefox.js")

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT

{
  grep -oE '^user_pref\("[^"]+"' "$prefs" | sed -E 's/^user_pref\("//; s/"$//'
  # The keys of SECURITY_LEVEL_PREFS, one per line as '  "name": [...]'.
  sed -n '/^export const SECURITY_LEVEL_PREFS = {/,/^};/p' "$config" \
    | grep -oE '^  "[^"]+":' | sed -E 's/^  "//; s/":$//'
  grep -oE 'user_pref\(\\?"[a-z][^"\\]+' "$config" | sed -E 's/^user_pref\(\\?"//'
} | sort -u > "$tmp"

missing=0
while IFS= read -r name; do
  case $name in sadim.*) continue ;; esac
  if grep -qxF -- "- name: $name" <(sed -E 's/^[[:space:]]+//' "$yaml"); then
    continue
  fi
  if grep -qF -- "pref(\"$name\"" "${js_files[@]}"; then
    continue
  fi
  # Some preferences have no default and are read by name in the code.
  if grep -rqF --include='*.cpp' --include='*.mjs' --include='*.js' \
      --exclude-dir=test --exclude-dir=tests -- "\"$name\"" \
      "$src/browser" "$src/toolkit" "$src/xpcom" "$src/netwerk" "$src/dom"; then
    continue
  fi
  echo "missing: $name" >&2
  missing=$((missing + 1))
done < "$tmp"

total=$(wc -l < "$tmp")
if [ "$missing" -ne 0 ]; then
  echo "$missing of $total preferences are not in $src" >&2
  exit 1
fi
echo "all $total preferences exist in $src"
