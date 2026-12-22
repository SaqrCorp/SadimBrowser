# Sadim Sync implementation handoff

## Current state

- Repository: `SaqrCorp/SadimBrowser`
- Branch: `iigreenfoxyt-browser-product-audit`
- `HEAD`, `origin/main`, and fetched `main` were `0256fbd75ce0b941af139bd488b95de61008addf`.
- Worktree has pre-existing, uncommitted Spaces and Tor changes; preserve them. Two test files are intentionally deleted and must stay deleted:
  - `shield/crawler-worker/test/bundle-browser.test.mjs`
  - `shield/crawler/test/browser.test.mjs`
- User chose **full sync scope**: bookmarks, open tabs, history, browser settings, and saved passwords, end-to-end encrypted. They also asked for an original nebula/space-themed sync-progress and completion experience, reduced-motion support, and custom Sadim styling rather than unmodified Firefox UI.

## Work completed in this turn

Added a server-side PKCE-code exchange boundary:

- `sync/src/connect.js` validates a small JSON `{ code, codeVerifier }` request, bounds body reads, requires the Worker-side `SYNC_CONNECT_SECRET`, trades the code with Wasl server-to-server, validates the assertion response, mints a Sync token, and returns a no-store response. Wasl's shared client secret and short-lived assertion are not returned to the browser.
- `sync/src/index.js` routes `POST /__connect` through that handler.
- `sync/test/connect.test.mjs` covers success, missing secret, invalid requests, size limits, sanitized issuer failures, unavailable issuer, malformed response, and mismatched account.
- `sync/README.md` documents the endpoint and corrects earlier claims about the issuer implementation. It now clearly states that the browser client is not integrated and production secret provisioning is unverified.

**These latest Sync edits have not yet been tested.** First run:

```powershell
node --test sync/test/*.test.mjs
```

Then run the focused integration checks as needed:

```powershell
node --test tabs/tests/*.test.mjs
node --test components/tor/tests/*.test.mjs
node --test arcimport/tests/*.test.mjs
node --test tests/performance/*.test.mjs
git diff --check
```

Prior to the latest Sync edits, these passed: Sync Worker 56 tests; tabs/Spaces 65; Tor 27; Arc import 22; performance policy 18. The layout detector reported no findings for the Spaces UI.

## Verified Wasl contract

Read-only research in `SaqrCorp/Wasl` (`HEAD`/`origin/main` reported as `3c73f16d` at inspection; no files changed):

- Browser authorization: `GET https://id.saqrcorp.tech/connect?client=sadim-sync&state=...&code_challenge=...&code_challenge_method=S256`; callback returns `code,state` on the registered `https://sync.saqrcorp.tech/connect/done` URL.
- Wasl code trade: `POST https://wasl.saqrcorp.tech/api/auth/connect/token`, JSON `{code, codeVerifier}`, headers `X-Connect-Client: sadim-sync` and `X-Connect-Secret`. The code is one-use, PKCE-bound, and expires after five minutes.
- Success body contains `{ account: { id }, assertion }`. The ES256 assertion has issuer Saqr ID, audience `sync.saqrcorp.tech`, account ID as `sub`, and a five-minute expiry. JWKS is public and cached for an hour.
- The token trade cannot be performed from the browser page: Wasl's CORS allow-headers omit the client/secret headers. Keep the shared secret and trade on the Sync Worker.
- Wasl revocation is implemented for account deletion and access removal, but best effort. Production configuration of Wasl/Sync secrets and signing keys could not be verified.
- The account sign-in already in the Wasl add-on uses PKCE and a browser chrome bridge (`extensions/wasl/extension/lib/auth.js`, `extensions/wasl/extension/api/parent.js`, `features/SadimSaqrId.sys.mjs`). Reuse carefully; do not expose tokens or secrets to web content or the settings DOM.

## Critical incompleteness / next work

This is **not end-to-end cross-device Sync yet**. `POST /__connect` is only a backend integration boundary; no Firefox/Wasl browser flow calls it, Firefox Sync remains disabled (`settings/prefs.js`, `identity.fxaccounts.enabled`), and the production credentials are unverified. Do not describe this branch as syncing browser data.

1. Run tests on the new endpoint; fix any failures and verify input limits, sanitized errors, no redirects, no secret/assertion leakage, and no-cache behavior.
2. Verify Gecko's exact Sync extension points before changing Firefox's native Sync auth. Mozilla's `services/sync/modules/sync_auth.sys.mjs` obtains OAuth and the Sync key together via FxAccounts and sets the key bundle; simply changing `identity.fxaccounts.enabled` or `tokenServerURI` will not integrate Sadim's custom assertion and phrase.
3. Implement a chrome-only authorization bridge using Wasl's existing account session and `sadim-sync` PKCE client. The callback has query `code,state`; validate state before trading through `/__connect`. Keep the code verifier ephemeral, reject private/Tor windows, and never put `SYNC_CONNECT_SECRET` in the extension/browser.
4. Design and implement actual local data engines for all user-approved categories, using Firefox's mature bookmark/history/password/session APIs where possible. Specify record IDs, tombstones, conflict resolution, deletion, quotas, account removal, and unsupported settings before enabling automatic writes.
5. Production record encryption is not integrated. `sync/src/phrase.js` derives AES-GCM key material, but is currently used by test fixtures only; `sync/test/device.mjs` encrypts demo records. Define a versioned/context-bound record envelope, phrase create/join/expiry UX, secure local key handling, and key rotation/recovery. Passwords must never leave the device unencrypted; do not call the test fixture a production crypto implementation.
6. Add a custom, accessible Sync settings surface and the requested expressive progress/success animation in Sadim's visual system. Use bundled Sadim assets/tokens, contrast-safe text, keyboard/screen-reader status, and reduced-motion behavior. No visual browser build was checked in this work.
7. Establish a fresh benchmark on the current build before performance tuning. `docs/PERFORMANCE.md` numbers are from older builds and cannot support current performance claims. Sync should be idle/off when not needed; measure background CPU, memory, wakeups and network.
8. Treat PWA-like app windows as separate engine/OS-integration scope: Firefox has no native PWA install path; Brave inherits Chromium implementation, Zen has no equivalent. Do not disguise a stripped browser window as a complete installed-app feature.

## Competitor evidence / limits

- Zen public source (`zen-browser/desktop`, indexed `9c713503364ea831add85ea51b2124f20dfe0ad6`) serializes workspace changes and tests interruption during animation (`src/zen/spaces/ZenSpaceManager.mjs`, `src/zen/tests/spaces/browser_issue_16573.js`). Sadim already cancels interrupted arrival animations; no change to that behavior was made here.
- Brave (`brave/brave-core`, indexed `7acf09ce2576dd62b949b43ca0edcfe20d66f236`) has Chromium-native app windows and device Sync; those are not drop-in Gecko components.
- Arc's browser implementation was not found as public source. Do not claim to have inspected it.
- The previous Spaces picker/Tor improvements and packaged icon are still present as uncommitted changes. No build or browser visual comparison was performed.
