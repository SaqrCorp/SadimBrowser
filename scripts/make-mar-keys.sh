#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Make Sadim's two update (MAR) signing keys and their public certificates.
# Run it on an offline machine (docs/RELEASING-UPDATES.md, "Make the keys").
#
# Usage: scripts/make-mar-keys.sh <empty-directory>
#
# Writes, for slot in primary and secondary:
#   release_<slot>.key.pem  the private key: never commit it, never upload it
#                           except the primary as the SADIM_MAR_KEY_PRIMARY secret
#   release_<slot>.der      the public certificate: commit it to updates/certs/
#
# The updater accepts only RSA PKCS#1 signatures over SHA-384 (signature
# algorithm 2, modules/libmar/verify/mar_verify.c), so the keys are 4096-bit
# RSA. The certificate is only a container for the public key: the updater
# ignores its dates (SadimBrowser-internal/docs/research/firefox-engineering.md section 3.2). The
# serial number, validity and subject length are fixed so that every
# certificate this script makes has the same size, which lets
# replace_certs in tests/update/updatetools.py swap a test certificate into a built updater.
set -euo pipefail

out="${1:?usage: scripts/make-mar-keys.sh <empty-directory>}"
label="${SADIM_MAR_KEY_LABEL:-Sadim}"
mkdir -p "$out"
if [ -n "$(ls -A "$out")" ]; then
  echo "error: $out is not empty; refusing to overwrite keys" >&2
  exit 1
fi

umask 077
for slot in primary secondary; do
  # 40 characters, padded, so every subject has the same length.
  cn="$(printf '%-40.40s' "$label MAR $slot")"
  openssl genpkey -quiet -algorithm RSA -pkeyopt rsa_keygen_bits:4096 \
    -out "$out/release_$slot.key.pem"
  openssl req -new -x509 -key "$out/release_$slot.key.pem" -sha384 \
    -subj "/CN=$cn" -set_serial 1 -days 3650 \
    -outform DER -out "$out/release_$slot.der"
  chmod 644 "$out/release_$slot.der"
  echo "$slot: $out/release_$slot.der"
  openssl x509 -inform DER -in "$out/release_$slot.der" -noout -subject -fingerprint -sha256
done

cat <<EOF

Next (docs/RELEASING-UPDATES.md):
  1. Copy release_primary.der and release_secondary.der to updates/certs/ and
     open a pull request.
  2. Put release_primary.key.pem in the SADIM_MAR_KEY_PRIMARY secret of the
     release environment.
  3. Keep release_secondary.key.pem offline only. Keep two offline copies of
     both private keys, then delete them from this machine.
EOF
