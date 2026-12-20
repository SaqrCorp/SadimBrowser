# Applying the sync assertion to Saqr ID

Everything here is against files I read in `SaqrCorp/Wasl` today, with the paths
and the anchors quoted from them. The two new files are complete; the rest are
hunks to paste. Nothing here is a guess about a path, with one exception, marked
**GUESS** at the end.

Read with: `docs/SYNC-TOKEN.md` in `SaqrCorp/SadimBrowser`
(`worker/sync/docs/SYNC-TOKEN.md` once that lands), and the receiving end,
`worker/sync/src/revoke.js`, whose tests use the same signature function.

---

## 1. Register the client

**`packages/core/src/connect.ts`**

```diff
-export const CONNECT_CLIENTS = ['sadim', 'community', 'twlm', 'wasl', 'nour'] as const;
+export const CONNECT_CLIENTS = ['sadim', 'community', 'twlm', 'wasl', 'nour', 'sadim-sync'] as const;
```

```diff
-export const CONNECT_SITE_CLIENTS = ['community', 'nour'] as const satisfies readonly ConnectClient[];
+export const CONNECT_SITE_CLIENTS = ['community', 'nour', 'sadim-sync'] as const satisfies readonly ConnectClient[];
```

```diff
 export const CONNECT_RETURNS: Record<Exclude<ConnectClient, ConnectLoopbackClient>, readonly string[]> = {
   sadim: [SADIM_DONE, ...callbacksOn(originsOf('wasl'), '/connect/done').filter((uri) => uri !== SADIM_DONE)],
   community: callbacksOn(originsOf('community'), '/auth/callback'),
   nour: [CONNECT_SITE_CALLBACKS.nour, `${SAQR.origins.nour}/auth/callback`],
+  'sadim-sync': [SYNC_RETURN],
   wasl: callbacksOn(originsOf('wasl'), '/auth/callback'),
 };
```

Add above it, beside `SADIM_DONE`:

```ts
/**
 * Sadim's sync server. Not in SAQR.origins yet: it is a Worker of its own, and
 * this is the one address in this file that does not come from the table.
 */
const SYNC_RETURN = 'https://sync.saqrcorp.tech/connect/done';
```

```diff
 export const CONNECT_CLIENT_NAMES: Record<ConnectClient, Record<Locale, string>> = {
   sadim: { en: 'Sadim', ar: 'سديم' },
+  'sadim-sync': { en: 'Sadim sync', ar: 'مزامنة سديم' },
   community: { en: 'Saqr Tech Community', ar: 'مجتمع صقر تك' },
```

`CONNECT_HOMES` gets no entry: a site client has no page of its own to go back
to, and the type is `Partial`.

---

## 2. The secrets and the two settings

**`server/src/env.ts`**

In `interface Settings`, beside `connectSecrets`:

```ts
  /**
   * The key Saqr ID signs sync assertions with (SAQR_ID_ASSERTION_KEY, a
   * private JWK as JSON; SAQR_ID_ASSERTION_KID names it). Unset means the sync
   * trade answers `sync_unavailable` and no assertion is minted.
   */
  syncAssertion?: { kid: string; privateJwk: JsonWebKey };
  /** Where and with what to tell Sadim's sync server that an account is gone (SYNC_REVOKE_URL, SYNC_REVOKE_SECRET). */
  syncRevoke?: { url: string; secret: string };
```

In `CONNECT_SECRET_ENV`:

```diff
 const CONNECT_SECRET_ENV: Record<ConnectSiteClient, string> = {
   community: 'COMMUNITY_CONNECT_SECRET',
   nour: 'NOUR_CONNECT_SECRET',
+  'sadim-sync': 'SYNC_CONNECT_SECRET',
 };
```

In the settings loader, beside `connectSecrets: loadConnectSecrets(getEnv),`:

```ts
    syncAssertion: loadSyncAssertion(getEnv),
    syncRevoke: loadSyncRevoke(getEnv),
```

And the two loaders, beside `loadConnectSecrets`:

```ts
/** The assertion key, when both halves are present and the key is an EC P-256 private JWK. */
function loadSyncAssertion(getEnv: GetEnv): { kid: string; privateJwk: JsonWebKey } | undefined {
  const raw = getEnv('SAQR_ID_ASSERTION_KEY')?.trim();
  const kid = getEnv('SAQR_ID_ASSERTION_KID')?.trim();
  if (!raw || !kid) return undefined;
  try {
    const privateJwk = JSON.parse(raw) as JsonWebKey;
    if (privateJwk.kty !== 'EC' || privateJwk.crv !== 'P-256' || !privateJwk.d) return undefined;
    return { kid, privateJwk };
  } catch {
    return undefined;
  }
}

/** Where a deletion is announced to sync, when both halves are present. */
function loadSyncRevoke(getEnv: GetEnv): { url: string; secret: string } | undefined {
  const url = httpsOrigin(getEnv, 'SYNC_REVOKE_URL', '');
  const secret = getEnv('SYNC_REVOKE_SECRET')?.trim();
  if (!url || !secret || secret.length < MIN_CONNECT_SECRET_CHARS) return undefined;
  return { url, secret };
}
```

`httpsOrigin` is the file's own helper (used for `SAQR_ID_ORIGIN`); if its
signature differs, use the same guard it uses. **This is the only line in the
patch whose exact helper call I did not read.**

Secrets to set on the gateway Worker (and on `id` only if it ever stops
forwarding):

```sh
wrangler secret put SYNC_CONNECT_SECRET     # openssl rand -base64 32
wrangler secret put SAQR_ID_ASSERTION_KEY   # the private JWK, JSON, one line
wrangler secret put SAQR_ID_ASSERTION_KID   # e.g. saqr-2026-12
wrangler secret put SYNC_REVOKE_SECRET      # a different `openssl rand -base64 32`
```

Generate the key once, and keep the public half:

```sh
node -e '
const { subtle } = require("node:crypto").webcrypto;
subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
  .then(async (k) => {
    console.log("private:", JSON.stringify(await subtle.exportKey("jwk", k.privateKey)));
    console.log("public: ", JSON.stringify(await subtle.exportKey("jwk", k.publicKey)));
  });'
```

---

## 3. Publish the key

**`server/src/saqrId/app.ts`**

```diff
 import { appsRoutes } from './apps.ts';
 import { type ConnectPage, connectPageRoutes } from './connect.ts';
+import { syncJwks } from './assertion.ts';
```

In `createIdApp`, beside the other `app.route(...)` lines (after `infoRoutes`,
so it is answered before anything that could shadow it):

```ts
  // The sync server's one read of Saqr ID: the keys it verifies assertions
  // with. Public, cacheable, and nothing but public key material.
  app.get('/.well-known/jwks.json', (c) =>
    c.json(syncJwks(settings), 200, { 'Cache-Control': 'public, max-age=3600' }),
  );
```

`settings` is already in scope there (`accountsOff(settings)` uses it).

---

## 4. Mint the assertion where a site client trades its code

**`server/src/routes/connect.ts`**

```diff
 import { CONNECT_CLIENT_NAMES, CONNECT_SECRET_HEADER, isConnectSiteClient } from '@wasl/core';
+import { mintSyncAssertion } from '../saqrId/assertion.ts';
```

```diff
     if (site) {
       if (grant.client !== site) return c.json({ error: 'invalid_code' }, 401);
-      return c.json({ account: { id: user.id } } satisfies ConnectIdentity);
+      const identity: ConnectIdentity & { assertion?: string } = { account: { id: user.id } };
+      // The sync server is the one site client that needs more than the id: an
+      // assertion it can verify on its own, so it never calls back here.
+      if (site === 'sadim-sync') {
+        const assertion = await mintSyncAssertion(user.id, settings());
+        if (!assertion) return c.json({ error: 'sync_unavailable' }, 503);
+        identity.assertion = assertion;
+      }
+      return c.json(identity);
     }
```

The response shape, exactly:

```json
{ "account": { "id": "u_…" }, "assertion": "eyJhbGciOiJFUzI1NiIsImtpZCI6InNhcXItMjAyNi0xMiIsInR5cCI6IkpXVCJ9.…" }
```

and, on a wrong or missing key, `503 {"error":"sync_unavailable"}`.

---

## 5. Announce a deletion

**`server/src/routes/account.ts`**

```diff
 import { deleteUser } from '../store/users.ts';
 import { syncRevoke } from '../sync/link.ts';
+import { notifySyncRevoked } from '../saqrId/revoke.ts';
```

In `app.delete('/api/account', …)`, after `syncRevoke(c, settings(), account.id, { all: true });`:

```ts
    // Wasl's sockets are closed above; Sadim's sync holds a stored token, so it
    // hears about the deletion with a signed call, after the response.
    afterResponse(c, notifySyncRevoked(settings(), account.id, 'account_deleted', upstreamFetch));
```

**`server/src/saqrId/apps.ts`** — `DELETE /api/account/apps/:client` (GUESS:
this file's handler name; the route is listed in `saqrId/app.ts`'s header and in
`docs/SAQR_ID.md`). When the client being removed is `sadim-sync`, add the same
call with `'access_removed'`:

```ts
    if (client === 'sadim-sync') afterResponse(c, notifySyncRevoked(settings(), account.id, 'access_removed'));
```

---

## 6. What to check afterwards

1. `curl https://id.saqrcorp.tech/.well-known/jwks.json` returns one key with
   `kid`, `kty: EC`, `crv: P-256`, `x`, `y`, and no `d`.
2. A sync trade with the `sadim-sync` client and a wrong `X-Connect-Secret`
   answers `401 invalid_client`; with the right one it answers the shape above.
3. Paste the JWKS into `SAQR_ID_JWKS` on the sync Worker and a trade's assertion
   is accepted there; change one character of the assertion and it is refused.
4. Delete a test account and watch the sync Worker's `/__revoke` answer 204, then
   that account's next sync answer 401 `account revoked`.

## What I verified, and the one guess

Verified by reading the files today: `packages/core/src/connect.ts` (the three
lists, `CONNECT_RETURNS`, `CONNECT_CLIENT_NAMES`, `CONNECT_SECRET_ENV`'s
neighbours), `server/src/routes/connect.ts` (the site branch and its exact
response), `server/src/routes/account.ts` (the delete route and the
`syncRevoke(...)` line above the insertion point), `server/src/env.ts` (the
`Settings` interface, `MIN_CONNECT_SECRET_CHARS`, `CONNECT_SECRET_ENV`,
`loadConnectSecrets`), `server/src/saqrId/app.ts` (the route registrations and
that `settings` is in scope), and `docs/SAQR_ID.md`.

Two things I did not read and therefore did not write as if I had:
`httpsOrigin`'s exact signature in `env.ts`, and the handler in
`server/src/saqrId/apps.ts`. Both are marked where they appear.
