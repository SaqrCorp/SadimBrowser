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
    S->>G: download the complete MAR named in it
    S->>S: check the size, then the updater checks the signature and the MAR channel ID
    S->>S: stage the update, apply it on the next restart
    S->>S: once, if the file carried openURL: the update log on the website
```

- **The URL** is compiled into `application.ini`. `patches/0030-sadim-update-host.patch` sets the host to
  `github.com` and the path to `/SaqrCorp/SadimBrowser/releases/download/updates/%CHANNEL%-%BUILD_TARGET%.xml`
  (owner, 2026-12-11). No pref can change it, and the `AppUpdateURL` policy is for tests only: it makes Settings say
  the browser is managed by an organisation.
- **The update files** are static files on the prerelease tagged `updates`, one per channel and platform.
  `publish-updates.yml` writes the `beta` and `release` files from `updates/channels.json`; `release.yml` writes the
  `dev` files. A channel with no release, a halted channel and the `test` channel (no file at all) offer nothing. No
  server runs code for an update check.
- **The files** are complete MARs on each version's GitHub release. There are no partial updates
  (firefox-engineering.md 7.3: about 98 MB each is fine at Sadim's scale).
- **The client** checks every 6 hours (`app.update.interval` in `settings/prefs.js`), checks the download's exact
  size, and hands it to Sadim's updater. The updater refuses the MAR unless it verifies against one of the two
  certificates compiled into it, carries an accepted MAR channel ID, and is not an older version
  (firefox-engineering.md 4.3).
- **Per-user Windows installs** update in the background without the maintenance service because
  `app.update.background.allowUpdatesForUnelevatedInstallations` is true (`settings/prefs.js`; firefox-engineering.md
  4.7). System add-on updates are off: they come from Mozilla's server and need Mozilla's signature.
- **About and the manual download** link to the website: `app.update.url.details` is
  `https://sadimbrowser.sqr.workers.dev/update-log/?lang=%LOCALE%` and `app.update.url.manual` is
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
   with `draft` false, the `date` and the `advisory`, and merge it first: its presence makes the update open the
   update log once (`docs/RELEASE_ENGINEERING.md` section 6). A release with only Mozilla's fixes needs no notes file
   and opens nothing.
3. Run Release with channel `beta`. It checks dangerous-site protection, plans the version with
   `scripts/sadim-version.py plan` (`153.9.0.1b1`, or the next free beta number), builds Windows and Linux on `beta`
   with optimisation and crash report symbols, and waits for your approval of the `release` environment.
4. Approve it. The signing job writes the key to a file only it can read, signs each MAR (`scripts/sign-mar.sh sign`),
   verifies each against the committed `release_primary.der` (`scripts/sign-mar.sh verify`), writes the update files
   and `release/channels.json` (`scripts/make-update-xml.py write`), deletes the key file, and stages a draft
   prerelease `v153.9.0.1b1` with the installers, signed MARs, symbols, `channels.json` and `SHA256SUMS`.
5. The update tests run (section 8): Linux and Windows on a beta.
6. When they pass, edit the draft's notes: under `## English` and `## العربية`, one line per change users will notice
   (the draft starts with the security line). Then publish it. The MAR addresses work from this moment, and
   `deploy-site.yml` rebuilds the website: the download button, the version, the date and the update log take the
   release and its notes from GitHub (`site/lib/github.mjs`); a notes file of the same number stops being "Planned".
7. Open a pull request that copies the draft's `channels.json` over `updates/channels.json`. The review is the second
   sign-off. Merging it runs `publish-updates.yml`, which puts the new `beta-*.xml` files on the `updates` prerelease.
8. After 48 hours with nothing wrong, run Release with channel `release` and repeat steps 4, 6 and 7. The release is
   recorded on both `beta` and `release`, so beta installs move on to it. A release with only Mozilla's fixes skips
   the beta and goes to `release` at once (owner, 2026-12-10), as soon as the pull request moving `upstream.txt`
   passes its builds and checks and the smoke list passes on its build (ten sites, an add-on install, the Wasl panel).

**Dev builds**: run Release with channel `dev`. After the approval it replaces the rolling `dev` prerelease
(`153.9.0.1a1`) and uploads `dev-*.xml` to `updates` at once, with no pull request. Installs check in between find no
file and try again later.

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
          "current": { "appVersion": "153.9.0.1", "displayVersion": "153.9.0.1", "buildID": "20261211130633",
                       "detailsURL": "https://sadimbrowser.sqr.workers.dev/update-log/153.9.0.1/",
                       "openURL": "https://sadimbrowser.sqr.workers.dev/update-log/153.9.0.1/?from=%OLD_VERSION%",
                       "url": "https://github.com/SaqrCorp/SadimBrowser/releases/download/v153.9.0.1/sadim-153.9.0.1.en-US.win64.complete.mar",
                       "size": 97775940, "hashFunction": "sha512", "hashValue": "...",
                       "downloads": [{ "name": "sadim-153.9.0.1.ar.win64.installer.exe", "url": "https://...",
                                       "size": 81234567, "sha256": "..." }] },
          "previous": null
        }
      }
    }
  }
}
```

`scripts/make-update-xml.py write --channels` fills a target's `current` from the signed MAR and moves the old one to
`previous`; it refuses a release that is not newer. `manifests` writes `<channel>-<target>.xml` for every channel and
target, `<updates/>` for a halted channel and for each `--halt` given; `halt --channel <channel> on|off` sets a
channel's `halt` in the file; `info` prints a MAR's product, version, channel and build ID. `openURL` makes Firefox
open the update log once after the update; `downloads` lists the installers the website's Download page offers.

The update files cost nothing on Cloudflare: checks go to github.com. GitHub's limits on release downloads are
UNVERIFIED (`docs/RELEASE_ENGINEERING.md` section 4).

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
| N to N+1 on Windows | `tests/update/apply_update.py`, `release.yml` | Beta runs only (Windows minutes cost twice Linux ones) | No: needs the key and a beta run |

On a release the update tests use the real signed MARs and the committed certificates. A local run uses
`--replace-certs`, which swaps a throwaway test certificate into the copy's updater, as Mozilla's update-verify does
(`tools/update-verify/release/replace-updater-certs.py`). `scripts/make-mar-keys.sh` gives every certificate the same
size so the swap fits. Throwaway keys exist only in temporary folders and are never committed.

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
  (`sadimbrowser.sqr.workers.dev`).
- Decided 2026-12-11: versions and channels as in section 2, after twlm-playground's scheme.
- `[CONFIRM]` If GitHub limits release downloads at scale, move the update files to R2 or the Worker's static assets
  with a new `patches/0030`, shipped before the move.
