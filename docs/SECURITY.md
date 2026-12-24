# Sadim: security model, requirements and audit

Date: 2026-12-10. Status: M1, nothing released. This file is the engineering side of security: what Sadim protects,
where the trust boundaries are, the requirements every change must keep (each with the check that tests it), and the
findings of the first audit. To report a vulnerability, follow [`.github/SECURITY.md`](../.github/SECURITY.md); do not
open a public issue.

The audit covers the repository at the branch `iiGreenFOXYT/security-audit` against Firefox ESR 153.9.0 (`upstream.txt`):
`patches/`, `settings/`, `scripts/`, `.github/workflows/`, `branding/sadim/` and `l10n/`, read against the Firefox
source extracted by `scripts/fetch-source.sh`. It follows the research in internal research notes ("Decisions mapped
to the research", Security and correctness), internal firefox-forks notes (LibreWolf, Mullvad,
"Locked defaults") and internal firefox-engineering notes section 6.

## 1. Assets

| Asset | Where it lives | Why it matters |
| --- | --- | --- |
| The user's browsing: pages, history, cookies, passwords, form data | The profile (`%APPDATA%\SaqrTech\Sadim` on Windows) and the content processes | The reason to use a browser; never leaves the device unless the user sends it |
| What the user tells or shows the assistant | The Wasl panel; Wasl's gateway | Only what the user attaches, types or lets Wasl browse may reach Wasl (R1) |
| The Wasl session token | The Wasl add-on's background (since 2026-12-12) | The browser's one Saqr ID sign-in (since 2026-12-14): grants the user's Saqr ID and its Wasl allowance. Settings sees only its name and email (R2.6) |
| The browser's privileged code | The parent process, the omni jar, `browser/branding/sadim/pref/` | Runs with the user's full rights; a page must never reach it (R2) |
| Add-on integrity | Mozilla's signature on every add-on | An add-on can read every site it has permission for (R3) |
| The build and its inputs | Mozilla's source tarball, toolchains, this repository, CI caches | Everything users run comes from here (R5, R6) |
| SShield's signing key | Offline, with the owner (`docs/SHIELD.md` section 6.2); its public half in `PINNED_KEYS` | Whoever holds it chooses what SShield blocks and which scriptlets run in every page (R8) |
| The release and update keys (M2) | GitHub secrets, an offline key | Whoever holds them can ship code to every user (updater work, internal architecture notes section 12) |
| The update files and releases | The `updates` prerelease and each version's release on this repository; `updates/channels.json` | Whoever can write releases can stop updates or offer a MAR, but the updater applies only MARs signed with Sadim's key (R4.3) |
| A crash summary the user chose to send | The Worker `sadimbrowser`, its D1 database, the public `crash-data` branch | Holds frames from the crashed process; never the dump, page address or an identifier (R4.5) |

## 2. Threat model

| Attacker | Can | Sadim's answer |
| --- | --- | --- |
| A web page, including one the user attached to Wasl | Run script in a sandboxed content process; put text on the page that tries to instruct the model | Gecko's process sandbox and site isolation; no Sadim code answers a page (R2); page text reaches the model as data (internal architecture notes section 5); actions run only after the user's click |
| A signed add-on from addons.mozilla.org | Read and change the sites it has permission for | Mozilla's review and signature, required and locked (R3); the add-on blocklist locked on |
| A network attacker | See and change unencrypted traffic | Firefox's TLS, HSTS and certificate checks, unchanged; every download in the build is checked (R5) |
| A remote service Sadim talks to (Mozilla's Remote Settings, Wasl) | Send data and configuration | No studies, experiments or system add-on updates (R4); Remote Settings content is signature-checked by Firefox |
| Another program running as the same user | Change the profile, the install folder of a per-user install, or the browser's files | Out of scope: it can already change the browser itself. Locks still stop the simple route, a `user.js` in the profile |
| SShield's list server, or an upstream list author | Serve files to every browser; write rules into the lists Sadim's server job fetches | Every bundle and emergency file is signed offline and checked before install; size, hash, rule-drop and canary checks refuse a broken update; scriptlets run only in the page's world (R8) |
| A pull request author, or someone who can push a branch | Run code in CI with that branch's caches | Least-privilege tokens, pinned actions, no secrets in pull request builds, branch-scoped caches (R6) |
| The machine's administrator | Everything, including enterprise policies | Intended: an administrator's policies can still change locked prefs |

## 3. Trust boundaries

```mermaid
flowchart LR
  W[Web page, content process] -- "no message is answered (R2)" --> P[Parent process: frame, Settings, Wasl sidebar]
  P -- "attached page only, after a click (R1)" --> G[Wasl gateway]
  X[Wasl web app in the sidebar, content process] -- "its own origin only" --> G
  A[Signed add-on, extension process] -- "WebExtension APIs, its permissions" --> P
  R[Mozilla services: AMO, Remote Settings, push] -- "signed data" --> P
  U[GitHub Releases: update files, MARs] -- "MARs signed with Sadim's key (R4.3)" --> P
  P -- "after a crash, only when the user ticks send (R4.5)" --> C[Worker sadimbrowser: crash counts]
  CI[CI: source tarball, toolchains, caches] -- "checked downloads (R5, R6)" --> B[Sadim package]
```

- **Content process to parent process.** Web pages run in Gecko's sandboxed content processes with Fission. Sadim
  adds no window actor, message listener, `about:` page or Experiment API that a page can reach. SShield's
  window actor runs in every web frame but listens to trusted events only (the actor default), and its parent answers
  from the frame's own document address, never an address the child sends (R8.4).
- **The Wasl sidebar (since 2026-12-12).** The one Wasl is the built-in add-on (`extensions/wasl/`): its panel is an
  extension page with no network access, and its background, in the extension process, holds the token and talks
  to Wasl. It signs the browser in to the user's Saqr ID on Saqr ID's own site in a tab ("Sign in with Saqr ID", PKCE,
  client `sadim`), from the panel, Settings or the first run: the code comes back in the done page's fragment (on
  Wasl's or Saqr ID's address only), is bound to a verifier only the background holds, and is traded once for a token
  at Saqr ID. Settings and the first run reach the add-on only through chrome code (`features/SadimSaqrId.sys.mjs` and
  the add-on's parent script), which hears a name and an email back, never the token (R2.6). Firefox's
  chatbot sidebar, which loaded Wasl's web app in its own content process (M1 to round 1), is off with no provider
  set (L6, L7).
- **Built-in branding prefs.** `browser/branding/sadim/pref/firefox-branding.js` (Sadim's defaults followed by the
  locks) loads after Firefox's own defaults. A locked value ignores user values from `prefs.js`, `user.js` and
  experiments.
- **Updates.** The update files are static files on this repository's `updates` prerelease (`patches/0030`). Anyone
  with write access to releases can change them, so the files are not trusted for integrity: the updater applies
  only a MAR whose signature verifies against `updates/certs/` and whose MAR channel ID the build accepts, and never
  an older version. `release.yml` signs only in the protected `release` environment, from `main`.
- **Crash summaries.** The crash reporter posts to the Worker only after the user ticks "send" (unticked by default),
  with Sadim's annotation list and no minidump (`patches/0035`, `0036`). The Worker accepts posts from anyone, keeps
  only daily counts per stack, and is read by `crash-summary.yml` with `CRASH_READ_TOKEN`; the published record has
  signatures, versions, channels, systems and counts.
- **CI.** The build job has a read-only token and no secrets; only the publish job, which runs no build code, can write,
  and only to a draft release. `delete-draft.yml` deletes that draft when the pull request closes and runs no code
  from it. Each branch's caches are its own (R6.6).

## 4. Requirements

Each requirement is testable; the "Check" column names the test. `tests/security/test_security.py` runs in
`.github/workflows/security.yml` on every pull request that touches build inputs, workflows or strings.

### R1. Attach-only: the assistant never sees a page the user did not attach

| ID | Requirement | Check |
| --- | --- | --- |
| R1.1 | No page content, address or selection is sent to Wasl unless the user picked it in that moment: the Wasl add-on's attach button, a suggestion or page action the user picked, or a reading step while the user has "Let Wasl browse" on for that chat (R1.6). Opening the panel, switching tabs, selecting text or loading a page sends nothing | `LockedPrefs.test_required_locks` (the chatbot's `browser.ml.chat.page`, `.menu`, `.shortcuts`, `.shortcuts.smartwindow` locked false); `extensions/wasl/tests/` |
| R1.6 | Browse mode: Sadim's app tools go to Wasl only while the user has the switch on for that chat (off by default, off on a new chat and when the panel closes); a step that opens, clicks, types, scrolls or goes back runs only after the user presses Run; page code runs only in http and https pages, never in private windows, Wasl's sign-in pages or any page of Saqr ID's site; it never types into a password field or sends a form with a password or payment field; at most six steps per message | `extensions/wasl/tests/rules.test.mjs`, `background.test.mjs`, `lib.test.mjs` |
| R1.2 | Firefox's other page assistants stay off and locked: smart window, page assist | `LockedPrefs.test_required_locks` |
| R1.3 | (M4) The Wasl add-on calls `scripting.executeScript` only for a tab id in its attached set; the set starts empty, gains a tab only from the attach control, and empties on a new chat, on closing the panel and when the tab navigates to another site | Unit test in `extensions/wasl/` with a mocked `scripting` API: no call without an attach event; a call with a stale tab id fails |
| R1.4 | (M4) The chip shows exactly the text that will be sent, and the request body contains that text and nothing more from the page | Unit test comparing the chip text with the request body |
| R1.5 | (M4) Never read: password, payment, hidden and file inputs; private windows unless the user turns the assistant on there | Unit test with a fixture page holding each field type |

### R2. No page to chrome: no web page can call a Sadim feature

| ID | Requirement | Check |
| --- | --- | --- |
| R2.1 | No Sadim patch or copied-in file adds a window actor, message listener, `contentaccessible` package, `exportFunction`, `wrappedJSObject`, Experiment API or `URI_SAFE_FOR_UNTRUSTED_CONTENT` `about:` page. One that needs it is listed in the test's allowlist with its reason; a window actor only when its parent answers only its own child, read-only, with bounded inputs and the address from the actor's manager (SShield's, R8.4), or when its parent answers nothing (Retype, R2.5; Read later, R2.7) | `AssistantBoundary.test_patches_open_no_page_to_chrome_path`, `test_sadim_code_opens_no_page_to_chrome_path` |
| R2.2 | The assistant's address is HTTPS, and Firefox's chatbot sidebar is off with no provider, so it is the only assistant page | `AssistantBoundary.test_wasl_address_is_https_and_the_chatbot_is_off` |
| R2.3 | (M4) The Wasl add-on has no `externally_connectable`, no `runtime.onMessageExternal`, and no content script that listens to page messages; its `runtime.onMessage` handler drops any sender with a `tab` or a `url` outside the add-on | Manifest test, and a unit test sending a message with a page sender |
| R2.4 | (M4) The Wasl session token is sent only to the Wasl gateway's origin and never to a content script | Unit test on the fetch wrapper |
| R2.5 | The Retype in Arabic and English actor (`features/SadimLayout*.sys.mjs`) answers no page: its parent has no `receiveMessage`, so nothing the page side sends is acted on; the browser asks the child only when the user opens the context menu on a text field or picks the item; the child skips password, read-only and disabled fields and returns at most 1,000 characters; the text is replaced in the page with the editor's own insertText, so Undo restores it | `AssistantBoundary.test_layout_actor_answers_no_page`; `features/tests/layout.test.mjs` |
| R2.6 | Saqr ID for the whole browser (since 2026-12-14): Settings and the first run ask the Wasl add-on to sign in or out through `features/SadimSaqrId.sys.mjs`, a chrome module with no message listener, and the add-on's parent script; the add-on answers with a name and an email (`setAccount`, whose schema lets nothing else through), never the token. Saqr ID's address is HTTPS. No Saqr ID tab opens from a private or Tor window (the request is refused in the module, the parent script and the background), and the add-on never runs in one, so the panel there never uses the browser's sign-in | `AssistantBoundary.test_wasl_address_is_https_and_the_chatbot_is_off`; `extensions/wasl/tests/rules.test.mjs`, `background.test.mjs` |
| R2.7 | Read later (`features/SadimReadLater*.sys.mjs`, since 2026-12-15) answers no page: its parent has no `receiveMessage`; the child sends nothing on its own and answers only the browser's request after the user picks Save, top page only. The browser checks the reply again with `cleanArticle` (reader view's fields only, each clipped, content at most 2,000,000 characters or refused) and takes the page's address from the browser, never from the reply. A saved article reaches reader view only through `AboutReaderParent`'s cached article (`patches/0097`), found by the address the reader view itself loaded (`actor.manager.documentURI`), and is sanitized there like any article. Files are named by the SHA-256 of the address, so no page chooses a path. Nothing is saved from a private window | `AssistantBoundary.test_read_later_actor_answers_no_page`; `features/tests/readlater.test.mjs` |

### R3. Add-ons: Mozilla's signature is required

| ID | Requirement | Check |
| --- | --- | --- |
| R3.1 | `xpinstall.signatures.required` and `extensions.langpacks.signatures.required` locked true; `extensions.experiments.enabled` locked false; the add-on blocklist locked on. Sadim's ESR build does not compile in `MOZ_REQUIRE_SIGNING`, so these prefs decide (`toolkit/mozapps/extensions/internal/AddonSettings.sys.mjs`) | `LockedPrefs.test_required_locks`; `scripts/check-prefs.py` in `scripts/apply.sh` |
| R3.2 | Sadim signs no add-on; only built-in add-ons in the omni jar skip Mozilla's signature | Review |

### R4. No data upload and no remote changes

| ID | Requirement | Check |
| --- | --- | --- |
| R4.1 | Telemetry upload, usage pings, coverage, user-characteristics and attribution submissions locked off; telemetry reporting compiled out (`MOZILLA_OFFICIAL` unset) | `LockedPrefs.test_required_locks` |
| R4.2 | Studies, Normandy, Nimbus rollouts and add-on discovery locked off, so no remote experiment can flip a pref (Firefox's chatbot code sets `browser.ml.chat.*` from a Nimbus feature, `GenAI.sys.mjs` `onUpdate`) | `LockedPrefs.test_required_locks` |
| R4.3 | System add-on updates from Mozilla's update service locked off. The app updater is built and on in every build (internal audit notes S5): it checks every 6 hours, reads only Sadim's update files on this repository's `updates` prerelease (`patches/0030`), accepts only MAR files signed with Sadim's key (`patches/0031`), and its channel and accepted MAR channel IDs are fixed at build time (`mozconfigs/common`); no pull request build gets the key (internal research notes, Security and correctness). A built Linux updater refused an unsigned MAR with error 19 (2026-12-11, internal audit notes); CI does not check it yet (S11) | `LockedPrefs.test_required_locks`; `tests/update/test_sign_mar.py`; the "Update file" step in both build workflows |
| R4.5 | Crash reports only with the user's consent, unticked by default; no minidump, memory report, page address, comment or heap; only Sadim's annotation list; nothing to Mozilla's crash or telemetry servers (`patches/0035` to `0037`) | `LockedPrefs.test_required_locks` for the address, heap and on-demand locks; `worker/test/crash.test.js` for what the Worker keeps |
| R4.4 | Every locked or default pref name exists in the pinned source | `scripts/check-prefs.py`, run by `scripts/apply.sh` |

### R5. Build inputs are checked

| ID | Requirement | Check |
| --- | --- | --- |
| R5.1 | The Firefox source tarball and `SHA256SUMS`, and the tor bundle, carry a good signature (gpg's `GOODSIG`, so not by a revoked or expired key) by the pinned key or its subkeys, and each file matches its sum | `scripts/gpg-status.sh`; `GpgStatus`; `BuildInputs.test_source_and_tool_pins` |
| R5.2 | Every other download is pinned and checked: Python packages by sha256 (`scripts/requirements.txt`, `scripts/requirements-updates.txt`, installed with `--require-hashes --no-deps --only-binary=:all:`), rustup-init by sha256 (`scripts/install-rustup.sh`), actionlint by sha256, Saqr Icons and firefox-l10n by git commit, the crates of SShield's engine tests by `components/sadimshield/rust/core/Cargo.lock` and crates.io's checksums, Mozilla's Visual Studio files by the sha256 list in the verified source (`build/vs/vs2026.yaml`, checked by `vsdownload.py`) | `BuildInputs.test_python_requirements_are_hashed`, `test_update_tools_install_only_hashed_wheels`, `test_source_and_tool_pins` |
| R5.3 | No download is piped into a shell | `BuildInputs.test_nothing_pipes_the_network_into_a_shell` |
| R5.4 | Every shell script runs with `set -euo pipefail`, passes shellcheck, and removes its temporary files on exit | `BuildInputs.test_shell_scripts_fail_closed`; shellcheck in `security.yml` |

### R6. CI least privilege

| ID | Requirement | Check |
| --- | --- | --- |
| R6.1 | Workflows start from `permissions: {}`; each job asks for what it needs; only the publish and delete-draft jobs write, and only `contents` | `Workflows.test_top_level_permissions_are_empty`, `test_write_access_only_in_publish` |
| R6.2 | Third-party actions are pinned by commit; checkout keeps no token | `Workflows.test_actions_pinned_by_commit`, `test_checkout_keeps_no_token` |
| R6.3 | No `workflow_run` and no `pull_request_target`; `delete-draft.yml` runs on a closed pull request, checks out nothing, uses no action, runs for this repository's branches only and deletes only that branch's draft; no secrets in pull request builds; a pull request from a fork never publishes | `Workflows.test_no_privileged_triggers`, `test_delete_draft_runs_no_pull_request_code`, `test_publish_skips_forks` |
| R6.4 | No pull request text (`github.event.*`, `github.head_ref`, `github.ref_name`, inputs, another job's outputs) is pasted into a `run:` script; it goes through `env:` | `Workflows.test_no_untrusted_expressions_in_scripts`; actionlint |
| R6.5 | Every job has a timeout; builds have a concurrency group | `Workflows.test_jobs_have_timeouts` |
| R6.6 | Each build cache is scoped to its own branch (owner's decision, 2026-12-10). Blacksmith's branch scoping stays on ("each cache entry will be scoped to its branch or tag", docs.blacksmith.sh), and every cache key and restore-key starts with a hash of the branch name (`CACHE_SCOPE`), so no build falls back to a cache saved by `main` or another branch, even if the dashboard setting changed. A release build restores and saves no build cache: no toolchain and no sccache object, so it compiles from the verified source alone. The branch hash is a key prefix, not a boundary: any workflow a writer pushes can name any key, so the release's own rule is what protects it | `Workflows.test_caches_are_scoped_to_their_branch`; `ReleaseChain.test_release_builds_use_no_cache` |
| R6.7 | The MAR signing key is never in CI until the `release` environment has a required reviewer (the repository is public since 2026-12-11, so environments are free; none exists yet). Until then `release.yml`'s sign job is off (it runs only when the admin-only variable `SADIM_RELEASE_ENV_PROTECTED` is `true`) and releases are signed offline | `ReleaseChain.test_signing_in_ci_is_off_until_the_environment_is_protected` |
| R6.8 | Every secret a workflow names has a home: the workflows that may name it and, for the MAR key, SShield's key, the Cloudflare token and the crawler's secrets, the environment every job naming it runs in (`release`, `shield` or `production`); no `secrets: inherit` | `Workflows.test_secrets_only_in_their_jobs` |

### R7. Names

| ID | Requirement | Check |
| --- | --- | --- |
| R7.1 | No Mozilla or Firefox name in Sadim's branding (`brand.ftl`, `brand.properties`, `branding.nsi`, `configure.sh`, the Windows manifests, the About art) or in its brand-name overlays, in Latin or Arabic letters, except `trademarkInfo`, the "not officially associated with Mozilla" statement, which every locale must have | `scripts/check-names.sh` in `security.yml` |

### R8. SShield

| ID | Requirement | Check |
| --- | --- | --- |
| R8.1 | A bundle or emergency file installs only if its Ed25519 signature verifies against `PINNED_KEYS`, its format, age, serial, sizes, hashes, rule counts and canaries pass, and it compiles; any failure keeps the engine in use (`docs/SHIELD.md` section 6.4) | `tests/shield/rules.test.mjs`; `tests/shield/smoke.py` (wrong key, size and hash refused in a build) |
| R8.2 | The TEST key, whose private half is public, is accepted only with `sadim.shield.testKey` on a `test` update channel build (pull request and hand builds), never on `dev`, `beta` or `release`; the sponsored list's TEST file and the home page's weather fixture follow the same rule | `tests/shield/repo.test.mjs` |
| R8.3 | The browser fetches lists only from `sadim.shield.server` over HTTPS, with no cookies and nothing about the user; list hosts are fetched by Sadim's server job, never by the browser | `SadimShieldBundle.sys.mjs` refuses a non-HTTPS server; `docs/NETWORK.md` row |
| R8.4 | SShield's window actors answer no page: trusted events only, cosmetic rules for the frame's own document address, list inputs from the child clipped to 1,000 names of at most 256 characters each (`clipNames`); the look-alike actor's child sends a bare message with no data, its parent reads the address from its own window and the check makes no request | Review; `SadimShieldParent.sys.mjs`, `SadimShieldLoginParent.sys.mjs`, `repo.test.mjs`; `AssistantBoundary.test_shield_parent_bounds_what_a_frame_sends`; `tests/shield/rules.test.mjs` |
| R8.5 | A page load is stopped only by a harmful-sites rule, a dangerous-site entry or an emergency rule, with Firefox's warning page and its "continue". Which list acted is found from the matched rule's text, so the engine is built with the texts: with them off, a harmful-sites page loads instead of being stopped, silently | `smoke.py`; `tests/shield/repo.test.mjs` |
| R8.6 | The new tab's count keeps four numbers per week for this week and last week and four for the running total, in the profile only, cleared with history unless the user unticks it (`patches/0168`): no address, site, rule or time; nothing from a private or Tor window; never sent or put in a crash report (`docs/SHIELD.md` section 7.1) | `tests/shield/count.test.mjs`; `homepage/tests/repo.test.mjs` |
| R8.7 | Fingerprinting protection is on by default (the owner's word, 2026-12-20) and only adds Gecko fingerprinting protection targets: never `privacy.resistFingerprinting`, never a target in `NEVER` (phone or computer, language, time zone, user agent), never one Firefox already turns on taken off. It writes only the four `privacy.*FingerprintingProtection.{overrides,granularOverrides}` preferences, on the default branch at each start and each change, never into the profile's `prefs.js`, so a build without it starts with Gecko's own values; it adds after what the build has in them, puts the build's values back when it goes off, leaves a mode as the build has it where either of its two preferences has a value set by hand or is locked, makes no connection (Mozilla's exception list is read from the profile only, and a failed read is never taken for an empty list), gives a site turned off exactly what it gets with the switch off, keeps a private window's choice for the private session only and does nothing in the Tor window (`docs/SHIELD.md` section 13) | `tests/shield/fingerprinting.test.mjs` |

## 5. Locked defaults

Sadim locks prefs in a default pref file, not with a `policies.json` and not with an autoconfig script:

- `settings/locked-prefs.js` holds 32 `pref("name", value, locked);` lines (2026-12-13). `scripts/apply.sh` appends it to
  `browser/branding/sadim/pref/firefox-branding.js` after `settings/prefs.js`, then runs `scripts/check-prefs.py`.
  Firefox's own parser (`modules/libpref/parser`, built and run on the generated file on 2026-12-10) read 97 prefs,
  28 locked, no errors. Firefox itself uses the same form (`pref("widget.support-xdg-config", true, locked);` in
  `firefox.js`).
- **Why not `policies.json`.** Any active enterprise policy makes Settings show "Your browser is being managed by your
  organization" (`browser/components/preferences/preferences.js:1072`, `Services.policies.status == ACTIVE`) and
  fills `about:policies`. That is false for a home user. Every lock Sadim needs is a pref, so no policy is needed.
  LibreWolf ships both (`firefox-forks.md`, LibreWolf, Defaults); Sadim takes Mullvad's way of showing a lock, checked
  and greyed in Settings, without the "managed" banner.
- **Why not autoconfig.** `general.config.filename` runs a script with the browser's rights, sandboxed only on beta and
  release channels (`nsReadConfig.cpp`). A pref file runs no code.
- **Trade-off.** A lock is fixed at build time: changing one needs a new Sadim release, and a user who wants an
  unsigned add-on cannot flip a pref (they can still load one for the session from `about:debugging`). Locks protect
  against a `user.js` written into the profile, a remote experiment, and a pref changed by mistake; they do not
  protect against a program that can rewrite the browser's own files.
- **Enterprise policies still work** for administrators: Sadim reads `distribution/policies.json` in its install
  folder, `/etc/sadim/policies/policies.json` on Linux, and `HKLM` or `HKCU\Software\Policies\Mozilla\Sadim` on
  Windows (`WindowsGPOParser.sys.mjs` builds the key as `Mozilla\` plus the app name). A Firefox policy under
  `...\Mozilla\Firefox` does not apply to Sadim.
- **What is locked:** add-on signing (R3), no data upload, no studies or rollouts, no system add-on updates (R4),
  attach-only for Firefox's chatbot sidebar (R1), Mozilla's blocked-URI list on. **What stays a default** the user may
  change: everything else in `settings/prefs.js` (tabs, sidebar, new tab, Mozilla accounts, Safe Browsing, the chatbot
  provider). `toolkit.telemetry.enabled` is already locked false by Firefox itself on the release channel
  (`Preferences::SetupTelemetryPref`).

## 6. Safe Browsing state

Off. `browser.safebrowsing.malware.enabled`, `.phishing.enabled`, `.downloads.enabled` and `.downloads.remote.enabled`
are false in `settings/prefs.js`, and the build has no Google API key (`no-google-safebrowsing-api-key`, see
`firefox-engineering.md` section 6, API keys). So Google's lists give no warning for phishing or malware sites and
downloads are not checked. Sadim's phishing warning is SShield's dangerous-site list instead (`docs/SHIELD.md`
section 12), once SShield's key is pinned and its server is deployed. Still on: Mozilla's blocked-URI list (`browser.safebrowsing.blockedURIs.enabled`, now locked on),
Enhanced Tracking Protection's lists from Mozilla, the add-on blocklist, and CRLite and OCSP certificate revocation.
This is finding H1.

Google's key needs a commercial agreement, so Sadim does not wait for it: Sadim ships its own phishing list through SShield
(`docs/SHIELD.md` section 12), checked on the device, with Firefox's deceptive-site page in SShield's words. Google
Safe Browsing stays optional, on top, once Google allows commercial use. The rule is now **no release without
dangerous-site protection**: `release.yml`'s first job runs `scripts/check-protection.mjs`, which passes when
SShield's dangerous list is live (signed by a pinned key, issued in the last 7 days, not expired, not empty, its file
matching its hash, SShield and its warning on in `settings/prefs.js`) or when Safe Browsing is built in (the secret
set and `mozconfigs/common` passing the key file), and otherwise fails before anything is built. A public release is
any build published outside the draft test builds, starting with the dev channel. SShield's list does not check
downloads or malware pages the way Safe Browsing does; its harmful-site lists cover part of that (`docs/SHIELD.md`
section 4.2). To add Safe Browsing on top, the steps:

1. Create a Google Cloud project for Saqr Tech that holds only this key.
2. In that project, enable the Safe Browsing API (APIs and Services, Library).
3. Ask Google for commercial use. Google's Safe Browsing API is for non-commercial use; a browser that Saqr Tech
   ships needs Google's agreement for Safe Browsing, or the paid Web Risk API under Google Cloud's terms. Web Risk
   has its own endpoint (`webrisk.googleapis.com`) and request format, so choosing it also needs a patch to Firefox's
   Safe Browsing client; the Safe Browsing agreement needs none.
4. Create an API key (APIs and Services, Credentials) and restrict it to the Safe Browsing API only. The key ships
   inside the browser, as every browser's does, so it is not a secret from users; keeping it out of the repository
   stops other builds from spending Sadim's quota.
5. Add it as the repository secret `SADIM_SAFEBROWSING_KEY` (Settings, Secrets and variables, Actions, Repository
   secrets; or `gh secret set`, `docs/RELEASING-UPDATES.md` section 4), not a `release` environment secret: the build
   jobs that compile it in run outside the `release` environment, and only the signing job runs inside it. A
   repository secret is readable by any workflow on a branch of this repository that names it, never by a fork's.
   Only `release.yml` names it (`tests/security/test_security.py` checks this) and hands it to its two builds as
   `safebrowsing_key`; a build reads that only when it has a version, which only `release.yml` gives, so pull request
   builds never get it. The key ships inside the browser anyway; the secret keeps it out of the repository and other
   builds off Sadim's quota. Never create a repository secret named `SAFEBROWSING_KEY`: a pull request build would see
   it under the same name.
6. The release build writes the secret to a file (`SADIM_SAFEBROWSING_KEYFILE`, the "Safe Browsing key" step in both
   build workflows), and `mozconfigs/common` passes it with `--with-google-safebrowsing-api-keyfile`
   (`toolkit/moz.configure`, `simple_keyfile("Google Safebrowsing API")`). Firefox puts it in place of
   `%GOOGLE_SAFEBROWSING_API_KEY%` in `browser.safebrowsing.provider.google4.updateURL`, `.gethashURL` and
   `.dataSharingURL`, `browser.safebrowsing.provider.google5.updateURL` and `.gethashURL`, and
   `browser.safebrowsing.downloads.remote.url`. With the key file set, `scripts/apply.sh` sets
   `browser.safebrowsing.malware.enabled`, `browser.safebrowsing.phishing.enabled`,
   `browser.safebrowsing.downloads.enabled` and `browser.safebrowsing.downloads.remote.enabled` to true;
   `browser.safebrowsing.provider.google4.dataSharing.enabled` stays false. Draft test builds keep all of them off and
   have no key. With the secret set, `scripts/check-protection.mjs` counts Safe Browsing only when
   `mozconfigs/common` passes the option; without the secret, a release build says so in
   a notice and relies on SShield's list. Not yet run: no build has had a key, so a release build's warnings are untested
   (UNVERIFIED).

## 7. Findings

Severity: **Critical** lets a page or remote party run code or read data across a boundary without the user;
**High** removes a protection users rely on, or makes one a pref change away from gone; **Medium** weakens a
protection or the build's integrity under some condition; **Low** is defence in depth, privacy hygiene or
correctness. Status: Fixed (in this change), Open (with the plan), Accepted (with the reason).

No Critical finding.

### High

| ID | Finding | Status and fix |
| --- | --- | --- |
| H1 | Safe Browsing is off: no phishing, malware or download warnings from Google (section 6). Google's Safe Browsing API terms bar commercial use without a separate agreement | **Open**, release blocker. Sadim ships its own phishing list through SShield (`docs/SHIELD.md` section 12); Safe Browsing is optional on top. No release without dangerous-site protection: `release.yml`'s first job runs `scripts/check-protection.mjs`, which passes on a live, signed, fresh, non-empty SShield dangerous list or on Safe Browsing built in (the secret set and `mozconfigs/common` passing the key file). Still blocked until the owner runs `scripts/setup-release.sh` and merges the pull request it opens: no SShield key is pinned and no list is published (`docs/SHIELD.md` section 11). A Safe Browsing key is optional (owner's decision, 2026-12-11). The steps are in section 6 and `docs/SHIELD.md` section 11 |
| H2 | Add-on signing was only a default. Sadim's ESR build does not compile in `MOZ_REQUIRE_SIGNING`, so a `user.js` line, an about:config change or an experiment could turn off `xpinstall.signatures.required`; and without `MOZ_REQUIRE_SIGNING`, `extensions.experiments.enabled` lets an add-on use Experiment APIs, which run with the browser's full rights (`AddonSettings.sys.mjs`) | **Fixed**: both locked, with language-pack signing and the blocklist (`settings/locked-prefs.js`, R3.1) |
| H3 | The release workflow's signing job named `environment: release`, but the repository had no environments, so the MAR key would have been a repository secret any pushed workflow could read, and the tag-on-main check runs from the tagged commit's own file (internal audit notes S1) | **Fixed** by turning the job off (R6.7). The owner's step: create `release` with a required reviewer and the branch `main` only (`release.yml` runs by hand on `main`), then set the repository variable `SADIM_RELEASE_ENV_PROTECTED` to `true` (`docs/RELEASING-UPDATES.md` section 4, step 6); until then sign offline with `scripts/sign-mar.sh` |

### Medium

| ID | Finding | Status and fix |
| --- | --- | --- |
| M1 | Both build workflows installed rustup with `curl https://sh.rustup.rs \| sh` when the runner lacked it | **Fixed**: `scripts/install-rustup.sh` downloads rustup-init 1.29.3 and checks its sha256 before running it |
| M2 | `scripts/requirements.txt` pinned versions but not file hashes, so a replaced file on PyPI would install | **Fixed**: every file of each pinned version listed by sha256; pip then refuses anything else |
| M3 | System add-on updates were on: Sadim asked Mozilla's update service (`aus5.mozilla.org`, `extensions.systemAddon.update.url` in `firefox.js`) with its version, build, locale and OS, and would install what came back. Not listed in the privacy defaults (internal architecture notes section 8) | **Fixed**: `extensions.systemAddon.update.enabled` locked false (R4.3). Webcompat fixes now arrive with Sadim's releases |
| M4 | Telemetry, studies and the chatbot sidebar's page and shortcut prefs were defaults. A Nimbus enrolment can set `browser.ml.chat.*` prefs (`GenAI.sys.mjs`), which could turn page sending back on, breaking attach-only | **Fixed**: locked (R1.1, R4.1, R4.2) |
| M5 | A pull request from a fork could reach the publish job; if the organisation ever sends write tokens to fork pull requests, its build would land on a draft release. `publish-draft.yml` also asked for `contents: write` for the whole workflow | **Fixed**: the publish call is skipped for forks; every workflow starts from `permissions: {}` and grants per job (R6.1, R6.3) |
| M6 | Caches restored into builds (`~/.mozbuild` toolchains, sccache objects) are trusted as they are. A branch's own builds can poison that branch's caches; Blacksmith scopes cache entries to their branch by default, and builds never run on `main` pushes, so a pull request cannot poison another branch's build | **Accepted** for test builds. Owner's decision, 2026-12-10: each build cache stays scoped to its own branch; Blacksmith's branch scoping stays on and every key and restore-key carries the branch's hash, so no build restores another branch's cache (R6.6). A new branch's first build starts cold. **Fixed** for releases (internal audit notes S2): release builds restore and save no build cache (R6.6) |
| M7 | Draft test builds are unsigned (no Authenticode, no GPG, no MAR signature) | **Accepted** while nothing is released; the drafts say "Not a release: unsigned". Signing is the updater and installer work (internal architecture notes section 13) |
| M8 | The user agent ended in `Sadim/153.9.0` with no `Firefox/` token (`MOZ_APP_UA_NAME` was unset, so Gecko used the app name). That string is unique to Sadim, so every site could single out its users, and sites that look for Firefox treat Sadim as another browser: addons.mozilla.org showed "Download Firefox and get the extension" instead of its install button (seen in the CI build, 2026-12-10) | **Fixed**: `patches/0010-ua-name.patch` sets `MOZ_APP_UA_NAME` to Firefox in `browser/moz.configure` (configure refuses it from a mozconfig), so the user agent is Firefox ESR's own (`... Gecko/20100101 Firefox/153.0`). A user agent token is not a name a person reads; the interface still says Sadim only |
| M9 | `scripts/requirements-updates.txt`, installed in the signing job beside the MAR key, pinned versions but no hashes (S3) | **Fixed**: every wheel of each version listed by sha256; installed with `--require-hashes --no-deps --only-binary=:all:` |
| M10 | The signature checks accepted any `VALIDSIG` from the pinned key, which gpg also prints for a signature by a revoked or expired subkey (S6) | **Fixed**: `scripts/gpg-status.sh` also requires `GOODSIG` and refuses `BADSIG`, `ERRSIG`, `EXPSIG`, `EXPKEYSIG` and `REVKEYSIG` |
| M11 | Mozilla's DNS over HTTPS rollout (Remote Settings `doh-config`, on in the United States, Canada, Ukraine and Russia) could send every host name to a partner resolver with `network.trr.mode` 0 (S7) | **Fixed**: `doh-rollout.enabled` false, read before the remote record |
| M12 | Geolocation posted nearby Wi-Fi networks to Google's location service, for which Sadim has no key (S8) | **Fixed**: `geo.provider.network.url` empty |
| M13 | The Tor window replays a held page load from `about:sadim-tor` with the system principal, whatever started it (`components/tor/modules/TorStartup.sys.mjs`, `components/tor/content/aboutSadimTor.mjs`; S10) | **Fixed** (2026-12-13): `aboutSadimTor.mjs` replays the held address with a null principal in the tab's origin attributes. Checked with tor connected: the session history entry for the replayed page has a null triggering principal with `privateBrowsingId` 1, not the system principal (internal tor-window notes section 8) |
| M14 | At every start, before any preference loads, Firefox's profile lock resolves the computer's own name through the system resolver (`PR_GetHostByName` in `toolkit/profile/nsProfileLock.cpp`). For the Tor window that is a DNS request outside Tor carrying the host name; the leak test counted two (internal tor-window notes section 8) | **Fixed in the build configuration, not yet measured**: `mozconfigs/common` sets `--enable-proxy-bypass-protection`, which compiles the lookup out, as Tor Browser does. It also hides Share on macOS and Windows and keeps the Linux file picker to local files. The next build's leak test should count 0 at start |
| SAD-1 | The waitlist form (`POST /waitlist/join`) had no bound for everyone together: its per-connection count lives in each isolate's memory and an IPv6 host has a new /64 for every try, so a flood of made-up addresses could write four rows per feature until D1's 100,000 row writes a day ran out, stopping the crash intake that shares the database, and have Wasl send a confirm email to each address (2026-12-15 audit) | **Fixed**: at most 1,000 sign-ups a day are kept (`DAY_JOINS`, the `waitlist_days` count, `worker/src/waitlist.js`); past it the retry page until 00:00 UTC. `worker/test/waitlist.test.js`. A Turnstile check on the form would stop most of a flood before the cap; it needs a site key, a secret and a change on the page (owner) |

### Low

| ID | Finding | Status and fix |
| --- | --- | --- |
| L1 | `publish-draft.yml` built its jq filter from the branch name (`select(.name == \"$name\")`), so a branch name with a quote could change the query | **Fixed**: the filter reads `env.RELEASE_NAME` and `env.FILE`; the package name must match `sadim-*.zip` or `.tar.*` |
| L2 | The package handoff key was the run id alone: a full rerun could not overwrite the first attempt's cache entry and would publish the old package | **Fixed**: the key includes the run attempt and is passed to the publish job as an output, so rerunning only the publish job still works |
| L3 | `scripts/fetch-l10n.sh` left its temporary checkout behind when a step failed | **Fixed**: removed on exit by a trap |
| L4 | No check stopped a Mozilla or Firefox name from entering Sadim's branding | **Fixed**: `scripts/check-names.sh` (R7.1) |
| L5 | Nothing checked that a pref Sadim sets still exists after a rebase; a renamed pref makes a lock silently do nothing | **Fixed**: `scripts/check-prefs.py` runs in `scripts/apply.sh` and fails the build |
| L6 | The context menu's "Ask Wasl" item on a selection (shown whenever a chatbot provider is set, `GenAI.sys.mjs` `canShowChatEntrypoint`) sends the selected text to Wasl in the address (`?q=`), so it can appear in Wasl's request logs. The user picks it, so it meets R1.1 | **Fixed** (2026-12-12): the chatbot sidebar is off and no provider is set (`settings/prefs.js`), the condition the item needs; `browser.css` still hides it. The add-on sends attached text in a POST body |
| L7 | Firefox's `GenAI` window actor runs in every web frame while a provider is set, and sends the current selection to the parent process on mouseup; the parent drops it because shortcuts are locked off. Its events are trusted-only (actor default), so a page cannot trigger it | **Fixed** (2026-12-12): the chatbot sidebar is off and no provider is set, so the actor's condition is not met; not yet checked on a round 2 build `[CONFIRM]` |
| L8 | A page can tell Sadim from Firefox by loading `chrome://branding/content/about-logo.png`, which is web-accessible in every Firefox build (`contentaccessible=yes` in the branding `jar.mn`) | **Accepted**: the same signal every Firefox fork gives |
| L9 | In a per-user install the install folder is writable by the user's own programs, which could add `distribution/policies.json` (root certificates, proxy, force-installed signed add-ons) | **Accepted**: such a program can already rewrite the browser's files (section 2). A per-machine install removes it |
| L10 | Old draft releases from merged or closed branches stay on the Releases page; publishing one by mistake would make a public release and tag of an unsigned build | **Fixed**, owner's decision, 2026-12-10: `delete-draft.yml` deletes the draft named "Test build: <branch>" and its tag, if no release uses the tag, when the branch's pull request closes, merged or not; `publish-draft.yml` publishes nothing for a closed pull request. It runs on `pull_request` closed events, because GitHub refuses `pull_request_target` on public repositories by default. Drafts made before it, or by a hand-run build of a branch with no pull request, are deleted by hand |
| L11 | Settings still says "Send technical and interaction data to Saqr Tech" though nothing is sent (`-vendor-short-name`); the checkboxes are now locked off and greyed | **Open**: the privacy page rewrite in M2 |
| L12 | Toolchains that `./mach configure` bootstraps come from Mozilla's Taskcluster over HTTPS; `mach` checks each against the digest in the task's `chain-of-trust.json`, fetched from the same server, and does not verify that file's signature (`python/mozbuild/mozbuild/artifact_commands.py`) | **Accepted**: Mozilla's own developer tooling does the same; the index is keyed by the verified source |
| L13 | Wasl's inspector guard (Wasl `apps/web/src/features/guard/detect.ts`) treats an outer minus inner window size over 160 px as open developer tools, which is always true in Sadim (250 px with the tab sidebar, 966 px in the 400 px panel), so one main-thread stall over 150 ms covers Wasl with its warning | **Open**: the fix belongs in Wasl, in SaqrCorp/Wasl |
| L14 | The R2.1 scan read only `patches/`, not the folders `scripts/apply.sh` copies in whole (S9) | **Fixed**: `AssistantBoundary.test_sadim_code_opens_no_page_to_chrome_path` scans them, with two allowed uses and their reasons |
| L15 | SShield runs list scriptlets in every page's own world, so whoever holds the SShield signing key can run script in pages (not in the browser's privileged code), and the page's Content Security Policy does not stop it (UNVERIFIED by a test). uBlock Origin and Brave carry the same power over their users | **Accepted** with R8: the key is kept offline by the owner, every update is signed and checked, the TEST key is refused in releases (R8.2). The key exists and is pinned (2026-12-12; `docs/SHIELD.md` section 6.2) |
| L16 | The Wasl add-on asks for `<all_urls>` and `tabs` (`extensions/wasl/extension/manifest.json`), a host permission wider than the job it does: it reads only a page the user attaches, through the panel or the context menu | **Accepted** (2026-12-21, security review): `<all_urls>` is what lets `scripting.executeScript` run in the current tab without a per-tab prompt, and `activeTab` cannot replace it, because the sidebar panel acts on the tab the user is looking at rather than through a browser-action gesture; `tabs` is for the current tab's address and for the sign-in tab the add-on opens and closes. `incognito` is `not_allowed`, the panel's port is checked by add-on id and exact URL with no `externally_connectable` and no content script, and no page can call it (R2). A permission wider than the job, written down with its reason, is defensible; the same permission undocumented is not |
| SAD-2 | The Worker read a request body whole before its size check when the sender sent no Content-Length (a chunked body): `/crash/submit` (`arrayBuffer`), the waitlist form, its leave button and its API (`text`), up to the plan's 100 MB in an isolate of 128 MB (2026-12-15 audit) | **Fixed**: `readCapped` (`worker/src/limit.js`) counts the bytes as they arrive and stops at the cap. `worker/test/crash.test.js`, `waitlist.test.js` |
| SAD-3 | SShield's generic hiding lookup took up to 1,000 class names, ids and exceptions from a frame with no bound on their length; the page chooses its class names, so one page could hand the parent process hundreds of megabytes to hash per frame (2026-12-15 audit) | **Fixed**: `clipNames` (`SadimShieldGeneric.sys.mjs`), at most 256 characters a name, in the parent and the child (R8.4) |
| SAD-4 | Nothing checked which workflows and jobs name each secret: a job outside the `release` environment naming the MAR key, for example, would have passed every test (2026-12-15 audit) | **Fixed**: R6.8 |

### Reviewed with no finding

- `patches/0001-app-vendor.patch`: changes the vendor string only; profiles move to `SaqrTech/Sadim`.
- `patches/0002-sadim-theme.patch`: CSS imports and `jar.mn` lines under `chrome://global/skin/` and
  `chrome://browser/skin/`, neither of which is web-accessible; no script.
- `patches/0041-wasl-builtin-addon.patch`: one `DIRS` entry, so the Wasl add-on is packaged; no code.
- `patches/0155-sadim-sidebar-wasl-icon.patch`: one CSS rule in `sidebar-main.css`; no script.
- `patches/0004-l10n-sadim-branding.patch`: a path entry in `l10n.toml`.
- `settings/prefs.js`: every value lowers data sent or turns off a Mozilla service, except Safe Browsing (H1). All 80
  names exist in ESR 153.9.0 (`scripts/check-prefs.py`).
- `scripts/fetch-source.sh`: checks Mozilla's signature on the tarball and `SHA256SUMS` against the pinned fingerprint
  `14F26682D0916CDD81E37B6D61B7B526D98F0353` with a throwaway keyring, then the sha256.
- `scripts/apply.sh`, `scripts/apply-l10n.py`, `scripts/make-branding-art.py`, `scripts/sync-icons.mjs`: no network
  except the icon fetch at a pinned commit, whose output CI compares with the committed `theme/`; quoting passes
  shellcheck; `sync-icons.mjs` refuses SVGs with script or event handlers.
- `patches/0035` to `0037`: remove the crash ping, unset the consent defaults, drop the dump from both submitters and
  filter the annotations on the device; no new code path a page can reach. Not run on a built Sadim yet
  (`docs/RELEASE_ENGINEERING.md` section 10).
- `worker/src/crash.js`: parses `multipart/form-data` with `Request.formData()` after a size check, accepts only the
  `extra` part, validates every kept field against a pattern, and compares `CRASH_READ_TOKEN` in constant time; no
  dependency.
- Compiler hardening is Firefox's default (`--enable-hardening` is implied, `build/moz.configure/toolchain.configure`);
  the content sandbox is unchanged.
- The pinned actions match their tags: `actions/checkout` v7.0.1 is `3d3c42e5`, `actions/cache` v6.1.0 is `55cc8345`.

## 8. When you change something

- A new pref that protects the user goes in `settings/locked-prefs.js`, with a line in section 5 and, when it is a
  requirement, in `LockedPrefs.REQUIRED`.
- A patch that needs a pattern R2.1 forbids adds an entry to `AssistantBoundary.ALLOWED` with its reason, and a row
  in section 7.
- A new download in a script or workflow is pinned and checked by sha256, signature or commit (R5.2).
- A new workflow starts from `permissions: {}` (R6.1).
- Report vulnerabilities through [`.github/SECURITY.md`](../.github/SECURITY.md).
