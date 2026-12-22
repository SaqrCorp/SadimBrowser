# Sadim Sync: the server

Firefox Sync 1.5, on a Cloudflare Worker over D1, with Saqr ID as the identity
and a phrase as the key. Everything is MPL 2.0, like the rest of `worker/`.

One document sits above this one: `docs/SYNC-TOKEN.md`, the contract with Saqr
ID — what the assertion carries, what the storage server proves from it,
revocation, rotation, and what happens when a token dies mid-sync. The patch
that puts Saqr ID's half in place is in `saqr-id-patch/`, with the paths and
anchors it applies to.

## The three layers

```
browser ── PKCE code + verifier ──▶ sync Worker ── secret trade ──▶ Saqr ID / Wasl
                                       │                                │
                                       └── assertion (ES256, 5 min) ◀──┘
                                       └── Sync token (1 h) ──▶ storage
browser ── phrase (25 words) ── AES-256-GCM ───────────────────▶ ciphertext only
```

- **Identity**: a Saqr ID assertion, verified against the published JWKS with
  no call to Saqr ID. `src/assertion.js`.
- **Code trade**: `/__connect` trades the one-use PKCE code with Wasl from the
  Worker, where `SYNC_CONNECT_SECRET` stays private. It returns a Sync token,
  never the assertion or the client secret. `src/connect.js`.
- **Authorisation**: the tokenserver mints a sync token from it. A token is a
  plaintext and a key derived from it, so nothing is stored and any number of
  storage servers can verify it. `src/tokenserver.js`, `src/token.js`.
- **Encryption**: 24 BIP39 words plus a day word, HKDF-SHA256 to AES-256-GCM.
  The server stores ciphertext and never sees the seed. `src/phrase.js`,
  `src/bip39.js`.

`src/identity.js` is the only place the storage server asks who is calling, and
`isRevoked` is checked there on every request, so a revoked account stops
mid-session rather than when its hour runs out.

## What it answers

| Request | What it does |
| --- | --- |
| `GET /1.0/sync/1.5` | the tokenserver: `{id, key, api_endpoint, uid}` |
| `GET /info/collections` | every collection and its last modified time |
| `GET /info/collection_counts`, `/info/collection_usage`, `/info/quota` | counts, kilobytes, `[used, limit]` |
| `GET /info/configuration` | the limits the client reads before it batches |
| `GET /{collection}` | ids, or full records with `?full=1`; `?ids=`, `?newer=`, `?older=`, `?limit=`, `?offset=`, `?sort=index\|newest\|oldest` |
| `POST /{collection}` | a batch: `{modified, success: [ids], failed: {id: [code, message]}}` |
| `DELETE /{collection}` | the collection, with `X-If-Unmodified-Since` |
| `GET /{collection}/{id}` | one record, `304` when `X-If-Modified-Since` has not moved |
| `PUT /{collection}/{id}` | write one record |
| `DELETE /{collection}/{id}` | delete one record |
| `POST /__connect` | trade `{code, codeVerifier}` with Wasl and return `{accountId, token}`; requires `SYNC_CONNECT_SECRET` |

Headers the client depends on, all implemented and tested: `X-Weave-Timestamp`
on every answer, `X-Last-Modified`, `X-Weave-Records`,
`X-Weave-Total-Records`, `X-Weave-Next-Offset`, `X-If-Modified-Since`,
`X-If-Unmodified-Since`. Statuses: `304` unchanged, `400` malformed, `401` no
or bad authentication, `403` over quota, `404` no such record, `412`
precondition failed, `413` too large.

## Limits

Mozilla's numbers, so a client tested against Mozilla meets the same ones:
2,621,440 bytes per record payload, 100 records per batch, 2,621,440 bytes per
batch, 2,625,536 bytes per request.

Sadim's own: 10,000 records per user, 100 MB of payload per user, 50 devices in
a chain (the `clients` collection) — Brave's number, and Mozilla enforces no
device cap at all.

## Run it

```sh
npx wrangler d1 create sadim-sync            # put the id in wrangler.toml
npx wrangler d1 execute sadim-sync --remote --file schema.sql
npx wrangler secret put SYNC_SECRETS         # {"1":"..."}
npx wrangler secret put SYNC_ACTIVE_KID      # 1
npx wrangler secret put SYNC_CONNECT_SECRET  # Wasl's sadim-sync client secret; keep identical on Wasl
npx wrangler deploy
```

`SAQR_ID_JWKS` in `wrangler.toml` is Saqr ID's published key set, pasted
verbatim from `https://id.saqrcorp.tech/.well-known/jwks.json` (single quotes,
so the JSON needs no escaping). Until it is filled in every assertion is
refused, which is the safe default and also looks exactly like a server that is
broken, so the deploy workflow refuses to run with an empty one, and refuses to
run while any of the three Worker secrets above is unset. Both checks read names
only: `wrangler secret list` never returns a value.

## Test it

```sh
node --test test/*.test.mjs
```

55 tests. The ones that matter:

- **`test/e2e.test.mjs`** — a server-and-crypto integration test, not a browser
  run. A test account signs in with a real
  ES256 assertion, a phrase is generated, a bookmark, a password, a history
  entry and a tab are written, a second device signs in with the phrase typed
  back in and reads all four, and the server's own rows are then searched for
  the words "Sadim", "hunter2", "example.com", "A story" and "سديم" to prove it
  never saw them. The same file covers revocation mid-session, expiry mid-sync
  (refused before the write, then a new token and a retry), secret rotation
  with two keys live at once, and a forged assertion.
- **`test/storage.test.mjs`** — the protocol, header by header, including 304,
  412, paging, the 50-device cap and the quota.
- **`test/tokenserver.test.mjs`** — a token minted by the tokenserver opens the
  storage server, and one signed with another secret does not.

`test/d1.mjs` is a D1-shaped shim over `node:sqlite`, so the SQL under test is
the SQL that runs.

## What is not done yet

- **No TTL purge.** `ttl` is stored and returned, and nothing expires.
- **The 412 check is read-then-write.** D1 serialises writes, but two requests
  can both read the collection timestamp before either writes. The fix is the
  guard inside the write statement.
- **No rate limiting.** A token is valid until it expires and nothing counts
  requests.
- **No per-collection caps** beyond the per-user ones.
- **JWKS caching** is a `wrangler.toml` variable today, refreshed on deploy.
  The contract asks for an hourly fetch with a cached copy; that is a small
  addition to `src/assertion.js`.
- **The browser client is not integrated yet.** The Worker can trade the
  one-use PKCE code server-side and mint a token, but Firefox's Sync engines
  are still disabled and no browser settings, phrase-entry, or synchronization
  flow calls this endpoint. The browser-side data mapping, encrypted record
  format, conflict handling and sync UI remain to be implemented and tested.
- **Production activation is unverified.** Wasl's source implements the
  `sadim-sync` client, assertion and revocation contract, but this repository
  cannot establish whether the production `SYNC_CONNECT_SECRET` and signing
  keys are configured. Do not treat successful local tests as a live connection.
