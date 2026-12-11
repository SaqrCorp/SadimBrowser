#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Does Nour answer the two addresses Sadim's search configuration uses
# (search/nour.json): the results page and suggestions, in English and Arabic?
# Nour's health address is not checked: it reports "degraded" while its news
# index has no feeds, which web search and suggestions do not use.
#
# Usage: scripts/check-nour.sh [origin]   (default https://search.nourengine.workers.dev)
# Extra curl options go in CURL_OPTS, for example
#   CURL_OPTS="--resolve search.nourengine.workers.dev:443:<address>" scripts/check-nour.sh
# Exit status: 0 when every check passes, 1 otherwise.
set -euo pipefail

origin="${1:-https://search.nourengine.workers.dev}"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT
failed=0

# check <name> <url> <content type> [python test on the body]
check() {
  local name="$1" url="$2" want="$3" test="${4:-}"
  local out code type
  # shellcheck disable=SC2086
  out="$(curl -sS --max-time 15 ${CURL_OPTS:-} -o "$body" -w '%{http_code} %{content_type} %{time_total}' "$url" 2>/dev/null)" || true
  code="${out%% *}"
  type="$(echo "$out" | cut -d' ' -f2)"
  if [ "$code" != 200 ] || [[ "$type" != *"$want"* ]]; then
    [ "$code" = 000 ] && out="no answer"
    echo "fail  $name: $url: ${out:-no answer}"
    failed=1
    return
  fi
  if [ -n "$test" ] && ! python3 -c "$test" "$body"; then
    echo "fail  $name: $url: unexpected body"
    failed=1
    return
  fi
  echo "ok    $name ($code, $type, ${out##* } s)"
}

# Suggestions: OpenSearch's ["query", ["suggestion", ...]], with at least one.
suggestions='import json, sys
q, s = json.load(open(sys.argv[1]))[:2]
sys.exit(0 if isinstance(q, str) and isinstance(s, list) and s else 1)'
check "suggest en" "$origin/api/v1/suggest?q=sad" json "$suggestions"
check "suggest ar" "$origin/api/v1/suggest?q=%D8%B3%D8%AF%D9%8A" json "$suggestions"
# The results page, as Sadim asks for it in each language.
check "search en" "$origin/search?q=sadim&hl=en" html
check "search ar" "$origin/search?q=%D8%B3%D8%AF%D9%8A%D9%85&hl=ar" html
exit "$failed"
