# Releasing Sadim

How a Firefox ESR point release becomes a Sadim release. Status, 2026-12-11: nothing is released yet. Pull request
builds go to a draft release per branch; the updater and the release workflow are built and wait on the owner's keys
(`docs/RELEASING-UPDATES.md`), and Authenticode signing on M9 (`docs/ROADMAP.md`). The method follows `SadimBrowser-internal/docs/research/firefox-forks.md` ("What Sadim takes,
adapts and leaves out": rebase procedure, patch-set discipline) and `SadimBrowser-internal/docs/research/firefox-engineering.md` sections
5 and 7.4.

## Rules

- **Mozilla's security releases ship before feature work.** When Mozilla publishes an ESR point release, the pull
  request that moves Sadim onto it is the next thing merged. Feature pull requests wait, then merge `main` into
  themselves.
- **Within two days of Mozilla.** From Mozilla's release date to Sadim's (`SadimBrowser-internal/docs/research/README.md`, "Budgets").
  The forks that ship the same day keep one branch per point release and automate the check
  (`SadimBrowser-internal/docs/research/firefox-forks.md`, summary table); Sadim does both (below).
- **Budgets block a release.** A measure past its budget stops the release until it is fixed or the owner changes
  the budget in writing (`SAQR_AGENT_INSTRUCTIONS.md` section 1.6).
- **Sadim's version is Firefox's.** `MOZ_APP_VERSION` stays the ESR version (153.10.0), so add-ons and Mozilla's
  advisories line up. A Sadim-only respin keeps the version and gets a newer build ID
  (`SadimBrowser-internal/docs/research/firefox-engineering.md` 7.4).

## Before the first public release

- [ ] **No public release without dangerous-site protection.** SShield's own list is the protection (owner's decision,
  2026-12-11, replacing the 2026-12-10 requirement of a Google Safe Browsing key and agreement): `release.yml`'s first
  job runs `scripts/check-protection.mjs`, which passes when a dangerous list signed by a pinned key is live and at
  most 7 days old. Google Safe Browsing (`SADIM_SAFEBROWSING_KEY`) stays optional, for once its terms allow commercial
  use. Set up with `scripts/setup-release.sh` (`docs/SHIELD.md` section 11, item 1), which also makes the update
  signing keys. Reasoning: `docs/SECURITY.md`, H1.
- [ ] **Windows code signing.** Installers are unsigned, so Windows SmartScreen warns. Free route for an MPL-2.0
  project: SignPath Foundation (`docs/ARCHITECTURE.md` section 13, terms at https://signpath.org/terms). Done in the
  repository: the "Code signing policy" section of `README.md` (roles, manual approval, CI-only builds) and
  `docs/PRIVACY.md`. The owner's steps, in order:
  1. Publish the first beta (`v153.9.0.1b1`): SignPath signs only projects already released in the form to be signed.
  2. Turn on two-factor authentication for every member of the SaqrCorp organization (Settings, Authentication
     security, require it).
  3. Apply at https://signpath.org/apply as Saqr Tech, naming this repository, the download page
     (`https://sadimbrowser.sqr.workers.dev/en/#download`) and `docs/PRIVACY.md`.
  4. When granted: add the line "Free code signing provided by SignPath.io, certificate by SignPath Foundation" to the
     README section and to the site's download section in both languages, store the SignPath token as a secret of the
     `release` environment, and add SignPath's `submit-signing-request` action to `release.yml` after the build,
     before the MARs are made, so the installers and `sadim.exe` inside the MAR are signed.

  Risks SignPath may raise: its terms allow a modified upstream build only when the project is visibly a fork, and
  this repository applies patches to Mozilla's source tarball instead of being a GitHub fork of Firefox; the built-in
  Wasl add-on (Apache-2.0) talks to the proprietary Wasl service; SignPath also asks that the privacy policy be shown
  at install, which the first-run screens (`settings/firstrun.json`) do not do yet. Signing does not end SmartScreen's
  warning at once: reputation builds as signed downloads grow. The paid alternative is Microsoft's Trusted Signing,
  about 10 USD a month.

## Owner steps

Once, by a repository admin (the workflow token cannot change it):

- **Let Actions open pull requests.** Settings, Actions, General, Workflow permissions: tick "Allow GitHub Actions to
  create and approve pull requests". In an organization the same box must also be ticked under the organization's
  Settings, Actions, General, or the repository's box stays greyed out. Owner's decision, 2026-12-10. Until it is on,
  the Upstream check still pushes `upstream/<version>` and puts a link to open the pull request in its issue; the run
  does not fail.

## When Mozilla ships

Mozilla ships an ESR point release with every Firefox release: every two weeks since Firefox 155, on a Tuesday
(dates: https://whattrainisitnow.com/). Mozilla also ships unscheduled security releases ("chemspills") on any day.
The Upstream check workflow (`.github/workflows/upstream-check.yml`) runs every day at 18:30 UTC, so either kind is
seen within a day (owner's decision, 2026-12-10); a day with nothing new costs under a minute on a 2 vCPU runner. To
check at once, when Mozilla's advisories page (https://www.mozilla.org/security/advisories/) lists a new ESR
version: Actions, Upstream check, Run workflow.

## 1. Move to the new version (day 0)

1. **The issue and the pull request.** The Upstream check reads Mozilla's newest ESR version on Sadim's line from
   `https://product-details.mozilla.org/1.0/firefox_versions.json`. When it is newer than `upstream.txt`, it runs
   `scripts/rebase.sh` on it and opens an issue, "Rebase onto Firefox `<version>`", and a pull request from the branch
   `upstream/<version>` that changes `upstream.txt`. Both carry the report: every patch, `theme/` icon, `l10n/`
   string, preference name and `scripts/apply.sh` itself, each passed, warned or failed. A draft pull request means
   something failed. When GitHub refuses the pull request (see "Owner steps"), the issue links the branch instead:
   open the pull request from that link. Later daily runs leave an existing issue's ticks and an existing pull
   request alone, and add the link to the issue only if it is missing. The same run by hand, for any version: Actions, Upstream check, Run workflow, version
   `153.10.0esr`. Locally: `scripts/rebase.sh --source /tmp/ff 153.10.0esr` (about 40 seconds and 4 GB on a fast
   connection; it rewrites `upstream.txt`).
2. **Read Mozilla's advisory** for the version. Note its highest impact in the pull request.
3. **Fix what failed**, on the `upstream/<version>` branch: refresh a patch (`docs/ENGINEERING.md`, "Refresh a
   patch"), move an overlay to the string's new id, point `scripts/sync-icons.mjs` at an icon's new path. A warning
   for fuzz means the patch still applies but should be refreshed before the release. Each push reruns the check.
4. **Build.** GitHub starts no workflow for a pull request the workflow itself opened, so start the builds by hand:
   Actions, Build Linux, Run workflow, branch `upstream/<version>`; the same for Build Windows. Any later push by a
   person starts them as usual. Both must pass. Each puts its package on the draft release "Test build:
   upstream/`<version>`". Measured build times are in `docs/ENGINEERING.md`, "Build minutes and sccache".

## 2. Check the build (day 0 to 1)

Download both packages (drafts are seen only with write access; `gh release view` cannot read drafts):

```sh
gh api repos/SaqrCorp/SadimBrowser/releases \
  --jq '.[] | select(.draft and .name == "Test build: upstream/153.10.0esr") | .assets[] | .browser_download_url'
```

### Budgets

Measured on the Linux build against stock Firefox ESR of the same version, on one machine, the same day, with
`tests/bench/bench.py` (setup in `docs/ENGINEERING.md`, "Run the benchmark"). Stock ESR for Linux:
`https://archive.mozilla.org/pub/firefox/releases/<version>/linux-x86_64/en-US/firefox-<version>.tar.xz`.

| Measure | Budget | Method |
| --- | --- | --- |
| Cold start to first window | No more than 5% slower than stock ESR | `bench.py`, median of 7, interleaved |
| Memory (PSS) with five sites | No more than 5% above stock ESR | `bench.py`, median of 3 |
| Speedometer 3.1 | No more than 5% below stock ESR | `bench.py`, median of 3 |
| Startup console errors | None that stock ESR does not have | `bench.py --only console` |
| Windows installer size (once there is an installer) | No more than 10% above Mozilla's ESR installer for the same version | File sizes |
| Mozilla's release to Sadim's | Two days | Release dates |

Record the numbers, the machine and the commit in the pull request, and update "Last measured" in
`SadimBrowser-internal/docs/research/README.md`.

### Smoke list

With a fresh profile, in Arabic and in English (`intl.locale.requested` `ar` or `en-US`), light and dark:

1. The ten sites of `bench.py`'s smoke list open with no error page: wikipedia.org, ar.wikipedia.org, github.com,
   bbc.com, aljazeera.net, developer.mozilla.org, youtube.com, news.ycombinator.com, gov.uk, stackoverflow.com.
2. About: Sadim's name and the new version; it says it is based on Mozilla Firefox and not associated with Mozilla.
   `about:support` shows the ESR version.
3. An add-on installs from addons.mozilla.org; `xpinstall.signatures.required` is still true.
4. The sidebar shows the tabs and Wasl's panel opens. Tab groups and split view work.
5. A private window, a download, a PDF, a search in Settings.
6. `about:telemetry` shows nothing sent.
7. Keyboard: Ctrl+T, Ctrl+L, Ctrl+W, F6 and Tab reach every toolbar control, with a visible focus ring.
8. Windows, on the owner's computer: the zip unpacks and starts. Once there is an installer: it installs per user
   without a UAC prompt, starts, and uninstalling keeps the profile.

## 3. Merge and publish (day 1 to 2)

1. A person merges the pull request. Feature pull requests merge `main` into themselves after it.
2. Release notes in Arabic and English, each written natively: what Mozilla fixed (link the advisory) and what Sadim
   changed. No claim that was not measured.
3. Set `version.txt` in the same pull request: an ESR bump resets the last number (`153.10.0.1`), a Sadim change
   raises it.
4. Run Release on `main` (`docs/RELEASING-UPDATES.md` section 5). It builds from `main`, signs the MARs in the
   protected `release` environment, and stages the update files and `channels.json` for review.

## 4. Beta, then release

1. **dev channel any time**: Release with channel `dev` updates the owner's and testers' installs at once.
2. **A point release with only Mozilla's fixes**: straight to `release` once the pull request's builds and checks pass
   and the smoke list passes on its build. Holding a security fix back for 48 hours would break the two-day rule.
   Owner's decision, 2026-12-10.
3. **A release with Sadim's own changes**: `beta` first, then `release` after 48 hours with no regression report. The
   signals are issue reports, the owner's own use and the daily crash record (`docs/RELEASE_ENGINEERING.md`
   section 10), which counts only reports users chose to send.

## 5. Rollback

1. Stop the channel: Actions, Publish update files, Run workflow, with `halt` (`docs/RELEASING-UPDATES.md`
   section 7). Its update files become empty within a minute.
2. Installs already on the bad build need a newer build: the previous good source as the **next build number**
   (`153.9.0.2` after a bad `153.9.0.1`). Never publish an older version: the updater refuses it and profiles refuse
   to downgrade (`SadimBrowser-internal/docs/research/firefox-engineering.md` 4.3 and 7.4).
3. Never roll back a Mozilla security fix. If the bad change is Mozilla's, wait for Mozilla's dot release or carry
   its fix as a patch with a reason in `patches/README.md`.

## 6. The yearly move to a new ESR

ESR 175.0 ships 2027-06-29; ESR 153 ends 2027-09-21 (`docs/ROADMAP.md`). The Upstream check notes when Mozilla lists
the next ESR ("the yearly rebase window is open"), and once Mozilla ends ESR 153 it proposes the new line. Start
months before: run `scripts/rebase.sh` on the new version for the list of work, and keep a branch that follows it
(`SadimBrowser-internal/docs/research/firefox-forks.md`, "The ESR 175 move").
