/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Shared ownership of default-branch preferences. The data saver and the VPN
 * both turn speculative connections off; each holds the preferences it needs
 * here instead of keeping its own copy of the defaults, so one letting go
 * cannot undo the other. A preference keeps the value of its latest holder
 * while anyone holds it, and gets its original default back after the last
 * one lets go. The branch is passed in, so this runs without a browser
 * (tests/performance/defaults.test.mjs).
 */

import { prefKind } from "./SadimPerformanceRules.sys.mjs";

/** pref -> { original, owners: Map(owner -> value), newest last } */
const held = new Map();

function set(branch, pref, value) {
  branch[`set${prefKind(value)}Pref`](pref, value);
}

/**
 * Sets each of `prefs` on `branch` for `owner`. A preference with no default
 * takes its original from `fallbacks`, or is left alone without one.
 */
export function holdDefaults(owner, prefs, branch, fallbacks = {}) {
  for (const [pref, value] of Object.entries(prefs)) {
    let entry = held.get(pref);
    if (!entry) {
      let original;
      try {
        original = branch[`get${prefKind(value)}Pref`](pref);
      } catch {
        if (!(pref in fallbacks)) {
          continue;
        }
        original = fallbacks[pref];
      }
      entry = { original, owners: new Map() };
      held.set(pref, entry);
    }
    entry.owners.delete(owner);
    entry.owners.set(owner, value);
    set(branch, pref, value);
  }
}

/** Lets go of everything `owner` holds on `branch`. */
export function releaseDefaults(owner, branch) {
  for (const [pref, entry] of held) {
    if (!entry.owners.delete(owner)) {
      continue;
    }
    if (entry.owners.size) {
      set(branch, pref, [...entry.owners.values()].at(-1));
    } else {
      set(branch, pref, entry.original);
      held.delete(pref);
    }
  }
}
