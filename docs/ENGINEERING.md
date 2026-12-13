# Engineering Sadim

How Sadim is built and changed, for an engineer new to the repository. Read `AGENTS.md` first (the map and the
rules), then this. Releases are in `docs/RELEASING.md`. Status, 2026-12-10: CI builds Linux x64 and Windows x64;
nothing is released.

Sadim is Firefox ESR with Sadim's files applied on top. The repository holds only those files, never Firefox's
tree: every build downloads Mozilla's signed source for the version in `upstream.txt` and applies them. Where a
change goes, in order of preference: a preference, a policy, a built-in add-on, branding, then a patch
(`docs/ARCHITECTURE.md` section 1, `SadimBrowser-internal/docs/research/firefox-forks.md` "Patch-set discipline"). The patch set is what
every rebase costs, so it stays small.

## Repository tour

| Path | What it is |
| --- | --- |
| `upstream.txt` | The Firefox ESR version Sadim is built from |
| `scripts/` | Fetch and verify the source (`fetch-source.sh`) and Mozilla's Arabic (`fetch-l10n.sh`); apply Sadim's files (`apply.sh`, `apply-l10n.py`); regenerate art and icons (`make-branding-art.py`, `sync-icons.mjs`); move to a new ESR (`rebase.sh`, `rebase-check.py`); check the patch list (`check-patches.py`) |
| `patches/` | Changes to Firefox's source, each with its reason in `patches/README.md` |
| `branding/sadim/` | Names, icons and installer art, copied over Mozilla's `unofficial` branding |
| `settings/prefs.js` | Sadim's default preferences |
| `theme/` | Saqr Icons over Firefox's toolbar icons, and Sadim's theme in `theme/**/sadim/` (tokens, styles, the Arabic font, the Wasl mark) |
| `l10n/` | String overlays: Firefox messages Sadim words differently, in English and Arabic |
| `mozconfigs/` | Build options: `common`, plus one file per platform |
| `tests/bench/` | The benchmark against stock Firefox ESR |
| `.github/workflows/` | Build Linux, Build Windows, Publish draft, Upstream check |
| `docs/` | Plan (`ARCHITECTURE.md`, `ROADMAP.md`), interface (`DESIGN.md`), research (`research/`), this file, `RELEASING.md` |

## How a build works

The two build workflows run the same steps; `build-linux.yml` adds PGO and LTO. Each step is a script a person can
run on a Linux machine with about 40 GB free.

1. **Checks** (Windows workflow only): `scripts/make-branding-art.py` and `scripts/sync-icons.mjs` run again and the
   job fails if their output differs from what is committed.
2. **Toolchains**: Rust at the version Mozilla uses for this ESR (`RUST_VERSION` in the workflow, from rustup), then
   `~/.mozbuild` restored from the cache. Its key hashes `upstream.txt` and `mozconfigs/`, so changing either
   bootstraps again (1 to 2 minutes more).
3. **sccache**: its cache directory restored (see "Build minutes and sccache").
4. **Source**: `scripts/fetch-source.sh engine` downloads `firefox-<version>.source.tar.xz` from
   archive.mozilla.org, checks Mozilla's GPG signature on it and on `SHA256SUMS` against the pinned key, checks the
   sha256 and extracts it (about 35 seconds).
5. **Arabic**: `scripts/fetch-l10n.sh engine ar` checks out firefox-l10n at the commit the release names in
   `browser/locales/l10n-changesets.json`.
6. **Apply**: `scripts/apply.sh engine <platform>` applies `patches/*.patch` in name order, copies
   `browser/branding/unofficial` to `browser/branding/sadim` and Sadim's branding over it, writes `settings/prefs.js`
   as the branding prefs file, copies `theme/`, puts the Sadim tile over Mozilla's mascot illustrations, applies the
   string overlays (and «تبويب» for «لسان» in Arabic), and copies the mozconfig. It stops at the first file that no
   longer fits.
7. **Configure**: `./mach configure` reads `mozconfig`, bootstraps clang, the sysroot, Wine, the Visual Studio files,
   nasm, node, cbindgen and sccache into `~/.mozbuild` when they are missing.
8. **Build**: `./mach build`. On Linux, `MOZ_PGO=1` builds an instrumented browser, runs it on Mozilla's profile
   pages under Xvfb and builds again with the profile.
9. **Package**: `./mach package-multi-locale --locales en-US ar`: one package with both languages; the interface
   follows the system.
10. **Publish**: the build job hands the package to `publish-draft.yml` through the Actions cache; that job, the only
    one that can write, puts it on the draft release "Test build: `<branch>`".

The same by hand (never on the owner's 8 GB computer):

```sh
scripts/fetch-source.sh engine
scripts/fetch-l10n.sh engine ar
scripts/apply.sh engine linux-x86_64   # or windows-x86_64
cd engine && ./mach configure && ./mach build && ./mach package-multi-locale --locales en-US ar
```

## Build minutes and sccache

Measured from the Blacksmith CI logs of the build runs on 2026-12-10 (8 vCPU runner, `blacksmith-8vcpu-ubuntu-2404`):

| Build | sccache | Build step | Whole job | Billed minutes |
| --- | --- | --- | --- | --- |
| Windows x64 (no PGO) | none | 18.0 to 23.6 min (5 runs) | 21.2 to 25.4 min (4 runs) | 176 to 208 |
| Windows x64 (no PGO) | empty cache | 29.3 min (1 run, pull request #14) | 35.2 min | 288 |
| Linux x64 (PGO, LTO) | empty cache | 49.0 to 64.9 min (3 runs) | 52.4 to 69.7 min (4 runs) | 424 to 560 |
| Linux x64 (PGO, LTO) | warm cache, same ESR | 27.7 to 28.0 min (2 runs) | 30.5 min | 248 |

A warm cache saved 21 minutes, 43%, of the Linux build step. The slowest empty-cache run, 64.9 minutes on pull
request #14 with the same mozconfig options as before (0.35% hits), shows how much one runner can vary. The sccache directory was 2.1 to 2.6 GB; restoring it
took 5 seconds and saving it 4. Profile-use compilations miss on every run: sccache hashes the profile into the key
(sccache 0.15.0, the version Mozilla bootstraps for ESR 153), and the profile changes each run.

Since 2026-12-10 both builds use sccache (`mozconfigs/common` turns it on when `SADIM_SCCACHE` is set; the workflows
set it). On Windows an empty cache costs time: its first build took 29.3 minutes against 18.0 to 23.6 without sccache
(1.5% hits, every object written to the cache). A warm cache is expected to win it back, since Windows has no
profile-use pass and all of its compilation can hit; the second build on pull request #14 measures it, and Windows
keeps sccache only if the warm build beats the builds without it.

- **Backend.** sccache keeps its local cache in `~/.cache/sccache` (8 GB at most), and the workflow saves that
  directory to Blacksmith's Actions cache with `actions/cache` as one entry per run, restoring the newest. Not
  sccache's own GitHub Actions backend (`SadimBrowser-internal/docs/research/firefox-engineering.md` 7.6): the build steps run Mozilla's
  code and must not receive the Actions runtime token, which that backend needs in their environment. Owner's
  decision, 2026-12-10.
- **Scope.** A pull request reads caches its own runs saved and those of `main`. `main` does not build, so the first
  build of every pull request is cold (seen on 2026-12-10: a new branch found no cache).
- **`main` is not built after each merge yet.** It would give every pull request a warm first build, for about 75
  runner minutes a merge. Revisit once the Windows cache gain is measured. Owner's decision, 2026-12-10.
- **Measure it.** Actions, Build Linux or Build Windows, Run workflow: sccache `off` compiles without it, `cold`
  starts empty and saves, `on` (the default) restores. Run `cold` then `on` on the same commit and compare the Build
  steps; the "sccache stats" step prints hits and misses.

## Add a preference

1. Find the name in the pinned source, for example in `modules/libpref/init/StaticPrefList.yaml`,
   `modules/libpref/init/all.js` or `browser/app/profile/firefox.js` of an extracted tree, or in Mozilla's GitHub
   mirror at the release tag, for example
   `https://github.com/mozilla-firefox/firefox/blob/FIREFOX_153_9_0esr_RELEASE/modules/libpref/init/all.js`.
2. Add `pref("name", value);` to `settings/prefs.js` under the matching heading, with a comment saying why. These are
   defaults a user can change in `about:config`, not locks.
3. Build and check the value in `about:config`. The rebase check warns when a later ESR no longer has the name.

## Add or refresh a patch

1. Use a patch only when a preference, a policy or a built-in add-on cannot do it. Take the next free number in your
   range (pull requests in flight each hold a range so their patches do not collide).
2. Make a tree with Sadim's patches applied and commit it, so `git diff` shows only your change:

   ```sh
   scripts/fetch-source.sh engine
   cd engine
   git init -q && git add -A && git commit -qm "Firefox $(cat ../upstream.txt)"
   for p in ../patches/*.patch; do patch -p1 < "$p"; done
   git add -A && git commit -qm "Sadim patches"
   # edit, then:
   git diff > ../patches/0050-what-it-does.patch
   ```

3. Add a row to `patches/README.md` with one reason, then run `scripts/check-patches.py`. CI runs it too.
4. **Refresh a patch** when the rebase check reports it failed or applied with fuzz: in a tree of the new version,
   apply the patches before it, apply it with `patch -p1 --merge < patch` (or fix each `*.rej` by hand), then write
   it again with `git diff` as above. Keep its name and its reason, unless the reason changed.

## Add or change a string, in both languages

Every user-facing string exists in Arabic and English. Arabic is written natively in Modern Standard Arabic, never
machine-translated; a tab is «تبويب»; the word list is in `docs/DESIGN.md`, "Words".

- **A Firefox string Sadim words differently**: add the message, with its Firefox id, to the overlay file at its
  firefox-l10n path, once under `l10n/en-US/` and once under `l10n/ar/` (for example
  `l10n/ar/browser/browser/aboutDialog.ftl`). `scripts/apply-l10n.py` replaces the message by id and fails if the
  file or id is gone. Write both in the same commit.
- **Sadim's names**: `branding/sadim/locales/<locale>/brand.ftl` and `brand.properties`.
- **A new string for Sadim's own interface**: there is no mechanism yet for new frame strings; the first change that
  needs one adds it, with both languages. The built-in Wasl add-on (M4) will carry its own
  `_locales/ar/messages.json` and `_locales/en/messages.json`.
- Check both languages on screen, light and dark (`docs/DESIGN.md`, "Checklist for a screen").

## Add an icon

Every interface icon is a Saqr Icons icon (`.agents/memory/saqr-icons.md`). Add the Firefox path and the Saqr Icons
name to `ICONS` in `scripts/sync-icons.mjs`, run `node scripts/sync-icons.mjs`, and commit the script with the
regenerated `theme/` (full steps in `docs/ICON-LICENSES.md`). Never edit `theme/` by hand outside `sadim/` folders.

## Debug CI

Each build run shows its steps in Actions; Blacksmith's Run History (app.blacksmith.sh) has the same logs with CPU and
memory for the job. Where a failure usually comes from:

| Step | Usual cause | Fix |
| --- | --- | --- |
| Branding art, Saqr Icons | Committed output differs from the script's | Rerun the script, commit its output |
| Fetch and verify the Firefox source | `upstream.txt` names a version Mozilla has not published, or a check failed | Never skip a check; fix the version |
| Apply Sadim's files | A patch, icon target, string id or Arabic word form no longer fits | Run `scripts/rebase.sh "$(cat upstream.txt)"` locally for the full list |
| Configure | A bootstrap download failed | Rerun the job |
| Build | A compile error, or memory | Search the log for `error:`; check the job's peak memory |
| Package | A locale file missing from the merge (for example `brand.properties`, fixed by `patches/0004`) | Check `browser/locales/l10n.toml` and `scripts/apply.sh` |
| Publish | The package's cache entry was not found | Rerun the workflow |

The Upstream check gives the same answer as the Apply step in a few minutes on a pull request that changes patches,
overlays or preferences. To reproduce a build failure, run the steps in "How a build works" on a Linux machine.

## Run the benchmark

`tests/bench/bench.py` compares a Sadim build with stock Firefox ESR of the same version, on one Linux machine,
interleaving the two. It needs an X display, `xdotool`, sudo (it drops the page cache before each cold start) and
geckodriver 0.37.1 beside it.

```sh
sudo apt-get install -y xvfb xdotool
Xvfb :77 -screen 0 1920x1080x24 &
python3 -m venv .venv && .venv/bin/pip install -r tests/bench/requirements.txt
curl -fsSL https://github.com/mozilla/geckodriver/releases/download/v0.37.1/geckodriver-v0.37.1-linux64.tar.gz \
  | tar -xz -C tests/bench
# Sadim: the tar.xz from the branch's draft release. Stock ESR of the same version:
curl -fsSLO "https://archive.mozilla.org/pub/firefox/releases/$(cat upstream.txt)/linux-x86_64/en-US/firefox-$(cat upstream.txt).tar.xz"
.venv/bin/python tests/bench/bench.py --display :77 --out results.json \
  sadim=/path/to/sadim/sadim stock=/path/to/firefox/firefox
```

It prints the medians and writes every run to `results.json`. The budgets and where to record them are in
`docs/RELEASING.md`, "Budgets".
