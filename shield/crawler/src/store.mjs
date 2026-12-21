/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The crawler's state file (SaqrCorp/SShield-Extended's docs/DETECTION.md section 8.2): reading and
// writing state.json. The rules of the list's life are in lifecycle.mjs, which
// is re-exported here so the command line and the tests keep one import.

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { emptyState } from "./lifecycle.mjs";

export * from "./lifecycle.mjs";

export function loadState(path) {
  if (!existsSync(path)) {
    return emptyState();
  }
  const state = JSON.parse(readFileSync(path, "utf8"));
  if (state.v !== 1) {
    throw new Error(`${path}: state format ${state.v} is not 1`);
  }
  return { ...emptyState(), ...state };
}

export function saveState(path, state, now = Date.now()) {
  state.updated = new Date(now).toISOString();
  writeFileSync(`${path}.tmp`, `${JSON.stringify(state, null, 1)}\n`);
  renameSync(`${path}.tmp`, path);
}
