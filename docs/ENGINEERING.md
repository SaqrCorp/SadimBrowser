# Engineering Sadim

How Sadim is built and changed, for an engineer new to the repository. Releasing is in `docs/RELEASING.md`.

Sadim is Firefox ESR with Sadim's files applied on top. The repository holds only those files, never Firefox's
tree: every build downloads Mozilla's signed source for the version in `upstream.txt` and applies them. Where a
change goes, in order of preference: a preference, a policy, a built-in add-on or a Sadim component, branding, then
a patch. Every patch is work on every rebase, so the set stays small.

## Repository tour

| Path | What it is |
| --- | --- |
| `upstream.txt`, `version.txt` | The Firefox ESR version Sadim is built from, and Sadim's own version (`scripts/sadim-version.py`) |
| `scripts/` | Fetch and verify the source (`fetch-source.sh`, `fetch-l10n.sh`, `fetch-tor.sh`); apply Sadim's files (`apply.sh`, `apply-l10n.py`, `make-search-config.py`, `plain-mark.py`, `check-prefs.py`); regenerate art and icons (`make-branding-art.py`, `sync-*.mjs`); move to a new ESR (`rebase.sh`, `rebase-check.py`); release and update tools (`sadim-version.py`, `make-update-xml.py`, `sign-mar.sh`, `make-installers.sh`) |
| `patches/` | Changes to Firefox's source, applied in name order, each with its reason in `patches/README.md` |
| `branding/sadim/`, `brand/sadim/` | Names, icons and installer art (copied over Mozilla's `unofficial` branding), and the mark they are drawn from |
| `settings/` | Default preferences (`prefs.js`), locked preferences (`locked-prefs.js`), first-run screens |
| `theme/` | Saqr Icons over Firefox's icons, and Sadim's own styles in `theme/**/sadim/` |
| `l10n/`, `international/` | String overlays for Firefox messages Sadim words differently, in English and Arabic; the regional switches |
| `components/`, `features/`, `tabs/`, `privacy/`, `vpn/`, `homepage/`, `sponsored/`, `arcimport/`, `search/`, `newtab/` | Sadim's own browser code, copied into the tree by `scripts/apply.sh` |
| `extensions/wasl/` | The Wasl panel, a built-in WebExtension (its own `README.md`) |
| `shield/` | A copy of SShield's tools, lists and crawler from SaqrCorp/SShield-Extended (`docs/SHIELD.md` section 0); never edit it here |
| `mozconfigs/` | Build options: `common`, plus one file per platform |
| `updates/`, `site/`, `worker/` | Update channels and certificates; the website; the Cloudflare Worker that serves it |
| `launch/` | `hosts.json`, the one place for public hosts, the contact address and the operator's name; `scripts/launch-hosts.py` checks and rewrites their literal uses (`docs/LAUNCH-RUNBOOK.md`) |
| `tests/` | Static checks, unit tests and the built-browser checks (below) |
| `.github/workflows/` | CI: builds, tests, release, update files, website deploy, SShield publishing |

## How a build works

`build-linux.yml` and `build-windows.yml` run the same steps on GitHub's `ubuntu-24.04` runners. A pull request
builds only while it carries the `build` label (each build costs runner time); a push to `main`, a run by hand and
`release.yml` always build. A pull request from a fork never builds.

1. **Generated files** (Windows workflow, every push): `scripts/make-branding-art.py` and `scripts/sync-icons.mjs`
   run again and the job fails if their output differs from what is committed.
2. **Runner**: `scripts/ci-disk.sh` frees disk and puts the source, toolchains and sccache on the largest volume.
3. **Toolchains**: Rust at the version Mozilla uses for this ESR, then `~/.mozbuild` and sccache restored from the
   Actions cache, keyed by a hash of the branch so a branch only reads its own caches. Release builds use no cache.
4. **Source**: `scripts/fetch-source.sh engine` downloads the source tarball from archive.mozilla.org and checks
   Mozilla's GPG signature and the sha256. `scripts/fetch-l10n.sh engine ar` checks out Mozilla's Arabic at the
   commit the release names.
5. **Apply**: `scripts/apply.sh engine <platform>` applies the patches, components, branding, preferences, theme,
   strings and mozconfig, and fails at the first file that no longer fits. `scripts/check-prefs.py` runs last.
6. **Configure, build, package**: `./mach configure` bootstraps the toolchains, `./mach build`, then
   `./mach package-multi-locale --locales en-US ar` (one package, both languages). Linux release builds add PGO and
   LTO (`optimize` input, `SADIM_OPTIMIZE`). Windows then runs `scripts/make-installers.sh` for the English and
   Arabic installers. Both make an unsigned MAR.
7. **Publish**: `publish-draft.yml`, the only job that can write, puts the packages on the draft release
   "Test build: `<branch>`"; `delete-draft.yml` removes it when the pull request closes.

The same by hand, on Linux with about 40 GB free:

```sh
scripts/fetch-source.sh engine
scripts/fetch-l10n.sh engine ar
scripts/apply.sh engine linux-x86_64   # or windows-x86_64
cd engine && ./mach configure && ./mach build && ./mach package-multi-locale --locales en-US ar
```

## Build minutes and sccache

Both builds compile through sccache when `SADIM_SCCACHE` is set (`mozconfigs/common`); the workflows set it and keep
the cache in GitHub's Actions cache (10 GB per repository, oldest evicted). Profile-use compilations always miss,
because the profile changes each run. To time a build: Actions, Build Linux or Build Windows, Run workflow, with
sccache `off` (no cache), `cold` (start empty, then save) or `on` (restore). The "sccache stats" step prints hits
and misses.

## Add a preference

1. Find the name in the pinned source (`modules/libpref/init/StaticPrefList.yaml`, `modules/libpref/init/all.js`
   or `browser/app/profile/firefox.js`).
2. Add `pref("name", value);` to `settings/prefs.js` under the matching heading, with a comment saying why. Use
   `settings/locked-prefs.js` only for what protects the user.
3. `scripts/check-prefs.py` (run by `apply.sh`) fails when the pinned source does not read the name.

## Add or refresh a patch

1. Use a patch only when a preference, a policy or Sadim's own component cannot do it. Take the next free number in
   the area's range (`patches/README.md`).
2. Make a tree with Sadim's patches applied and committed, so `git diff` shows only your change:

   ```sh
   scripts/fetch-source.sh engine
   cd engine
   git init -q && git add -A && git commit -qm "Firefox $(cat ../upstream.txt)"
   for p in ../patches/*.patch; do patch -p1 < "$p"; done
   git add -A && git commit -qm "Sadim patches"
   # edit, then:
   git diff > ../patches/0200-what-it-does.patch
   ```

3. Add a row to `patches/README.md` with one reason, then run `scripts/check-patches.py`.

### Refresh a patch

When the rebase check reports a patch failed or applied with fuzz: in a tree of the new version, apply the patches
before it, apply it with `patch -p1 --merge < patch` (or fix each `*.rej` by hand), then write it again with
`git diff`. Keep its name and its reason unless the reason changed.

## Add or change a string, in both languages

Every user-facing string exists in Arabic and English. Arabic is written natively, never machine-translated; a tab
is «تبويب» (`docs/DESIGN.md`, "Words").

- **A Firefox string Sadim words differently**: add the message, with its Firefox id, to the overlay at its
  firefox-l10n path under both `l10n/en-US/` and `l10n/ar/`. `scripts/apply-l10n.py` replaces it by id and fails if
  the file or id is gone.
- **Sadim's names**: `branding/sadim/locales/<locale>/brand.ftl` and `brand.properties`.
- **Sadim's own interface**: Sadim's own parts carry their strings in a `locales/en-US/` and `locales/ar/` folder
  of their own (for example `components/tor/locales/`, `vpn/locales/`), which `scripts/apply.sh` copies into the
  tree.

## Add an icon

Every interface icon is a Saqr Icons icon. Add the Firefox path and the Saqr Icons name to `ICONS` in
`scripts/sync-icons.mjs`, run `node scripts/sync-icons.mjs`, and commit the script with the regenerated `theme/`
(`docs/ICON-LICENSES.md`). Never edit generated icons by hand.

## Tests

| Workflow | What it runs |
| --- | --- |
| `security.yml` | `tests/security`, `tests/defaults`, `tests/search`, `tests/identity`, `tests/launch` (Python unittest), `scripts/launch-hosts.py check`, `scripts/check-names.sh`, shellcheck, actionlint |
| `upstream-check.yml` | `scripts/check-patches.py`, `tests/rebase`, a dry run of every patch and overlay on the pinned source; daily, it proposes a newer ESR |
| `addon-tests.yml` | `node --test tests/*.test.mjs` in `extensions/wasl/` |
| `home-tests.yml`, `sponsored-tests.yml` | `node --test homepage/tests/*.test.mjs`; `node --test sponsored/tests/*.test.mjs` and the test list's signature |
| `shield-tests.yml` | `node scripts/sync-sshield.mjs --check`, `node --test tests/shield/*.test.mjs`, `cargo fmt --check`, `cargo test` and the examples in `components/sadimshield/rust/core` |
| `shield-crawler-tests.yml` | `npm test` in `shield/crawler/` and `shield/crawler-worker/` |
| `unit-tests.yml` | `node --test` over `tests/vpn`, `tests/performance`, `tests/warnings`, `features/tests`, `tabs/tests`, `arcimport/tests`, `components/tor/tests`; `node tests/arabizi/run.mjs`; `tests/bench/test_bench.py` |
| `updates.yml` | Update and version tools (`tests/update`), the Worker (`node --test` in `worker/`), `tests/crash`, `node site/build.mjs` then `node --test site/tests/*.test.mjs` |

By hand, on a built browser: `tests/shield/smoke.py`, `tabs/tests/check_browser.py`,
`tests/performance/test_performance.py`, `tests/privacy/site_panel.py`, `tests/warnings/settings.py`,
`tests/update/apply_update.py`.

## Debug CI

| Step | Usual cause | Fix |
| --- | --- | --- |
| Generated files | Committed output differs from the script's | Rerun the script, commit its output |
| Fetch and verify the Firefox source | `upstream.txt` names a version Mozilla has not published, or a check failed | Never skip a check; fix the version |
| Apply Sadim's files | A patch, icon target, string id, preference or Arabic word form no longer fits | `scripts/rebase.sh "$(cat upstream.txt)"` lists every problem at once |
| Configure | A bootstrap download failed | Rerun the job |
| Build | A compile error, or memory | Search the log for `error:`; the Resources step prints peak memory |
| Package | A locale file missing from the merge | Check `browser/locales/l10n.toml` and `scripts/apply.sh` |
| Check the live site (Deploy site) | The deployed version serves other pages than this run built, or the Worker fails | The run's error gives the rollback command; `docs/DEPLOYMENT.md`, Watch deploys and the Worker |

Actions are pinned to a full commit SHA with the version in a comment. `.github/dependabot.yml` opens one pull request
on Mondays (`ci: bump the actions group ...`) when any action has a release at least 7 days old; it keeps the SHA pin
and moves the comment. Read the actions' release notes, let the checks run, and merge it like any other pull request.
The merge builds both platforms on `main`; add the `build` label first to see a build before merging.

## Run the benchmark

`tests/bench/bench.py` compares a Sadim build with stock Firefox ESR of the same version on one Linux machine,
interleaving the two. It needs an X display, `xdotool`, sudo (it drops the page cache before each cold start) and
geckodriver (version in `docs/DEPENDENCIES.md`) beside it.

```sh
sudo apt-get install -y xvfb xdotool
Xvfb :77 -screen 0 1920x1080x24 &
python3 -m venv .venv && .venv/bin/pip install -r tests/bench/requirements.txt
curl -fsSL https://github.com/mozilla/geckodriver/releases/download/v0.37.1/geckodriver-v0.37.1-linux64.tar.gz \
  | tar -xz -C tests/bench
curl -fsSLO "https://archive.mozilla.org/pub/firefox/releases/$(cat upstream.txt)/linux-x86_64/en-US/firefox-$(cat upstream.txt).tar.xz"
.venv/bin/python tests/bench/bench.py --display :77 --out results.json \
  sadim=/path/to/sadim/sadim stock=/path/to/firefox/firefox
```

It prints the medians and writes every run to `results.json`. The budgets are in `docs/RELEASING.md`, "Budgets".
The SShield benchmark is `tests/bench/protection_bench.py` (`tests/bench/PROTECTION.md`).
