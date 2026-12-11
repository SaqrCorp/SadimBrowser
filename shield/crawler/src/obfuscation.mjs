/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Features of script text that mark it as hidden on purpose (docs/SHIELD-DETECTION.md
// section 5.5). A minified script is short and dense but still plain code; the
// features here are the ones a minifier does not produce: generated
// identifiers, packed bodies, encoded blobs and code that decodes then runs.

import { OBFUSCATION } from "./config.mjs";

/** Shannon entropy of a string in bits per character. */
export function shannon(text) {
  if (!text.length) {
    return 0;
  }
  const counts = new Map();
  for (const ch of text) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let h = 0;
  for (const n of counts.values()) {
    const p = n / text.length;
    h -= p * Math.log2(p);
  }
  return h;
}

/**
 * @param {string} text Script source.
 * @returns {{score: number, features: string[]}} Each feature is a sentence of evidence.
 */
export function analyzeScript(text) {
  const features = [];
  let score = 0;
  const add = (points, sentence) => {
    score += points;
    features.push(sentence);
  };

  const hex = (text.match(/\b_0x[0-9a-f]{3,6}\b/g) ?? []).length;
  if (hex >= OBFUSCATION.hexIdentifiers) {
    add(15, `${hex} generated identifiers of the form _0x1a2b`);
  }
  if (/\[\s*['"]push['"]\s*\]\s*\(\s*\w+\s*\[\s*['"]shift['"]\s*\]\s*\(\s*\)\s*\)/.test(text)) {
    add(10, "a string array rotated with push and shift");
  }
  if (OBFUSCATION.packerSignature.test(text)) {
    add(15, "a packed body: eval(function(p,a,c,k,e,d)");
  }
  if (/\b(?:eval|Function)\s*\(\s*(?:atob|unescape|decodeURIComponent|String\.fromCharCode)\s*\(/.test(text) || /new\s+Function\s*\(\s*atob\s*\(/.test(text)) {
    add(25, "code decoded and run in one step (eval or Function over atob, unescape or fromCharCode)");
  }
  const charCodes = (text.match(/String\.fromCharCode/g) ?? []).length;
  if (charCodes >= 8) {
    add(8, `${charCodes} calls to String.fromCharCode`);
  }
  const escapes = (text.match(/\\x[0-9a-f]{2}|\\u[0-9a-f]{4}/gi) ?? []).length;
  if (escapes >= 150 && escapes * 20 > text.length) {
    add(8, `${escapes} hex or unicode escapes in the source`);
  }
  let blobs = 0;
  for (const m of text.matchAll(/["'`]([A-Za-z0-9+/=_-]{800,})["'`]/g)) {
    if (++blobs > 6) {
      break;
    }
    const h = shannon(m[1].slice(0, 4000));
    if (m[1].length >= OBFUSCATION.blobMinChars && h >= OBFUSCATION.blobEntropy) {
      add(15, `an encoded blob of ${m[1].length} characters at ${h.toFixed(1)} bits per character`);
      break;
    }
  }
  return { score, features };
}
