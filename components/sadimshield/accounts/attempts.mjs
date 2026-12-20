/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Failed-attempt limits for sign-in and anything that guesses at an account
// (a reset code, the password asked again before a change). ASVS 5.0 6.3.1
// (documented controls against credential stuffing and brute force) and
// NIST SP 800-63B-4 section 3.2.2 (at most 100 consecutive failures per
// account).
//
// Two kinds of limit, both counted before the guess is judged:
//
//   - per address: fixed windows per address, per IPv6 /48 and per account
//     and address (ATTEMPT_LIMITS). One address cannot spray many accounts,
//     and a stranger elsewhere cannot slow the owner from their address.
//   - per account, from anywhere (ACCOUNT_BACKOFF): FREE attempts, then a
//     wait that doubles from BASE_MS to MAX_MS between attempts. After
//     UNLOCK_AFTER consecutive failures, password sign-in on that counter
//     needs an emailed unlock (a link or a code, the product's choice) instead
//     of a timed lock, so a stranger who knows the email cannot shut the owner
//     out. A success or a proven unlock clears it.
//
// Known devices count apart (Microsoft's smart lockout keeps familiar and
// unfamiliar locations on separate counters): a device that signed in to the
// account before, named by a random id the product keeps in a cookie, gets
// its own counter (`accountCounterKey`). Failures from elsewhere never slow or
// stop it, and an unknown device never sees its count.
//
// Storage is the product's: `chargeCounters` takes any store with
// `hit(key, windowMs, now)` that counts atomically (an SQL upsert, a Durable
// Object, `memoryStore()` for one process and tests). The account backoff
// needs one conditional write; `accountGate` is the rule it must follow,
// and `chargeAccount` runs it on a store with get and put.

const MINUTE_MS = 60 * 1000;
export const DAY_MS = 24 * 60 * MINUTE_MS;

export const ATTEMPT_LIMITS = Object.freeze({
  /** Per account and address: a stranger elsewhere cannot lock the owner out. */
  accountAddress: Object.freeze({ max: 10, windowMs: 15 * MINUTE_MS }),
  /** Per address across accounts: one address trying a password list against many accounts. */
  address: Object.freeze({ max: 50, windowMs: 15 * MINUTE_MS }),
  /** Per IPv6 /48 across its /64s: one site or provider allocation rotating /64s. */
  network48: Object.freeze({ max: 200, windowMs: 15 * MINUTE_MS }),
});

export const ACCOUNT_BACKOFF = Object.freeze({
  /** Attempts before any wait: twice the per-address allowance, so the owner on one address never meets it. */
  free: 20,
  baseMs: 30 * 1000,
  maxMs: 15 * MINUTE_MS,
  /** NIST SP 800-63B-4: no more than 100 consecutive failed attempts; then an emailed unlock. */
  unlockAfter: 100,
  /** Below `unlockAfter`, a day with no attempt starts the count again. */
  resetMs: DAY_MS,
  /** Once at `unlockAfter`, the counter waits for an unlock or a success; 90 days with no attempt end it too. */
  holdMs: 90 * DAY_MS,
});

/** The wait after the latest attempt once `attempts` were made since the last success (0 below `free`). */
export function backoffMs(attempts, policy = ACCOUNT_BACKOFF) {
  if (attempts < policy.free) return 0;
  return Math.min(policy.baseMs * 2 ** Math.min(attempts - policy.free, 10), policy.maxMs);
}

/** True when the counter starts again at this attempt: none yet, or quiet for `resetMs` (or `holdMs` once at unlock). */
function lapsed(row, now, policy) {
  if (!row) return true;
  return now - row.lastAt >= (row.count >= policy.unlockAfter ? policy.holdMs : policy.resetMs);
}

/**
 * What a password attempt on this counter may do, from the counter before it (`count` failures since the last
 * success or unlock, the latest at `lastAt`): `{ action: "go" }`, `{ action: "wait", waitMs }` for the backoff,
 * or `{ action: "unlock" }` at `unlockAfter`, when the product emails an unlock and lets the attempt through
 * only with it (then clears the counter). A refused attempt is not recorded, so it never lengthens anything.
 */
export function accountGate(row, now, policy = ACCOUNT_BACKOFF) {
  if (lapsed(row, now, policy)) return { action: "go" };
  if (row.count >= policy.unlockAfter) return { action: "unlock" };
  const waitMs = row.lastAt + backoffMs(row.count, policy) - now;
  return waitMs > 0 ? { action: "wait", waitMs } : { action: "go" };
}

/**
 * The counter a password attempt is charged to: the account's own for an unknown device, or one per known device
 * (`knownDevice`: the random id of a device that signed in to this account before, or null). The product decides
 * what counts as known, from its own record of past full sign-ins; an id the account has never seen is unknown.
 */
export function accountCounterKey(account, knownDevice = null) {
  return knownDevice ? `${account}:device:${knownDevice}` : account;
}

/**
 * Charges one attempt to a counter on a store with `get(key)` and `put(key, value)`: returns accountGate's answer,
 * and records the attempt when it is "go". Not atomic on its own; give it a store that serialises (a Durable
 * Object, one process) or write the same rule as one conditional statement, as SQL users do.
 */
export async function chargeAccount(store, key, now, policy = ACCOUNT_BACKOFF) {
  const row = await store.get(key);
  const gate = accountGate(row, now, policy);
  if (gate.action !== "go") return gate;
  await store.put(key, { count: lapsed(row, now, policy) ? 1 : row.count + 1, lastAt: now });
  return gate;
}

/**
 * Charges one attempt to each counter in order and returns the ms to wait once one is over its limit, or null.
 * The refused attempt is counted on the counter that refused it, so hammering a locked counter does not help;
 * the counters after it are not charged, so a refused attempt writes one row. Put address counters first: an
 * address spraying guesses at many accounts then stops adding a row per account it names.
 *
 * `store.hit(key, windowMs, now)` adds one in the current fixed window (starting a new one once `windowMs` has
 * passed since its start) and returns `{ count, windowStart }` after the hit.
 */
export async function chargeCounters(store, counters, now) {
  for (const { key, limit } of counters) {
    const { count, windowStart } = await store.hit(key, limit.windowMs, now);
    if (count > limit.max) return windowStart + limit.windowMs - now;
  }
  return null;
}

/**
 * The counters a password guess is charged to, address first. `keys` names them in the product's own scheme
 * (defaults below); `network48` is skipped for IPv4 and unknown addresses.
 */
export function failureCounters({ account, address, network48 }, limits = ATTEMPT_LIMITS, keys = DEFAULT_KEYS) {
  return [
    { key: keys.address(address), limit: limits.address },
    ...(network48 ? [{ key: keys.network48(network48), limit: limits.network48 }] : []),
    { key: keys.accountAddress(account, address), limit: limits.accountAddress },
  ];
}

const DEFAULT_KEYS = Object.freeze({
  address: (a) => `attempt:address:${a}`,
  network48: (n) => `attempt:net48:${n}`,
  accountAddress: (account, a) => `attempt:account:${account}:address:${a}`,
});

/** A store for one process and for tests: fixed windows for chargeCounters, get and put for chargeAccount. */
export function memoryStore() {
  const windows = new Map();
  const rows = new Map();
  return {
    async hit(key, windowMs, now) {
      const row = windows.get(key);
      const next = !row || now - row.windowStart >= windowMs ? { count: 1, windowStart: now } : { count: row.count + 1, windowStart: row.windowStart };
      windows.set(key, next);
      return next;
    },
    async get(key) {
      return rows.get(key) ?? null;
    },
    async put(key, value) {
      rows.set(key, value);
    },
    async clear(key) {
      windows.delete(key);
      rows.delete(key);
    },
  };
}

// Address buckets. One subscriber is usually handed a whole IPv6 /64 and could rotate through it to reset a
// counter, so IPv6 counts by /64; a site or provider can hold a /48 (65,536 /64s), counted with a looser bound.

const DOTTED = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * Without a port, brackets or IPv6 zone, lower case, an IPv4-mapped IPv6 address (dotted or hex) unwrapped to its
 * IPv4. "1.2.3.4:5678" would otherwise give every connection a bucket of its own.
 */
function normalized(ip) {
  let address = (ip.trim().split("%")[0] ?? "").toLowerCase();
  address = /^\[([^\]]+)\](?::\d+)?$/.exec(address)?.[1] ?? address.replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, "$1");
  const mapped = /^(?:(?:0{1,4}:){5}|::)ffff:(?:(\d{1,3}(?:\.\d{1,3}){3})|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(address);
  if (mapped?.[1]) return mapped[1];
  if (mapped?.[2] && mapped[3]) {
    const hi = Number.parseInt(mapped[2], 16);
    const lo = Number.parseInt(mapped[3], 16);
    return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  return address;
}

/** The first `groups` groups of an IPv6 address, normalised, as "a:b:c:d::/64"; null when it does not parse. */
function ipv6Prefix(address, groups) {
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const split = (part) => (part ? part.split(":") : []);
  const head = split(halves[0]);
  const tail = split(halves[1]);
  // A trailing dotted IPv4 (64:ff9b::1.2.3.4) fills the last two groups.
  const width = (list) => list.reduce((n, g) => n + (g.includes(".") ? 2 : 1), 0);
  const zeros = 8 - width(head) - width(tail);
  if (halves.length === 1 ? zeros !== 0 : zeros < 1) return null;
  const full = [...head, ...Array.from({ length: halves.length === 2 ? zeros : 0 }, () => "0"), ...tail];
  const prefix = full.slice(0, groups);
  if (!prefix.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return `${prefix.map((g) => Number.parseInt(g, 16).toString(16)).join(":")}::/${groups * 16}`;
}

/**
 * The bucket an address is counted in: IPv4 as is, IPv6 cut to its /64. A missing address, or text that is no
 * address, shares the one "unknown" bucket, so it stays limited rather than unlimited.
 */
export function addressBucket(ip) {
  if (!ip) return "unknown";
  const address = normalized(ip);
  if (!address.includes(":")) return DOTTED.test(address) ? address : "unknown";
  return ipv6Prefix(address, 4) ?? "unknown";
}

/** The /48 of an IPv6 address ("a:b:c::/48"), or null for IPv4 and unknown addresses. */
export function network48(ip) {
  if (!ip) return null;
  const address = normalized(ip);
  return address.includes(":") ? ipv6Prefix(address, 3) : null;
}
