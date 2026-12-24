# Handover: Sadim

Start with Saqr Tech's handover kit,
[handover/README.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/README.md), in the private
repository SaqrCorp/SadimBrowser-internal (members only); this page is Sadim's public part of it.

The kit's other files hold what a public repository must not: account ids, people and where keys are kept.
Sadim's part of each: [INVENTORY.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/INVENTORY.md#sadim),
[SECRETS.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/SECRETS.md#sadim),
[MOVE.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/MOVE.md#sadim),
[ACCESS.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/ACCESS.md#sadim) and
[OWNER-STEPS.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/OWNER-STEPS.md#sadim).

## What it is

Sadim is Saqr Tech's web browser: Firefox ESR (`upstream.txt`) plus the patches, branding, settings, strings and
components in this repository, built for Windows x64 and Linux x64 in GitHub Actions. Around the browser sit a
website with an opt-in crash summary intake and a waitlist (one Cloudflare Worker), static update files on GitHub
Releases, and SShield's signed blocking lists (two more Workers). Everything runs on free plans; the budget is $0.

## Where it lives

| What | Where | Free limit that matters |
| --- | --- | --- |
| Website, crash intake, waitlist | Worker `sadimbrowser` (`worker/wrangler.toml`) on the Cloudflare account `kimo` (workers.dev subdomain `sqr`, zone `saqrcorp.tech`): custom domain `sadim.saqrcorp.tech` and `sadimbrowser.sqr.workers.dev`, both for good. Bindings: `ASSETS` (`site/dist/`), D1 `CRASHES` (`sadim-crashes`, about 98 KB on 2026-12-15), rate limit `CRASH_LIMIT`, service `WASL` to the Worker `wasl`, var `WASL_WAITLIST_KEY`. Cron `41 3 * * *` | Workers Free: 100,000 Worker requests a day shared by every Worker on `kimo`; static assets are not counted. D1 Free: 100,000 rows written and 5 million read a day, 500 MB a database. Five Cron Triggers an account |
| Update files | The `updates` prerelease on this repository: one `<channel>-<target>.xml` per channel and platform (`patches/0030`) | GitHub Releases on a public repository: free, each file under 2 GiB; download limits UNVERIFIED |
| Releases | `v<version>` releases (installers, signed MARs, symbols, `SHA256SUMS`), the rolling `dev` prerelease, staging drafts `staging-<run id>` | Same |
| Pull request builds | Draft releases "Test build: `<branch>`", deleted when the pull request closes (`delete-draft.yml`) | Actions: free standard runners on a public repository, 10 GB Actions cache |
| SShield's bundles | Worker `sadim-shield` on `kimo` (`shield/wrangler.toml`), `sadim-shield.sqr.workers.dev`: static assets only, no bindings | 20,000 files, 25 MiB a file; asset requests are free |
| SShield's crawler and report page | Worker `sadim-shield-crawler` on `kimo` (`shield/crawler-worker/`), `sadim-shield-crawler.sqr.workers.dev`: D1 `sadim-shield-crawler`, Browser binding, cron `7 */2 * * *` | Browser Rendering: 10 minutes a day (the Worker keeps to 8); Turnstile: free |
| Crash summary record | Branch `crash-data`, `crashes/YYYY-MM-DD.json` (`crash-summary.yml`); not created yet `[CONFIRM]` | Actions, free on a public repository |
| SShield's code | SaqrCorp/SShield-Extended, copied here at the commit in `shield/upstream.json` (`docs/SHIELD.md` section 0) | |
| Nour, the default search | `search.nourengine.workers.dev`, on Nour's own Cloudflare account (SaqrCorp/NourSearch) | Nour's own |

## Run and build

Builds run in CI only. A local build needs Linux and about 40 GB free: [docs/ENGINEERING.md](ENGINEERING.md) walks
through it, the tests by workflow and how to debug CI. The website and Worker run locally with `node site/build.mjs`
and `npx wrangler@4.173.1 dev` in `worker/` ([docs/DEPLOYMENT.md](DEPLOYMENT.md#deploy-by-hand)).

## Deploy, release and roll back

- **Website and Worker**: `deploy-site.yml` deploys `main` on a push that touches its paths, on a published release,
  daily at 04:17 UTC and by hand, only while the repository variable `DEPLOY_ENABLED` is `true`, then checks the live
  site and tells IndexNow which pages changed (a public key in `site/lib/indexnow.mjs`, no secret). Roll back: set `DEPLOY_ENABLED` to anything else first, then `wrangler rollback`
  ([docs/DEPLOYMENT.md](DEPLOYMENT.md#roll-back-the-worker)).
- **Releases**: `release.yml`, by hand on `main` with a channel (`dev`, `beta`, `release`). Its sign job runs only
  once `SADIM_RELEASE_ENV_PROTECTED` is `true` and the `release` environment's reviewer approves
  ([docs/RELEASING-UPDATES.md](RELEASING-UPDATES.md), [docs/RELEASING.md](RELEASING.md)).
- **Update files**: `publish-updates.yml` writes them on each merge that changes `updates/channels.json`. Run it by
  hand with `halt` (`release`, `beta`, `dev` or `all`) to empty a channel at once, then follow with a pull request
  setting `"halt": true`. A rollback is the next build number, never an older version
  ([docs/RELEASING-UPDATES.md](RELEASING-UPDATES.md#7-stop-pace-and-roll-back)).
- **SShield**: `shield-publish.yml` signs and deploys the bundle every 6 hours while `SHIELD_PUBLISH_ENABLED` is
  `true`; `shield-crawler-deploy.yml` and `shield-crawler-feed.yml` run while `SHIELD_CRAWLER_ENABLED` is `true`
  ([docs/SHIELD.md](SHIELD.md#11-setup-and-open-items)).
- **Crash record**: `crash-summary.yml` runs daily while `CRASH_SUMMARY_ENABLED` is `true`.
- **Check**: `check-setup.yml`, by hand, says yes or no for each release secret and never prints a value.

## Secrets and variables

Names only. Values, where each is kept and who holds it: [SECRETS.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/SECRETS.md#sadim).

| Name | Kind | What reads it | What breaks if wrong or missing |
| --- | --- | --- | --- |
| `SADIM_MAR_KEY_PRIMARY` | Environment secret in `release` | `release.yml` sign job (`scripts/sign-mar.sh`), `check-setup.yml` | Missing: "Signing skipped", no update ships. Wrong: refused, it matches no certificate in `updates/certs/` |
| MAR secondary key (`release_secondary.key.pem`, `scripts/make-mar-keys.sh`) | Offline key file, never on GitHub | `SADIM_MAR_KEY_FILE=... scripts/sign-mar.sh sign`, only when the primary is lost | Losing both MAR keys: no install can ever update again |
| `SADIM_RELEASE_ENV_PROTECTED` | Repository variable | `release.yml`, `check-setup.yml` | Not `true`: the sign job is skipped. Set it only while `release` has a required reviewer |
| `SADIM_SAFEBROWSING_KEY` | Repository secret | `release.yml`, handed to both builds as `safebrowsing_key`; `check-setup.yml` | Missing: release builds ship without Google Safe Browsing and the release gate needs SShield's list. Wrong: Safe Browsing fails in those builds |
| `SADIM_SHIELD_SIGNING_KEY` | Environment secret in `shield` | `shield-publish.yml` only | No bundle is deployed (unsigned by `PINNED_KEYS`); lists go stale, and after 7 days the release gate fails unless Safe Browsing is built in |
| `SHIELD_CRAWLER_TOKEN` | Environment secret in `shield`, and Worker secret on `sadim-shield-crawler` (same value) | `shield-publish.yml`, `shield-crawler-feed.yml`; the deploy copies it to the Worker | Mismatch: the crawler answers 401, its list is empty, the feed stops |
| `TURNSTILE_SECRET_KEY` | Environment secret in `shield`, and Worker secret on `sadim-shield-crawler` | `shield-crawler-deploy.yml`; the report page | The report form is off |
| `SHIELD_TURNSTILE_SITE_KEY` | Repository variable (the Worker var `TURNSTILE_SITE_KEY`) | `shield-crawler-deploy.yml` | Public; a key of another widget breaks the report form |
| `SHIELD_PUBLISH_ENABLED`, `SHIELD_CRAWLER_ENABLED` | Repository variables | `shield-publish.yml`; crawler deploy and feed | Not `true`: those workflows do nothing |
| `CLOUDFLARE_API_TOKEN` | Environment secret in `production` and in `shield` | `deploy-site.yml`; `shield-publish.yml`, `shield-crawler-deploy.yml` | Deploys fail; what is deployed keeps serving |
| `CLOUDFLARE_ACCOUNT_ID` | Environment variable in `production` and in `shield` | Same | Deploys fail, or land on another account. Not secret, but kept out of this repository |
| `CRASH_READ_TOKEN` | Repository secret, and Worker secret on `sadimbrowser` (same value) | `crash-summary.yml`; `/crash/aggregate` in `worker/src/crash.js` | 401, no daily record. Not on the Worker yet (2026-12-15) |
| `DEPLOY_ENABLED`, `CRASH_SUMMARY_ENABLED` | Repository variables | `deploy-site.yml`; `crash-summary.yml` | Not `true`: no deploys; no crash record |
| `SADIM_RUNNER` | Repository variable | Both build workflows | `blacksmith` moves builds to a paid runner; empty keeps GitHub's free one |
| `WASL_WAITLIST_KEY` | Worker var (`worker/wrangler.toml`) | `worker/src/waitlist.js` | Not Wasl's current public key: Wasl's waitlist calls get 404. Public, not a secret |
| Sponsored list key (`scripts/sponsored-sign.mjs keygen`) | Offline key file, not made yet | Its public half would go in `PINNED_KEYS` (`sponsored/SadimSponsoredRules.mjs`) | Nothing today: the sponsored shortcut is off |

`GITHUB_TOKEN` is GitHub's own per run and needs no care.

**Keys that installed builds pin cannot simply be rotated.** Every build trusts only the MAR certificates in
`updates/certs/` and the SShield keys in `PINNED_KEYS`, compiled in. A new key is first shipped in a build that trusts
old and new, signed with the old one; only once most installs run it does the new key sign.

- MAR: the updater accepts the primary or the secondary certificate. Planned: ship the new certificate as secondary,
  wait several release cycles, then make it primary and put a fresh offline key in the secondary slot. Primary leaked
  or lost: delete the secret, sign the next release with the offline secondary key
  ([docs/RELEASING-UPDATES.md](RELEASING-UPDATES.md#9-rotate-or-replace-a-key)).
- SShield: one key is pinned and there is no second. Add the new key to `PINNED_KEYS`, ship that build and wait for
  installs to run it, then replace the secret; drop the old key after a bundle signed with the new one is live
  ([docs/SHIELD.md](SHIELD.md#62-keys)). Builds that pin only the old key keep their last bundle and get no new one.
- Safe Browsing and the sponsored key: the API key is compiled into release builds, so revoke an old key only after
  installs have updated; a sponsored key is pinned like SShield's.

## Moving it

Hosts: copy `launch/hosts.json`, change the values, run `scripts/launch-hosts.py rewrite --to <new file>`, then
`check` ([docs/LAUNCH-RUNBOOK.md](LAUNCH-RUNBOOK.md)). This file is on the keep list there, so the rewrite leaves it
alone: update "Where it lives" by hand. The full order, accounts included: [MOVE.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/MOVE.md#sadim).

Compiled into installed builds, so it can never move:

- Update URL: `https://github.com/SaqrCorp/SadimBrowser/releases/download/updates/%CHANNEL%-%BUILD_TARGET%.xml`
  (`patches/0030`). This repository must stay public, keep its owner and name, and keep the `updates` prerelease.
- Crash URL: `https://sadim.saqrcorp.tech/crash` (`mozconfigs/common`), and `sadimbrowser.sqr.workers.dev` in builds
  made before 2026-12-15, the beta `153.9.0.1b1` among them.
- SShield: `sadim-shield.sqr.workers.dev` and `sadim-shield-crawler.sqr.workers.dev` (`settings/prefs.js`).
- Nour: `search.nourengine.workers.dev` (`search/nour.json`, `settings/prefs.js`).
- The Wasl and Saqr ID hosts in the built-in add-on (`extensions/wasl/extension/lib/address.js`).

A workers.dev subdomain belongs to one account, so every `sqr.workers.dev` host above lives only on `kimo`, and the
custom domain needs the `saqrcorp.tech` zone on the same account as the Worker. Moving the Workers elsewhere also
means a new D1 database (its id is in `worker/wrangler.toml`; restore from an export,
[docs/DEPLOYMENT.md](DEPLOYMENT.md#back-up-and-restore-the-database)), a rate limit namespace id unique on the new
account, `wasl` on the same account for the service binding, a new Turnstile widget, and a new
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in both environments. Whatever moves, keep Workers on `kimo`
answering every old host for good.

## Open risks

## At the next merge of `fix/first-run-welcome`

- Delete `features/SadimWaslButton.sys.mjs` in the same commit that lands that branch: its `moz.build` line, its import and `SadimWaslButton.init(win)` call in `features/SadimFeatures.sys.mjs`, and `features/tests/waslbutton.test.mjs`. That branch has its own Wasl: `features/SadimWaslPanel.sys.mjs` builds a docked box in `#browser` (the owner asked for that on 2026-12-21, not Firefox's sidebar) and wires the button itself, with no inline `oncommand`. The module here is the repair for the older sidebar shape that main still ships, so after the merge it would be a second listener answering the same click and opening the wrong panel. Recorded 2026-12-24, when the merge conflict showed both implementations.

- Two SShield crawlers may run: `sadim-shield-crawler` on `kimo`, which builds and `shield-publish.yml` use, and
  SShield-Extended's own on the SShield account. Which is live `[OWNER TO CONFIRM]`.
- `CRASH_READ_TOKEN` is not on the Worker, so the daily crash record cannot run.
- The `kimo` account and this repository can never be closed, renamed or made private while any build is in use.
- SShield has one pinned key and no backup in a shipped build: losing it stops list updates until a new build ships.
- GitHub turns off scheduled workflows after 60 days with no activity; the bundle then goes stale and, after 7 days,
  the release gate fails.
- Wasl's waitlist key is copied into `WASL_WAITLIST_KEY`: rotating Wasl's key without it breaks the waitlist API.
- One person approves the `release` environment; see [ACCESS.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/handover/ACCESS.md#sadim).
- Every Worker on `kimo` shares 100,000 requests a day and five Cron Triggers; the crash intake and waitlist count.
- Safe Browsing has no commercial agreement ([docs/SECURITY.md](SECURITY.md#6-safe-browsing-state), H1).
