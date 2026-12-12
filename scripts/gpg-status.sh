#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# signed_by <gpg --status-fd output> <primary key fingerprint>
#
# Sourced by fetch-source.sh, fetch-tor.sh and check-tor.sh. Succeeds only
# when gpg reports a good signature (GOODSIG) made by the given primary key or
# one of its subkeys (VALIDSIG ... <primary>), and no signature in the file is
# bad, expired, or made by an expired or revoked key. VALIDSIG alone is not
# enough: gpg prints it for a signature by a revoked or expired subkey too,
# with REVKEYSIG or EXPKEYSIG in place of GOODSIG (docs/AUDIT-2026-12.md S6).
# KEYEXPIRED is not checked: gpg prints it for every expired subkey on the key,
# used or not, and Mozilla's key has several.
set -euo pipefail

signed_by() {
  local status="$1" fpr="$2"
  grep -Eq '^\[GNUPG:\] GOODSIG ' <<<"$status" || return 1
  grep -Eq "^\[GNUPG:\] VALIDSIG [0-9A-F]{40} .* ${fpr}\$" <<<"$status" || return 1
  ! grep -Eq '^\[GNUPG:\] (BADSIG|ERRSIG|EXPSIG|EXPKEYSIG|REVKEYSIG) ' <<<"$status"
}
