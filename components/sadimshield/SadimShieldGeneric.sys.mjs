/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * What a frame may hand the parent for the generic hiding lookup
 * (SadimShieldParent's "Generic"): at most `maxNames` class names, ids or
 * exceptions, each at most `maxChars` long. The page chooses its own class
 * names and ids, so without the length bound one page could hand the parent
 * process hundreds of megabytes to hash for each of its frames. No filter
 * list hides a class or an id anywhere near this long.
 *
 * Sadim's own module: SadimShieldRules.sys.mjs is a copy of SShield-Extended
 * (scripts/sync-sshield.mjs) and only changes there.
 */
export const GENERIC_NAMES = Object.freeze({ maxNames: 1000, maxChars: 256 });

export function clipNames(list, maxChars = GENERIC_NAMES.maxChars) {
  if (!Array.isArray(list)) {
    return [];
  }
  const out = [];
  for (const s of list) {
    if (out.length >= GENERIC_NAMES.maxNames) {
      break;
    }
    if (typeof s == "string" && s.length > 0 && s.length <= maxChars) {
      out.push(s);
    }
  }
  return out;
}
