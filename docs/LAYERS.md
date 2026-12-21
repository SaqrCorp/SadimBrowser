# The three layers

A Sadim build is one command over an untouched Firefox source tree:

```sh
scripts/fetch-source.sh engine      # Mozilla's signed ESR source
scripts/fetch-l10n.sh engine ar     # Mozilla's Arabic checkout
scripts/apply.sh engine linux-x86_64
cd engine && ./mach build
```

`scripts/apply.sh` is 628 lines and it is the architecture. Everything it does falls into one of three layers, and
every change you make belongs to exactly one of them.

## 1. What the layers are

```
┌─ patches/ ────────────────────────────────────────────────────────────────┐
│ 100 diffs against Mozilla's files. Applied first, with patch -p1.        │
│ They never create or delete a file.                                       │
└───────────────────────────────────────────────────────────────────────────┘
┌─ files (the overlay) ─────────────────────────────────────────────────────┐
│ components/ features/ tabs/ vpn/ privacy/ homepage/ sponsored/           │
│ arcimport/ extensions/ theme/ brand/ branding/ settings/ l10n/            │
│ international/ search/ packaging/ licenses/ newtab/                       │
│ Copied into the tree at known paths. Most of it is new to the tree;       │
│ theme/, branding/ and the certs deliberately replace Firefox's.           │
└───────────────────────────────────────────────────────────────────────────┘
┌─ Firefox ESR ─────────────────────────────────────────────────────────────┐
│ Downloaded, never committed. `upstream.txt` names the version.            │
└───────────────────────────────────────────────────────────────────────────┘
```

Two consequences worth internalising:

- **Nothing in this repository is a copy of Firefox.** If you need to read Firefox's own code, read the fetched
  tree in `engine/`, or Mozilla's source on the web. Never paste it here.
- **A build is reproducible from this repository plus `upstream.txt`.** No generated file is committed that the
  scripts can make (`make-branding-art.py`, `sync-icons.mjs`, `make-theme-art.mjs` are checked by CI).

## 2. Where a change belongs

Ask in this order, and stop at the first yes. The order is the project's rule, not a preference
(`docs/ENGINEERING.md`, `CONTRIBUTING.md`):

| # | Layer | Use it when | Cost |
| --- | --- | --- | --- |
| 1 | **A preference** in `settings/prefs.js` | Firefox already does what you want, just differently | one line, no rebase work |
| 2 | **A policy** or `settings/locked-prefs.js` | the value must not be changeable from the profile | one line, locked forever, so be sure |
| 3 | **A built-in add-on** (`extensions/`) | it can be done in a WebExtension: page content, a panel | an add-on to maintain |
| 4 | **Sadim's own component** (`components/`, `features/`, `tabs/`) | it is new behaviour, and Firefox's build can be told to include it | a patch of 1–2 lines to register it |
| 5 | **Branding, strings, art** | it is a name, a word, a picture, a colour | none, but every string needs Arabic |
| 6 | **A patch** (`patches/`) | Firefox's own file must change, and no pref, add-on or component can reach it | work at every ESR bump, forever |

A patch is the only layer that costs something on every Firefox release, which is why the set is small and why every
patch has a one-line reason in `patches/README.md`. Before you write one, read
[`PATCHES.md`](PATCHES.md), "Before you write a patch".

## 3. The order `apply.sh` works in

The order matters in a few places, and those places are commented in the script. Simplified:

1. **Patches**, in name order (`0001` first). A patch that no longer applies stops the build.
2. **Components**: `components/tor` → `browser/components/sadimtor` (with `fetch-tor.sh` for the platform), `vpn/` →
   `sadimvpn` (with the WireGuard bridge, hash-pinned in `vpn/wireproxy.json`), then every other `components/*`.
3. **Branding**: Mozilla's `unofficial` branding plus `branding/sadim/`, and `settings/prefs.js` becomes
   `browser/branding/sadim/pref/firefox-branding.js`. Firefox reads that file *after* its own `firefox.js`, so its
   values win.
4. **First run, Safe Browsing, locked prefs**: appended to the same pref file, in that order. Locked values come last
   so they win; Safe Browsing is only turned on in builds given `SADIM_SAFEBROWSING_KEYFILE`.
5. **Icons and theme**: Saqr Icons over Firefox's files (each target must still exist), then Sadim's own styles at
   their engine paths (each target must *not* exist).
6. **Features and pages**: the privacy panel, `features/`, `arcimport/`, bookmarks, Firefox's art, the Windows
   manifests, the search configuration, site icons, the built-in add-ons, the home feed, the tab layouts.
7. **Strings**: the l10n overlays by message id, then each locale's Sadim strings.
8. **Certificates, licence page, sponsored module**, then the checks: `check-prefs.py` (every pref name exists in
   this ESR), `check-font-csp.py`, the version stamp, and the mozconfig.

Every copy is guarded: a file that would *replace* a Firefox file fails unless the script intends it, and a target
that *already exists* fails. Those guards are the reason a rebase breaks loudly instead of silently shipping
Firefox's file with Sadim's name on it.

## 4. What each layer may not do

- **A patch may not add a file.** No patch in the set creates or deletes one; Sadim's files come from the overlay.
  If your change needs a new file in the tree, it belongs in the overlay.
- **The overlay may not edit Mozilla's files.** It adds, or replaces a named file on a short list (`theme/`,
  `branding/`, `updates/certs/`, the art in `branding/firefox-art.tsv`). Editing a Mozilla file is a patch.
- **The overlay may not be copied by hand.** Everything that lands in the tree is listed in `scripts/apply.sh`.
  A file in the repository that no script copies is dead weight; `scripts/check-map.py` is meant to catch that, and
  until it exists (`docs/README.md`) the map is kept true by hand.
- **`shield/` is never edited here.** It is a copy of another repository, synced by `scripts/sync-sshield.mjs`
  (`docs/SHIELD.md` section 0).

## 5. Rebasing onto a new ESR

`upstream.txt` moves, and the layers are tested against the new source in this order:
`scripts/rebase.sh "$(cat upstream.txt)"` applies every patch and overlay and reports every problem at once; then
`scripts/rebase-check.py` and the `upstream-check.yml` dry run. What usually breaks, in order of frequency: a patch
in one of the four seams ([`PATCHES.md`](PATCHES.md)), a renamed icon target in `theme/`, a Fluent message id that
Firefox changed, a preference name this ESR no longer reads.
