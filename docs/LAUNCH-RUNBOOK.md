# Launch runbook: moving Sadim to Saqr Tech's own domain

What to do in this repository on the day the owner registers the company and buys a domain. `DOMAIN` stands for
that domain (for example `DOMAIN = saqr.example`); nothing here names a real one. Until that day nothing changes:
every value below defaults to today's free hosts.

Status, 2026-12-13: no domain, no zone, the company is not registered. Prices and limits were read on that date;
re-check each source before relying on it.

## 1. What is hosted where today

| Host today | What it serves for Sadim | Cloudflare account | Called by installed builds? |
| --- | --- | --- | --- |
| `sadimbrowser.sqr.workers.dev` | Worker `sadimbrowser` (`worker/`): the website (`site/`, static assets), the 404 page, `/crash/submit` (opt-in crash summaries, D1 `sadim-crashes`), `/crash/aggregate` (read by `crash-summary.yml`), the waitlist pages and its signed API for Wasl | `kimo`, subdomain `sqr` | Yes: `/crash/submit` is compiled in (`mozconfigs/common`); the download, update log and backup pages are default prefs |
| `search.nourengine.workers.dev` | Nour: results page, suggestions, `/api/v1/here` (the new tab's weather), `/api/v1/search` (the optional news) | Nour's own account, subdomain `nourengine` | Yes: `search/nour.json` and two prefs |
| `wasl.sqr.workers.dev` | The Wasl gateway the built-in add-on talks to; the waitlist key the site Worker fetches | `kimo` | Yes: `DEFAULT_SERVER` in the add-on |
| `sadim-shield.sqr.workers.dev` | Worker `sadim-shield`: SShield's signed bundles (`manifest.json`, `emergency.json`, `files/`) | `kimo` | Yes: pref `sadim.shield.server` |
| `sadim-shield-crawler.sqr.workers.dev` | The crawler Worker: the "report a mistake" page (Turnstile widget "SShield report form") and the verdicts list | `kimo` | Yes: pref `sadim.shield.dangerous.reportURL` |
| `icons.sqr.workers.dev` | Saqr Icons' catalogue, named only in licence notices and comments; icons are fetched from GitHub at a pinned commit, never from this host | `kimo` | Only as a link on about:license |
| `github.com/SaqrCorp/SadimBrowser/releases` | Installers, update files (`patches/0030`), MARs | GitHub | Yes, and it does not move |

Updates come from GitHub Releases, so the domain changes nothing about how builds update. That matters: the updater
is what moves every installed build onto the new hosts (section 7).

## 2. The one place

`launch/hosts.json` holds every public host Sadim uses, the contact address and the operator's name:

| Key | Default | Used for |
| --- | --- | --- |
| `hosts.site` | `sadimbrowser.sqr.workers.dev` | Website, download and update log pages, canonical links (`site/lib/pages.mjs` `SITE`) |
| `hosts.crash` | `sadimbrowser.sqr.workers.dev` | Only `<host>/crash`: the crash reporter's URL, so the intake can move apart from the site |
| `hosts.nour` | `search.nourengine.workers.dev` | Search, suggestions, weather, news |
| `hosts.wasl` | `wasl.sqr.workers.dev` | The Wasl add-on's default gateway, the waitlist key |
| `hosts.shield` | `sadim-shield.sqr.workers.dev` | SShield's list server |
| `hosts.shieldReport` | `sadim-shield-crawler.sqr.workers.dev` | SShield's report page and verdicts |
| `hosts.icons` | `icons.sqr.workers.dev` | Saqr Icons' attribution link |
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

First level subdomains only, so Universal SSL covers them on the Free plan.

| Today | After | Kind | Old host after the switch |
| --- | --- | --- | --- |
| `sadimbrowser.sqr.workers.dev` | `sadim.DOMAIN` | Pages and endpoints on one Worker | Keeps serving everything; pages may redirect later (section 6) |
| `sadimbrowser.sqr.workers.dev/crash` | `sadim.DOMAIN/crash` | Endpoint compiled into builds | Keeps answering, never redirects |
| `search.nourengine.workers.dev` | `nour.DOMAIN` | Endpoints baked into builds | Keeps answering (Nour's runbook) |
| `wasl.sqr.workers.dev` | `wasl.DOMAIN` | API baked into the add-on | Keeps answering (Wasl's runbook) |
| `sadim-shield.sqr.workers.dev` | `shield.DOMAIN` | Lists baked into builds | Keeps serving the same signed files |
| `sadim-shield-crawler.sqr.workers.dev` | `shield-report.DOMAIN` | Page opened by builds | Keeps serving; Turnstile lists both hosts |
| `icons.sqr.workers.dev` | `icons.DOMAIN` | Pages | Keeps serving (links in shipped about:license) |
| `saqrcorp@gmail.com` | `security@DOMAIN` in `.github/SECURITY.md`, `hello@DOMAIN` elsewhere | Contact | Keep reading the old inbox |

## 4. Before domain day

1. Decide the domain and buy it on Cloudflare Registrar in the `kimo` account, the account that runs `sadimbrowser`,
   `sadim-shield`, `sadim-shield-crawler`, `icons` and `wasl`. A custom domain needs the zone in the Worker's own
   account. Cost: at cost, about $11.17 a year for `.com`, the one unavoidable cost
   (https://pricing.registrar.cloudflare.com/). The zone on the Free plan is $0.
2. Nour runs on its own account, so `nour.DOMAIN` on a zone in `kimo` cannot point at it (a CNAME to another
   account's workers.dev host is refused with error 1014; subdomain zones need Enterprise). Pick one, in
   SaqrCorp/NourSearch's runbook:
   - (a) Move the Nour Workers and their D1 data to `kimo`. Cleanest; `kimo`'s 100,000 requests a day are then
     shared with Nour.
   - (b) A small proxy Worker in `kimo` on `nour.DOMAIN` that forwards to Nour's workers.dev host. Each request then
     counts on both accounts' 100,000 a day. Nour's `/api/v1/here` places the reader by the connection's address;
     behind a proxy it would see the proxy's, so the proxy must pass the reader's place on (UNVERIFIED; test the
     weather before shipping a build with this host).
   - (c) A second domain registered on Nour's account (a second registration, about $11.17 a year).
3. Agree the final hosts with the Wasl, Nour and SShield repositories' runbooks, then copy `launch/hosts.json` to a
   file outside the repository (for example `/tmp/hosts-new.json`) and write the new values in it. Add `DOMAIN` to
   its `watch` list.

## 5. Domain day, in order

1. **Zone.** The registrar purchase adds `DOMAIN` as a zone on the Free plan. Turn on Email Routing and DMARC
   Management (both free, https://developers.cloudflare.com/email-routing/).
2. **Email.** Email Routing: `hello@`, `security@`, `privacy@` and `legal@DOMAIN` forward to the owner's verified
   inbox. Email Routing adds its MX and SPF records. Sadim sends no email itself; the waitlist emails are sent by
   Wasl, so the sending domain (`mail.DOMAIN` with Resend's SPF and DKIM records; Resend Free is 3,000 emails a
   month, 100 a day, https://resend.com/pricing) is set up in Wasl's runbook.
3. **Workers custom domains** (free, https://developers.cloudflare.com/workers/configuration/routing/custom-domains/):
   Workers and Pages, the Worker, Settings, Domains and Routes, Add, Custom domain:
   `sadimbrowser` on `sadim.DOMAIN`, `sadim-shield` on `shield.DOMAIN`, `sadim-shield-crawler` on
   `shield-report.DOMAIN`, `icons` on `icons.DOMAIN`, `wasl` on `wasl.DOMAIN` (Wasl's runbook). Cloudflare makes the
   DNS record and the certificate. Never set `workers_dev = false` on any of them (section 7). To keep it in code
   instead, add `routes = [{ pattern = "sadim.DOMAIN", custom_domain = true }]` to `worker/wrangler.toml`, and the
   same in SShield-Extended's `wrangler.toml` files; the `CLOUDFLARE_API_TOKEN` of each deploy then needs access to
   the `DOMAIN` zone.
4. **Turnstile.** Add `shield-report.DOMAIN` to the "SShield report form" widget's hostnames and keep the old one
   (Turnstile Free: 20 widgets, 10 hostnames each, https://developers.cloudflare.com/turnstile/plans/). The site key
   does not change. The Worker checks the answer's hostname against the request's, so both hosts work.
5. **SShield first.** In SaqrCorp/SShield-Extended: `server.json` (`server`, `reportURL`), `sources.json` (the
   verdicts URL), `wrangler.toml` comments, and add the new hosts beside the old ones in `allowlist.txt`,
   `lib/brands.mjs` and `crawler/data/allowlist.json` (the old hosts stay: old builds still load them). Then here:
   `node scripts/sync-sshield.mjs <commit>`. The signing key does not change: bundles are signed files, the browser
   checks them against `PINNED_KEYS` whatever host served them, so the URL moves and the key stays.
6. **Rewrite.** On a branch: `python3 scripts/launch-hosts.py rewrite --to /tmp/hosts-new.json --dry-run`, read the
   list, then run it without `--dry-run`, then `python3 scripts/launch-hosts.py check`.
7. **By hand, after the rewrite:**

   | File | Edit |
   | --- | --- |
   | `newtab/tippytop/sites.json` | Add `wasl.DOMAIN` and `nour.DOMAIN` to `domains`, keeping the old hosts (the tile icons) |
   | `.github/SECURITY.md` | The contact becomes `security@DOMAIN` (the rewrite wrote the general contact) |
   | `docs/PRIVACY.md` (the waitlist sender, English and Arabic), `docs/DEPLOYMENT.md` | The address Wasl really sends from |
   | `launch/hosts.json` | `DOMAIN` in `watch`, if not done in step 3 of section 4 |
   | `docs/NETWORK.md` | Check each moved row still says what the build does |
   | `site/` | `security.txt` (section 6) |

   What the rewrite changes, so a reviewer knows what to expect (paths from `check`): the crash URL in
   `mozconfigs/common` and the read URL in `crash-summary.yml`; in `settings/prefs.js` the download, update log,
   About and backup pages, `sadim.shield.server`, `sadim.shield.dangerous.reportURL`, `sadim.home.here.endpoint` and
   `sadim.home.news.endpoint`; the four URLs in `search/nour.json` and `scripts/check-nour.sh`; the add-on's
   `DEFAULT_SERVER` and its example address in both languages; `SITE` in `site/lib/pages.mjs`; the update log URL in
   `release.yml` and `updates/channels.json`; `WASL_KEY_URL` in `worker/src/waitlist.js`;
   `scripts/setup-release.sh`'s crawler host; the waitlist links in `waitlist/features.json`; the icon notices
   (every generated icon's header and the sync scripts together, so the Generated files check still matches);
   `README.md`, the docs, and the tests that pin a real value (`homepage/tests/repo.test.mjs`,
   `tests/shield/repo.test.mjs`, `tests/shield/publish.test.mjs`, `tests/shield/crawler.test.mjs`,
   `site/tests/build.test.mjs`, `tests/search/test_search_config.py`).

   The Wasl add-on needs no permission change: its manifest asks for `<all_urls>` and its panel's CSP names no
   network host, so only `DEFAULT_SERVER` moves. The gateway's side (its sign-in page, allowed origins and the
   waitlist API's caller) is in Wasl's runbook.
8. **Merge and deploy.** Merge the pull request; `deploy-site.yml` deploys the site with the new `SITE` (both hosts
   serve the same build). Check section 8.
9. **Ship a build.** `release.yml` on `dev`, then `beta`, then `release` (`docs/RELEASING.md`). Only builds made
   after the merge carry the new crash, Nour, Wasl and SShield hosts.
10. **Search Console and Bing.** Add `DOMAIN` as a Domain property in Google Search Console (DNS TXT record in the
    zone) and import it into Bing Webmaster Tools. Both free (https://search.google.com/search-console,
    https://www.bing.com/webmasters). The site has no sitemap yet; its `robots.txt` allows everything.
11. **SignPath.** Apply to SignPath Foundation (free for open source, https://signpath.org/terms) with
    `https://sadim.DOMAIN/` as the homepage and `hello@DOMAIN` as the contact. The certificate is issued to SignPath
    Foundation, so Windows shows "SignPath Foundation" as the publisher, not the operator; the operator value fills
    the file details and the uninstall entry's publisher (section 2). After registration, set `operator.en` and
    `operator.ar` in a new config and run the rewrite again.

## 6. Redirects and security.txt

- **Pages.** Every page of the site is a static asset that never reaches the Worker, so a per-host 301 needs
  `run_worker_first = true` in `worker/wrangler.toml` and a host check in `worker/src/index.js` that redirects only
  when a canonical host is set (empty means no redirect) and never for `/crash/` or the waitlist API. Every page
  view then counts against the 100,000 Worker requests a day
  (https://developers.cloudflare.com/workers/platform/limits/). Until the owner chooses that, both hosts serve the
  same build and its canonical and `hreflang` links name the new host, which tells search engines which one to
  index. Old builds' links (download page, update log, About) keep working on the old host either way.
- **Endpoints never redirect**: `/crash/submit` (a redirected POST is not reliably resent; UNVERIFIED for Firefox's
  crash reporter, so do not rely on it), SShield's lists, Nour's search, suggestions and `/api/v1/here`, the Wasl
  API, the waitlist API.
- **security.txt** (RFC 9116, https://www.rfc-editor.org/rfc/rfc9116): serve `/.well-known/security.txt` on
  `sadim.DOMAIN` with `Contact: mailto:security@DOMAIN`,
  `Contact: https://github.com/SaqrCorp/SadimBrowser/security/advisories/new`, `Expires` within a year,
  `Preferred-Languages: en, ar` and `Canonical`. It is a file written by `site/build.mjs`; check that the deploy
  uploads the `.well-known` folder (UNVERIFIED for Workers static assets).

## 7. What must keep the old host, and why

Installed builds keep calling the hosts baked into them: the crash URL is compiled in; the Nour search, suggestion,
weather and news URLs, the SShield list and report URLs, the download and update log pages are defaults in the
build; the Wasl gateway is a constant in the built-in add-on. A build only learns the new hosts by updating, and the
updater is on github.com, which does not move, so updates keep flowing to every build. Default prefs, the search
configuration and the add-on's default are read from the new build after an update (a user who typed their own Wasl
server or changed a pref keeps their own value); verify that on the first update with the new hosts.

| Old host | Must keep serving | For how long |
| --- | --- | --- |
| `sadimbrowser.sqr.workers.dev` (`/crash/submit`, pages) | Crash summaries from old builds; their download, update log and backup links | Until no build older than the first release with the new hosts is in use |
| `search.nourengine.workers.dev` | Search, suggestions, weather and news of old builds | Same |
| `wasl.sqr.workers.dev` | The add-on in old builds | Same |
| `sadim-shield.sqr.workers.dev` | List updates of old builds; without it their blocking lists go stale | Same |
| `sadim-shield-crawler.sqr.workers.dev` | The report page linked from old builds' warning page | Same |
| `icons.sqr.workers.dev` | about:license links in old builds | Same |

Sadim sends no telemetry, so "no longer in use" cannot be measured. The workers.dev hosts cost nothing to keep, so
keep `workers_dev = true` on every Worker for good, and review once a year.

## 8. Verify after the switch

```sh
curl -sI https://sadim.DOMAIN/en/ | head -1                         # 200
curl -s https://sadim.DOMAIN/en/ | grep -o 'rel="canonical" href="[^"]*"'   # names sadim.DOMAIN
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://sadim.DOMAIN/crash/submit
# the same code as the same request to the old host
cmp <(curl -s https://shield.DOMAIN/manifest.json) <(curl -s https://sadim-shield.sqr.workers.dev/manifest.json)
scripts/check-nour.sh https://nour.DOMAIN
python3 scripts/launch-hosts.py check
```

Then on a build from step 9 of section 5: a search and its suggestions in English and Arabic, the new tab's weather,
a Wasl answer in the panel, SShield's "Check now" in Settings, the report link on a dangerous-site page, and a crash
with "send" ticked (the day's count rises in `crash-summary.yml`'s record).

## 9. Rollback

- The workers.dev hosts never stop, so removing a custom domain (Workers, Settings, Domains and Routes) only takes the
  new host away; old builds are not affected.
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
  `SHIELD_CRAWLER_TOKEN` and the signing keys stay as they are.
- New accounts: the Cloudflare Registrar purchase (in `kimo`), Google Search Console, Bing Webmaster Tools, the
  SignPath Foundation application. Later: Microsoft Partner Center, Flathub (a GitHub account is enough).
