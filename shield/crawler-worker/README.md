# SShield crawler Worker

SShield's crawler as a Cloudflare Worker, `sadim-shield-crawler`, on Workers' free plan and nothing else to pay for.
One Cron Trigger takes a few queued hosts, opens them in Cloudflare's own browser (Browser Run), judges each with the
same signals and rules as the command line crawler in `shield/crawler`, and keeps the result in D1. The design, the
limits with their sources and dates, and what is not verified are in `docs/SHIELD-DETECTION.md` section 10.4 and 12.

It never signs anything and holds no signing key. The daily publish job reads `/verdicts.txt` and signs it with the
rest of the bundle, as it does for every other list.

## What it does

```mermaid
flowchart LR
  A[feed job on GitHub: CT look-alikes, new phishing hosts] -->|POST /candidates| Q[(D1 queue)]
  R[report page: POST /report] -->|dangerous: priority 800| Q
  C[cron, every 4 hours] --> Q
  Q --> P[plain HTTP check: does it answer?]
  P --> B[Browser Run: one browser script, judged inside]
  B --> L[two checks 30 minutes apart, from two runs]
  L --> E[confirmed and unexpired hosts]
  E -->|GET /verdicts.txt, bearer token| S[shield-publish.yml signs it]
```

- **Budget.** `src/budget.mjs` keeps a counter per UTC day in D1 and never reserves more than 8 of the 10 free browser
  minutes. A run reserves its slice before it starts and settles the real time after; a run that is killed keeps its
  whole slice counted. A `429` "browser time limit" from the provider blocks the rest of the day.
- **CPU.** Pages are opened, read and judged inside the browser's own Worker. This Worker's 10 ms of CPU per run goes to
  the database. Certificates are read by the feed job on GitHub, not here.
- **Shared code.** `build/bundle.mjs` joins `shield/crawler/src/runner.mjs` and every file it imports, with the
  crawler's data files, into the one script Browser Run runs. Nothing is copied; a Node-only import stops the build.
- **Lifecycle.** `shield/crawler/src/lifecycle.mjs` is the command line's rule set: two separate checks at least 30
  minutes apart, 14 days of life, release after two clean checks. `src/entries.mjs` only moves entries between D1 and it.
- **Never listed.** The same guard as the command line (`shield/crawler/src/guard.mjs`): the allowlist, a protected
  brand's own site, a shared hosting suffix, a government or education suffix, an address.

## Endpoints

| Path | Who | What |
| --- | --- | --- |
| `GET /report` | everyone | The report page, Arabic first and then English. `?site=<host>` fills the host |
| `POST /report` | everyone | A report: a form post or JSON `{host, reason, token}`. See below |
| `GET /status` | everyone | Today's browser budget and the queue size. No host names |
| `GET /verdicts.txt` | bearer token | Confirmed, unexpired hosts, one per line: the `entries: "hosts"` format of `shield/sources.json` |
| `GET /verdicts.json` | bearer token | The same hosts with their evidence |
| `GET /reviews.json` | bearer token | "This site is safe" reports, for a person to read |
| `POST /candidates` | bearer token | Hosts from the feed job. At most 100 and 48 KB a call |
| `GET /state`, `PUT /state` | bearer token | The feed job's certificate log positions |

Token endpoints compare `SHIELD_CRAWLER_TOKEN` in constant time. With no token set they answer 401.

### Reports

- A report names a **bare host** (`example.com`). A scheme, path, query, fragment, user name, port or space is refused,
  never trimmed on the server. Nothing but the host is stored or logged.
- `dangerous` queues the host at priority 800 as a lead. The report is never evidence: the crawler visits the site and
  the two-check rule decides. An allowlisted host is not queued.
- `mistake` goes to the review list (at most 500 hosts). It never unblocks anything. If the crawler holds the host, it
  is checked again sooner (priority 900); any release comes only from two clean checks from two runs.
- Cloudflare Turnstile decides if a person sent it, and fails closed: no secret, a failed check, a wrong host or action,
  or a timeout means no report. The `Origin` header must be the Worker's own, and the body at most 4 KB.
- Each address may send 5 reports a day and the form 300. The address is kept only as an HMAC-SHA256 of the day and the
  address (an IPv6 address by its /64), keyed with `TURNSTILE_SECRET_KEY`, and the row is deleted after two days.

## Set it up once (a browser is enough)

1. **Cloudflare token.** Dashboard, My Profile, API Tokens, Create Token. Start from "Edit Cloudflare Workers" and add
   Account, D1, Edit. If the first deploy refuses the browser binding, add Account, Browser Rendering, Edit
   (**UNVERIFIED**: which permission the binding needs was not found in the documentation). Copy the token.
2. **Turnstile.** Dashboard, Turnstile, Add widget. Hostname `sadim-shield-crawler.sqr.workers.dev`, mode Managed. Copy the
   site key and the secret key.
3. **A random token.** In any browser, press F12, open Console and run `crypto.randomUUID()`. Copy the answer.
4. **GitHub.** Repository, Settings, Environments, `shield`:
   - secrets `CLOUDFLARE_API_TOKEN` (step 1), `SHIELD_CRAWLER_TOKEN` (step 3), `TURNSTILE_SECRET_KEY` (step 2);
   - variables (Settings, Secrets and variables, Actions, Variables) `CLOUDFLARE_ACCOUNT_ID`,
     `SHIELD_TURNSTILE_SITE_KEY` (step 2), and `SHIELD_CRAWLER_ENABLED` set to `true`.
5. **Run it.** Actions, "Deploy SShield crawler", Run workflow. Then "SShield crawler feed", Run workflow.
6. **Check.** Open `https://sadim-shield-crawler.sqr.workers.dev/status`.

Nothing is installed on your computer.

## Using it from `shield-publish.yml`

The Worker's list is a source like the others. Two additions, neither made here:

1. In `shield/sources.json`, a source (the fields the other sources carry, the licence being Sadim's own):

   ```json
   {
     "id": "crawler-dangerous",
     "title": "SShield crawler",
     "category": "dangerous",
     "trusted": false,
     "entries": "hosts",
     "url": "https://sadim-shield-crawler.sqr.workers.dev/verdicts.txt",
     "tokenEnv": "SHIELD_CRAWLER_TOKEN",
     "optional": true,
     "source": "https://github.com/SaqrCorp/SadimBrowser/tree/main/shield/crawler-worker",
     "licence": "MPL-2.0",
     "licenceUrl": "https://github.com/SaqrCorp/SadimBrowser/blob/main/LICENSE"
   }
   ```

   `shield/tools/fetch.mjs` sends the token as `Authorization: Bearer`, and with `optional` a Worker that is down or
   not deployed yet gives an empty list for that build instead of stopping it. `shield/tools/dangerous.mjs` still
   cleans the list against the allowlist.

2. In the step that runs `node shield/tools/fetch.mjs lists`, pass the token:

   ```yaml
   env:
     SHIELD_CRAWLER_TOKEN: ${{ secrets.SHIELD_CRAWLER_TOKEN }}
   ```

   The `build` job has no `environment`, so it cannot read the `shield` environment's secrets. Either also save
   `SHIELD_CRAWLER_TOKEN` as a repository secret, or fetch the list in a job that has `environment: shield` and hand it
   on as an artifact.

## Run the tests and the Worker by hand

```sh
cd shield/crawler-worker
npm test                                  # joins the browser script, then node --test
npx wrangler@4.173.1 d1 create sadim-shield-crawler
npx wrangler@4.173.1 d1 migrations apply sadim-shield-crawler --remote
npx wrangler@4.173.1 deploy
```

`wrangler dev` cannot run the browser script locally; Browser Run needs `--remote`. Tests use `node:sqlite` as a stand-in
for D1 and fake the browser binding, so they touch no network; the joined script is also run against a real headless
Chromium when `shield/crawler` has its package installed.

## Files

| Path | What |
| --- | --- |
| `src/index.mjs` | The router and the `scheduled` handler |
| `src/run.mjs` | One scheduled run: lease, budget, queue, preflight, browser, lifecycle, export |
| `src/browser-run.mjs` | The call to Browser Run, and the session is always closed |
| `src/budget.mjs`, `src/schedule.mjs`, `src/limits.mjs` | The daily counter, the UTC day and runs left, and every number in one place |
| `src/queue.mjs`, `src/candidates.mjs`, `src/preflight.mjs` | The queue, `POST /candidates`, and the plain HTTP "is it alive" check |
| `src/entries.mjs` | D1 and the shared lifecycle, and the stored export |
| `src/report.mjs`, `src/page.mjs`, `src/hosts.mjs` | The report form |
| `build/bundle.mjs` | Joins the shared files into the browser script (`src/generated/`, not committed) |
| `tools/feed.mjs` | The job that reads CT logs and the feed and pushes candidates |
| `migrations/` | The D1 schema |
