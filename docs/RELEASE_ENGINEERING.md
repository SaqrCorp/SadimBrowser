# Release engineering

How a Sadim release gets from `main` to a running browser, how versions and channels are named, what the builds
cost, what opens after an update, how crash summaries work, and what is left for later. Status, 2026-12-18: the
beta channel has three releases (153.9.0.1b1 to b3), the release channel none; partial updates, the menu badge as
soon as an update is ready and the update log after every update reach users with the next beta.
`docs/RELEASING-UPDATES.md` is the step-by-step for a release, `docs/DEPLOYMENT.md` for the Worker and the website.

Owner's decisions, 2026-12-11: updates come from GitHub Releases; versions and channels follow twlm-playground's
scheme; profile-guided and link-time optimisation only in the builds users get, with the cost written down; crash
reports are opt-in summaries to a Worker, published in this repository; the website is redone to a company standard.
SadimBrowser #130's answers to the owner's report on the beta of 2026-12-18, quoted in sections 6 and 8: partial
updates on beta and release (section 8), the menu button's dot as soon as an update is ready, and the update log once
after every update to a higher version on beta and release (section 6). Opening it after a release with only
Mozilla's security fixes is #130's choice, `[CONFIRM]`.

The research behind it, kept in the project's internal release-engineering notes with every source and the date it was
opened:

- The Firefox release notes [F]: Firefox's stub installer, the page after an update,
  partial MARs, how Zen, Floorp, LibreWolf and Waterfox update, the ESR cadence.
- The Chromium release notes [C]: how Chrome, Edge, Brave, Vivaldi and Opera install,
  update, sign and show what is new, with measured installer sizes.
- The user feedback notes [U]: 71 user complaints and requests about installers,
  updates, "What's new" pages and download pages, and the 20 rules drawn from them.
- The crash report notes [R]: Firefox ESR 153's crash reporter from the source,
  Socorro, Crashpad, Brave, Cloudflare's and GitHub's free limits, and Sadim's design.
- `docs/research/2026-12-18-updates-partial-badge-whatsnew.md`, in this repository: how Zen, Brave, Chrome and
  Firefox download an update, tell the user and show what is new, from their source and pages opened on 2026-12-18,
  with Sadim's partials measured.

## 1. The path of a release

```mermaid
sequenceDiagram
    participant O as Owner
    participant R as release.yml
    participant G as GitHub Releases
    participant M as main
    participant P as publish-updates.yml
    participant S as Sadim
    O->>R: Run workflow on main, channel beta or release
    R->>R: build Windows and Linux, sign MARs in the release environment
    R->>G: draft release with installers, MARs, symbols, release/channels.json
    O->>G: publish the draft
    O->>M: pull request copying release/channels.json, reviewed and merged
    M->>P: push to main
    P->>G: channel-target.xml files on the updates prerelease
    S->>G: update check, then the partial MAR, or the complete MAR if the partial does not fit
    S->>S: a dot on the menu button and a restart row in the menu at once
    S->>S: after the restart, open the version's update log once
```

Nothing on the update path runs code on a server: the update files are static files on the `updates` prerelease, and
every change to what is offered is a reviewed pull request to `updates/channels.json`. The one exception is the stop
(section 5), which a dispatch of `publish-updates.yml` does without a review. Dev builds skip the pull request:
`release.yml` writes their update files straight to the `updates` prerelease, and gives each dev build its own
tagged prerelease (`v153.9.0.1a1`, `a2`, ...) so an installed dev build has a higher version to update to.

## 2. Versions

`version.txt` holds the core version: the ESR version from `upstream.txt` and Sadim's build number of it, `153.9.0.1`
today. `scripts/sadim-version.py plan --channel <channel>` names each build from it the way Mozilla names its own:

| Channel | Version | Tag | MAR channel ID |
| --- | --- | --- | --- |
| `release` | `153.9.0.1` | `v153.9.0.1`; refused if it exists | `sadim-release` |
| `beta` | `153.9.0.1b<n>` | `v153.9.0.1b<n>`, `n` the next free number | `sadim-beta` |
| `dev` | `153.9.0.1a<n>` | `v153.9.0.1a<n>`, `n` the next free number | `sadim-dev` |
| `test` | `153.9.0.1a0` | none | `sadim-test` |

Firefox orders versions with `nsVersionComparator`, which `sadim-version.py` ports line for line:
`153.9.0.1a0 < 153.9.0.1a1 < 153.9.0.1b1 < 153.9.0.1 < 153.9.0.2a1`. So a beta install moves on to the final
release of the same number, and the updater never offers a lower version.

`scripts/apply.sh` writes `sadim/config/version.txt` and `version_display.txt` into the tree
(`sadim-version.py stamp`), and `mozconfigs/common` names that folder with `--with-version-file-path`. The display
version ends in `esr`, so the build stays an ESR build (`MOZ_ESR`); the suffix is `ESR_SUFFIX` in the script, written
once and appended, never typed into a version. A release can also have a name (`release-names.json`: `153.9.0.1` is `1.0`, read by the script and by the site through `site/lib/release-names.mjs`, so the page and About agree),
and then the display is that name plus the suffix (`1.0esr`, what About shows), while `version.txt`, the tag, the
update XML and everything the updater compares stay the numeric version (`153.9.0.1`). The Gecko milestone, the user
agent's `Firefox/153.0` and add-on compatibility still come from Firefox's own files.

A Sadim-only change raises the last number (`153.9.0.2`); Mozilla's next point release resets it
(`153.10.0.1`). A rollback is also the next number (section 5).

## 3. Channels

| Channel | Who | Built by | Accepts | Update file |
| --- | --- | --- | --- | --- |
| `test` | Reviewers | Pull request and hand builds (`build-windows.yml`, `build-linux.yml`) | `sadim-test` | Always empty: no file is written for it, so a check finds nothing |
| `dev` | The owner and testers | `release.yml`, channel `dev` | `sadim-dev` | Written by `release.yml` at once |
| `beta` | People who want a release early | `release.yml`, channel `beta` | `sadim-beta`, `sadim-release` | From `updates/channels.json` |
| `release` | Everyone | `release.yml`, channel `release` | `sadim-release` | From `updates/channels.json` |

`mozconfigs/common` reads `SADIM_UPDATE_CHANNEL` (default `test`) and sets `--enable-update-channel`,
`MAR_CHANNEL_ID` and `ACCEPTED_MAR_CHANNEL_IDS` from it, so a release build never applies a dev or beta MAR. A final
release is recorded in both `beta` and `release`, so a beta install moves on to the release and never stays behind.

Three releases have shipped on `beta` (153.9.0.1b1 to b3), built with `--enable-update-channel=beta`. UNVERIFIED:
Firefox's code has conditions on the channel name `beta`, which were not reviewed for this.

## 4. Update files on GitHub Releases

`patches/0030` compiles this update URL into `application.ini`:

```
https://github.com/SaqrCorp/SadimBrowser/releases/download/updates/%CHANNEL%-%BUILD_TARGET%.xml
```

One static file per channel and platform, for example `release-WINNT_x86_64-msvc-x64.xml`, on the prerelease
tagged `updates`. `scripts/make-update-xml.py manifests` writes them from `updates/channels.json`; a halted channel,
or one with no release yet, gets `<updates/>`. The MARs (the complete one, and on beta and release a partial from the
release before), installers and symbols are files on each version's own release.

What this costs and what it gives up:

- **No Cloudflare requests.** Update checks no longer touch the `sadimbrowser` Worker, so the account's 100,000
  Worker requests a day (shared with `wasl`, `saqrtech`, `icons` and soon `nour`) carry only crash summaries and 404
  pages. Every page of the website is a static asset, which Cloudflare does not count
  (https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/, opened 2026-12-11).
- **No per-check logic.** A static file cannot answer differently per install, so there is no staged rollout share and
  no answer that depends on the client's build. Firefox's update URL carries no per-install value to bucket on anyway
  ([C] "What Sadim takes"). The stop and the rollback (section 5) do not need one.
- **Checks.** The timer manager checks when `lastUpdateTime + app.update.interval` has passed, per profile
  (`toolkit/components/timermanager/UpdateTimerManager.sys.mjs`); Sadim sets 21600 s, 6 hours (`settings/prefs.js`).
  On Windows the background task also checks while Sadim is closed, every 7 hours (`app.update.background.interval`,
  `firefox.js:181`). Each check bypasses caches (`LOAD_BYPASS_CACHE`, `UpdateService.sys.mjs:5614`).
- UNVERIFIED: GitHub's limits on release downloads. GitHub documents no request limit for release assets; at four
  checks a day per install, a large user base may meet one. If it does, the same files can move to Cloudflare R2 or
  the Worker's static assets with a new `patches/0030` shipped before the move.

`app.update.url.manual` is `https://sadim.saqrcorp.tech/?lang=%LOCALE%#download` and
`app.update.url.details` is `.../update-log/?lang=%LOCALE%`, both static pages on the website.

## 5. Stop and roll back

- **Stop a channel now**: Actions, Publish update files, Run workflow, with `halt` set to the channel (or `all`). Its
  files become `<updates/>` within a minute, with no review. Then open a pull request that sets `"halt": true` for that
  channel in `updates/channels.json`, or the next merge that changes it publishes the release again. Dev is stopped
  the same way.
- **Roll back** installs already on a bad build: release the last good source as the next build number (`153.9.0.2`
  after a bad `153.9.0.1`). It is newer, so every install takes it, and profiles never go back to an older version.
  Never publish an older version, and never roll back past a Mozilla security fix.
- **Pace**: a release goes to `beta` first and to `release` after 48 hours if nothing is wrong. A release with only
  Mozilla's fixes goes to `release` at once (owner, 2026-12-10).

User feedback asks for exactly this: a stop that works in minutes, while security releases still go to everyone
quickly ([U] rule 10; Chrome 79 on Android reached about half of devices before it was halted, [U] 2.14). The beta
week stands in for Balrog's staged share.

## 6. Update log

What Firefox does (ESR 153.9.0 source, `browser/components/BrowserContentHandler.sys.mjs`, [F] "the page after an
update"):

- `needHomepageOverride()` compares Gecko's version (`Services.appinfo.platformVersion`) and build ID with the ones the
  profile last ran. Only a new Gecko version (`OVERRIDE_NEW_MSTONE`) opens a page after an update:
  `startup.homepage_override_url`, or the update file's `openURL` when its `actions` include `showURL`. A new build
  ID alone (`OVERRIDE_NEW_BUILD_ID`) opens nothing.
- Every Sadim release on one ESR has the same Gecko version (153.9.0 from 153.9.0.1b1 to 153.9.0.2), so to Firefox
  each Sadim update was only a new build ID, and nothing opened, whatever the update file said. The owner saw it on
  the beta (2026-12-18): "it also does not open whats new page after restart after update".

What users said ([U] rules 15 to 17): show it once, after feature releases only, never after a security point
release, as a background tab or a small panel that gives the focus back to the user's tab; make it a short changelog
with the security fixes linked, not marketing; any walkthrough has three steps at most and can be skipped. Reports of
a "What's new" tab after every update or at every start, in Firefox and Brave
(`docs/research/2026-12-18-updates-partial-badge-whatsnew.md`), are why it opens once per version and never at a
later start. SadimBrowser #130 departs from rule 15 in two ways. A release with only Mozilla's security fixes opens
the page too, a short one (below); that is #130's choice, not the owner's, `[CONFIRM]`. And the page opens as the
selected tab, not in the background: observed on b3 (`docs/research/2026-12-18-updates-partial-badge-whatsnew.md`
section 5) and left as it is.

What Sadim does (SadimBrowser #130):

- `patches/0032` asks `components/sadimupdate` once per start, right after Firefox has chosen its first page. After
  any update, a new Gecko version or only a new build ID, Sadim's answer replaces Firefox's: on the beta and release
  channels, when this build's version is higher than the one the profile last ran (`Services.appinfo.lastAppVersion`,
  in Firefox's version order), the first window opens `startup.homepage_override_url` once, with `%OLD_VERSION%`
  filled in. Anything else opens nothing: a rebuild of the same version, a downgrade, a dev or test build. A new
  profile keeps the first-run screens. When the session is restored, the page opens with the restored tabs and no
  home page, as Firefox's own does. The rules are `SadimPostUpdateRules.sys.mjs`, tested by
  `tests/update/postupdate.test.mjs`.
- The address is `https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%&to=%VERSION%&from=%OLD_VERSION%`
  (`settings/prefs.js`), for example `/update-log/?lang=ar&to=153.9.0.1b3&from=153.9.0.1b2`. The site sends it to
  the Arabic or English page of that version (`site/assets/route.js`), or to the list of versions when its last
  deploy has no page for that version, so the tab is never a 404: the site writes `/update-log/<version>/` only for
  the versions that deploy saw (`site/build.mjs`), and the Worker answers 404 for any other address
  (`worker/src/site.js`). The page has the version, the date, a line naming the version the reader came from, a
  summary, at most three steps (`site/lib/releases.mjs`, `MAX_STEPS`) and a link to Mozilla's security advisory for
  the ESR version. With script the steps show one at a time with Back, Next, the arrow keys and Show all; without
  script all steps are listed.
- The rule follows the version, not the way it arrived, so a newer version from the full installer opens the page
  too. The update file names no page any more: `release.yml` writes no `openURL`. Every release has `detailsURL`,
  which About links to.
- Notes files can be edited by hand or in Saqr Tech's CMS (SaqrCorp/saqrcorp.github.io `docs/CMS.md`), which writes
  an empty `date` or `advisory` as `""`; `loadReleases` reads `""` as `null`, so both forms are the same.
- Turned off by `browser.startup.homepage_override.mstone` set to `ignore` in `about:config` (the Tor window's
  profile sets it), by an empty `startup.homepage_override_url`, or by the `OverridePostUpdatePage` policy with an
  empty address. `[CONFIRM]` An off switch in Settings (rule 15) needs a small patch to Settings, Updates; not built.
- UNVERIFIED: whether the page opens in a window that starts in permanent private browsing mode.

The rule changed: SadimBrowser #130's answer to the owner's report of 2026-12-18, "it also does not open whats new
page after restart after update". Before: the page opened only for a beta or release with its own published notes
(`site/releases/<version>.json`), and a release with nothing but Mozilla's security fixes opened nothing. Now: every
update to a higher Sadim version on beta or release opens the update log once. A release with no notes file opens the
page the site builds from its GitHub release: the version, the date, the security line and Mozilla's advisory.
`[CONFIRM]` Opening it after a release with only Mozilla's security fixes is #130's choice, not the owner's.

## 7. Installers

Today: the full NSIS installers in English and Arabic and the Windows zip (`build-windows.yml`,
`scripts/make-installers.sh`), the Linux tar.xz (`build-linux.yml`). The website's Download page lists each file with
its size and SHA-256, the reader's language first, once a build is published (`site/lib/downloads.mjs`, from `downloads` in `channels.json`: each platform's release
channel entry, else its beta channel entry, labelled beta), under one button for the Windows installer in the
reader's language.

**The installer's window** (2026-12-13, the internal redesign notes, round 3, `docs/research/installer.md`). Both the
installer and the uninstaller are one window of Sadim's own (`packaging/windows/installer/`, included by
`patches/0026`), drawn by Mozilla's WebBrowser plugin, the one Firefox's stub uses. The window installs nothing itself:
it runs the same `setup.exe` again with `/S /INI=` and the user's choices, and the uninstaller runs itself with
`/S [/DeleteData] _?=<folder>\uninstall`, so files, keys and shortcuts come from Mozilla's sections as before. The
page, its icons (Saqr Icons, generated by `scripts/sync-icons.mjs`), mark (`scripts/make-branding-art.py`), two Sora
subsets and the plugin ship once, in the package's `uninstall\sadim\` (`FINAL_TARGET_FILES`). The self-extractor
people download first is rebranded by `scripts/sadim-sfx.py` (called by `scripts/make-installers.sh`): Sadim's icon,
Saqr Tech and Sadim in its file details, its words in the installer's language, right to left for Arabic.
`setup.exe` and `helper.exe` take `branding/sadim/setup.ico`. Measured locally, the English download grows by
10,643 bytes; the CI build's size check against `BUDGET_EN_US` and `BUDGET_AR` is the real check. Left: the
self-extractor's "Are you sure you want to cancel?" stays English and its title's percent uses Western digits (both
in its code, not its resources).

**No stub installer now** `[CONFIRM]`. Reasons ([F] "What Sadim takes", [C] "What Sadim takes"):

- Mozilla builds no stub for ESR; its configure builds one only for 32-bit nightly, beta and release
  (`browser/moz.configure:34` to `37`), so Sadim would need a 32-bit build or a configure patch.
- Firefox's stub trusts only an Authenticode signer (`CertNameDownload`, `CertIssuerDownload`) and checks no hash.
  Sadim has no code signing certificate yet (M9, SignPath now that the repository is public).
- It installs machine-wide with UAC by default and calls product-details.mozilla.org and Mozilla telemetry, all of
  which a fork must change.
- Users' complaints about stubs are about proxies, hangs at 0% and hidden full installers ([U] rules 1 and 2); the full
  installer avoids all three.

The design for later (M9, after signing): a stub of about Firefox's size (508,168 bytes measured for Firefox 162)
that reads the full installer's address and SHA-256 from a static file, downloads it with the system proxy, checks the
hash and Sadim's Authenticode signer, and runs it silently with `/S /INI=`, as Floorp's stub does. On any failure it
shows the reason and a link to the full installer in the same language. No install identifier, no bundled offers
([U] rules 3 to 6).

Measured sizes for comparison ([C], 2026-12-11): online installers Chrome 13.0 MB, Brave 1.28 MB, Edge 1.99 MB, Opera
3.56 MB, Vivaldi none; offline Chrome 175 MB, Brave 176 MB, Edge's MSI 296 MB.

## 8. Partial updates

The owner's report on the beta (2026-12-18): "for updates it redownloads the entire browser ... make download the new
changes properly and merge like real browsers not redownloading from scratch the 100MBs". SadimBrowser #130's answer:
beta and release offer a partial MAR from the release before each update, with the complete MAR behind it in the same
update file.
`docs/RELEASING-UPDATES.md` section 6 has the mechanism, the `release.yml` steps and the test.

| Update | Partial | Complete | Share |
| --- | --- | --- | --- |
| Sadim 153.9.0.1b2 to b3, Linux | 8,648,215 bytes | 97,287,681 bytes | 8.9% |
| Sadim 153.9.0.1b2 to b3, Windows | 119,644 bytes | 104,962,575 bytes | 0.11% |
| Firefox 153.8.0esr to 153.9.0esr, win64 ([F] "maintenance service and partial updates") | 14,529,754 bytes | | 14.9% |

Sadim's rows were made on 2026-12-18 from the published MARs with Mozilla's `mar` and `mbsdiff` compiled from
153.9.0esr's signed source, in 3 to 5 minutes each on 8 vCPU; Firefox's took 206 s. Most of the Linux partial is
`libxul.so`, which profile-guided and link-time optimisation change at every release build. UNVERIFIED: the size of
a Sadim partial across an ESR point release, which changes Gecko itself; Firefox's own row is the best guide.

A static update file answers every install the same, so it offers one partial, made from what the channel offered
before. An install more than one release behind downloads that partial, the updater refuses it before changing any
file, and Firefox downloads the complete MAR. A partial is made only when the run's update tests take it: on a release
run, beta gets one only if it offered the same build as release, and otherwise its users download the complete MAR.
Per-build update files, partials from older releases and Chromium's diff format were weighed and not taken
(`docs/research/2026-12-18-updates-partial-badge-whatsnew.md`).

## 9. Build cost

Owner's decision, 2026-12-11: profile-guided and link-time optimisation only in the builds users get. Mozilla's Linux
release builds use both (`build/mozconfig.common`, taskcluster `use-pgo`), so without them Sadim would be slower than
the Firefox ESR it is built from.

- `mozconfigs/linux-x86_64` sets `MOZ_PGO=1` and `--enable-lto=cross` only when `SADIM_OPTIMIZE` is set.
  `build-linux.yml` sets it from its `optimize` input, which `release.yml` passes as true for dev, beta and release.
  Pull request and hand builds leave it off. The sccache keys carry `pgo` or `plain`, so the two never share a cache.
- The Windows cross-build has neither: Mozilla's PGO needs a profiling run on Windows, which a Linux cross-build
  cannot do.
- Debug symbols are made only for dev, beta and release builds (`SADIM_SYMBOLS`), for crash summaries (section 10).

Measured on this repository's CI, `blacksmith-8vcpu-ubuntu-2404` at $0.016 a minute, in the two weeks to 2026-12-11:

| Build | Time | Cost |
| --- | --- | --- |
| Linux x64 with PGO and LTO | 2,003 to 2,262 s | $0.53 to $0.60 |
| Windows x64 cross-build | 554 to 583 s | $0.15 |
| Whole repository, 2026-11-27 to 2026-12-11 | 325 jobs | $69.44 |

Every job runs on GitHub's `ubuntu-24.04` since 2026-12-11 (owner's decision), free for a public
repository and slower than the table above. Measured on that runner, the build job only, from `gh run list` and
`gh run view` on 2026-12-15:

| Build | Runs | Minutes |
| --- | --- | --- |
| Linux x64 with PGO and LTO, no cache (`release.yml`) | 3 successful releases, 2026-12-12 to 2026-12-14 | 163, 175, 232 |
| Windows x64 cross-build, no cache (`release.yml`) | the same 3 | 78, 106, 113 |
| Linux x64 without PGO and LTO, pull requests and pushes to `main` | 30 successful builds, 2026-12-13 to 2026-12-15 | 15 to 20 in 15 of them, 21 to 115 in the other 15 (sccache cold or partly warm) |
| Windows x64, pushes to `main` | 6 successful builds, 2026-12-14 and 2026-12-15 | 23 to 30 |
| Windows x64, pull requests | 2 successful builds, 2026-12-15 | 89, 109 |

A release run took 2 h 50 min to 5 h 28 min from start to signed draft, waiting for the owner's approval included.
The release Linux build at 232 minutes was the reason `build-linux.yml`'s timeout went from 300 to 345 minutes on
2026-12-15; GitHub stops any job at 6 hours.

Cadence: Mozilla ships an ESR point release every two weeks in the current period ([F] "ESR point-release cadence";
ESR 153.10.0 on 2027-01-12 is UNVERIFIED). Sadim's target is to ship each within two days (`docs/RELEASING.md`); no
release has met it yet, so no public page states it. A release is one beta run and one release run of `release.yml`,
about $1.50 of builds; a Mozilla-fixes-only release skips the beta.
Blacksmith gives 3,000 free minutes a month (https://www.blacksmith.sh/pricing, opened 2026-12-11) and has an open
source programme `[CONFIRM]` apply now that the repository is public.

## 10. Crash reports

Owner's decision, 2026-12-11: crash reports are opt-in, a summary without the memory dump, sent to Sadim only, and
published as daily counts in this repository. The design and its sources: [R] "Design for Sadim".

```mermaid
sequenceDiagram
    participant U as User
    participant S as Sadim
    participant W as sadimbrowser Worker
    participant D as D1 sadim-crashes
    participant A as crash-summary.yml
    participant G as crash-data branch
    S->>U: crash window or tab crash page, "send" unticked
    U->>S: ticks send
    S->>W: POST /crash/submit, the extra part only, allowlisted annotations
    W->>D: one count per day and stack, no address, no identifier
    W-->>S: CrashID=bp-random, so the dump is deleted on the device
    A->>W: GET /crash/aggregate with CRASH_READ_TOKEN, once a day
    A->>A: name functions from each release's symbols
    A->>G: commit crashes/YYYY-MM-DD.json
```

- **The client.** `mozconfigs/common` builds the crash reporter with `--with-crashreporter-url` pointing at
  `https://sadim.saqrcorp.tech/crash`. `patches/0035` starts the crash window with "send" unticked, removes
  its crash ping to Mozilla, and keeps only `SADIM_REPORT_ANNOTATIONS` (`ProductName`, `Vendor`, `Version`,
  `BuildID`, `ReleaseChannel`, `OS`, `CPUArchitecture`, `ProcessType`, `StackTraces`). `patches/0036` stops the
  minidump and the memory report from being attached, in the crash window and in the browser's own submitter.
  `patches/0037` hides the tab crash page's comment box and address checkbox. `settings/prefs.js` leaves every send
  switch off; `settings/locked-prefs.js` locks the page address and the heap out of reports and turns off Mozilla's
  on-demand report requests. Strings: `l10n/*/toolkit/crashreporter/` and `l10n/*/browser/browser/aboutTabCrashed.ftl`.
- **The Worker** (`worker/src/crash.js`) refuses bodies over 256 KB (`MAX_BODY`), anything but an `extra` part, and
  reports from the `test` channel (400, `Discarded=channel`). It keeps the crashing thread's first 40 frames
  (`MAX_FRAMES`) as module, debug ID and offset, and stores no address, identifier or request detail
  (`worker/schema.sql`). So a loop of posts cannot fill D1's free writes, it counts each stack at most 1,000 times a
  day (`DAILY_CAP`), at most 10,000 summaries and 2,000 new stacks a day in all (`DAY_SUMMARIES`, `DAY_STACKS`), and
  at most 5 posts a minute and 30 an hour from one sender (`PER_MINUTE`, `PER_HOUR`; the address's bucket, never
  stored). Past a limit it answers 429 and the report stays pending on the device (`docs/DEPLOYMENT.md`).
- **The public record.** `crash-summary.yml` runs daily once the owner sets the variable `CRASH_SUMMARY_ENABLED` and
  the secret `CRASH_READ_TOKEN`. `scripts/crash-summary.py` names functions from the Breakpad symbols zips
  `release.yml` puts on each release and commits `crashes/YYYY-MM-DD.json` (signature, version, channel, OS, count) to
  the `crash-data` branch `[CONFIRM]`. A module Sadim did not build shows as `<other module>` unless 5 or more reports
  share it (`SHOW_MODULE_AT`) `[CONFIRM]`, because injected DLL names describe what else the user installed.
- Anyone can post to the Worker, so the counts are "reports received", not verified crashes.
- UNVERIFIED: that `StackTraces` reaches the Worker from a built Sadim, that no request goes to Mozilla's telemetry
  after a forced crash (`about:crashparent`), the Windows crash window (no Windows machine was available), the symbols
  zip's size and the installer size change.

## 11. What users said, and where Sadim stands

From [U] "Rules for Sadim":

| Rule | Status |
| --- | --- |
| 1. Full offline installer is a first-class download | Done: the site lists the full installers first; there is no stub; the installer says it works without an internet connection (section 7) |
| 2. A stub uses the system proxy and fails clearly | Deferred with the stub (section 7) |
| 3. Sign everything from the first public build | M9 `[CONFIRM]` (SignPath) |
| 4, 5. No bundles, no identifier in the installer | Done: none in the NSIS installer or on the site; the installer's window makes no request and says it sends nothing (section 7) |
| 6. Per-user and per-machine are explicit | Per-user today, said on the installer's first screen ("For you only, with no administrator rights needed"; `docs/INSTALL.md`); MSI not built |
| 7. Never interrupt a session to update | Firefox's behaviour: applied at the next start. A dot on the menu button and a restart row at the top of the menu as soon as an update is ready (SadimBrowser #130); the restart prompt opens from the menu button only after 8 days (`settings/prefs.js`) |
| 8. Users and admins control updates | Firefox's settings and policies |
| 9. Protect the profile; rollbacks are newer versions | Done (section 5) |
| 10. Staged release, a stop in minutes | Done: beta first, the halt dispatch (section 5) |
| 11. Track every expiry date | `docs/RELEASING-UPDATES.md` section 9 for the MAR keys; an alarm is not built |
| 12. Mozilla's fixes within two days, published | Rule in `docs/RELEASING.md`; the delay is not on the site yet |
| 13. The updater reports its own health | Firefox's About dialog |
| 14. Respect bandwidth | Done: partials from the release before on beta and release, the complete MAR when a partial does not fit (section 8) |
| 15. What's new once, after feature releases only | Changed by SadimBrowser #130: once after every update to a higher version on beta and release, never at a later start (section 6); after a release with only Mozilla's security fixes too, `[CONFIRM]`; as the selected tab, not in the background; the Settings switch is `[CONFIRM]` |
| 16. A changelog, not marketing | Done: version, steps, the advisory link |
| 17. Three steps at most, skippable | Done: enforced by the site build |
| 18. An update never changes the user's choices | Firefox's behaviour; no Sadim migration changes them |
| 19. Honest download page with checksums | Done: size and SHA-256 per file; no OS-detection pop-ups |
| 20. Clear Linux packaging | The tar.xz self-updates when extracted to a user's folder (`docs/INSTALL.md`) |

## 12. The website

`site/` builds the website with Node's standard library only (`node site/build.mjs`, output in `site/dist/`, not
committed): the home page, the update log and one page per release, in Arabic and English, with Sadim's colours and
faces from `theme/toolkit/themes/shared/sadim/`, no third-party request, and a content security policy that allows
only the site's own files. The header, the home page's hero and download sections and the footer sit on a dark violet
stage that follows the reader's light or dark setting: a pale violet sky with a warm light in light mode, the deep
violet in dark (2026-12-12). The mark is the gradient one with no tile, lifted on a dark page, and the window
picture draws round 2's header: the chosen tab and the toolbar in one tone, no lines.

The home page shows the browser (2026-12-11; lively, 2026-12-12): a window drawn in HTML and CSS
(`site/lib/pictures.mjs`) that plays once on load: tabs slide in, SShield blocks the ads on an article in the page's language and its
counts tick up, and Wasl writes its answer word by word (`site/assets/motion.js`). Then SShield's figures from its
signed bundle, one section per feature (SShield, Wasl, privacy defaults, add-ons, English and Arabic) with a short looping demo
each, "What's new" from the update log, the other features, and the download section. Sections fade in as they come
into view; the stage glows. With `prefers-reduced-motion` nothing moves, and without script every word and number
is already in the page. This motion is the website's only (owner, 2026-12-12); `docs/DESIGN.md`'s motion rules still
bind the browser. The copy (`site/lib/copy.mjs`) says what the reader gets, with no internal terms in the hero and
features; technical facts are in the download section and the update log, and the Mozilla attribution in the footer.

Everything that changes with a release is data (`site/lib/pages.mjs`). The download button links the Windows
installer in the reader's language from the newest build of the release channel, else the beta channel, whichever of
`updates/channels.json` and the published GitHub releases is newer; a channel halted in `channels.json` offers
nothing (`site/lib/downloads.mjs`). The update log (`updateLog` in `site/lib/releases.mjs`) has one entry per notes
file in `site/releases/` and per published GitHub release (tag `v<version>`), each with the lines under `## English` and
`## العربية` in its notes, else its walkthrough's steps, else a security line. Publishing the release build of a
planned notes file turns it into a released version with GitHub's date, and the tag's version
(`/update-log/153.9.0.1/`, release.yml's details address) gets the same page. Which systems have files is
`PLATFORMS` in `downloads.mjs`. Before the first build the page says the Windows beta is on its way and links the
planned version's notes. `site/tests/` checks the pages, both languages' strings, the pitch's words, the motion
rules, the pictures, the release notes, the GitHub data, SShield's figures, the downloads and the routing.
`deploy-site.yml` rebuilds and deploys it on a push, on a published release and daily (`docs/DEPLOYMENT.md`).

## 13. UNVERIFIED and open

- Firefox's conditions on the update channel name `beta` (section 3).
- GitHub's limits on release downloads (section 4).
- The crash client on a built Sadim and on Windows (section 10).
- ESR 153.10.0's date.
- Whether the post-update page opens in permanent private browsing mode (section 6).
- The size of a partial across an ESR point release (section 8).
- `[CONFIRM]` A Settings switch for the update log (section 6).
- The Arabic on the website needs a native read `[CONFIRM]`.
- `[CONFIRM]` No stub until signing (section 7).
- The installer's window on real Windows: MSHTML's rendering and the title bar colours (section 7; checked under Wine only).
- `[CONFIRM]` The `crash-data` branch and the `SHOW_MODULE_AT` threshold (section 10).
