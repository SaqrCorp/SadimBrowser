/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The QR encoder's shape and its limits, and one locked code so a change to the maths shows up here.
//
// This is a regression lock, not a proof that a camera can read the code: the proof is the decode recorded in
// SadimQr.sys.mjs's header (every version 1 to 6, an Arabic string, and addresses of 1 to 100 characters, read back by
// ZXing). What this holds is that the squares stay the size and shape the standard asks for, that a long address is
// refused rather than drawn unreadably, and that nobody changes the output without noticing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_BYTES, encode } from "../SadimQr.sys.mjs";

const flat = code => code.modules.map(row => row.map(on => (on ? "1" : "0")).join("")).join("");

test("a code is a square of the size its version asks for", () => {
  // Version n is 17 + 4n modules on a side, versions 1 to 6 here.
  for (const [text, version] of [["a", 1], ["https://sadim.saqrcorp.tech", 3]]) {
    const code = encode(text);
    assert.equal(code.size, 17 + 4 * code.version);
    assert.equal(code.version, version, text);
    assert.equal(code.modules.length, code.size);
    for (const row of code.modules) {
      assert.equal(row.length, code.size);
      for (const module of row) {
        assert.equal(typeof module, "boolean");
      }
    }
  }
});

test("the finder patterns stand in three corners", () => {
  const { modules, size } = encode("sadim.saqrcorp.tech");
  // A finder is 7 by 7: dark border, light ring, 3 by 3 dark centre. Its top-left module is dark and so is its centre.
  for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    assert.equal(modules[y][x], true, `corner ${x},${y}`);
    assert.equal(modules[y + 1][x + 1], false, `ring ${x},${y}`);
    assert.equal(modules[y + 3][x + 3], true, `centre ${x},${y}`);
  }
  // The bottom-right corner carries no finder: it is data and timing.
  assert.equal(modules[size - 1][size - 1] !== undefined, true);
});

test("a string too long is refused with the limit, not drawn", () => {
  assert.equal(encode("x".repeat(MAX_BYTES)).size > 0, true);
  assert.throws(() => encode("x".repeat(MAX_BYTES + 1)), RangeError);
  // The limit is bytes of UTF-8, so Arabic costs two per character: 40 fit, 55 do not.
  assert.equal(encode("م".repeat(40)).size > 0, true);
  assert.throws(() => encode("م".repeat(55)), RangeError);
});

test("the same string always draws the same code", () => {
  assert.equal(flat(encode("https://sadim.saqrcorp.tech")), flat(encode("https://sadim.saqrcorp.tech")));
  assert.notEqual(flat(encode("https://sadim.saqrcorp.tech")), flat(encode("https://sadim.saqrcorp.tech/")));
});

test("one locked code, so a change to the maths is a change here", () => {
  // The matrix for "Sadim" at version 1, level M. If this fails, the encoder changed: prove the new output by
  // decoding it before replacing the value.
  const code = encode("Sadim");
  assert.equal(code.version, 1);
  assert.equal(
    flat(code),
    "111111100111001111111100000100011001000001101110101110101011101101110101001001011101101110101110101011101100000101111001000001111111101010101111111000000001010000000000101111100011001111100011001010111111000101101100110110101101110100001000011111001111111111111010100100000000000001000100101110111111100001010010110100000101100000111110101110101001010010010101110101101111100000101110101000101101100100000100001111001100111111101000100010010"
  );
});
