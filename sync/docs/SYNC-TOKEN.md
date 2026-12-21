# The sync token contract

Saqr ID issues it, Sadim's sync server reads it. This document is the agreement
between the two, and it is deliberately short: five claims, one signature, no
call between the services on a request.

Version 1, 20 December 2026.

## 1. What Saqr ID issues

A signed assertion, JWT, **ES256**, five minutes of life, from
`https://id.saqrcorp.tech`, with exactly these claims:

| Claim | Value |
| --- | --- |
| `iss` | `https://id.saqrcorp.tech` |
| `aud` | `sync.saqrcorp.tech` |
| `sub` | the account id: opaque, 128 random bits, base64url. Never derived from an email, a name or a number, and never reused |
| `iat`, `exp` | seconds; `exp` is five minutes after `iat` |
| `jti` | random, so a replay can be recognised in a log |
| `ent` | optional: what this account may hold, as `{ maxBytes?, maxRecords?, maxDevices? }`. Absent means the free floor. The sync server raises a number with it and never lowers one, and it holds no tier table and no price (src/limits.js, `limitsFor`). |

The header carries `alg: ES256` and `kid`. The public keys are published as a
JWKS at `https://id.saqrcorp.tech/.well-known/jwks.json`, cached by the sync
server for an hour.

ES256 rather than EdDSA for one reason: every runtime Sadim runs on can verify
it with WebCrypto today, including a Worker.

## 2. What the sync server proves from it, without asking anyone

1. **That it is a real account**: the signature verifies against a key in the
   JWKS with that `kid`.
2. **Which account**: `sub`. That is the only identifier the storage server
   ever holds, and the only one it logs.
3. **That it has not been revoked**: `sub` is looked up in a local list (one
   indexed row in D1), written when an account is deleted or a device is
   removed from every chain.

Nothing else. The assertion is checked, `sub` becomes the user id, and the sync
server mints its own one-hour token from it (see §5).

## 3. What it must not carry

An email, a phone number, a name, a locale, a plan, a country, an IP, a user
agent, a device name, or anything else about the person. A storage server needs
none of it to store a bookmark, and a token that carries an email turns every
storage log into a directory of users.

`ent` is the one exception, and it is an exception because the server cannot
enforce a limit it is not told about: the paid tier is a capacity the account
has, not a fact about who the person is. It travels as three numbers, so this
server learns the capacity and not the price or the product name. The capacity
does identify the tier - a tier is a triple, and the triple is what the assertion
carries - so what stays with Saqr ID is the price, the product name, and who
bought it.

The numbers have no ceiling here, and that is a trust decision rather than an
omission: this server enforces what the assertion grants it, however large,
because the issuer's signature is the whole of the authority it has, and a
maximum of its own would be a second, weaker copy of a decision that belongs to
Saqr ID.

If a future feature needs one of those facts, it gets its own endpoint and its
own consent. It does not become a claim here.

## 4. A second device

Saqr ID's own session lives in the browser profile, so a second device on the
same account gets an assertion with one "Continue as ..." click on the connect
page and no password. If that session is gone, the re-authentication is Saqr
ID's own (Google or email) and it is Saqr ID's flow, not sync's; sync never
sees a credential for it.

The phrase is separate and is not part of this contract: the assertion says who
the person is, the phrase decides whether the device can read the records.

## 5. Expiry, revocation, and the case that corrupts data

- Assertion: 5 minutes. Sync token: 1 hour, minted by the sync tokenserver from
  the assertion, signed with the sync server's own secret.
- Revocation is checked on **every** storage request, not only at mint time, so
  a revoked account stops mid-session rather than at the end of its hour.
- **The rule that makes this safe: authorisation is checked before anything is
  written, and a batch is one transaction.** A refusal therefore never leaves
  half a sync applied. The corrupting case would be a 401 that arrives after
  some records in a batch have landed; it cannot, because the token is verified
  before the body is read and the batch commits or does not.
- What the client does: a 401 means "get a new token from the tokenserver and
  retry this sync", not "retry this record". Firefox's sync client already
  behaves this way, which is why the server must never answer 401 for anything
  other than authentication, and must never answer 500 for a precondition the
  client could have avoided.

## 6. Key rotation

Two independent keys, rotated independently:

- **Saqr ID's signing key.** The JWKS holds several keys by `kid`. A new key is
  published at least 24 hours before it is used to sign, and the old one stays
  published for at least 24 hours after it stops, which covers the assertion
  lifetime plus clock skew. A device never sees any of this: it holds an
  assertion for five minutes and then asks for another.
- **The sync server's token secret.** Tokens carry their own `kid`. The
  tokenserver mints with the active `kid`; the storage server accepts every
  `kid` still in its map; an old secret is removed only after every token it
  signed has expired (one hour). A device whose token was signed with a removed
  secret gets a 401, asks the tokenserver for a new token, and continues, which
  is the same path as expiry.

Removing a key is the only operation with an ordering rule: publish, wait,
use, wait, remove. Both waits are longer than the lifetime of what the key
signed.

## 7. Versioning

`aud` carries the version. If the shape ever changes, the new one is
`sync.saqrcorp.tech.v2` and both are accepted while devices in the field catch
up. A claim is never repurposed and never removed without a new `aud`.
