#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Fail if Sadim's branding or packaging names Mozilla or Firefox where a user
# would read it as Sadim's name (Mozilla's trademark policy; AGENTS.md
# section 5). Comments and the MPL header are skipped. The one allowed line is
# trademarkInfo, the "not officially associated with Mozilla" statement, which
# must exist in every locale.
#
# Usage: scripts/check-names.sh
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"

# Latin and Arabic spellings, any case.
names='mozilla|firefox|موزيلا|موزيلّا|فايرفوكس|فَيرفُكس|فيرفكس'

files=()
while IFS= read -r -d '' f; do files+=("$f"); done < <(
  find branding/sadim l10n -type f \( -name '*.ftl' -o -name '*.properties' -o -name '*.nsi' \
    -o -name '*.sh' -o -name '*.xml' -o -name '*.svg' -o -name '*.css' -o -name '*.mn' \) -print0 | sort -z
)

fail=0
for f in "${files[@]}"; do
  case "$f" in
    # Overlays of Mozilla's strings may name Mozilla where Mozilla is the actor
    # (quarantined sites, abuse reports, the About dialog's credit). Only the
    # brand files are held to "never Firefox, never Mozilla".
    l10n/*) case "$f" in */branding/*) ;; *) continue ;; esac ;;
  esac
  # Skip the MPL header and comment lines (#, //, /* */, <!-- -->), and the
  # trademark statement. In Fluent and properties files match the value only:
  # ids such as -firefox-home-brand-name are Mozilla's and never shown.
  hits="$(grep -nEi "$names" "$f" \
    | grep -vE 'Mozilla Public|mozilla\.org/MPL' \
    | grep -vE '^[0-9]+:[[:space:]]*(#|//|/\*|\*|<!--)' \
    | grep -vE '^[0-9]+:trademarkInfo ?=' || true)"
  case "$f" in
    *.ftl | *.properties)
      hits="$(sed -E 's/^([0-9]+:)[-A-Za-z0-9_.]+ ?= ?/\1/' <<<"$hits" | grep -Ei "$names" || true)" ;;
  esac
  if [ -n "$hits" ]; then
    while IFS= read -r line; do echo "error: $f:$line" >&2; done <<<"$hits"
    fail=1
  fi
done

for dir in branding/sadim/locales/*/; do
  grep -q '^trademarkInfo = .' "$dir/brand.ftl" \
    || { echo "error: ${dir}brand.ftl has no trademarkInfo statement" >&2; fail=1; }
done

[ "$fail" -eq 0 ] || exit 1
echo "Names: no Mozilla or Firefox name in ${#files[@]} branding and string files outside trademarkInfo"
