/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Features of script text that mark it as hidden on purpose (SaqrCorp/SShield-Extended's docs/DETECTION.md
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

// What a string that holds only a debugger statement becomes in blankLiterals.
const DEBUGGER_STRING = '"\u0000"';

/**
 * Script text with every comment removed and every string literal emptied to
 * "", except one holding only a debugger statement, which becomes
 * DEBUGGER_STRING. One pass, so a long script with stray quotes stays linear.
 */
export function blankLiterals(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "/" && text[i + 1] === "/") {
      const end = text.indexOf("\n", i);
      i = end < 0 ? text.length : end;
    } else if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 2;
      out += " ";
    } else if (ch === '"' || ch === "'" || ch === "`") {
      const begin = ++i;
      while (i < text.length && text[i] !== ch) {
        i += text[i] === "\\" ? 2 : 1;
      }
      const body = text.slice(begin, Math.min(i, begin + 40));
      out += i - begin < 40 && /^\s*(?:debugger|\\x64ebugger)\s*;?\s*$/.test(body) ? DEBUGGER_STRING : '""';
      i++;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

/**
 * Whether a setInterval or setTimeout callback holds a debugger statement, or
 * the timer is handed the statement as a string to run: setInterval("debugger",
 * 50). Strings and comments are blanked before the timer calls are found, so a
 * message that says "debugger" or quotes a timer call does not count, and the
 * search runs from the callback's opening brace to its first closing one. An
 * arrow without braces holds no statement, so the code after its timer call is
 * not read.
 */
export function timerDebugger(text) {
  if (!text.includes("ebugger")) {
    return false;
  }
  const code = blankLiterals(text);
  let calls = 0;
  for (const m of code.matchAll(/\bset(?:Interval|Timeout)\s*\(/g)) {
    if (++calls > 50) {
      break;
    }
    const start = m.index + m[0].length;
    const head = code.slice(start, start + 300);
    if (head.trimStart().startsWith(DEBUGGER_STRING)) {
      return true;
    }
    if (/^\s*(?:(?:async\s+)?function\b[^{]{0,80}\{|(?:\([^)]{0,80}\)|[\w$]+)\s*=>\s*\{)[^}]{0,200}?\bdebugger\b/.test(head)) {
      return true;
    }
  }
  return false;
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
  // The anti-analysis habits of the 2025 adversary-in-the-middle kits (Tycoon
  // 2FA: Barracuda, 2025-01-22 and 2025-03-19; ANY.RUN, 2025-05-13; Juniper,
  // via BleepingComputer, 2025-02-19): code written in invisible Hangul filler
  // characters, a debugger statement that traps open developer tools, and the
  // keys that open them blocked. The last is also done by sites that only want
  // to stop copying, so it weighs least.
  const fillers = (text.match(/[\u3164\uFFA0]/g) ?? []).length;
  if (fillers >= 20) {
    add(15, `${fillers} invisible Hangul filler characters, a way to write code that cannot be read`);
  }
  if (/(?:constructor|Function)\s*\(\s*["'`](?:debugger|\\x64ebugger)["'`]/.test(text) || timerDebugger(text)) {
    add(10, "a debugger trap, which stops the page when developer tools are open");
  }
  if (/keyCode\s*={2,3}\s*123\b|key\s*={2,3}\s*["']F12["']/.test(text) && /(?:ctrlKey|metaKey)[^;]{0,120}(?:keyCode\s*={2,3}\s*(?:73|74|67|85)\b|key\s*={2,3}\s*["'][IJCUijcu]["'])/.test(text)) {
    add(5, "the keys that open developer tools or the page's source (F12, Ctrl+Shift+I, Ctrl+U) are blocked");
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
