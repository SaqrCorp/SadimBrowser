#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Sign a MAR, a complete or a partial update, with Sadim's key, and verify MAR
# signatures against the certificates the updater is built with
# (docs/RELEASING-UPDATES.md; internal firefox-engineering notes sections 3.2
# and 7.2).
#
# Usage:
#   scripts/sign-mar.sh sign <unsigned.mar> <signed.mar>
#       Needs SADIM_MAR_KEY_FILE: a file holding the PEM private key. Fails
#       unless the key is 4096-bit RSA and matches updates/certs/release_primary.der
#       or release_secondary.der, then verifies the result.
#   scripts/sign-mar.sh verify <signed.mar> [certificate.der ...]
#       Passes if one certificate verifies the signature (the updater tries
#       the primary, then the secondary). Default: both in updates/certs/.
#
# Needs openssl and the Python `mar` tool (scripts/requirements-updates.txt);
# PYTHON names the interpreter that has it (default python3).
#
# Signing is the hash-only flow Mozilla uses (`mar --hash`, sign the SHA-384
# with RSA PKCS#1 v1.5, `mar --add-signature`), so the private key is only
# ever read by openssl. There is no fallback key: without SADIM_MAR_KEY_FILE
# this script fails and nothing is signed.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
python="${PYTHON:-python3}"
certs_dir="$repo/updates/certs"

mardor() {
  "$python" -c 'import sys; from mardor.cli import main; sys.exit(main(sys.argv[1:]))' "$@"
}

die() {
  echo "error: $*" >&2
  exit 1
}

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# A certificate's public key as PEM, the form the Python mar tool verifies with.
cert_pubkey() {
  openssl x509 -inform DER -in "$1" -noout -pubkey
}

verify() {
  local mar="$1"
  shift
  local certs=("$@")
  [ "${#certs[@]}" -gt 0 ] || certs=("$certs_dir/release_primary.der" "$certs_dir/release_secondary.der")
  [ -f "$mar" ] || die "no such MAR: $mar"
  local listing
  listing="$(mardor -T "$mar")"
  grep -qx "Signature block found with 1 signature" <<<"$listing" \
    || die "$mar does not carry exactly one signature"
  grep -qx -- "- Signature 2 size 512" <<<"$listing" \
    || die "$mar is not signed with algorithm 2 (RSA PKCS#1 SHA-384, 4096-bit), the only one the updater accepts"
  local cert
  for cert in "${certs[@]}"; do
    [ -f "$cert" ] || die "no such certificate: $cert"
    cert_pubkey "$cert" > "$work/pub.pem"
    if mardor -v "$mar" -k "$work/pub.pem" >/dev/null 2>&1; then
      echo "Verified: $(basename "$mar") against $(basename "$cert")"
      return 0
    fi
  done
  die "$mar does not verify against ${certs[*]}"
}

sign() {
  local in="$1" out="$2"
  local key="${SADIM_MAR_KEY_FILE:-}"
  [ -n "$key" ] || die "SADIM_MAR_KEY_FILE is not set: no signing key, nothing signed"
  [ -s "$key" ] || die "SADIM_MAR_KEY_FILE names an empty or missing file"
  [ -f "$in" ] || die "no such MAR: $in"

  local bits
  bits="$(openssl pkey -in "$key" -noout -text 2>/dev/null | sed -n 's/^Private-Key: (\([0-9]*\) bit.*/\1/p')"
  [ "$bits" = 4096 ] || die "the signing key must be 4096-bit RSA (got: ${bits:-not an RSA private key})"

  # The key must belong to a certificate the updater is built with, or every
  # client would refuse the MAR.
  openssl pkey -in "$key" -pubout > "$work/key-pub.pem"
  local cert match=""
  for cert in "$certs_dir/release_primary.der" "$certs_dir/release_secondary.der"; do
    cert_pubkey "$cert" > "$work/cert-pub.pem"
    if cmp -s "$work/key-pub.pem" "$work/cert-pub.pem"; then
      match="$cert"
      break
    fi
  done
  [ -n "$match" ] || die "the signing key matches neither updates/certs/release_primary.der nor release_secondary.der"

  local listing
  listing="$(mardor -T "$in")"
  if grep -q "^Signature block found with [1-9]" <<<"$listing"; then
    die "$in is already signed"
  fi
  mardor --hash sha384 "$in" | base64 -d > "$work/hash.bin"
  [ "$(wc -c < "$work/hash.bin")" -eq 48 ] || die "unexpected hash length from mar --hash"
  openssl pkeyutl -sign -inkey "$key" -pkeyopt digest:sha384 -in "$work/hash.bin" -out "$work/sig.bin"
  mardor --add-signature "$in" "$out" "$work/sig.bin"
  echo "Signed: $(basename "$out") with the key for $(basename "$match")"
  verify "$out" "$match"
}

case "${1:-}" in
  sign)
    [ $# -eq 3 ] || die "usage: scripts/sign-mar.sh sign <unsigned.mar> <signed.mar>"
    sign "$2" "$3"
    ;;
  verify)
    [ $# -ge 2 ] || die "usage: scripts/sign-mar.sh verify <signed.mar> [certificate.der ...]"
    mar="$2"
    shift 2
    verify "$mar" "$@"
    ;;
  *)
    die "usage: scripts/sign-mar.sh sign <unsigned.mar> <signed.mar> | verify <signed.mar> [certificate.der ...]"
    ;;
esac
