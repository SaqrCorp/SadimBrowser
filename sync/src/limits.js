/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The limits the client reads from /info/configuration and the ones this
// server enforces. The defaults are Mozilla's (syncstorage-rs config.html),
// so a client that was tested against Mozilla's server meets the same numbers
// here; Sadim's own limits are the two at the bottom, which Mozilla has no
// equivalent of.

export const LIMITS = {
  max_post_bytes: 2_621_440,
  max_post_records: 100,
  max_record_payload_bytes: 2_621_440,
  max_request_bytes: 2_625_536,
  max_total_bytes: 262_144_000,
  max_total_records: 10_000,
};

/** Per-user limits, enforced here and not advertised to the client. */
export const USER_LIMITS = {
  /** Every record a user may hold, across collections. */
  maxRecords: 10_000,
  /** Every byte of payload a user may hold. */
  maxBytes: 100 * 1024 * 1024,
  /** Devices in a sync chain. Brave's number, and enough for anyone. */
  maxDevices: 50,
};

/**
 * What one account may hold: the free floor, raised by what its Saqr ID
 * assertion grants. The grant is the assertion's `ent` claim, an object of the
 * same three numbers (docs/SYNC-TOKEN.md §1). An assertion that carries no
 * grant, or a grant this file cannot read, gets the floor: absent is never
 * entitled, and a grant can only raise a number, never lower it and never
 * invent one. There is no tier table here and no price, so the numbers stay
 * Saqr ID's to set.
 */
export function limitsFor(claims, floor = USER_LIMITS) {
  const granted = claims?.ent;
  if (!granted || typeof granted !== "object") return floor;
  const limits = { ...floor };
  for (const name of Object.keys(floor)) {
    const value = granted[name];
    if (Number.isSafeInteger(value) && value > floor[name]) limits[name] = value;
  }
  return limits;
}

/** How many ids a listing returns when the client does not say. */
export const DEFAULT_LIST_LIMIT = 100;
export const MAX_LIST_LIMIT = 2_500;

/** The body of GET /info/configuration. */
export function configuration() {
  return { ...LIMITS };
}
