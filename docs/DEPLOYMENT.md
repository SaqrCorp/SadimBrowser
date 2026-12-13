# Deployment

How Sadim's website, crash summary intake and paid features waitlist reach `https://sadimbrowser.sqr.workers.dev`. Status, 2026-12-11:
deployed from `main` by `deploy-site.yml`. Updates are not here: Sadim's updater reads static files on GitHub Releases
(`docs/RELEASING-UPDATES.md`). Why it is built this way: `docs/RELEASE_ENGINEERING.md` sections 4 and 10.

## What is deployed

One Cloudflare Worker, `sadimbrowser` (`worker/wrangler.toml`), on the account `kimo`, whose workers.dev subdomain is
`sqr` (owner's decision, 2026-12-11), with one D1 database, `sadim-crashes`. The account also runs `wasl`, `saqrtech`
and `icons`, and soon `nour` and `nour-ingest`; all of them share Workers Free's 100,000 Worker requests a day.

| Path | Answered by | Counts toward the daily limit |
| --- | --- | --- |
| Every page and file of the website, including `/` and `/update-log/` | Static assets from `site/dist/` | No |
| `POST /crash/submit` (crash summaries users chose to send) | `worker/src/crash.js`, into D1 | Yes |
| `GET /crash/aggregate?day=YYYY-MM-DD` (read by `crash-summary.yml`) | `worker/src/crash.js`, behind `CRASH_READ_TOKEN` | Yes |
| `POST /waitlist/join` (the form on `/<lang>/waitlist/`) | `worker/src/waitlist.js`, into D1; a 303 to the static `/<lang>/waitlist/joined/` or `/<lang>/waitlist/retry/` | Yes |
| `GET /waitlist/list` (the owner's read of the waitlist) | `worker/src/waitlist.js`, behind `WAITLIST_READ_TOKEN`; 404 without it | Yes |
| Anything else | `worker/src/site.js`: the 404 page in one language (the path's `/ar/` or `/en/`, else the browser's, else English) | Yes |

Static assets are served before the Worker runs; there is no `run_worker_first`. The `_headers` file in `site/dist/`
sets the content security policy and cache lifetimes on static responses only, so the Worker sets the same headers on
the 404 page itself.

## Crash summaries (owner, once, before the daily record)

The database `sadim-crashes` exists on the `kimo` account with `schema.sql` applied (2026-12-11); its id is in
`worker/wrangler.toml`. To recreate it elsewhere, run `npx wrangler@4.173.1 d1 create sadim-crashes`, put the printed
id in `worker/wrangler.toml`, then `npx wrangler@4.173.1 d1 execute sadim-crashes --remote --file schema.sql`.

The read token, from `worker/`, signed in as the `kimo` account (`npx wrangler@4.173.1 login`):

```sh
openssl rand -hex 32 > crash-read-token.txt
npx wrangler@4.173.1 secret put CRASH_READ_TOKEN < crash-read-token.txt
gh secret set CRASH_READ_TOKEN --repo SaqrCorp/SadimBrowser < crash-read-token.txt
rm crash-read-token.txt
```

`deploy-site.yml` refuses to deploy while `wrangler.toml` has the placeholder database id. `keep_vars = true` keeps the
secret through later deploys. The daily public record starts when the repository variable `CRASH_SUMMARY_ENABLED` is
`true` (Settings, Secrets and variables, Actions, Variables). D1's free plan allows 100,000 row writes a day; the
Worker's `DAILY_CAP` keeps one stack under 1,000 a day.

## Paid features waitlist (owner, once)

The waitlist's table lives in the same database. `deploy-site.yml` does not change the database, so apply
`schema.sql` again once (every statement is `IF NOT EXISTS`, so the crash table is left alone), from `worker/`:

```sh
npx wrangler@4.173.1 d1 execute sadim-crashes --remote --file schema.sql
```

Until then a join goes to the retry page and nothing is kept. Then the read token:

```sh
openssl rand -hex 32 > waitlist-read-token.txt
npx wrangler@4.173.1 secret put WAITLIST_READ_TOKEN < waitlist-read-token.txt
```

Keep the token in a password manager and delete the file. While the secret is unset, `/waitlist/list` is a 404. To
read the list:

```sh
curl -H "Authorization: Bearer $TOKEN" https://sadimbrowser.sqr.workers.dev/waitlist/list            # JSON with counts per feature
curl -H "Authorization: Bearer $TOKEN" "https://sadimbrowser.sqr.workers.dev/waitlist/list?format=csv&feature=vpn"
```

When a feature opens, mark only the addresses you mail. The form stays open, so take the addresses that joined before
today, with today as `YYYY-MM-DD`:

```sql
SELECT email FROM waitlist WHERE feature = '…' AND invited_at IS NULL AND joined_at < 'YYYY-MM-DD';
```

Write to those by hand, then mark the same set (`joined_at` never changes, so the query picks the same rows):

```sql
UPDATE waitlist SET invited_at = 'YYYY-MM-DD' WHERE feature = '…' AND invited_at IS NULL AND joined_at < 'YYYY-MM-DD';
```

Anyone who joins today or later is left for the next round, the same way. Twelve months after it opens,
`DELETE FROM waitlist WHERE feature = '…'` (docs/PRIVACY.md). Each of these is `npx wrangler@4.173.1 d1 execute
sadim-crashes --remote --command "…"`.

Someone who writes to leave: an address may hold `'`, `$` or a backtick, so never paste it into `--command`. Put the
statement in a file with an editor, with every `'` in the address doubled, so `o'neil@example.org` becomes:

```sql
DELETE FROM waitlist WHERE email = 'o''neil@example.org';
```

Check the file holds exactly one quoted address, run it with `npx wrangler@4.173.1 d1 execute sadim-crashes --remote
--file leave.sql`, then delete the file.

The rate limit is about 5 tries an hour per connection, counted in the Worker isolate's memory and never stored.
Workers' Rate Limiting binding counts over 10 or 60 seconds only, so it cannot hold an hour; several isolates each keep
their own count, and `UNIQUE (email, feature)` keeps a repeat from adding rows. A join writes one row per feature, well
inside D1's 100,000 row writes a day.

## Deploy from CI (the normal way)

`.github/workflows/deploy-site.yml` runs on every push to `main` that changes `site/`, `worker/`, `updates/`, the
SShield server address in `settings/prefs.js`, the Sadim mark or the bundled faces; when a release `v*` is published;
once a day (04:17 UTC); and by hand from the Actions tab. It builds the site with `SITE_LIVE_DATA=1`, which reads the
published releases from GitHub's API with the job's read-only token and SShield's signed bundle from its server
(`site/lib/github.mjs`, `site/lib/shield.mjs`; a failed releases request stops the deploy, SShield's figures are
left out instead). Then it runs the site's and the Worker's tests, checks the D1 id, and runs
`npx wrangler@4.173.1 deploy`. A run started by a release checks out `main`, not the tag. It does nothing until the
owner does these steps, once:

1. Cloudflare dashboard, account `kimo`: My Profile, API Tokens, Create Token, template "Edit Cloudflare Workers", and
   add the permission Account, D1, Edit. Limit it to the account `kimo` (Account Resources) and no zones (Zone
   Resources: none needed for workers.dev).
2. GitHub, repository Settings, Environments, New environment `production`. Deployment branches and tags: Selected,
   add the branch `main` only (a run started by publishing a release runs on its tag, so its relay job starts the
   deploy again on `main`). Add the environment secret `CLOUDFLARE_API_TOKEN` (the token) and the environment variable
   `CLOUDFLARE_ACCOUNT_ID` (the `kimo` account's ID, shown on the account's Workers overview page).
3. Repository Settings, Secrets and variables, Actions, Variables: add `DEPLOY_ENABLED` with the value `true`.
4. Actions, Deploy site, Run workflow, on `main`. The site is then at `https://sadimbrowser.sqr.workers.dev/`.

To pause deploys, set `DEPLOY_ENABLED` to anything but `true`; the deployed version keeps serving.

## Deploy by hand

From a checkout of `main`, with Node 24:

```sh
node site/build.mjs
node --test site/tests/*.test.mjs
cd worker
node --test
npx wrangler@4.173.1 login        # once, as the kimo account
npx wrangler@4.173.1 deploy
```

`npx wrangler@4.173.1 dev` in `worker/` serves the same Worker and site at `http://127.0.0.1:8787` with a local D1,
without deploying anything; apply `schema.sql` to it first with `d1 execute sadim-crashes --local --file schema.sql`.

## Stop crash summaries

Set `CRASH_SUMMARY_ENABLED` to anything but `true` to stop the daily record. To stop the intake, deploy a Worker whose
`/crash/submit` answers `Discarded=...`; installs keep each report on the device as pending, and Firefox prunes them
later. Stopping updates is not here: `docs/RELEASING-UPDATES.md` section 7.

## Roll back the Worker

Workers keep the last 100 versions. Dashboard, `sadimbrowser`, Deployments, pick the previous version, Rollback; or
`npx wrangler@4.173.1 rollback` in `worker/`. Then revert the change on `main`, or the next deploy brings it back.

## Watch the free limit

The account's Worker requests per day: dashboard, account `kimo`, Workers and Pages, Overview; or Cloudflare's
GraphQL analytics, `workersInvocationsAdaptive` grouped by `date` and `scriptName`. Static asset requests are not in
these numbers and are not limited. Sadim's share is crash summaries and 404 pages only.

## A custom domain later

The website and the crash host can move to a domain with a deploy, but installs post crash summaries to the host
compiled into them (`mozconfigs/common`, `--with-crashreporter-url`), and the updater's links point at the website
(`settings/prefs.js`, `release.yml`). Ship a release with the new host first, and keep `sadimbrowser.sqr.workers.dev`
deployed for as long as an install with the old host may exist.
