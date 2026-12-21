# Brave and Zen: how they set up their updates, and what Sadim took

**A record, not instructions.** Written 2026-12-21 against Sadim at `dff7d02`, brave-core
`611e683334763653b0e8c08bec760298b72c40b2` and zen-browser/desktop `dev` at `0e3587b6ce6c` (both read that day). It
answers row ص6, the owner's words on 2026-12-21 at 9:05: "شوف ازاي brave بيظبط الابديتس بتاعه هو و zen… وطبق كل الحلو الي
عند الاتنين". Both are open source, so every claim carries a file and a line.

## Zen: a Firefox, so its update chain is ours

Zen runs Firefox's updater unchanged. What it adds is what a person sees, and one build fix:

| What Zen does | Where | What Sadim has |
| --- | --- | --- |
| On the first start of a new version, a sidebar notification with a link to that version's notes, a donate link and a restart-in-safe-mode action; 15 seconds, then gone | `src/zen/common/modules/ZenUpdates.mjs` (`checkForZenUpdates`, `ZEN_UPDATE_NOTIFICATION_TIMEOUT_MS`) | `components/sadimupdate` + `patches/0032` open that version's page in the update log once. A page rather than a notice; the note is quieter and the page carries the whole entry |
| A pref to turn that notice off | `prefs/zen/updates.yaml` (`zen.updates.show-update-notification`, true) | **Taken**: `sadim.updates.whatsnew.enabled` (default true), honoured by `postUpdatePage` in `components/sadimupdate/SadimPostUpdateRules.sys.mjs`. It closes the switch this repository had listed as `[CONFIRM]` in `docs/RELEASING-UPDATES.md` section 10 |
| A full-window sweep animation on the first start after a build | `ZenUpdates.mjs` (`createWindowUpdateAnimation`, `playWindowSweepAnimation`) | **Not taken.** `docs/DESIGN.md`, Motion: nothing sweeps or draws itself; the same rule that rejected Firefox's check mark drawing itself in the confirmation line |
| Its own version compared against a pref, and the build ID against a second one, so a rebuilt build also announces itself | `ZenUpdates.mjs` (`zen.updates.last-version`, `zen.updates.last-build-id`) | Ours compares this build's version against the version the profile last ran and opens nothing for a rebuild of the same version: a rebuild is not an update a person can see |
| `%VERSION%` in the notes address replaced with Gecko's version rather than Zen's | `src/toolkit/modules/UpdateUtils-sys-mjs.patch` | Ours fills `%VERSION%` with Sadim's own version, which is what the update log's pages are keyed by |
| `-Wl,-rpath=$ORIGIN` for `signmar` on Linux, and an `appname` default in `make_full_update.sh` | `src/toolkit/mozapps/update/updater/updater-common-build.patch`, `src/tools/update-packaging/make_full_update-sh.patch` | Sadim's MAR tools run in CI and in the release workflow, where the libraries are found; nothing to take |

## Brave: a Chromium, so only the parts around the updater transfer

Brave's browser update is Chromium's Omaha updater, a separate service this tree has no equivalent of. What is in
brave-core is the client configuration around it:

| What Brave does | Where | What Sadim has |
| --- | --- | --- |
| The update request carries no cookies, unlike Chrome's own client | `browser/extensions/updater/brave_update_client_config.cc` (`GetNetworkFetcherFactory`, the factory bound to `return false` for every URL) | The same property, by a different route: the address carries the channel and the build target and nothing else (`patches/0030-sadim-update-host.patch`), where Mozilla's own URL also carries the version, the build ID, the locale, the OS version and the distribution. `docs/NETWORK.md` records it as "No identifier", and `tests/update/test_update_url.py` now fails if a placeholder that names the install comes back |
| The update channel comes from the build, not from a pref a page can set | `brave_update_client_config.cc` (`GetChannel`) | `%CHANNEL%` in the same URL, from the build's `application.ini` |
| Several component checks in one request, only when every component is Brave's | `chromium_src/components/update_client/update_checker.cc` (`IsBraveComponent`, the batched check) | Not applicable: Sadim has one thing to update, and system add-ons are off (`settings/prefs.js`) |
| A staged rollout, so a bad release reaches a share of installs first | Not in brave-core: it lives in the Omaha configuration on Brave's servers | **Not taken, and it cannot be with a static file.** `docs/RELEASING-UPDATES.md` section 7 says so: the update file answers every install the same way. A share needs something that answers differently per request, which is a server, and section 1's rule is that no server runs code for an update check. The condition that would change it is written there, not acted on here |

## What this leaves

- The Settings row for `sadim.updates.whatsnew.enabled` is still owed: the pref is read and honoured, but the switch in
  Settings, Updates, needs the preferences modules another agent holds today.
- A staged share stays a decision, not a gap in code: it needs the update files to move off GitHub's static files, and
  that is `[CONFIRM]` in section 10 already.
- Zen's notice instead of a page is a design question for the owner, and the row asked for the mechanics, not a
  redesign of what opens after an update.
