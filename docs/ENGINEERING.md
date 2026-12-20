# Engineering Sadim

How Sadim is built and changed, for an engineer new to the repository. Releasing is in `docs/RELEASING.md`.

Sadim is Firefox ESR with Sadim's files applied on top. The repository holds only those files, never Firefox's
tree: every build downloads Mozilla's signed source for the version in `upstream.txt` and applies them. Where a
change goes, in order of preference: a preference, a policy, a built-in add-on or a Sadim component, branding, then
a patch. Every patch is work on every rebase, so the set stays small.

## Repository tour

The full table, directory by directory, with where each one lands in the Firefox tree and which patch registers it:
[`MAP.md`](MAP.md). The short version:

| Path | What it is |
| --- | --- |
| `upstream.txt`, `version.txt` | The Firefox ESR Sadim is built from, and Sadim's own version |
| `patches/` | Changes to Firefox's source, applied in name order, each with its reason in `patches/README.md` ([`PATCHES.md`](PATCHES.md)) |
| `components/`, `features/`, `tabs/`, `privacy/`, `vpn/`, `homepage/`, `sponsored/`, `arcimport/`, `extensions/wasl/` | Sadim's own browser code, copied into the tree by `scripts/apply.sh` |
| `theme/`, `brand/`, `branding/`, `settings/`, `l10n/`, `international/` | Styles, art, names, preferences and strings |
| `scripts/`, `mozconfigs/`, `packaging/` | Fetching, applying, checking, rebasing, signing, packaging |
| `tests/` | Static checks, unit tests and the built-browser checks ([`TESTING.md`](TESTING.md)) |
| `updates/`, `site/`, `worker/`, `waitlist/`, `shield/`, `launch/` | The surfaces around the browser: update files, the website, the Worker, SShield's lists, the hosts file |

How the three layers fit together, and where a change belongs: [`LAYERS.md`](LAYERS.md). One feature followed end to
end: [`ADDING-A-FEATURE.md`](ADDING-A-FEATURE.md).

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

[`PATCHES.md`](PATCHES.md) has the decision order, the number ranges, the four registration files most patches
touch, and the commands for writing and refreshing one. The short version: try a preference, a policy, a built-in
add-on and a component first; take the next free number in the area; write the row in `patches/README.md` in the same
pull request; run `scripts/check-patches.py`.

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

Which check covers what, and what to run after which change: [`TESTING.md`](TESTING.md).

## Debug CI

| Step | Usual cause | Fix |
| --- | --- | --- |
| Generated files | Committed output differs from the script's | Rerun the script, commit its output |
| Fetch and verify the Firefox source | `upstream.txt` names a version Mozilla has not published, or a check failed | Never skip a check; fix the version |
| Apply Sadim's files | A patch, icon target, string id, preference or Arabic word form no longer fits | `scripts/rebase.sh "$(cat upstream.txt)"` lists every problem at once |
| Configure | A bootstrap download failed | Rerun the job |
| Build | A compile error, or memory | Search the log for `error:`; the Resources step prints peak memory |
| Package | A locale file missing from the merge | Check `browser/locales/l10n.toml` and `scripts/apply.sh` |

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
