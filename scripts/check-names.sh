#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Fail if Sadim's branding, packaging or own strings name Mozilla or Firefox
# where a user would read it as Sadim's name (Mozilla's trademark policy;
# AGENTS.md section 5). Comments and the MPL header are skipped. The allowed
# lines are trademarkInfo, the "not officially associated with Mozilla"
# statement, which must exist in every locale, and the phrases in ALLOWED below,
# each with its reason.
#
# Usage: scripts/check-names.sh
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"

# Latin and Arabic spellings, any case.
names='mozilla|firefox|موزيلا|موزيلّا|فايرفوكس|فَيرفُكس|فيرفكس'

# Phrases in Sadim's own strings that name Mozilla as the one who acts, not as
# Sadim. One extended regular expression each, with its reason.
ALLOWED=(
  # Language packs are Mozilla's, signed by Mozilla and downloaded from
  # addons.mozilla.org (international/, patches/0138).
  "Mozilla's add-ons site"
  'موقع إضافات Mozilla'
)

files=()
while IFS= read -r -d '' f; do files+=("$f"); done < <(
  find branding/sadim l10n -type f \( -name '*.ftl' -o -name '*.properties' -o -name '*.nsi' \
    -o -name '*.sh' -o -name '*.xml' -o -name '*.svg' -o -name '*.css' -o -name '*.mn' \) -print0 | sort -z
  # Sadim's own strings, in every feature folder and the international files.
  find . -path ./l10n -prune -o -path ./branding -prune -o -path ./engine -prune -o -path ./.git -prune -o -path ./node_modules -prune -o \
    -type f \( -path '*/locales/*' -o -path './international/*' \) \( -name '*.ftl' -o -name '*.properties' \) \
    -printf '%P\0' | sort -z
)
allowed="$(IFS='|'; echo "${ALLOWED[*]}")"

fail=0
for f in "${files[@]}"; do
  case "$f" in
    # Overlays of Mozilla's strings may name Mozilla where Mozilla is the actor
    # (quarantined sites, abuse reports, the About dialog's credit). Only the
    # brand files are held to "never Firefox, never Mozilla".
    l10n/*) case "$f" in */branding/*) ;; *) continue ;; esac ;;
  esac
  # Skip the MPL header and comment lines (#, //, /* */, <!-- -->), and the
  # trademark statement. ALLOWED phrases are removed, so another name on the
  # same line is still found. In Fluent and properties files match the value only:
  # ids such as -firefox-home-brand-name are Mozilla's and never shown.
  hits="$(grep -nEi "$names" "$f" \
    | grep -vE 'Mozilla Public|mozilla\.org/MPL' \
    | grep -vE '^[0-9]+:[[:space:]]*(#|//|/\*|\*|<!--)' \
    | grep -vE '^[0-9]+:trademarkInfo ?=' \
    | sed -E "s/$allowed//g" | grep -Ei "$names" || true)"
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
echo "Names: no Mozilla or Firefox name in ${#files[@]} branding and string files outside trademarkInfo and ALLOWED"
