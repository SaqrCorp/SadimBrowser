# Deployment

How Sadim's website, crash summary intake and paid features waitlist reach `https://sadim.saqrcorp.tech`. Status, 2026-12-11:
deployed from `main` by `deploy-site.yml`. Updates are not here: Sadim's updater reads static files on GitHub Releases
(`docs/RELEASING-UPDATES.md`). Why it is built this way: `docs/RELEASE_ENGINEERING.md` sections 4 and 10.

## What is deployed

One Cloudflare Worker, `sadimbrowser` (`worker/wrangler.toml`), on the account `kimo`, whose workers.dev subdomain is
`sqr` (owner's decision, 2026-12-11), with one D1 database, `sadim-crashes`. The account also runs `wasl`, `saqrtech`
and `icons`, and soon `nour` and `nour-ingest`; all of them share Workers Free's 100,000 Worker requests a day.

| Path | Answered by | Counts toward the daily limit |
| --- | --- | --- |
| Every file of the website (`/assets/`, `/.well-known/`, robots.txt, the sitemap, the icons, the manifests) | Static assets from `site/dist/` | No |
| Every page of the website, including `/` and `/update-log/` | `worker/src/index.js` first: on `sadimbrowser.sqr.workers.dev` a GET or HEAD answers 301 to the same path on `CANONICAL_ORIGIN` (`worker/src/moved.js`); otherwise the static page from `site/dist/` | Yes |
| `POST /crash/submit` (crash summaries users chose to send) | `worker/src/crash.js`, into D1 | Yes |
| `GET /crash/aggregate?day=YYYY-MM-DD` (read by `crash-summary.yml`) | `worker/src/crash.js`, behind `CRASH_READ_TOKEN` | Yes |
| `POST /waitlist/join` (the form on `/<lang>/waitlist/`) | `worker/src/waitlist.js`, into D1; a 303 to the static `/<lang>/waitlist/joined/` or `/<lang>/waitlist/retry/` | Yes |
| `GET /waitlist/confirm?t=`, `GET` and `POST /waitlist/leave?t=` (the links in the waitlist's emails) | `worker/src/waitlist.js`; a 303 to the static `/<lang>/waitlist/confirmed/`, `left/` or `expired/` (a one-click `POST` gets a 200) | Yes |
| `/waitlist/api/pending`, `/waitlist/api/sent`, `/waitlist/api/entries` (read by Wasl) | `worker/src/waitlist.js`, signed by Wasl's Ed25519 key; 404 without a good signature | Yes |
| Anything else | `worker/src/site.js`: the 404 page in one language (the path's `/ar/` or `/en/`, else the browser's, else English) | Yes |

The files listed in `run_worker_first` with `!` are served before the Worker runs; every other path runs it first. The `_headers` file in `site/dist/`
sets the security headers and cache lifetimes on static responses only (the pages' policy allows one connection, to
Wasl's origin from `hosts.wasl`, where `prefs.js` reads the panel under the header; deploy the site after Wasl serves
`/api/panels`, though without it the panel only stays hidden), so the Worker sets its own content security
policy on the 404 and leave pages, and `worker/src/index.js` adds SShield's baseline (`worker/src/headers.js`: HSTS,
`Cross-Origin-Opener-Policy`, frame and referrer rules, `Permissions-Policy`, a closed policy for text, JSON and
redirects) to every answer the Worker makes that does not set its own. `Cross-Origin-Resource-Policy: same-origin` is on
`/assets/` only, never on `/assets/social/` (link preview cards) or on the Worker's answers.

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
`true` (Settings, Secrets and variables, Actions, Variables). D1's free plan allows 100,000 row writes a day for the
whole database, which the waitlist shares, so `/crash/submit` bounds what one sender and one day can write
(`worker/src/crash.js`):

| Limit | Value | Past it |
| --- | --- | --- |
| One sender a minute (`PER_MINUTE`, the `CRASH_LIMIT` Rate Limiting binding in `wrangler.toml`) | 5 | 429 `Discarded=rate_limited` |
| One sender an hour (`PER_HOUR`, in the Worker isolate's memory) | 30 | 429 `Discarded=rate_limited` |
| Summaries counted a day (`DAY_SUMMARIES`, the `crash_days` table) | 10,000 | 429 `Discarded=daily_limit` until 00:00 UTC |
| New stack rows a day (`DAY_STACKS`) | 2,000 | 429 `Discarded=daily_limit` |
| One stack a day (`DAILY_CAP`) | 1,000 | 429 `Discarded=daily_limit` |

A summary costs two row writes and a new stack three, so a day's crash summaries write at most about 30,000 rows,
whatever the stacks. A 429 leaves the report pending on the device and the client sends it again later. A sender is
its connection's address cut to a bucket (the address for IPv4, the /64 network for IPv6, `worker/src/limit.js`),
held only in the isolate's memory or hashed before the binding counts it for a minute; no address, hash or bucket is
written to D1 or a log. Several isolates and Cloudflare locations keep their own counts, so a sender spread over
them gets more than these per-sender numbers; the daily caps hold either way. `deploy-site.yml` applies
`schema.sql`, which creates `crash_days`, before the Worker goes live.

## Paid features waitlist (owner, once)

The waitlist runs itself. This Worker keeps the list and sends no email. Wasl (`SaqrCorp/Wasl`) asks it for the
emails due, sends each from saqrcorp@gmail.com, tells it which went out, and shows every Saqr Tech app's list on its
`/admin` page. Nobody reads the list or writes to anyone by hand.

1. A sign-up stores one row per feature as `unconfirmed`, with a random 32-byte token for its links.
2. Wasl sends the confirm email ("confirm you want one email when <feature> opens") with the confirm and leave links.
   Only a confirmed row is emailed again. Joining again asks for a second confirm email once the first went out more
   than ten minutes ago: short enough that a lost or filtered email can be asked for again, long enough that a double
   click sends one email and not two. The ask is written to `waitlist_again`, and the job Wasl is handed carries its
   time as `dueAt`, because a job id alone would look to Wasl like the email it already sent.
3. When a feature ships, its pull request sets `open: true` in `waitlist/features.json`; once deployed, Wasl sends
   every confirmed row on that feature one "it is open" email and the row becomes `notified`.
4. The leave link's `GET` shows `/<lang>/waitlist/leave/` with one "Leave the waitlist" button and deletes nothing, so
   a mail provider's link scanner removes no one. The button's `POST`, and a mail program's one-click leave (RFC 8058,
   `List-Unsubscribe-Post`), delete every row for the address at once.
5. The daily Cron Trigger (`41 3 * * *`, `worker/wrangler.toml`) deletes rows still unconfirmed 7 days after their
   confirm email and notified rows 12 months after their email. A row whose confirm email has not gone out is never
   deleted, so sign-ups wait for Wasl's sender.

The API, every request signed by Wasl with the header `x-saqr-waitlist: <unix seconds>.<signature>`, the signature
Ed25519 in base64url over `"<METHOD> <path and query> <unix seconds> <sha256 hex of the body>"`:

| Request | Answer |
| --- | --- |
| `GET /waitlist/api/pending?limit=N` (default 50, at most 200) | `{app, jobs}`, oldest first; each job `id` (`confirm:<row>` or `open:<row>`), `kind`, `email`, `lang`, `feature`, `featureName` and `featureLink` in that language, `confirmUrl`, `leaveUrl` |
| `POST /waitlist/api/sent` with `{"ids": [...]}` (at most 500) | `{updated}`: confirm jobs get `confirm_mailed_at`, open jobs become `notified` |
| `GET /waitlist/api/entries` | `{app, features, counts, rows}`: counts per feature and state, and each row's address, feature, state and dates (no token) |

The Worker reads Wasl's public key, 32 raw bytes in base64url, from
`https://wasl.saqrcorp.tech/.well-known/saqr-waitlist-key` and keeps it an hour. It refuses a request more than 5
minutes from its clock and a signature it has seen (`waitlist_seen` in D1). Ed25519 signs the same message the same
way, so Wasl adds a random `n` query parameter to every request. Anything unsigned under `/waitlist/api/` is a 404, so
there is no secret on this side.

The tables live in the same D1 database. `deploy-site.yml` applies `schema.sql` to it on every deploy, before
`wrangler deploy`, with the same token (it has D1 Edit). Every statement is `CREATE ... IF NOT EXISTS`, so the crash
table and the rows already there are left alone; a worker test fails if a statement is not. There is no step by hand.

The rate limit is about 5 tries an hour per connection (its address cut to a bucket, the /64 for IPv6:
`worker/src/limit.js`), counted in the Worker isolate's memory and never stored.
Workers' Rate Limiting binding counts over 10 or 60 seconds only, so it cannot hold an hour; several isolates each keep
their own count, and `UNIQUE (email, feature)` keeps a repeat from adding rows. Neither bounds a flood of made-up
addresses from many connections (one IPv6 host has a new /64 for every try), so at most 1,000 sign-ups a day are kept
for everyone together (`DAY_JOINS`, the `waitlist_days` table, a count only); past it a sign-up gets the retry page
until 00:00 UTC. A join writes the day's count and four rows per feature (the row and its three indexes), and each
email one update: at most about 10,000 rows a day, beside the crash intake's 30,000, inside D1's 100,000 row writes a
day. The Cron Trigger is one of the account's five.

## The count page (public; the token adds the owner's detail)

`https://sadim.saqrcorp.tech/waitlist/count` says how many registered and nothing about who: the addresses on
the list, how many have a confirmed row, and the same per list. It is public because the number is not private:
no address, no channel, no per-day row, no script and no request of its own, so it is one HTML response.
`/<lang>/waitlist/count/` serves the same page on a language path.

With the secret set, the same route adds the owner's detail: the per-day rows for the last 14 days, the page
language split, and the channel each kept sign-up came from.

1. Optional: set the secret on the `kimo` account with `npx wrangler@4.173.1 secret put WAITLIST_COUNT_TOKEN`
   (32 characters or more; `openssl rand -base64 32` writes one). Without it the public page is served and `?t=`
   is ignored; with it, `?t=<token>` shows the detail. The comparison is a constant-time compare of SHA-256 digests.
2. The public page is cached at the edge for a minute (`cache-control: public, max-age=60`); the owner's view is
   `no-store`.
3. Cloudflare Access on `/waitlist/count` is the upgrade if the owner's detail ever needs to be behind a login.

A sign-up's channel is counted, not stored: the link's `?from=` tag (`src/waitlist.js` SOURCES) is added to
the page's form by the Worker (`tagged`), and a kept sign-up adds one to that day's count in
`waitlist_sources`. A tag outside the allowlist counts as `site`. The person's row never records the tag.

## Deploy from CI (the normal way)

`.github/workflows/deploy-site.yml` runs on every push to `main` that changes `site/`, `worker/`, `waitlist/`, `updates/`, the
Sadim mark or the bundled faces; when a release `v*` is published;
once a day (04:17 UTC); and by hand from the Actions tab. It builds the site with `SITE_LIVE_DATA=1`, which reads the
published releases from GitHub's API with the job's read-only token (`site/lib/github.mjs`; a failed releases
request stops the deploy). Then it runs the site's and the Worker's tests, checks the D1 id, applies `schema.sql` and runs
`npx wrangler@4.173.1 deploy --message "main <commit>, Actions run <id>"`. It does not request the live site afterwards
(Watch deploys and the Worker, below). Last, it sends IndexNow the pages whose `<lastmod>` in `sitemap.xml`
changed since the sitemap served before the deploy (`site/lib/indexnow.mjs`; every page when that could not be read).
Bing, Yandex, Naver and Seznam read IndexNow; Google does not, and reads `sitemap.xml`. The key is public and served at
`/<key>.txt`; the ping needs no account or secret and never fails the run. A run started by a release checks out
`main`, not the tag. It does nothing until the owner does these steps, once:

1. Cloudflare dashboard, account `kimo`: My Profile, API Tokens, Create Token, template "Edit Cloudflare Workers", and
   add the permission Account, D1, Edit. Limit it to the account `kimo` (Account Resources) and no zones (Zone
   Resources: none needed for workers.dev).
2. GitHub, repository Settings, Environments, New environment `production`. Deployment branches and tags: Selected,
   add the branch `main` only (a run started by publishing a release runs on its tag, so its relay job starts the
   deploy again on `main`). Add the environment secret `CLOUDFLARE_API_TOKEN` (the token) and the environment variable
   `CLOUDFLARE_ACCOUNT_ID` (the `kimo` account's ID, shown on the account's Workers overview page).
3. Repository Settings, Secrets and variables, Actions, Variables: add `DEPLOY_ENABLED` with the value `true`.
4. Actions, Deploy site, Run workflow, on `main`. The site is then at `https://sadim.saqrcorp.tech/`.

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

1. **Stop deploys first.** Set the repository variable `DEPLOY_ENABLED` to anything but `true`. The daily run (04:17
   UTC) and every push to the paths `deploy-site.yml` watches deploy `main` again, so without this a rollback lasts
   until the next run, at most a day, even with no new commit. Vercel does the same on its own: after an Instant
   Rollback, new pushes do not replace the rolled-back deployment until it is undone
   (https://vercel.com/docs/instant-rollback, read 2026-12-15).
2. **Roll back.** In `worker/`: `npx wrangler@4.173.1 rollback <version id> -m "<reason>"`, or dashboard,
   `sadimbrowser`, Deployments, the version, Rollback. `npx wrangler@4.173.1 deployments list` shows each version with its message, `main <commit>, Actions run
   <id>`, since 2026-12-15.
3. **Fix `main`**: revert or fix the change, set `DEPLOY_ENABLED` back to `true`, run Deploy site by hand, and open
   `/en/` and `/ar/` in a browser.

Cloudflare keeps the 100 most recent versions; older ones may be deleted after 30 days
(https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/, read 2026-12-15). Every
run makes a version, the daily one included: 20 deploys from 2026-12-13 to 2026-12-15, so 100 versions is about two
weeks at that pace. A rollback changes no binding and no data: D1 keeps its tables, which `schema.sql` only ever adds
to, so older code meets newer tables it does not read.

## Back up and restore the database

`sadim-crashes` holds the crash counts (`crash_counts`, `crash_days`; no personal data) and the waitlist
(`waitlist_entries`: email addresses; `waitlist_seen`; `waitlist_days`, a count a day). Its backup is D1 Time Travel: always on, at no cost, it
restores the database to any minute of the last 7 days on Workers Free (30 on Workers Paid). Nothing to set up
(https://developers.cloudflare.com/d1/reference/time-travel/, read 2026-12-15). It needs a database on D1's
production storage, which `sadim-crashes` is: Cloudflare's API gave `version: production`, created
2026-12-11T22:49Z, 4 tables, 94,208 bytes, on 2026-12-15 (`npx wrangler@4.173.1 d1 info sadim-crashes` shows the same).

To restore, from `worker/`, signed in as `kimo`:

```sh
npx wrangler@4.173.1 d1 time-travel info sadim-crashes          # note the current bookmark: it undoes the restore
npx wrangler@4.173.1 d1 time-travel restore sadim-crashes --timestamp=2026-12-15T10:00:00Z
npx wrangler@4.173.1 d1 execute sadim-crashes --remote \
  --command "SELECT day, summaries, stacks FROM crash_days ORDER BY day DESC LIMIT 3"
```

A restore overwrites the whole database in place and cancels the queries running at that moment. It also brings back
every waitlist row deleted after that minute, by the leave link or the daily prune, which `docs/PRIVACY.md` promises
stay deleted. So first save the waitlist as it is now, on the owner's computer:
`npx wrangler@4.173.1 d1 export sadim-crashes --remote --table waitlist_entries --no-schema --output waitlist-now.sql`.
After the restore, delete again every `waitlist_entries` row whose email and feature are not in that file, then delete
the file. To undo a restore, restore to the bookmark noted first.

Past 7 days: the daily public crash record on the `crash-data` branch already keeps the counts. To keep a copy of the
crash tables themselves, export only those, on the owner's computer:
`npx wrangler@4.173.1 d1 export sadim-crashes --remote --table crash_counts --table crash_days --output crashes-YYYY-MM-DD.sql`.
An export blocks other requests to the database while it runs
(https://developers.cloudflare.com/d1/best-practices/import-export-data/, read 2026-12-15). Do not export the
waitlist tables: a copy kept past the waitlist's deletion rules breaks them. Never put an export in this repository or
in an Actions artifact, which anyone can download from a public repository.

## Watch deploys and the Worker

Status, 2026-12-16. `deploy-site.yml` no longer requests the site after `wrangler deploy` (owner, 2026-12-16). The
saqrcorp.tech zone has Cloudflare's Bot Fight Mode on, which answers requests from data-centre addresses, GitHub's
runners included, with 403, and the free plan cannot exempt one path. A run is green when `wrangler deploy` succeeds;
check a deploy by opening `/en/`, `/ar/` and a missing path (the 404 page) in a browser, and `npx wrangler@4.173.1
deployments list` in `worker/` shows each version with its message, `main <commit>, Actions run <id>`. The sitemap
read before the deploy is refused the same way, so IndexNow is sent every page.

### Logs

`worker/wrangler.toml` sets Workers Logs explicitly (`[observability]`): on, with invocation logs off and query
strings removed. What is kept, for 7 days, on the `kimo` account: the lines `worker/src/` logs itself (a waitlist join
that could not be stored, Wasl's key not read, the daily prune's counts) and uncaught errors. What is not kept: a log
per request, which would hold the request's headers, the sender's address (`cf-connecting-ip`) among them, and its
query string, which for the waitlist's links is the row's token. Cloudflare turns logs on by default for Workers
made in the dashboard, with invocation logs
(https://developers.cloudflare.com/workers/observability/logs/workers-logs/, read 2026-12-15). Before this setting the
deployed Worker had none: its script settings read `observability: null` through Cloudflare's API on 2026-12-15, so
no log was kept and no error was seen. UNVERIFIED: whether a line the Worker logs or an uncaught error carries the
request's headers when invocation logs are off. Look once at one such event (dashboard, `sadimbrowser`, Observability) and, if it holds a
`cf-connecting-ip`, set `enabled = false` here and say so in this section.

Cost: Workers Free includes 0.5 GB of logs a day for the whole account, kept 7 days; past it Cloudflare stops taking
logs until 00:00 UTC and charges nothing (https://developers.cloudflare.com/observability/pricing/, read 2026-12-15).
Read them in the dashboard (`sadimbrowser`, Observability), or live with `npx wrangler@4.173.1 tail` in `worker/`.

Not watched by any of this: errors between deploys raise no alert. Cloudflare's Workers Issues can group failures and
send them to a webhook; that is an owner decision, not set up.

## Watch the free limit

The account's Worker requests per day: dashboard, account `kimo`, Workers and Pages, Overview; or Cloudflare's
GraphQL analytics, `workersInvocationsAdaptive` grouped by `date` and `scriptName`. Static asset requests are not in
these numbers and are not limited. Sadim's share is crash summaries and 404 pages only.

## A custom domain later

The website and the crash host can move to a domain with a deploy, but installs post crash summaries to the host
compiled into them (`mozconfigs/common`, `--with-crashreporter-url`), and the updater's links point at the website
(`settings/prefs.js`, `release.yml`). Ship a release with the new host first, and keep `sadimbrowser.sqr.workers.dev`
deployed for as long as an install with the old host may exist.
