# Releasing Sadim updates

How Sadim updates itself, how the signing keys are made and kept, how a release is signed and published, and how a
stop, a rollback and a key rotation work. Status, 2026-12-11: the updater is built into every Sadim build; nothing has
been released and no real key exists yet. The design, versions, channels, build cost and research:
`docs/RELEASE_ENGINEERING.md`. Deploying the website and the crash Worker: `docs/DEPLOYMENT.md`.

Research behind every choice here: internal firefox-engineering notes sections 3.2 (MAR signing), 4 (updates),
7.2 (Sadim's key), 7.3 (update.xml and channels), 7.4 (rollout and rollback) and 7.5 (tests), and the "Auto updater"
table in internal research notes.

## 1. How an update reaches a user

```mermaid
sequenceDiagram
    participant S as Sadim
    participant U as updates prerelease
    participant G as The version's release
    S->>U: GET release-WINNT_x86_64-msvc-x64.xml (its channel and platform)
    U-->>S: update.xml from updates/channels.json, or an empty updates element
    S->>G: download the partial MAR named in it, else the complete one
    S->>S: check the size and hash, then the updater checks the signature, the MAR channel ID and each file it patches
    S->>G: when the partial does not fit this install, download the complete MAR instead
    S->>S: stage the update, show the dot on the menu button and the restart row, apply it on the next restart
    S->>S: once, on the first start of a higher version on beta or release: that version's page in the update log
```

- **The URL** is compiled into `application.ini`. `patches/0030-sadim-update-host.patch` sets the host to
  `github.com` and the path to `/SaqrCorp/SadimBrowser/releases/download/updates/%CHANNEL%-%BUILD_TARGET%.xml`
  (owner, 2026-12-11). No pref can change it, and the `AppUpdateURL` policy is for tests only: it makes Settings say
  the browser is managed by an organisation.
- **The update files** are static files on the prerelease tagged `updates`, one per channel and platform.
  `publish-updates.yml` writes the `beta` and `release` files from `updates/channels.json`; `release.yml` writes the
  `dev` files. A channel with no release, a halted channel and the `test` channel (no file at all) offer nothing. No
  server runs code for an update check.
- **The files** are on each version's GitHub release: a complete MAR per platform and, on beta and release, a partial
  MAR with only what changed since the release the channel offered before (section 6, Partial updates): SadimBrowser
  #130's answer to the owner's report of 2026-12-18, "make download the new changes properly and merge like real
  browsers not redownloading from scratch the 100MBs". From 153.9.0.1b2 to b3 the partial is 8,648,215 bytes on
  Linux instead of 97,287,681, and 119,644 bytes on Windows instead of 104,962,575. An install on any other build
  falls back to the complete MAR.
- **The client** checks every 6 hours (`app.update.interval` in `settings/prefs.js`), downloads the partial first when
  the file offers one, checks the download's exact size and SHA-512, and hands it to Sadim's updater. The updater
  refuses the MAR unless it verifies against one of the two certificates compiled into it, carries an accepted MAR
  channel ID, and is not an older version (firefox-engineering.md 4.3).
- **The user sees it at once.** When the update is downloaded and staged, the menu button shows a dot and the menu's
  first row reads "Restart to update Sadim" («أعِد التشغيل لتحديث سديم»): `app.update.badgeWaitTime` is 0, SadimBrowser
  #130's answer to the owner's report of 2026-12-18, "there is no update tag behind the sadim menu". The prompt that
  opens from the menu button by itself still waits 8 days (`app.update.promptWaitTime`), as Mozilla's release branding
  does, so nobody is interrupted. The update applies on the next start either way.
- **After the restart** the first start of a higher version on beta or release opens that version's page in the
  update log once, as the selected tab, in English or Arabic, through `/update-log/?to=`
  (`docs/RELEASE_ENGINEERING.md` section 6): SadimBrowser #130's answer to the owner's report of 2026-12-18, "it also
  does not open whats new page after restart after update". After a release with only Mozilla's security fixes too,
  `[CONFIRM]` (section 10). The person can turn it off: `sadim.updates.whatsnew.enabled` (default true, a user
  pref and not a default in `settings/prefs.js`, because `scripts/check-prefs.py` refuses a name Firefox never reads
  there), read by `components/sadimupdate/SadimPostUpdateRules.sys.mjs`. Off opens nothing at all, Mozilla's page
  included. The Settings row for it is still owed; the pref works today from `about:config`.
- **Per-user Windows installs** update in the background without the maintenance service because
  `app.update.background.allowUpdatesForUnelevatedInstallations` is true (`settings/prefs.js`; firefox-engineering.md
  4.7). System add-on updates are off: they come from Mozilla's server and need Mozilla's signature.
- **About and the manual download** link to the website: `app.update.url.details` is
  `https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%` and `app.update.url.manual` is
  `.../?lang=%LOCALE%#download`.

`settings/prefs.js` becomes `firefox-branding.js`, which Firefox reads after `firefox.js`, so its values win: Firefox
sorts `defaults/preferences/*.js` and reads them in reverse order (`modules/libpref/Preferences.cpp:5328` to `5331`
in 153.9.0; `firefox.js` sorts after `firefox-branding.js`). This settles the UNVERIFIED item in
firefox-engineering.md 7.3, so no patch to `firefox.js` is needed.

## 2. Channels

| Channel | Who | Built by | Version | MAR channel ID |
| --- | --- | --- | --- | --- |
| `test` | Reviewers | Pull request and hand builds (`build-windows.yml`, `build-linux.yml`) | `153.9.0.1a0` | `sadim-test`; no update file, so never updated |
| `dev` | The owner and testers | `release.yml`, channel `dev`: replaces the rolling `dev` prerelease | `153.9.0.1a1` | `sadim-dev` |
| `beta` | People who want releases early | `release.yml`, channel `beta`; final releases are recorded here too | `153.9.0.1b<n>` | `sadim-beta` (accepts `sadim-release` as well) |
| `release` | Everyone | `release.yml`, channel `release` | `153.9.0.1` | `sadim-release` |

The versions come from `version.txt` through `scripts/sadim-version.py` (`docs/RELEASE_ENGINEERING.md` section 2). A
build on `beta` has not been made yet (`docs/RELEASE_ENGINEERING.md` section 3, UNVERIFIED).

**A dev build updates only from a `release.yml` run with channel `dev`** (owner's row 24, 2026-12-20): that run writes
the `dev-<target>.xml` files and replaces the rolling prerelease, so there is no lighter path to a dev update today -
`publish-updates.yml` alone cannot move a dev install. `dev` is deliberately absent from `updates/channels.json`, and
adding it there as an empty channel would break dev updates rather than enable them: `scripts/make-update-xml.py`
writes a `<channel>-<target>.xml` for every channel in the file and an empty one for a channel with no current
release, and `publish-updates.yml` uploads what it writes with `--clobber`, so every dev install would be told there
is nothing to update. Serving dev from the channel file needs the dev build's MAR recorded there first, and that is
its own row.

`mozconfigs/common` reads `SADIM_UPDATE_CHANNEL` (default `test`) and sets `--enable-update-channel`,
`MAR_CHANNEL_ID` and `ACCEPTED_MAR_CHANNEL_IDS` from it, so a release build never applies a dev or beta MAR. Mozilla's
convention follows: a build's internal name carries its channel (`sadim-dev`, the Linux window class and the remote
name) except on `release`, where it is `sadim`, so builds from different channels can run at once. A non-release
build's About dialog names its channel; a release build's does not.

`patches/0031-sadim-mar-certificates.patch` makes every channel compile `release_primary.der` and
`release_secondary.der`, which `scripts/apply.sh` copies from `updates/certs/`. Without it any channel name other than
release, esr or beta compiles Mozilla's test keys (`toolkit/mozapps/update/updater/moz.build:67`), and `dev` builds
would refuse Sadim's own MARs.

## 3. Make the keys (owner, offline, once)

**One command instead of sections 3 and 4:** `scripts/setup-release.sh` in a Codespace (`docs/SHIELD.md` section 11,
item 1) runs `make-mar-keys.sh` into `~/sadim-keys/mar`, creates the `release` environment with you as reviewer, sets
`SADIM_MAR_KEY_PRIMARY` and `SADIM_RELEASE_ENV_PROTECTED`, and opens the pull request with both certificates. The keys
are then made on GitHub's machine rather than an offline one; download `~/sadim-keys` to two encrypted places and
delete the Codespace. The steps below are the offline way.

`updates/certs/` holds Sadim's own certificates since 2026-12-12 ("Sadim MAR primary" and "Sadim MAR secondary",
valid to 2036). Before that it held placeholders whose private keys were destroyed; `release.yml` still refuses to
sign while a certificate's subject says Placeholder. These steps make a new pair, for example to rotate them.

1. Use a computer that is offline, or a live USB system with networking off, with OpenSSL 3 and this repository.
2. Make both key pairs:

   ```sh
   scripts/make-mar-keys.sh ~/sadim-mar-keys
   ```

   It writes `release_primary.key.pem`, `release_secondary.key.pem` (the private keys) and `release_primary.der`,
   `release_secondary.der` (the public certificates): 4096-bit RSA, the only size the updater accepts with SHA-384,
   and prints each certificate's SHA-256 fingerprint. Write the two fingerprints down.
3. Copy both private keys to two encrypted offline places (for example two USB drives kept in different buildings).
   Losing both copies of both keys strands every install: they can never update again.
4. Copy `release_primary.der` and `release_secondary.der` (public, safe to share) to `updates/certs/` and open a pull
   request. Its "Update tools" check prints both fingerprints; compare them with the ones you wrote down.
5. Never commit a private key. The "Update tools" check fails if any file in the repository holds one.

## 4. Put the primary key in GitHub (owner, once)

The primary private key lives only in an environment secret, so only a job in that environment can read it.

**Paused (internal audit notes S1).** The repository has no `release` environment yet (checked 2026-12-11), so
there is nowhere safe to put this secret: a repository secret is readable by any workflow a writer pushes.
`release.yml`'s sign job is off until the steps below are done (the repository is public, so environments are free),
the last of which sets the repository variable `SADIM_RELEASE_ENV_PROTECTED` to `true`. Until then, do not add the key
to GitHub. Sign each MAR offline with `scripts/sign-mar.sh sign` and `verify`, then upload the signed files to the
draft release by hand.

1. Repository Settings, Environments, New environment, name it `release`.
2. Deployment protection: tick Required reviewers and add yourself; under Deployment branches and tags choose Selected
   branches and tags and add the branch `main`. Do this before adding the secret: GitHub creates an environment with
   no protection if a workflow names one that does not exist.
3. In the `release` environment, Environment secrets, Add secret: name `SADIM_MAR_KEY_PRIMARY`, value the whole
   contents of `release_primary.key.pem`, including the BEGIN and END lines. From a terminal instead:

   ```sh
   gh secret set SADIM_MAR_KEY_PRIMARY --env release --repo SaqrCorp/SadimBrowser < release_primary.key.pem
   ```

4. Delete the key file from the computer you used for this step.
5. The secondary private key never goes to GitHub. It stays offline for rotation and recovery (section 9).
6. Turn signing in CI on: Settings, Secrets and variables, Actions, Variables, New repository variable, name
   `SADIM_RELEASE_ENV_PROTECTED`, value `true`. Only an admin can set it. Set it only after step 2, since it tells
   `release.yml` that the `release` environment has a required reviewer (internal audit notes S1,
   `docs/SECURITY.md` R6.7). From a terminal instead:

   ```sh
   gh variable set SADIM_RELEASE_ENV_PROTECTED --body true --repo SaqrCorp/SadimBrowser
   ```

### Dangerous-site protection (required) and the Safe Browsing key (optional)

No release ships without dangerous-site protection (`docs/SECURITY.md` H1).
`release.yml`'s first job runs `scripts/check-protection.mjs` before anything is built, signed or published, and
fails with "No dangerous-site protection" unless one of these holds:

1. **SShield's list is live.** `settings/prefs.js` turns on `sadim.shield.enabled` and `sadim.shield.dangerous`, and
   `manifest.json` on SShield's server (`sadim.shield.server`) is signed by a key in `PINNED_KEYS`, issued in the
   last 7 days, not expired, and names a dangerous list with entries whose file matches its hash. Needs SShield's
   signing key and the Publish SShield bundle workflow (`docs/SHIELD.md` section 11, item 1).
2. **Google Safe Browsing is built in.** The repository secret `SADIM_SAFEBROWSING_KEY` is set and
   `mozconfigs/common` passes the key file. Optional: a release build without it says so in a notice.

The error lists the reason for each. To check the first one from a downloaded manifest:
`node scripts/check-protection.mjs --manifest <dir>/manifest.json`, with the list files under `<dir>/files/`.

The Safe Browsing key is a repository secret, not a `release` environment secret:
the check runs in the first job and the build jobs that compile it in run outside the environment; only the signing
job runs inside it. Only `release.yml` names the secret and hands it to its two builds, which write it to the file
`mozconfigs/common` passes to configure and turn Safe Browsing on (`docs/SECURITY.md` section 6 step 6); pull request
builds never get it. How to get the key and add it: `docs/SECURITY.md`, finding H1 (pull request #15).

```sh
gh secret set SADIM_SAFEBROWSING_KEY --repo SaqrCorp/SadimBrowser < sb-gapi.data
```

### Until the MAR key exists

Until `SADIM_RELEASE_ENV_PROTECTED` is `true`, `release.yml` builds and its signing job is skipped. After that, until
the MAR key secret exists, the signing job warns "Signing skipped" and stops.
Nothing is signed, staged or published, and no other key is used. Pull request builds never get the key: they make
an unsigned MAR, check it, and say "Signing skipped" in their summary.

## 5. Release a version

Releases run from `main` by hand: Actions, Release, Run workflow, with a channel. There are no tags to push; the
version comes from `version.txt` (section 2), and GitHub makes the tag when a draft is published.

1. Set `version.txt`: Mozilla's next point release resets the last number (`153.10.0.1`, with `upstream.txt` moved in
   the same pull request), a Sadim change raises it (`153.9.0.2`). Merge it.
2. For a release with Sadim changes, write `site/releases/<version>.json` (at most three steps, Arabic and English)
   with `draft` false, the `date` and the `advisory`, and merge it first. Every install that updates to the version
   opens its page in the update log once (`docs/RELEASE_ENGINEERING.md` section 6), so the page should say what
   changed. A release with only Mozilla's fixes needs no notes file: its page comes from the GitHub release, with the
   security line and the advisory.
3. Run Release with channel `beta`. It checks dangerous-site protection, plans the version with
   `scripts/sadim-version.py plan` (`153.9.0.1b1`, or the next free beta number), builds Windows and Linux on `beta`
   with optimisation and crash report symbols, makes the partial updates from the release each channel offers now
   (the Partial updates job, section 6), and waits for your approval of the `release` environment.
4. Approve it. The signing job writes the key to a file only it can read, signs each MAR (`scripts/sign-mar.sh sign`),
   verifies each against the committed `release_primary.der` (`scripts/sign-mar.sh verify`), writes the update files
   and `release/channels.json` (`scripts/make-update-xml.py write`), signs and verifies each partial and records it
   beside the complete MAR (`scripts/make-update-xml.py add-partial`), deletes the key file, and stages a draft
   prerelease `v153.9.0.1b1` with the installers, signed MARs, symbols, `channels.json` and `SHA256SUMS`.
5. The update tests run (section 8): Linux and Windows on a beta, each from the release on offer with the partial,
   and on Linux once more with a file changed so the partial fails and the complete MAR must take over.
6. When they pass, the run publishes the release itself: it takes the draft public, writes the update files from the
   `channels.json` it staged, puts them on the `updates` prerelease, and opens the pull request that records that file
   on main. Nothing to click after the approval at step 4. The MAR addresses work from that moment, and
   `deploy-site.yml` rebuilds the website: the download button, the version, the date and the update log take the
   release and its notes from GitHub (`site/lib/github.mjs`); a notes file of the same number stops being "Planned".
   The GitHub release body is the generated security line: what users read on the update log comes from
   `site/releases/<version>.json` (step 2), which is why that file is written before the release, not after.
7. That pull request is the record of what is live, not a gate: the update files are already being served, and
   merging it keeps `updates/channels.json` in step with them. Merging runs `publish-updates.yml`, which writes the
   same files from the record. A push to main that changes `channels.json` republishes from it, so an unmerged record
   is corrected by the next release rather than hidden.
8. After 48 hours with nothing wrong, run Release with channel `release` and repeat steps 4 to 7. The release is
   recorded on both `beta` and `release`, so beta installs move on to it. A release with only Mozilla's fixes skips
   the beta and goes to `release` at once (owner, 2026-12-10), as soon as the pull request moving `upstream.txt`
   passes its builds and checks and the smoke list passes on its build (ten sites, an add-on install, the Wasl panel).

**Dev builds**: run Release with channel `dev`. After the approval it replaces the rolling `dev` prerelease
(`153.9.0.1a1`) and uploads `dev-*.xml` to `updates` at once, with no pull request. Installs check in between find no
file and try again later. Dev builds get complete MARs only: each replaces the last under one version, and the dev
channel opens no update log.

**When the Partial updates job fails** (a download from an older release, or a partial that does not build), the
signing job does not start, and nothing is signed or staged. Fix the cause and rerun the failed jobs: Actions, the
run, Re-run failed jobs, or `gh run rerun <run-id> --failed`. The builds are not made again: the job takes them from
the Actions cache, where the builds left them. If the cache has evicted them by then (it holds 10 GB, oldest out
first), the rerun says so, and only a new Release run helps.

**The repository is public (since 2026-12-11).** Clients can download update files and MARs from its releases. If it
goes private again, GitHub serves release files only to signed-in members, and both move to Cloudflare R2 (10 GB
free, no egress fees; internal research notes section 4) `[CONFIRM]`.

## 6. The update files

`updates/channels.json`:

```json
{
  "product": "Sadim",
  "channels": {
    "release": {
      "halt": false,
      "targets": {
        "WINNT_x86_64-msvc-x64": {
          "current": { "appVersion": "153.9.0.2", "displayVersion": "153.9.0.2", "buildID": "20261228130633",
                       "detailsURL": "https://sadim.saqrcorp.tech/update-log/153.9.0.2/",
                       "url": "https://github.com/SaqrCorp/SadimBrowser/releases/download/v153.9.0.2/sadim-153.9.0.2.en-US.win64.complete.mar",
                       "size": 104962575, "hashFunction": "sha512", "hashValue": "...",
                       "partial": { "from": { "appVersion": "153.9.0.1", "buildID": "20261211130633" },
                                    "url": "https://github.com/SaqrCorp/SadimBrowser/releases/download/v153.9.0.2/sadim-153.9.0.1-153.9.0.2.en-US.win64.partial.mar",
                                    "size": 119644, "hashFunction": "sha512", "hashValue": "..." },
                       "downloads": [{ "name": "sadim-153.9.0.2.ar.win64.installer.exe", "url": "https://...",
                                       "size": 81234567, "sha256": "..." }] },
          "previous": { "appVersion": "153.9.0.1", "buildID": "20261211130633", "...": "the same fields as current" }
        }
      }
    }
  }
}
```

`scripts/make-update-xml.py write --channels` fills a target's `current` from the signed MAR and moves the old one to
`previous`; it refuses a release that is not newer. `manifests` writes `<channel>-<target>.xml` for every channel and
target, `<updates/>` for a halted channel and for each `--halt` given; `halt --channel <channel> on|off` sets a
channel's `halt` in the file; `info` prints a MAR's product, version, channel and build ID. `downloads` lists the
installers the website's Download page offers. The file names no page to open after the update: the build opens the
update log itself (`docs/RELEASE_ENGINEERING.md` section 6), so `release.yml` no longer writes an `openURL`.

The update files cost nothing on Cloudflare: checks go to github.com. GitHub's limits on release downloads are
UNVERIFIED (`docs/RELEASE_ENGINEERING.md` section 4).

### Partial updates

A partial MAR holds only the files that changed from one build to the next, each as a binary diff (Mozilla's
`mbsdiff`) or whole when the diff is not smaller. The update file offers it before the complete MAR:

```xml
<update appVersion="153.9.0.1b3" buildID="20261218033745" ... type="minor">
  <patch type="partial" URL=".../sadim-153.9.0.1b2-153.9.0.1b3.en-US.linux-x86_64.partial.mar" .../>
  <patch type="complete" URL=".../sadim-153.9.0.1b3.en-US.linux-x86_64.complete.mar" .../>
</update>
```

Firefox picks the partial (`UpdateService.sys.mjs`, `_selectPatch`). Before it changes a file, the updater checks that
the installed file has the size and CRC the partial was made from (`LoadSourceFile`); any mismatch, for example an
install two releases behind or a file changed on disk, undoes the update from its backups and leaves the browser as
it was, and Firefox downloads the complete MAR in the same file instead (`handleFallbackToCompleteUpdate`). The check
covers only the files the partial patches: a file that is the same in both builds is not in the partial, so if it was
changed on disk it stays changed beside the new version, where a complete MAR would replace it. Both MARs are signed
with the same key and checked the same way.

What `release.yml` does on beta and release:

1. **Partial updates** (job `partials`, read-only token, no key): `make-update-xml.py partials` names one partial per
   target from each release the channels offer now (`current` in `updates/channels.json`: beta's for a beta, beta's
   and release's for a release, one file when both offer the same build). It downloads that release's complete MAR
   from this repository's releases, checks its SHA-512 against `channels.json`, compiles Mozilla's `mar` and
   `mbsdiff` from the Firefox source `scripts/fetch-source.sh` checked, and runs `scripts/make-partial-mar.sh`, which
   unpacks both complete MARs and runs Mozilla's `tools/update-packaging/make_incremental_update.sh`, as Mozilla's
   release automation does. The partials build at once; each takes about 4 to 5 minutes. Only the partials from what
   the run's own channel offers are made, because the update tests start there: on a release run, a partial for beta
   alone (beta on another build than release, such as the last beta before the first release) is not made, and beta
   users get the complete MAR.
2. **Stage the partial updates** (`stage-release.yml`): puts them on the run's staging draft beside the builds.
3. **Sign and stage**: checks each partial against the sha256 the partials job printed, signs and verifies it, and
   `make-update-xml.py add-partial` records it in `release/channels.json` as `current.partial`, only if it was made
   from what is now that channel's `previous` release. `validate_channels` refuses a `current.partial` made from
   anything else.
4. **Update tests**, on Linux and Windows: the release the run's channel offers, installed from its own package, takes
   the partial and must not download the complete MAR; on Linux the test runs again with a file changed, and the
   complete MAR must take over (section 8). When a beta run starts from a release build, the install keeps the beta's
   `update-settings.ini` and `channel-prefs.js`, as beta users' installs do: every MAR adds those two files only when
   they are missing (Mozilla's `check_for_add_if_not_update`).

The name says what it updates: `sadim-<from>-<to>.<locale>.<platform>.partial.mar`. Dev builds get none: each dev
build replaces the last one under the same version.

Measured on 2026-12-18 with the published beta MARs and tools compiled from 153.9.0esr's signed source, on one 8 vCPU
Linux machine:

| Update | Platform | Partial | Complete | Share | Time to make |
| --- | --- | --- | --- | --- | --- |
| 153.9.0.1b2 to b3 | Linux | 8,648,215 bytes | 97,287,681 bytes | 8.9% | 4 min 47 s |
| 153.9.0.1b1 to b2 | Linux | 8,705,575 bytes | 97,251,801 bytes | 8.95% | 3 min 51 s |
| 153.9.0.1b2 to b3 | Windows | 119,644 bytes | 104,962,575 bytes | 0.11% | 3 min 28 s |

Linux builds use profile-guided and link-time optimisation in releases, so `libxul.so` differs at every build and its
diff is most of the Linux partial (8,199,696 bytes); the Windows build has neither, and its b2 to b3 partial carried
37 files. Signed with a throwaway key and served locally, a b2 install downloaded 8,649,907 bytes instead of
97,287,608 and was ready to restart 2.6 s after the check; a b1 install and a b2 install with a changed file each
fell back to the complete MAR and came up as b3.

What it costs: one file serves every install, because the update file is static. An install more than one release
behind downloads the partial for nothing (about 9 MB on Linux) before the complete MAR. Per-build files, a second
partial from older releases, and Chromium's diff format (Zucchini: the 153.9.0esr updater can apply it, Firefox
Nightly's partials use it, Firefox's beta, release and ESR partials still use `mbsdiff`) were not taken;
`docs/research/2026-12-18-updates-partial-badge-whatsnew.md` says why.

## 7. Stop, pace and roll back

**Pace**: a release goes to `beta` first and to `release` after 48 hours if nothing is wrong (section 5). There is no
staged share: a static file answers every install the same way.

**Mozilla's fixes only: at once** (owner's decision, 2026-12-10). A release that changes nothing but the ESR version
(`upstream.txt` moved to Mozilla's next point release, no Sadim change since the last release) goes straight to
`release`. Holding back Mozilla's security fixes helps no one. A release with any Sadim change of its own, even
alongside Mozilla's fixes, goes through beta.

**Stop a bad release**: Actions, Publish update files, Run workflow, with `halt` set to the channel (`release`,
`beta`, `dev` or `all`). That channel's files become `<updates/>` within a minute, with no review. Then open a pull
request that sets `"halt": true` for it in `updates/channels.json` (`scripts/make-update-xml.py halt`), or the next
merge that changes the file publishes the release again. Lift the stop by a pull request that sets `halt` back to
false.

**Roll back** the users already on the bad build: release the last good source as the **next build number**
(`153.9.0.2` after a bad `153.9.0.1`), through beta unless the stop is urgent. The updater refuses only a lower
version (`archivereader.cpp:164`) and profiles refuse to go back to an older version, so a higher number is the only
way back. Never publish an older version, and never roll back past a Mozilla security fix: if the bad change is
Mozilla's, wait for or backport Mozilla's dot release. `tests/update/respin.py` makes a MAR of the same files with a
newer build ID, which is what the update tests install. Every build sets `MOZ_BUILD_DATE` so that `application.ini`,
which the update file is written from, carries the build ID compiled into the binaries.

**Withdraw a beta and reuse its number** (owner, 2026-12-13, for the first `153.9.0.1b1`): halt the channel as above,
delete the GitHub release and its tag (`gh release delete v<version> --cleanup-tag`), and remove the channel's
targets from `updates/channels.json` by pull request. `scripts/sadim-version.py plan` picks the next beta number from
the tags, so with the tag gone the next Release run on `beta` gets the same number again. An install of the withdrawn
build is offered the new one: Firefox's updater skips an update only when the version and the build ID both match its
own (`UpdateService.sys.mjs:1956`), and the new build has a newer build ID.

## 8. Tests

| What | Where | When | Ran on this change |
| --- | --- | --- | --- |
| Update files from a MAR, channels.json rules, halt, versions and Firefox's version order, sign and verify, refusals (no key, wrong key, small key, tampered or unsigned MAR, placeholder certificates) | `tests/update/test_*.py` | Every pull request that touches them (`updates.yml`), a few minutes | Yes |
| The Worker's crash intake and 404 page | `worker/test/` | Every pull request that touches `worker/` or `site/` (`updates.yml`) | Yes |
| The build makes an unsigned complete MAR with its channel ID and reads it back | "Update file" step in both build workflows | Every build | Yes |
| N to N+1 on Linux: unpack N, check a local copy of its update file (`tests/update/serve.mjs`), download, stage, restart, come back as N+1 with the same profile | `tests/update/apply_update.py`, `release.yml` | Every release run | In the sandbox only, on a Linux test build with a throwaway key |
| Partial updates: the plan per channel and target, the file names, `add-partial`'s checks, `current.partial` in channels.json and in update.xml before the complete MAR, refusals (a partial from the wrong release, for the wrong version, a complete MAR passed as a partial) | `tests/update/test_make_update_xml.py`, `PartialUpdateTest` | Every pull request that touches them (`updates.yml`) | CI |
| The release on offer to N+1 with the partial: the client downloads the partial and never the complete MAR (`--partial`); on Linux again with a file the partial patches changed: the updater refuses the partial, the client downloads the complete MAR and still comes back as N+1 (`--fallback`) | `tests/update/apply_update.py`, `release.yml`, step "Partial update from the release on offer" | Beta and release runs once the channel has a release, on Linux and Windows | By hand on 2026-12-18 on Linux with the published 153.9.0.1b1, b2 and b3 and a throwaway key: b2 took the partial only, b1 and a changed b2 fell back |
| The update log after an update: which start opens it, on which channel, the address and its `%OLD_VERSION%`, the pref in `settings/prefs.js`, patch `0032`'s hook, and the switch that turns it off | `tests/update/postupdate.test.mjs` | Every pull request that touches them (`updates.yml`) | CI |
| The address an update check goes to: the host and path in `patches/0030`, and that it names the channel and the build target and nothing about the install | `tests/update/test_update_url.py` | Every pull request that touches them (`updates.yml`) | CI |
| N to N+1 on Windows | `tests/update/apply_update.py`, `release.yml` | Beta and release runs | No: needs the key and a beta or release run |

On a release the update tests use the real signed MARs and the committed certificates. A local run uses
`--replace-certs`, which swaps a throwaway test certificate into the copy's updater, as Mozilla's update-verify does
(`tools/update-verify/release/replace-updater-certs.py`). `scripts/make-mar-keys.sh` gives every certificate the same
size so the swap fits. Throwaway keys exist only in temporary folders and are never committed. The swap changes the
copy's updater, which a partial also patches, so a local partial run needs a partial made from a complete MAR of N
with the same certificate swapped into its updater; a release run uses the real certificates and needs no swap.

## 9. Rotate or replace a key

The updater accepts a MAR that verifies against the primary or the secondary certificate (`archivereader.cpp:89` to
`92`). That second slot is how a key changes without stranding installs.

- **Planned rotation**: make a new key pair offline. Ship a release whose `release_secondary.der` is the new
  certificate, signed as usual with the old primary. Wait until most installs run it (several release cycles), then
  move the new key into `release_primary.der` and `SADIM_MAR_KEY_PRIMARY`, and put a fresh offline key in the
  secondary slot.
- **The primary key leaked or was lost**: delete the secret at once. Sign the next release with the offline secondary
  key from a trusted machine (`SADIM_MAR_KEY_FILE=release_secondary.key.pem scripts/sign-mar.sh sign ...`); every
  install accepts it. That release ships a new primary certificate, after which the new primary goes into the secret.
- **Both keys lost**: no install can update again. Users must download and reinstall by hand.

## 10. Open decisions

- Decided 2026-12-11: updates come from GitHub Releases on this repository, which is public, so clients download
  MARs without signing in; the website and the crash intake are the Worker `sadimbrowser` on the `kimo` account
  (`sadim.saqrcorp.tech`).
- Decided 2026-12-11: versions and channels as in section 2, after twlm-playground's scheme.
- Answered 2026-12-18 by SadimBrowser #130, from the owner's report on the beta: partial updates on beta and release
  (section 6), the dot on the menu button as soon as an update is ready (section 1), and the update log once after
  every update to a higher version on beta and release (`docs/RELEASE_ENGINEERING.md` section 6).
- `[CONFIRM]` The update log after a release with only Mozilla's security fixes: SadimBrowser #130 opens it too, a
  short page (the version, the date, the security line and Mozilla's advisory), where rule 15 of the user research
  asks for feature releases only. The owner is asked. The page also opens as the selected tab, where rule 15 asks for
  a background tab.
- Answered 2026-12-21, from Brave's and Zen's own sources (`docs/research/2026-12-21-brave-zen-updates.md`): the
  switch that turns the update log off exists and is honoured (`sadim.updates.whatsnew.enabled`, default true), and the
  address an update check goes to names the channel and the build target and nothing about the install, as Brave's
  client does and Mozilla's address does not, with `tests/update/test_update_url.py` holding it there. A staged share
  stays open: the update files are static, and a share needs something that answers differently per request.
- `[CONFIRM]` The Settings row for `sadim.updates.whatsnew.enabled`, in Settings, Updates: the pref is read and
  honoured, and the row needs the preferences modules another agent holds.
- `[CONFIRM]` If GitHub limits release downloads at scale, move the update files to R2 or the Worker's static assets
  with a new `patches/0030`, shipped before the move.
