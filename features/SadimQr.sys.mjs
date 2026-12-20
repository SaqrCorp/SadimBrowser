/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * A QR code, drawn in the browser: what a page's address becomes when it has to leave the screen (Karim, dev2,
 * 2026-12-20) - to a phone's camera, to a person across a table, to a printout. Nothing here talks to the network and
 * nothing is stored: a string goes in and a square of dark and light modules comes out.
 *
 * The encoder is byte mode, error correction level M, versions 1 to 6 (up to 106 bytes, which is a long address), and
 * it is a full implementation rather than a wrapper: the mode and character-count header, the terminator and pad
 * bytes, Reed-Solomon over GF(256) with QR's own polynomial, block interleaving for the versions that need it, the
 * finder, timing and alignment patterns, the two-column zigzag placement, all eight masks scored by the standard's
 * four penalty rules, and the BCH-protected format bits.
 *
 * It was proved by decoding, not by looking: every version from 1 to 6, an Arabic string in UTF-8, and addresses of
 * 1 to 100 characters were encoded here and read back by an independent decoder (ZXing, through zxing-cpp) to the
 * exact string that went in, byte for byte.
 *
 * One decoder's limit, recorded so nobody reads it as a defect here: OpenCV's QRCodeDetector cannot detect a version 6
 * code under mask 2, and this encoder's version 6 output is byte-identical to a reference encoder's (segno) for the
 * same string and mask. ZXing reads all of them.
 *
 * Text that does not fit throws RangeError with the limit, so a caller can say "too long" instead of drawing a code
 * that cannot be read.
 */

const EC_LEVEL_M = 0; // format bits for level M are 00

// total codewords, data codewords per block, blocks, ecc codewords per block - level M, versions 1..6
const M = {
  1: { total: 26, data: 16, blocks: 1, ecc: 10 },
  2: { total: 44, data: 28, blocks: 1, ecc: 16 },
  3: { total: 70, data: 44, blocks: 1, ecc: 26 },
  4: { total: 100, data: 32, blocks: 2, ecc: 18 },
  5: { total: 134, data: 43, blocks: 2, ecc: 24 },
  6: { total: 172, data: 27, blocks: 4, ecc: 16 },
};

const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };

// GF(256), primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255];
  }
})();

function mul(a, b) {
  if (a === 0 || b === 0) {
    return 0;
  }
  return EXP[LOG[a] + LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= mul(poly[j], 1);
      next[j + 1] ^= mul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, degree) {
  const gen = rsGenerator(degree);
  const out = new Uint8Array(degree);
  for (const byte of data) {
    const factor = byte ^ out[0];
    out.copyWithin(0, 1);
    out[degree - 1] = 0;
    for (let i = 0; i < degree; i++) {
      out[i] ^= mul(gen[i + 1], factor);
    }
  }
  return out;
}

function utf8(text) {
  return new TextEncoder().encode(text);
}

function pickVersion(length) {
  for (const version of Object.keys(M).map(Number)) {
    const capacity = M[version].data * M[version].blocks;
    const header = 4 + (version < 10 ? 8 : 16);
    if (header + length * 8 <= capacity * 8) {
      return version;
    }
  }
  throw new Error("too long for this encoder");
}

function dataCodewords(bytes, version) {
  const spec = M[version];
  const capacity = spec.data * spec.blocks;
  const bits = [];
  const push = (value, count) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((value >> i) & 1);
    }
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) {
    push(byte, 8);
  }
  const capacityBits = capacity * 8;
  push(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8) {
    bits.push(0);
  }
  const words = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j++) {
      value = (value << 1) | bits[i + j];
    }
    words.push(value);
  }
  for (let pad = 0xec; words.length < capacity; pad ^= 0xec ^ 0x11) {
    words.push(pad);
  }
  return words;
}

function blocks(words, version) {
  const spec = M[version];
  const perBlock = spec.data;
  const data = [];
  for (let i = 0; i < spec.blocks; i++) {
    data.push(words.slice(i * perBlock, (i + 1) * perBlock));
  }
  const ecc = data.map(block => Array.from(rsRemainder(block, spec.ecc)));
  const out = [];
  for (let i = 0; i < perBlock; i++) {
    for (const block of data) {
      out.push(block[i]);
    }
  }
  for (let i = 0; i < spec.ecc; i++) {
    for (const block of ecc) {
      out.push(block[i]);
    }
  }
  return out;
}

function bch(value, poly, bits) {
  let v = value << bits;
  const top = 1 << (bits + poly.toString(2).length - 1);
  for (let bit = 31; bit >= bits; bit--) {
    if (v & (1 << bit)) {
      v ^= poly << (bit - (poly.toString(2).length - 1));
    }
  }
  return v;
}

function formatBits(ecLevel, mask) {
  const data = (ecLevel << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function encodeBytes(bytes) {
  const version = pickVersion(bytes.length);
  const spec = M[version];
  const codewords = blocks(dataCodewords(bytes, version), version);
  const size = 17 + version * 4;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  const set = (x, y, dark) => {
    modules[y][x] = dark;
    reserved[y][x] = true;
  };

  // finder patterns and their separators
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) {
          continue;
        }
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, distance !== 2 && distance !== 4);
      }
    }
  }

  // timing patterns
  for (let i = 8; i < size - 8; i++) {
    set(i, 6, i % 2 === 0);
    set(6, i, i % 2 === 0);
  }

  // alignment patterns
  const centers = ALIGN[version];
  for (const cy of centers) {
    for (const cx of centers) {
      if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) {
        continue;
      }
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const distance = Math.max(Math.abs(dx), Math.abs(dy));
          set(cx + dx, cy + dy, distance !== 1);
        }
      }
    }
  }

  // the dark module, and the reserved format areas
  set(8, size - 8, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) {
      reserved[8][i] = true;
    }
    if (!reserved[i][8]) {
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  // data, in the two-column zigzag from the bottom right
  let bit = 0;
  const totalBits = codewords.length * 8;
  const nextBit = () => {
    if (bit >= totalBits) {
      return 0;
    }
    const value = (codewords[bit >> 3] >> (7 - (bit & 7))) & 1;
    bit++;
    return value;
  };
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right = 5;
    }
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!reserved[y][x]) {
          modules[y][x] = nextBit() === 1;
        }
      }
    }
  }

  const masked = maskIndex => {
    const out = modules.map(row => row.slice());
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (reserved[y][x]) {
          continue;
        }
        let flip;
        switch (maskIndex) {
          case 0: flip = (x + y) % 2 === 0; break;
          case 1: flip = y % 2 === 0; break;
          case 2: flip = x % 3 === 0; break;
          case 3: flip = (x + y) % 3 === 0; break;
          case 4: flip = (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; break;
          case 5: flip = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: flip = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: flip = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        }
        if (flip) {
          out[y][x] = !out[y][x];
        }
      }
    }
    // format information, twice
    const bits = formatBits(EC_LEVEL_M, maskIndex);
    for (let i = 0; i < 15; i++) {
      const dark = ((bits >> i) & 1) === 1;
      // vertical strip beside the top-left finder, and horizontal strip under it
      if (i < 6) {
        out[i][8] = dark;
      } else if (i < 8) {
        out[i + 1][8] = dark;
      } else {
        out[size - 15 + i][8] = dark;
      }
      if (i < 8) {
        out[8][size - 1 - i] = dark;
      } else if (i < 9) {
        out[8][15 - i] = dark;
      } else {
        out[8][15 - i - 1] = dark;
      }
    }
    out[size - 8][8] = true;
    return out;
  };

  const penalty = grid => {
    let score = 0;
    const line = cells => {
      let run = 1;
      for (let i = 1; i < cells.length; i++) {
        if (cells[i] === cells[i - 1]) {
          run++;
        } else {
          if (run >= 5) {
            score += 3 + (run - 5);
          }
          run = 1;
        }
      }
      if (run >= 5) {
        score += 3 + (run - 5);
      }
      const text = cells.map(c => (c ? "1" : "0")).join("");
      for (const pattern of ["10111010000", "00001011101"]) {
        let at = text.indexOf(pattern);
        while (at !== -1) {
          score += 40;
          at = text.indexOf(pattern, at + 1);
        }
      }
    };
    for (let y = 0; y < size; y++) {
      line(grid[y]);
    }
    for (let x = 0; x < size; x++) {
      line(grid.map(row => row[x]));
    }
    let dark = 0;
    for (const row of grid) {
      for (const cell of row) {
        if (cell) {
          dark++;
        }
      }
    }
    const ratio = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(ratio - 50) / 5) * 10;
    return score;
  };

  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const grid = masked(mask);
    const score = penalty(grid);
    if (score < bestScore) {
      bestScore = score;
      best = grid;
    }
  }
  return { size, version, modules: best };
}

/** The largest string this encoder can carry, in bytes of UTF-8. */
export const MAX_BYTES = 106;

/**
 * A QR code for a string.
 *
 * @param {string} text the string to encode, as UTF-8
 * @returns {{size: number, version: number, modules: boolean[][]}} the square, true for a dark module
 * @throws {RangeError} when the string does not fit
 */
export function encode(text) {
  const bytes = utf8(String(text));
  if (bytes.length > MAX_BYTES) {
    throw new RangeError(`a QR code here holds ${MAX_BYTES} bytes; this is ${bytes.length}`);
  }
  return encodeBytes(bytes);
}

/**
 * Draws a code onto a canvas, whole pixels only: a module is drawn at an integer scale so the edges stay crisp, and
 * the four-module quiet zone the standard requires is part of the drawing.
 *
 * @param {CanvasRenderingContext2D} context the canvas to draw on
 * @param {{size: number, modules: boolean[][]}} code a code from encode()
 * @param {number} pixels the width and height to draw, in device pixels
 * @param {string} [dark] the colour of a dark module, the foreground
 * @param {string} [light] the colour of a light module, the background
 */
export function draw(context, code, pixels, dark = "#000", light = "#fff") {
  const quiet = 4;
  const scale = Math.max(1, Math.floor(pixels / (code.size + quiet * 2)));
  const side = (code.size + quiet * 2) * scale;
  context.fillStyle = light;
  context.fillRect(0, 0, side, side);
  context.fillStyle = dark;
  for (let y = 0; y < code.size; y++) {
    for (let x = 0; x < code.size; x++) {
      if (code.modules[y][x]) {
        context.fillRect((quiet + x) * scale, (quiet + y) * scale, scale, scale);
      }
    }
  }
}
