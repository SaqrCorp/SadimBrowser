# Launch runbook: moving Sadim to Saqr Tech's own domain

What to do in this repository on the day the owner registers the company and buys a domain. `DOMAIN` stands for
that domain (for example `DOMAIN = saqr.example`); nothing here names a real one. Until that day nothing changes:
every value below defaults to today's free hosts.

Status, 2026-12-13: no domain, no zone, the company is not registered. Prices and limits were read on that date;
re-check each source before relying on it.

## Status, 2026-12-15: saqrcorp.tech

Saqr Tech bought `saqrcorp.tech` (owner, 2026-12-15). The zone is on the `kimo` account, waiting for the .tech
registry to serve its nameservers. The company is not registered yet, so `operator` stays the trade name. The rewrite
of section 5, step 6 is done on the branch `iiGreenFOXYT/move-to-saqrcorp-tech`, to merge once the zone is live and the
custom domains answer:

| Key | Value now | Who serves it |
| --- | --- | --- |
| `hosts.site`, `hosts.crash` | `sadim.saqrcorp.tech` | Worker `sadimbrowser`, custom domain |
| `hosts.wasl` | `wasl.saqrcorp.tech` | Worker `wasl`, custom domain |
| `hosts.saqrId` | `id.saqrcorp.tech` | Worker `id`, custom domain |
| `hosts.icons` | `icons.saqrcorp.tech` | Worker `icons`, custom domain |
| `hosts.nour` | `search.nourengine.workers.dev`, unchanged | Nour's own account |
| `hosts.shield`, `hosts.shieldReport` | `shield.saqrcorp.tech`, `shield-report.saqrcorp.tech` (2026-12-20, below) | Custom domains on `kimo`; the workers.dev hosts keep answering |
| `family.company` | `saqrcorp.tech` | Worker `saqrtech`, custom domain |
| `family.nour` | `nour.saqrcorp.tech` | A forwarding Worker on `kimo` to Nour's own host; links for people only |
| `family.sshield` | `sshield.saqrcorp.tech` | A forwarding Worker on `kimo` to SShield's page |
| `family.community` | `community.saqrcorp.tech` | Worker `community`, custom domain |
| `contact`, `securityContact` | `hello@saqrcorp.tech`, `security@saqrcorp.tech` | Email Routing to the owner's inbox; mail is still sent from `saqrcorp@gmail.com` |

Nour behind a forwarder, not a redirect (section 3 planned a Single Redirect). Builds keep calling
`search.nourengine.workers.dev` for search, suggestions, the new tab's weather and the news, for three reasons:

- Suggestions are fetched on every keystroke. Through `nour.saqrcorp.tech` each one is a request to the forwarder
  on `kimo` and another to Nour, so every keystroke counts twice against the Workers Free plan's 100,000 requests a
  day, and the forwarder's share comes out of the quota `kimo`'s other Workers (the site, Wasl, Saqr ID, Community,
  the company site, icons) share (https://developers.cloudflare.com/workers/platform/limits/, read 2026-12-15).
- The weather is placed by `request.cf` (city, latitude, longitude; Nour's `worker/src/home/here.ts`). A subrequest
  from a Worker in one zone to another zone arrives from Cloudflare's Worker address `2a06:98c0:3600::103`
  (https://developers.cloudflare.com/fundamentals/reference/http-headers/, read 2026-12-15), so `request.cf` would
  describe the forwarder's connection, not the reader's. The `x-saqr-client-ip` header restores the address for rate
  limits, not the place.
- Nour's per-address limits (search, suggestions) would see one address for every forwarded reader until Nour trusts
  `x-saqr-client-ip` under the `CF-Worker` check below.

`CF-Worker`, as read in Cloudflare's documentation on 2026-12-15 (same page): Cloudflare adds it to every Worker
subrequest made with `fetch()`, set to the name of the zone that owns the Worker making it, so a subrequest from the
forwarder on `nour.saqrcorp.tech` carries `CF-Worker: saqrcorp.tech`. The page says WAF rules should match
`cf.worker.upstream_zone` instead, since WAF runs before the header is added. It does not say in so many words that
a Worker cannot set the header itself; a target that trusts `x-saqr-client-ip` only when `CF-Worker` is
`saqrcorp.tech` relies on Cloudflare setting it. Sadim's own Worker needs none of this: `sadim.saqrcorp.tech` is a
custom domain on `sadimbrowser`, so `cf-connecting-ip` is still the sender (`worker/src/limit.js`).

Not moved: the waitlist emails' sender, SShield's list server and report page, the update files on GitHub Releases,
and `operator` (section 5, step 11). Since 2026-12-16 every page on the old host answers 301 to the same path and
query on `sadim.saqrcorp.tech` (section 6); crash summaries, the waitlist, its API and the files keep answering there.

## Status, 2026-12-20: our products on our own domains

The owner's rule, in his own words: a product of Saqr Tech's that ships inside Sadim ships on its own domain, never on a
`workers.dev` or any other hosting-issued address, and the same for anything else Sadim needs from Saqr Tech's products.
That overrides the 2026-12-15 decision to keep SShield's list server and report page on `kimo`'s workers.dev subdomain.
Nour's endpoints do not move yet, and cannot from this repository: section 3's reasons still hold, and they are measured
below.

| Key | Value | Served by | Called by |
| --- | --- | --- | --- |
| `hosts.shield` | `shield.saqrcorp.tech` | Worker `sadim-shield`, custom domain on the `saqrcorp.tech` zone | SShield's list updates in new builds; `sadim-shield.sqr.workers.dev` keeps answering for installed ones |
| `hosts.shieldReport` | `shield-report.saqrcorp.tech` | Worker `sadim-shield-crawler`, custom domain | The warning page's "report a mistake" link in new builds; the old host keeps answering and 301s `/report` once `canonical.reportURL` is set |

`workers_dev = true` stays on both Workers. A custom domain is an addition, not a move: every installed build keeps
reading the address it shipped with, which is the whole reason the old host is kept for good (section 8).

The order is not optional, and step 3 is what makes the pref change safe:

1. In SaqrCorp/SShield-Extended, give each Worker its canonical route, which is what attaches the domain on the next
   deploy (`wrangler.toml` for the lists, `crawler-worker/wrangler.toml` for the report page; the shield's own
   `test/hosts.test.mjs` requires the route and `custom_domain = true` before `server.json` may name a canonical
   address):

   ```toml
   routes = [{ pattern = "shield.saqrcorp.tech", custom_domain = true }]
   ```

   Merge it. Its own `test/hosts.test.mjs` refuses a canonical address whose Worker has no route, so the two land
   together.
2. In this repository: `node scripts/sync-sshield.mjs <commit>` copies the routes into `shield/` and bumps
   `shield/upstream.json`; merge that too. The bundle is published from this repository, so the next `Publish SShield
   bundle` run deploys `shield/wrangler.toml` with the route and attaches `shield.saqrcorp.tech`, and the next crawler
   deploy attaches `shield-report.saqrcorp.tech`; Cloudflare writes both DNS records and certificates.
3. Check both hosts answer what the old ones answer, byte for byte:
   `curl -sI https://shield.saqrcorp.tech/manifest.json` and `curl -s "https://shield-report.saqrcorp.tech/verdicts.txt"`.
   A host that resolves but answers 404 is not attached.
4. The pref (`sadim.shield.server`, `sadim.shield.dangerous.reportURL`) is in this same branch, and the crawler
   already moves `GET /report` to the canonical host with a 301 once `canonical.reportURL` is set: a build cut after
   step 3 has both, and one cut before it must not be released.

Until step 3 passes, no build should carry the pref: a build whose `sadim.shield.server` does not resolve has no lists, and a
blocker with no lists is worse than a list server on a hosting address.

Nour stays where it is. `nour.saqrcorp.tech` is a forwarder, and Nour's `GET /api/v1/here` takes the visitor's place from
`request.cf`, which the forwarder replaces with its own address; measured 2026-12-20, the same request answered
`West Pasco` on `nour.saqrcorp.tech` and `Boardman` on `search.nourengine.workers.dev`. It ignores `?city=`, `?lat=`/
`?lon=` and every forwarded header tried (`x-saqr-client-ip`, `x-forwarded-for`, `cf-ipcity`), so no forwarder and no
client change can give it the reader's place: the fix is in SaqrCorp/NourSearch, and the domain belongs on the same
account as the zone. Suggestions are a second reason, section 3.

## 1. What is hosted where today

| Host today | What it serves for Sadim | Cloudflare account | Called by installed builds? |
| --- | --- | --- | --- |
| `sadimbrowser.sqr.workers.dev` | Worker `sadimbrowser` (`worker/`): the website (`site/`, static assets), the 404 page, `/crash/submit` (opt-in crash summaries, D1 `sadim-crashes`), `/crash/aggregate` (read by `crash-summary.yml`), the waitlist pages and its signed API for Wasl | `kimo`, subdomain `sqr` | Yes: `/crash/submit` is compiled in (`mozconfigs/common`); the download, update log and backup pages are default prefs |
| `search.nourengine.workers.dev` | Nour: results page, suggestions, `/api/v1/here` (the new tab's weather), `/api/v1/search` (the optional news) | Nour's own account, subdomain `nourengine` | Yes: `search/nour.json` and two prefs |
| `wasl.sqr.workers.dev` | The Wasl gateway the built-in add-on talks to; the waitlist key the site Worker fetches; the words of the website's panel (`/api/panels`, read by the pages from `hosts.wasl`) | `kimo` | Yes: `DEFAULT_SERVER` in the add-on |
| `id.sqr.workers.dev` | Saqr ID, Wasl's accounts on their own site: where Sadim signs in (`/connect`, `/api/auth/connect/token`) and Settings' offer of its `/signout` page | `kimo` (Wasl's runbook) | Yes: `SAQR_ID_ORIGIN` in the add-on |
| `sadim-shield.sqr.workers.dev` | Worker `sadim-shield`: SShield's signed bundles (`manifest.json`, `emergency.json`, `files/`) | `kimo` | Yes: pref `sadim.shield.server` |
| `sadim-shield-crawler.sqr.workers.dev` | The crawler Worker: the "report a mistake" page (Turnstile widget "SShield report form") and the verdicts list | `kimo` | Yes: pref `sadim.shield.dangerous.reportURL` |
| `icons.sqr.workers.dev` | Saqr Icons' catalogue, named only in licence notices and comments; icons are fetched from GitHub at a pinned commit, never from this host | `kimo` | Only as a link on about:license |
| `github.com/SaqrCorp/SadimBrowser/releases` | Installers, update files (`patches/0030`), MARs | GitHub | Yes, and it does not move |

Updates come from GitHub Releases, so the domain changes nothing about how builds update. That matters: the updater
is what moves every installed build onto the new hosts (section 7). Nour and SShield keep their hosts (section 3).

## 2. The one place

`launch/hosts.json` holds every public host Sadim uses, the contact address and the operator's name:

| Key | Default | Used for |
| --- | --- | --- |
| `hosts.site` | `sadimbrowser.sqr.workers.dev` | Website, download and update log pages, canonical links (`site/lib/pages.mjs` `SITE`) |
| `hosts.crash` | `sadimbrowser.sqr.workers.dev` | Only `<host>/crash`: the crash reporter's URL, so the intake can move apart from the site |
| `hosts.nour` | `search.nourengine.workers.dev` | Search, suggestions, weather, news |
| `hosts.wasl` | `wasl.sqr.workers.dev` | The Wasl add-on's default gateway, the waitlist key |
| `hosts.saqrId` | `id.sqr.workers.dev` | Saqr ID, where the browser signs in (`SAQR_ID_ORIGIN` in the add-on) |
| `hosts.shield` | `sadim-shield.sqr.workers.dev` | SShield's list server |
| `hosts.shieldReport` | `sadim-shield-crawler.sqr.workers.dev` | SShield's report page and verdicts |
| `hosts.icons` | `icons.sqr.workers.dev` | Saqr Icons' attribution link |
| `family.company`, `family.sshield` | `saqrtech.sqr.workers.dev`, `secure.sshield.workers.dev` | The website's footer and header links to Saqr Tech's other sites (`site/lib/pages.mjs` `FAMILY`). They move with their own repositories, so the two hosts are also in `allowed` and `rewrite` leaves them alone |
| `family.community` | `community.sqr.workers.dev` | Saqr Tech Community, the forum and help centre: the footer's Help links to Sadim's help articles, forum and ideas (`site/lib/pages.mjs` `HELP`). Its public address is on `kimo` (subdomain `sqr`), like `family.company`; it is also in `allowed`, so `rewrite` leaves it alone. It moves with the other `sqr` hosts on domain day: once Community answers on `community.DOMAIN`, change it here and in `allowed`, by hand |
| `contact` | `saqrcorp@gmail.com` | Security reports, code of conduct, privacy page |
| `operator.en`, `operator.ar` | `Saqr Tech`, «صقر تك» | The legal name, once registered, in the places listed in `operatorPlaces` |

The values stay literal where Firefox needs them literal (prefs, a mozconfig, the search config, an add-on constant,
tests, Markdown). `scripts/launch-hosts.py` keeps them in step with the file:

- `python3 scripts/launch-hosts.py check` lists every literal use of each value, file and line, and fails when a
  host under a `watch` suffix (`workers.dev`, `gmail.com`) is not declared, or an operator place is missing.
  `security.yml` runs it, with its tests in `tests/launch/`, on every pull request that changes code. A pull
  request that changes only documentation does not run it; the next code pull request does.
- `python3 scripts/launch-hosts.py rewrite --to NEW.json [--dry-run]` replaces the old values with NEW's in every
  tracked file except `skip`: `samples` (tests that use a host only as sample data), `keep` (files that must list
  the old host too) and `upstream` (SShield's copy, changed in SaqrCorp/SShield-Extended, then synced). Hosts written
  with escaped dots in a test's regular expression move too. It then writes NEW as `launch/hosts.json` with the old
  hosts added to `allowed`.

No patch carries a host. The operator places are the installer's `CompanyName` (`branding/sadim/branding.nsi`, the
uninstall entry's publisher through `patches/0027`), the programs' company and copyright (`patches/0005`,
`scripts/check-package-names.py`, `scripts/sadim-sfx.py`), `.github/GOVERNANCE.md` and `extensions/wasl/NOTICE`.
The interface's vendor name (`-vendor-short-name` in `branding/sadim/locales/*/brand.ftl`) is the trade name and
stays «صقر تك» / Saqr Tech after registration. No Arabic operator place exists yet; `operator.ar` is ready for the
first one.

## 3. The host plan

First level subdomains only, so Universal SSL covers them on the Free plan. Sadim's own custom domains are
`sadim.DOMAIN` (Worker `sadimbrowser`) and `icons.DOMAIN`; Wasl's follows Wasl's runbook.

| Today | After | Kind | Old host after the switch |
| --- | --- | --- | --- |
| `sadimbrowser.sqr.workers.dev` | `sadim.DOMAIN` | Pages and endpoints on one Worker | Keeps serving every endpoint and file; pages answer 301 to `sadim.DOMAIN` since 2026-12-16 (section 6) |
| `sadimbrowser.sqr.workers.dev/crash` | `sadim.DOMAIN/crash` | Endpoint compiled into builds | Keeps answering, never redirects |
| `search.nourengine.workers.dev` | unchanged (`hosts.nour`) | Endpoints baked into builds | Stays the host builds call; `nour.DOMAIN` is only a redirect to it |
| `wasl.sqr.workers.dev` | `wasl.DOMAIN` | API baked into the add-on | Keeps answering (Wasl's runbook) |
| `id.sqr.workers.dev` | Saqr ID's host in Wasl's runbook | Sign-in pages and token endpoint baked into the add-on | Keeps answering (Wasl's runbook) |
| `sadim-shield.sqr.workers.dev` | unchanged (`hosts.shield`) | Lists baked into builds | Stays the host builds call |
| `sadim-shield-crawler.sqr.workers.dev` | unchanged (`hosts.shieldReport`) | Page opened by builds | Stays the host builds call |
| `icons.sqr.workers.dev` | `icons.DOMAIN` | Pages | Keeps serving (links in shipped about:license) |
| `saqrcorp@gmail.com` | `security@DOMAIN` in `.github/SECURITY.md`, `hello@DOMAIN` elsewhere | Contact | Keep reading the old inbox |

Owner's decision, 2026-12-13: Nour and SShield stay on their own Cloudflare accounts, behind free redirects. No
`shield.DOMAIN` or `shield-report.DOMAIN` custom domain: `hosts.shield`, `hosts.shieldReport` and `hosts.nour` in
`launch/hosts.json` stay on workers.dev, and so does every URL a build calls for them. On the `DOMAIN` zone, Single
Redirects (free, 10 per zone on the Free plan, https://developers.cloudflare.com/rules/url-forwarding/) send
`nour.DOMAIN` to `search.nourengine.workers.dev` and `sshield.DOMAIN` to SShield's page, each set in that product's
runbook. A redirect host may appear in a link for people (the website), never in a pref, the search configuration or
any other URL baked into Sadim.

## 4. Before domain day

1. **Register the domain.** The zone goes in the `kimo` account, which runs `sadimbrowser`, `icons` and `wasl`: a
   custom domain needs the zone in the Worker's own account. The likely path is the GitHub Student Developer Pack:
   Name.com gives one free domain for one year, from 25 or more extensions including .dev and .app
   (https://education.github.com/pack,
   https://www.name.com/support/articles/360036364834-signing-up-for-github-student-developer-pack). Re-check both
   pages before acting. .dev and .app are on the HSTS preload list, so HTTPS only, which Universal SSL covers.
   1. Claim the free domain at Name.com through the Student Pack's link.
   2. Turn off auto-renew at Name.com, so no card is charged at Name.com's renewal price after year one.
   3. In Cloudflare `kimo`, Add a site, the domain, Free plan. Cloudflare shows two nameservers.
   4. At Name.com, turn off DNSSEC if it is on, then replace Name.com's nameservers with Cloudflare's two. Wait for
      the zone to show Active, then turn on DNSSEC in Cloudflare and add its DS record at Name.com.
   5. Optional, after 60 days (no transfer within 60 days of registration,
      https://developers.cloudflare.com/registrar/faq/): transfer to Cloudflare Registrar so renewals are at cost. The
      transfer adds one paid year at Cloudflare's price (check https://pricing.registrar.cloudflare.com/). Unlock the
      domain and take the auth code at Name.com.
   6. Before the free year ends, transfer or renew; with auto-renew off the domain lapses otherwise. Set a calendar
      reminder 60 days before expiry.

   The registrant of a Student Pack domain is the owner as a person. Changing it to the company later is a Change of
   Registrant, which starts a new 60-day transfer lock: transfer first, or accept the lock.

   Alternative: buy the domain on Cloudflare Registrar in `kimo` (about $11.17 a year for `.com`, at cost,
   https://pricing.registrar.cloudflare.com/). Cost either way: $0 the first year with the Student Pack, then the
   renewal (at cost after a transfer to Cloudflare). The zone on the Free plan is $0.
2. **Nour: a free redirect** (owner, 2026-12-13). Nour stays on its own account, so `nour.DOMAIN` is a Single
   Redirect on `kimo`'s `DOMAIN` zone to `https://search.nourengine.workers.dev/`, path and query kept, set in
   SaqrCorp/NourSearch's runbook. Builds keep the workers.dev search, suggestion, weather and news URLs, so the new
   tab's weather still sees the reader's own connection. Considered and not taken now: moving Nour to `kimo`
   (`kimo`'s 5 Cron Triggers and 100,000 requests a day are shared, and Nour alone would exceed the crons), a proxy
   Worker (it breaks the client address, rate limits and Turnstile and `Origin` checks), a second domain (a second
   registration). Later, the owner's choice: a custom domain needs the zone on Nour's account, so a move to `kimo` or
   a second domain there.
3. Agree the final hosts with the Wasl, Nour and SShield repositories' runbooks, then copy `launch/hosts.json` to a
   file outside the repository (for example `/tmp/hosts-new.json`) and write the new values in it: `site`, `crash`,
   `wasl`, `saqrId` (Saqr ID's host from Wasl's runbook), `icons` and `contact`. `nour`, `shield` and
   `shieldReport` keep their values. Add `DOMAIN` to its `watch` list.

## 5. Domain day, in order

1. **Zone.** The `DOMAIN` zone is Active in `kimo` on the Free plan (section 4, step 1). Turn on Email Routing and
   DMARC Management (both free, https://developers.cloudflare.com/email-routing/).
2. **Email.** Email Routing: `hello@`, `security@`, `privacy@` and `legal@DOMAIN` forward to the owner's verified
   inbox. Email Routing adds its MX and SPF records. Sadim sends no email itself; the waitlist emails are sent by
   Wasl, so the sending domain (`mail.DOMAIN` with Resend's SPF and DKIM records; Resend Free is 3,000 emails a
   month, 100 a day, https://resend.com/pricing) is set up in Wasl's runbook.
3. **Workers custom domains** (free, https://developers.cloudflare.com/workers/configuration/routing/custom-domains/):
   Workers and Pages, the Worker, Settings, Domains and Routes, Add, Custom domain:
   `sadimbrowser` on `sadim.DOMAIN`, `icons` on `icons.DOMAIN`, `wasl` on `wasl.DOMAIN` (Wasl's runbook). No
   custom domain for `sadim-shield` or `sadim-shield-crawler` (section 3). Cloudflare makes the DNS record and the
   certificate. Never set `workers_dev = false` on any of them (section 7). To keep it in code instead, add
   `routes = [{ pattern = "sadim.DOMAIN", custom_domain = true }]` to `worker/wrangler.toml`; the
   `CLOUDFLARE_API_TOKEN` of its deploy then needs access to the `DOMAIN` zone.
4. **Turnstile.** Unchanged: the "SShield report form" widget keeps its workers.dev hostname, because the report page
   keeps its host.
5. **SShield.** Nothing to sync. SShield-Extended keeps `server` and `reportURL` on workers.dev and its `canonical`
   values empty; its runbook adds `sshield.DOMAIN` as a redirect for people. The signing key does not change.
6. **Rewrite.** On a branch: `python3 scripts/launch-hosts.py rewrite --to /tmp/hosts-new.json --dry-run`, read the
   list, then run it without `--dry-run`, then `python3 scripts/launch-hosts.py check`.
7. **By hand, after the rewrite:**

   | File | Edit |
   | --- | --- |
   | `newtab/tippytop/sites.json` | Add `wasl.DOMAIN` to `domains`, keeping the old hosts (the tile icons); `nour.DOMAIN` redirects to the host already listed |
   | `.github/SECURITY.md` | The contact becomes `security@DOMAIN` (the rewrite wrote the general contact) |
   | `docs/PRIVACY.md` (the waitlist sender, English and Arabic), `docs/DEPLOYMENT.md` | The address Wasl really sends from |
   | `launch/hosts.json` | `DOMAIN` in `watch`, if not done in step 3 of section 4; `family.community` and its `allowed` entry to `community.DOMAIN`, once Saqr Tech Community answers there |
   | `docs/NETWORK.md` | Check each moved row still says what the build does |
   | `site/` | `security.txt` (section 6) |

   What the rewrite changes, so a reviewer knows what to expect (paths from `check`): the crash URL in
   `mozconfigs/common` and the read URL in `crash-summary.yml`; in `settings/prefs.js` the download, update log,
   About and backup pages; the add-on's `DEFAULT_SERVER`, `SAQR_ID_ORIGIN` and its example address in both
   languages; `SITE` in `site/lib/pages.mjs`; the update log URL in `release.yml` and `updates/channels.json`;
   `WASL_KEY_URL` in `worker/src/waitlist.js`; the waitlist links in `waitlist/features.json`; the icon notices
   (every generated icon's header and the sync scripts together, so the Generated files check still matches);
   `README.md`, the docs, and the tests that pin a moved value (for example `site/tests/build.test.mjs`). It leaves
   Nour's and SShield's URLs alone: `sadim.shield.server`, `sadim.shield.dangerous.reportURL`,
   `sadim.home.here.endpoint`, `sadim.home.news.endpoint`, `search/nour.json`, `scripts/check-nour.sh`,
   `scripts/setup-release.sh`'s crawler host and the tests that pin them.

   The Wasl add-on needs no permission change: its manifest asks for `<all_urls>` and its panel's CSP names no
   network host, so only `DEFAULT_SERVER` and `SAQR_ID_ORIGIN` move. The gateway's side (Saqr ID's sign-in pages,
   allowed origins and the waitlist API's caller) is in Wasl's runbook.
8. **Merge and deploy.** Merge the pull request; `deploy-site.yml` deploys the site with the new `SITE` (both hosts
   serve the same build). Check section 8.
9. **Ship a build.** `release.yml` on `dev`, then `beta`, then `release` (`docs/RELEASING.md`). Only builds made
   after the merge carry the new crash and Wasl hosts.
10. **Search Console and Bing.** Add `DOMAIN` as a Domain property in Google Search Console (DNS TXT record in the
    zone) and import it into Bing Webmaster Tools. Both free (https://search.google.com/search-console,
    https://www.bing.com/webmasters). The site has no sitemap yet; its `robots.txt` allows everything.
11. **SignPath.** Apply to SignPath Foundation (free for open source, https://signpath.org/terms) with
    `https://sadim.DOMAIN/` as the homepage and `hello@DOMAIN` as the contact. The certificate is issued to SignPath
    Foundation, so Windows shows "SignPath Foundation" as the publisher, not the operator; the operator value fills
    the file details and the uninstall entry's publisher (section 2). After registration, set `operator.en` and
    `operator.ar` in a new config and run the rewrite again.

## 6. Redirects and security.txt

- **Pages** (owner, 2026-12-16). `worker/wrangler.toml` runs the Worker first for every path but the static files
  (`run_worker_first`), and `worker/src/moved.js` answers a GET or HEAD for a page on `sadimbrowser.sqr.workers.dev`
  with a 301 to the same path and query on `CANONICAL_ORIGIN` (`[vars]`), cached an hour; the Worker hands every
  other page to the assets. Only that host moves, so nothing loops. Never moved, on any method: `/crash/`,
  `/waitlist/join`, `/waitlist/confirm`, `/waitlist/leave`, `/waitlist/api/`, `/.well-known/`, `/assets/` and any
  file (robots.txt, the sitemap, the icons, the manifests), and every method but GET and HEAD. Old builds' links
  (download page, update log, About, the update XML's details) land on the same page on the new host; the fragment
  (`#download`) is kept by the browser. Every page view on either host counts against the 100,000 Worker requests a
  day (https://developers.cloudflare.com/workers/platform/limits/); the files do not. Rollback: set
  `CANONICAL_ORIGIN = ""` and deploy.
- **Endpoints never redirect**: `/crash/submit` (a redirected POST is not reliably resent; UNVERIFIED for Firefox's
  crash reporter, so do not rely on it), SShield's lists, Nour's search, suggestions and `/api/v1/here`, the Wasl
  API, the waitlist API. No build calls `nour.DOMAIN` or `sshield.DOMAIN`: they are redirects for people (section 3).
- **security.txt** (RFC 9116, https://www.rfc-editor.org/rfc/rfc9116): serve `/.well-known/security.txt` on
  `sadim.DOMAIN` with `Contact: mailto:security@DOMAIN`,
  `Contact: https://github.com/SaqrCorp/SadimBrowser/security/advisories/new`, `Expires` within a year,
  `Preferred-Languages: en, ar` and `Canonical`. It is a file written by `site/build.mjs`; check that the deploy
  uploads the `.well-known` folder (UNVERIFIED for Workers static assets).

## 7. What must keep the old host, and why

Installed builds keep calling the hosts baked into them: the crash URL is compiled in; the download and update log
pages are defaults in the build; the Wasl gateway is a constant in the built-in add-on. Nour's and SShield's URLs do
not move at all (section 3). A build only learns the new hosts by updating, and the
updater is on github.com, which does not move, so updates keep flowing to every build. Default prefs, the search
configuration and the add-on's default are read from the new build after an update (a user who typed their own Wasl
server or changed a pref keeps their own value); verify that on the first update with the new hosts.

| Old host | Must keep serving | For how long |
| --- | --- | --- |
| `sadimbrowser.sqr.workers.dev` (`/crash/submit`, pages) | Crash summaries from old builds; their download, update log and backup links | Until no build older than the first release with the new hosts is in use |
| `wasl.sqr.workers.dev` | The add-on in old builds | Same |
| `id.sqr.workers.dev` | The sign-in in old builds | Same |
| `icons.sqr.workers.dev` | about:license links in old builds | Same |
| `search.nourengine.workers.dev` | Search, suggestions, weather and news of every build, and the target of `nour.DOMAIN` | For good: it is still the host (section 3) |
| `sadim-shield.sqr.workers.dev` | List updates of every build; without it their blocking lists go stale | For good |
| `sadim-shield-crawler.sqr.workers.dev` | The report page linked from every build's warning page | For good |

Sadim sends no telemetry, so "no longer in use" cannot be measured. The workers.dev hosts cost nothing to keep, so
keep `workers_dev = true` on every Worker for good, and review once a year.

## 8. Verify after the switch

```sh
curl -sI https://sadim.DOMAIN/en/ | head -1                         # 200
curl -s https://sadim.DOMAIN/en/ | grep -o 'rel="canonical" href="[^"]*"'   # names sadim.DOMAIN
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://sadim.DOMAIN/crash/submit
# the same code as the same request to the old host
curl -sI https://icons.DOMAIN/ | head -1                           # 200
curl -sI "https://nour.DOMAIN/search?q=test" | grep -i '^location' # https://search.nourengine.workers.dev/search?q=test
scripts/check-nour.sh                                               # Nour's workers.dev host, unchanged
python3 scripts/launch-hosts.py check
```

Then on a build from step 9 of section 5: a search and its suggestions in English and Arabic (still on Nour's
workers.dev host), the new tab's weather,
a Wasl answer in the panel, SShield's "Check now" in Settings, the report link on a dangerous-site page, and a crash
with "send" ticked (the day's count rises in `crash-summary.yml`'s record).

## 9. Rollback

- The workers.dev hosts never stop, so removing a custom domain (Workers, Settings, Domains and Routes) only takes the
  new host away; old builds are not affected. Deleting the `nour.DOMAIN` or `sshield.DOMAIN` redirect affects no
  build, since none calls them.
- Before a build with the new hosts ships: revert the rewrite's pull request.
- After it ships: a new build that points back at the old hosts (`rewrite --to` a config with the old values) ships
  through the updater, which does not depend on the domain. Keep the zone and its records until then.

## 10. Store listings (later options)

| Store | Cost | Note |
| --- | --- | --- |
| winget | $0: a manifest pull request to microsoft/winget-pkgs (https://learn.microsoft.com/en-us/windows/package-manager/package/repository) | Points at the installer on GitHub Releases, so no host change; unsigned installers may meet more review |
| Microsoft Store | $0 registration for individual and company accounts since May 2026 (https://blogs.windows.com/windowsdeveloper/2026/05/07/publish-to-microsoft-store-as-a-company-now-with-free-registration-and-faster-onboarding/) | A company account asks for the registered company's details, so it waits on registration |
| Flathub | $0 (https://docs.flathub.org/docs/for-app-authors/submission) | Needs a Flatpak manifest that builds Sadim, which this repository does not have yet |

The website's download section links GitHub Releases, so none of these needs the domain; each listing names
`https://sadim.DOMAIN/` as the homepage and `privacy@DOMAIN` for the privacy contact once they exist.

## 11. Secrets, variables and accounts

- No secret or variable is renamed. `CLOUDFLARE_API_TOKEN` (`production` environment) needs the `DOMAIN` zone only if
  custom domains are written in `wrangler.toml` (section 5, step 3). `CRASH_READ_TOKEN`, `TURNSTILE_SECRET_KEY`,
  `SHIELD_CRAWLER_TOKEN` and the signing keys stay as they are, and so does every Cloudflare account variable.
- New accounts: Name.com through the Student Pack (or the Cloudflare Registrar purchase in `kimo`), Google Search
  Console, Bing Webmaster Tools, the SignPath Foundation application. Later: Microsoft Partner Center, Flathub (a GitHub account is enough).
