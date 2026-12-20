/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Types for index.mjs, for TypeScript products. test/accounts.test.mjs checks
// that every export of index.mjs is declared here.

export declare const ACCOUNTS_VERSION: number;

// password.mjs

export declare const PASSWORD_RULES: { readonly minAlone: number; readonly minWithSecondFactor: number; readonly max: number };
export interface PasswordOptions {
  secondFactor?: boolean;
  min?: number;
  max?: number;
  context?: readonly (string | null | undefined)[];
}
export type PasswordVerdict =
  | { ok: true }
  | { ok: false; reason: 'too_short'; min: number }
  | { ok: false; reason: 'too_long'; max: number }
  | { ok: false; reason: 'predictable' | 'context' };
export declare function passwordLength(password: string): number;
export declare const GENERATED_FLOOR: number;
export declare function acceptGenerated(
  password: unknown,
  options?: { context?: readonly string[]; secondFactor?: boolean },
): string | null;
export declare function generatedRefusal(
  password: unknown,
  options?: { context?: readonly string[]; secondFactor?: boolean },
): string | null;
export declare function minimumLength(options?: { secondFactor?: boolean; min?: number }): number;
export declare function checkPasswordRules(password: string, options?: PasswordOptions): PasswordVerdict;

// breach.mjs

export declare const PWNED_RANGE_URL: string;
export declare const PWNED_TIMEOUT_MS: number;
export type BreachFetch = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
export interface BreachOptions {
  fetch?: BreachFetch;
  timeoutMs?: number;
  userAgent?: string;
  onUnchecked?: (reason: string) => void;
}
export type BreachResult = { status: 'breached'; count: number } | { status: 'clean' } | { status: 'unchecked'; reason: string };
export declare function sha1Hex(text: string): Promise<string>;
export declare function rangeCount(answer: string, suffix: string): number | null;
export declare function checkBreached(password: string, options?: BreachOptions): Promise<BreachResult>;

// attempts.mjs

export interface Limit {
  readonly max: number;
  readonly windowMs: number;
}
export interface Counter {
  key: string;
  limit: Limit;
}
export interface BackoffPolicy {
  readonly free: number;
  readonly baseMs: number;
  readonly maxMs: number;
  readonly unlockAfter: number;
  readonly resetMs: number;
  readonly holdMs: number;
}
export interface AccountRow {
  count: number;
  lastAt: number;
}
export interface CounterStore {
  hit(key: string, windowMs: number, now: number): Promise<{ count: number; windowStart: number }>;
}
export interface AccountStore {
  get(key: string): Promise<AccountRow | null>;
  put(key: string, value: AccountRow): Promise<void>;
}
export interface CounterKeys {
  address(address: string): string;
  network48(prefix: string): string;
  accountAddress(account: string, address: string): string;
}
export declare const DAY_MS: number;
export declare const ATTEMPT_LIMITS: { readonly accountAddress: Limit; readonly address: Limit; readonly network48: Limit };
export declare const ACCOUNT_BACKOFF: BackoffPolicy;
export declare function backoffMs(attempts: number, policy?: BackoffPolicy): number;
export type AccountGate = { action: "go" } | { action: "wait"; waitMs: number } | { action: "unlock" };
export declare function accountGate(row: AccountRow | null, now: number, policy?: BackoffPolicy): AccountGate;
export declare function accountCounterKey(account: string, knownDevice?: string | null): string;
export declare function chargeAccount(store: AccountStore, key: string, now: number, policy?: BackoffPolicy): Promise<AccountGate>;
export declare function chargeCounters(store: CounterStore, counters: readonly Counter[], now: number): Promise<number | null>;
export declare function failureCounters(
  who: { account: string; address: string; network48: string | null },
  limits?: { readonly accountAddress: Limit; readonly address: Limit; readonly network48: Limit },
  keys?: CounterKeys,
): Counter[];
export declare function memoryStore(): CounterStore & AccountStore & { clear(key: string): Promise<void> };
export declare function addressBucket(ip: string | undefined | null): string;
export declare function network48(ip: string | undefined | null): string | null;

// signals.mjs

export type TakeoverResponse = 'second_factor' | 'notify' | 'approve_on_known_device' | 'hold_change' | 'revoke_sessions';
export declare const RESPONSES: {
  readonly secondFactor: 'second_factor';
  readonly notify: 'notify';
  readonly approve: 'approve_on_known_device';
  readonly hold: 'hold_change';
  readonly revoke: 'revoke_sessions';
};
export type SignalId =
  | 'new_device'
  | 'new_country_new_device'
  | 'new_network_new_device'
  | 'new_country'
  | 'new_network'
  | 'many_accounts'
  | 'very_many_accounts'
  | 'breached_password'
  | 'reset_then_change';
export interface TakeoverPolicy {
  readonly weights: Readonly<Record<SignalId, number>>;
  readonly manyAccounts: number;
  readonly veryManyAccounts: number;
  readonly resetWindowMs: number;
  readonly levels: { readonly medium: number; readonly high: number };
}
export declare const TAKEOVER_POLICY: TakeoverPolicy;
export type Change = 'second_factor' | 'recovery' | 'email' | 'password';
export declare const CHANGES: readonly Change[];
export type Seen = 'known' | 'new' | 'unknown';
export interface Assessment {
  score: number;
  level: 'low' | 'medium' | 'high';
  signals: SignalId[];
  suggest: readonly TakeoverResponse[];
}
export declare function seenState(knownTags: Iterable<string>, tag: string | null | undefined): Seen;
export declare function signalTag(secret: string, kind: string, value: string | null | undefined): Promise<string | null>;
export declare function assessSignIn(
  input?: { device?: Seen; country?: Seen; network?: Seen; addressAccounts?: number; breached?: boolean },
  policy?: TakeoverPolicy,
): Assessment;
export declare function assessChange(input?: { change?: Change; lastResetAt?: number | null; now?: number }, policy?: TakeoverPolicy): Assessment;
