# Releasing Sadim

How a Firefox ESR point release becomes a Sadim release. How the updater, the channels and the signing keys work is
in `docs/RELEASING-UPDATES.md`; the website and its Worker are in `docs/DEPLOYMENT.md`.

## Rules

- **Mozilla's security releases ship before feature work.** When Mozilla publishes an ESR point release, the pull
  request that moves Sadim onto it is the next thing merged. Feature pull requests wait, then merge `main`.
- **Within two days of Mozilla**, from Mozilla's release date to Sadim's.
- **A run starts from a push, not from a button.** The account's GitHub token can read, push and merge, but it
  cannot dispatch a workflow (403) and cannot change a pull request's state. So a workflow runs because something was
  pushed or a pull request was opened: `security.yml` and `unit-tests.yml` run on every push to `dev2` and `main`, and
  the build workflows run on a pull request with the `build` label or a push to `main`. Anyone planning a release
  around "then we dispatch the build" is planning something this account cannot do.
- **Budgets block a release** (below). A measure past its budget stops the release until it is fixed or the owner
  changes the budget in writing.
- **Sadim's version starts with Firefox's.** Its first three parts are the ESR version, which stays Gecko's own
  version, so add-ons and Mozilla's advisories line up. Sadim's build number is the fourth part of `version.txt`
  (`153.9.0.1`) and a beta adds `b<n>` (`153.9.0.1b3`, `docs/RELEASE_ENGINEERING.md` section 2); a respin raises the
  build number and gets a newer build ID.

## Before the first public release

- **Dangerous-site protection.** `release.yml`'s first job runs `scripts/check-protection.mjs`, which passes only
  when a dangerous-site list signed by a pinned key is live and at most 7 days old (`docs/SHIELD.md` section 12,
  `docs/SECURITY.md` H1). Google Safe Browsing (`SADIM_SAFEBROWSING_KEY`) is optional.
- **Signing keys.** `scripts/setup-release.sh` makes SShield's signing key and the update (MAR) keys and sets the
  secrets (`docs/SHIELD.md` section 11, `docs/RELEASING-UPDATES.md` sections 3 and 4).
- **Windows code signing.** Installers are unsigned until SignPath Foundation accepts the project; the rules are in
  the README's "Code signing policy". When it is granted, add SignPath's signing step to `release.yml` after the
  build and before the MARs are made, and its attribution line to the README and the download page.
- **The readiness audit.** `docs/AUDIT-RELEASE-2026-12.md` is the pass over these three gates and the website, run on
  19 December 2026: the protection gate passed against the live server, the files the download page offers match
  their published checksums, and the site was ready. Re-run its section 1 before the first release if more than a few
  days have passed, and start from section 5 to cut it.
- **The share cards.** `node site/scripts/social.mjs` redraws them, and the release needs them: the card's channel
  line comes from `COPY[lang].channel`, which says "Beta for Windows and Linux" until the copy or the card changes.
  The page's title, buttons and version line switch from beta to release on their own; the cards and `shareAlt` do
  not. Commit the redrawn `site/assets/social/` with the release.

## Owner steps

Once, by a repository admin (`scripts/setup-release.sh` does it, or by hand): Settings, Actions, General, Workflow
permissions, tick "Allow GitHub Actions to create and approve pull requests" (in an organization, tick it under the
organization's settings too). Until it is on, the Upstream check still pushes `upstream/<version>` and links it from
its issue.

## When Mozilla ships

Mozilla ships an ESR point release every two weeks on a Tuesday (https://whattrainisitnow.com/), and unscheduled
security releases on any day. The Upstream check (`.github/workflows/upstream-check.yml`) runs daily at 18:30 UTC.
To check at once: Actions, Upstream check, Run workflow.

## 1. Move to the new version (day 0)

1. **The issue and the pull request.** When Mozilla's newest ESR on Sadim's line
   (`https://product-details.mozilla.org/1.0/firefox_versions.json`) is newer than `upstream.txt`, the Upstream
   check runs `scripts/rebase.sh` on it and opens an issue and a pull request from `upstream/<version>`. Both carry
   the report: every patch, `theme/` icon, `l10n/` string, preference name and `scripts/apply.sh` itself, passed,
   warned or failed. A draft pull request means something failed. Locally:
   `scripts/rebase.sh --source /tmp/ff 153.10.0esr` (about 4 GB; it rewrites `upstream.txt`).
2. **Read Mozilla's advisory** and note its highest impact in the pull request.
3. **Fix what failed** on that branch: refresh a patch (`docs/ENGINEERING.md`, "Refresh a patch"), move an overlay
   to the string's new id, point `scripts/sync-icons.mjs` at an icon's new path. Fuzz is a warning; refresh the patch
   before the release.
4. **Build.** GitHub starts no workflow for a pull request a workflow opened: run Build Linux and Build Windows by
   hand on `upstream/<version>`. Each puts its package on the draft release "Test build: upstream/`<version>`".

## 2. Check the build (day 0 to 1)

Download both packages (drafts need write access):

```sh
gh api repos/SaqrCorp/SadimBrowser/releases \
  --jq '.[] | select(.draft and .name == "Test build: upstream/153.10.0esr") | .assets[] | .browser_download_url'
```

### Budgets

Measured on the Linux build against stock Firefox ESR of the same version, on one machine, the same day, with
`tests/bench/bench.py` (`docs/ENGINEERING.md`, "Run the benchmark").

| Measure | Budget | Method |
| --- | --- | --- |
| Cold start to first window | No more than 5% slower than stock ESR | `bench.py`, median of 7, interleaved |
| Memory (PSS) with five sites | No more than 5% above stock ESR | `bench.py`, median of 3 |
| Speedometer 3.1 | No more than 5% below stock ESR | `bench.py`, median of 3 |
| Startup console errors | None that stock ESR does not have | `bench.py --only console` |
| Windows installer size | No more than 10% above Mozilla's ESR installer (checked by `build-windows.yml`) | File sizes |
| Mozilla's release to Sadim's | Two days | Release dates |

Record the numbers, the machine and the commit in the pull request.

### Smoke list

With a fresh profile, in Arabic and in English, light and dark:

1. The ten sites of `bench.py`'s smoke list open with no error page.
2. About shows Sadim's name and the new version, says it is based on Mozilla Firefox and not associated with
   Mozilla; `about:support` shows the ESR version.
3. An add-on installs from addons.mozilla.org; `xpinstall.signatures.required` is still true.
4. The sidebar shows the tabs and Wasl's panel opens; tab groups and split view work.
5. A private window, a download, a PDF, a search in Settings.
6. `about:telemetry` shows nothing sent.
7. Keyboard: Ctrl+T, Ctrl+L, Ctrl+W, F6 and Tab reach every toolbar control with a visible focus ring.
8. Windows: the installer installs per user without a UAC prompt, starts, and uninstalling keeps the profile.

## 3. Merge and publish (day 1 to 2)

1. Merge the pull request. Feature pull requests merge `main` after it.
2. Write release notes in Arabic and English (`site/releases/<version>.json`): what Mozilla fixed, with the advisory
   link, and what Sadim changed. Every update to a higher version on beta and release opens that version's page in
   the update log once (`docs/RELEASE_ENGINEERING.md` section 6). Without a notes file the page still exists once the
   GitHub release is published: the version, the date, the lines under `## English` and `## العربية` in the release's
   notes, and the security line.
3. Set `version.txt` in the same pull request: an ESR bump resets the last number (`153.10.0.1`), a Sadim change
   raises it.
4. Run Release on `main` (`docs/RELEASING-UPDATES.md` section 5). It builds, makes the partial updates from the
   release each channel offers now, signs the MARs in the protected `release` environment and stages the update
   files for review.

## 4. Beta, then release

1. **dev** any time: Release with channel `dev` updates testers' installs at once.
2. **A point release with only Mozilla's fixes** goes straight to `release` once its builds, checks and smoke list
   pass; holding a security fix for 48 hours would break the two-day rule.
3. **A release with Sadim's own changes** goes to `beta` first, then `release` after 48 hours with no regression
   report (issues and the daily crash record).
4. **On the beta, before the release**, update an install of the beta before it, in Arabic and in English. As soon as
   the update has downloaded, the menu button has a dot and the menu's first row reads "Restart to update Sadim"
   («أعِد التشغيل لتحديث سديم»). After the restart the new version's update log opens once, in the browser's language,
   and not at the next start. `release.yml`'s update tests check the partial and the fallback to the complete MAR
   unattended.

## 5. Rollback

1. Stop the channel: Actions, Publish update files, Run workflow, with `halt` (`docs/RELEASING-UPDATES.md`
   section 7). Its update files are empty within a minute.
2. Installs already on the bad build need a newer one: the previous good source as the next build number
   (`153.9.0.2` after a bad `153.9.0.1`). Never publish an older version: the updater refuses it and profiles refuse
   to downgrade.
3. Never roll back a Mozilla security fix. If the bad change is Mozilla's, wait for Mozilla's dot release or carry
   its fix as a patch with a reason in `patches/README.md`.

## 6. The yearly move to a new ESR

ESR 175.0 ships 2027-06-29 and ESR 153 ends 2027-09-21. The Upstream check notes when the next ESR is out ("the
yearly rebase window is open") and proposes it once ESR 153 ends. Start months before: run `scripts/rebase.sh` on
the new version for the list of work and keep a branch that follows it.
