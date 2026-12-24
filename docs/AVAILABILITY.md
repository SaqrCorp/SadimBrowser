# Availability

What a person can install today, who can get it, on which channel, and what gates each step. It describes the tree
and the packages as they are on 2026-12-21, not what is planned. Sources for every claim are named at the end.

## What is built

Two packages, and only two: a Windows x64 installer (and a zip beside it) and a Linux x86_64 archive. Nothing is built
for macOS, for Windows on ARM, for Linux on ARM, or for 32-bit Windows.

Both are Firefox ESR 153.9.0 plus Sadim's patches (`upstream.txt`, `patches/`), so the systems they run on are the ones
Firefox 153 runs on, narrowed to x64:

| | Floor | Where it comes from |
| --- | --- | --- |
| Windows | Windows 10 or later, 64-bit | Firefox 153's requirements, and `docs/INSTALL.md` |
| Linux | x86-64, glibc 2.18 or newer, GTK 3, the C++ library of GCC 9 or newer (Ubuntu 20.04 and Debian 11 have both) | `docs/INSTALL.md` |
| Linux, the on-device models only | glibc 2.34 and GCC 12's C++ library (`GLIBCXX_3.4.30`), for `libonnxruntime.so` | `docs/INSTALL.md` |

The browser starts and works without the models on a system between those two floors; what it loses there is the
on-device features, not the browser.

## Channels

`updates/channels.json` declares three channels, and the update files are what actually reach an install.

| Channel | Who it is for | What it offers today |
| --- | --- | --- |
| `test` | nobody: it exists so a build can be pointed at a channel that offers nothing | no update, ever (`test-*.xml` is always empty) |
| `dev` | whoever installs a dev build: rolling, replaced in place, no draft | no build yet. Its files are written by `release.yml` from the build itself, which is why the channel is declared with `written_by` and `publish-updates.yml` leaves it alone |
| `beta` | prerelease testers | 153.9.0.1b3 on both platforms, with a partial from b2 |
| `release` | everyone | nothing: no release has been built. The first one fills it |

A build only ever updates from its own channel. The channel id is inside the signed MAR (`sadim-dev`, `sadim-beta`,
`sadim-release`) and the updater refuses a MAR from another channel, so a beta install is never offered a dev build and
the first dev install is a fresh download, not an update.

## What gates each step

Each of these is a setting or a run outside the repository's code, and each one stops the next step rather than
degrading it:

1. **The signing key**: `SADIM_MAR_KEY_PRIMARY` in the protected `release` environment. Without it the sign job logs
   `Signing skipped` and stops; nothing is signed or published.
2. **The variable that lets the sign job run at all**: `SADIM_RELEASE_ENV_PROTECTED` = `true`, a repository variable
   only an admin can set. Without it the sign job is skipped and the build publishes no MAR and no update file.
3. **The environment**: `release`, with a required reviewer and `main` only, so the key is reachable by one job on one
   branch.
4. **The runs**: `release.yml` with `dev`, then with `release`. A release is a draft; the owner publishes it and merges
   `release/channels.json` into `updates/channels.json`, and that merge is what moves the release channel.
5. **Not started**: MSIX packaging, the Microsoft Store, and the internal pre-release that sits between them and 1.0.

`docs/RELEASING-CHECKLIST.md` is the same list as a checklist, with what to look at after each run.

## What is not available, and why

None of these is a setting, so none of them is offered as one:

- **Windows 7 and 8.1.** Firefox 153 requires Windows 10 or later. Sadim is ESR 153 plus patches, so it inherits the
  floor. Reaching those systems means a different engine generation, not a build flag.
- **32-bit Windows.** Nothing has been built or tested for i686, and Firefox's own requirements listing 32-bit does not
  make a Sadim build exist. It would need a build, its own packages, and a test pass before it could be called
  available.
- **macOS.** The source would build; nothing has been built, so nothing is offered.
- **Linux below the floor** (glibc older than 2.18, or an older C++ library than GCC 9's): the package does not start.
- **Windows on ARM and Linux on ARM.** No build.

## The one true thing about "optimized for old systems"

Both builds already use profile-guided and link-time optimisation (`release.yml`), which is the standard lever and is
already pulled. What remains is not a trick and not a preference: fewer processes and less memory per tab, which is
work on the browser, and a smaller install, which is work on what ships inside it. Anything beyond that (a 32-bit
build, a different compositor, a lighter engine) is a project with a build and a test plan behind it, and this file
will say so when it exists rather than promise it now.

## Sources

- `docs/INSTALL.md`: the two platforms, their floors and the installed sizes.
- `updates/channels.json`, `updates/README.md`, `.github/workflows/publish-updates.yml`, `.github/workflows/release.yml`:
  the channels, which workflow writes each, and the signing gate.
- Firefox 153.0 system requirements, read 2026-12-21: https://www.firefox.com/en-US/firefox/153.0/system-requirements/
  (Windows 10 or later; macOS 10.15 or later; glibc 2.17 or newer, GTK+ 3.14 or newer, libstdc++ 4.8.1 or newer).
- `docs/RELEASING-CHECKLIST.md`: the two runs and what each one proves.
