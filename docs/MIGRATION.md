# The migration: a layout that says where things are

The repository works. Its problem is that a newcomer has to read 628 lines of `scripts/apply.sh` to learn that
`features/` becomes `browser/components/sadimfeatures`. This is the plan to fix that without changing what the build
produces.

Two rules govern every step:

1. **The applied tree does not change.** Not one file, not one byte. A step that changes the output is not a move,
   it is a change, and it belongs in its own pull request with its own reason.
2. **Every step is safe to stop at.** Each one is a pull request that leaves `main` building, passing and behaving
   exactly as before. If the work stops after step 4, the repository is better than it was and nothing is half-moved.

## 1. The rule behind the layout

> One directory per engine component, named as the engine names it, with its strings and tests beside it. Files that
> land at a path outside a component keep their engine path. Nothing that is not the browser sits next to the browser.

That is what `theme/` and `international/` already do: `theme/toolkit/themes/shared/sadim/tokens.css` is exactly where
it lands. The migration finishes the convention for the code.

## 2. The target

```
components/     Sadim's browser code, one folder per engine component
                sadimtor  sadimvpn  sadimfeatures  sadimtabs  sadimprivacy  sadimmigration
                sadimshield  sadimaddons  sadimperformance  sadimupdate  sadimwarnings
extensions/     built-in add-ons: wasl/, newtab/ (the home feed, the sponsored shortcut, the site icons)
theme/          styles and icons, at their engine paths            (unchanged)
brand/          the mark the art is drawn from                     (unchanged)
branding/       names, icons, installer art, the art replacement list   (unchanged)
settings/       prefs (split into layers), first run, bookmarks    (unchanged paths)
l10n/           overlays on Firefox's own strings                  (unchanged)
international/  regional code and strings, at their engine paths   (unchanged)
search/         Nour, the default engine                           (unchanged)
patches/        the differences to Firefox                         (unchanged)
build/          scripts/, mozconfigs/, packaging/, ci/
tests/          every check                                        (unchanged)
services/       site/, worker/, waitlist/, shield/, sync/  (what is not the browser)
updates/        update channels and certificates
launch/         hosts.json
docs/           this documentation
.github/        workflows, the contribution rules                  (unchanged)
```

Thirty-three top-level directories become seventeen.

### What moves where

| Today | After | Why |
| --- | --- | --- |
| `components/tor/` | `components/sadimtor/` | it lands as `browser/components/sadimtor`; the folder should say so |
| `vpn/` | `components/sadimvpn/` | it is a component, and its engine name is `sadimvpn` |
| `features/` | `components/sadimfeatures/` | one home for all browser code |
| `tabs/` | `components/sadimtabs/` | same |
| `privacy/` | `components/sadimprivacy/` | same; it lands as `browser/base/content/sadim/privacy`, and the name says what it is |
| `arcimport/` | `components/sadimmigration/` | it lands as `browser/components/migration/sadim`; "migration" is the engine's word |
| `homepage/` | `extensions/newtab/home/` | it is new tab code, and it lands inside the new tab add-on |
| `sponsored/` | `extensions/newtab/sponsored/` | same |
| `newtab/tippytop/` | `extensions/newtab/tippytop/` | same |
| `extensions/wasl/` | `extensions/wasl/` | already right |
| `scripts/`, `mozconfigs/`, `packaging/` | `build/scripts/`, `build/mozconfigs/`, `build/packaging/` | they make a build; they are not the browser |
| `site/`, `worker/`, `waitlist/`, `shield/` | `services/…` | they run off the browser |
| `patches/`, `theme/`, `brand/`, `branding/`, `settings/`, `l10n/`, `international/`, `search/`, `updates/`, `launch/`, `tests/`, `docs/` | unchanged | already right, already at engine paths, or already named for what they are |

Two of these were judgement calls, and both are now decided (owner, 2026-12-20):

- **`arcimport` → `components/sadimmigration/`,** the engine's word in the path, with a short `README.md` inside it
  whose first line says Arc: the word a person searches for, where they land.
- **The new tab's three parts in one folder.** `extensions/newtab/` with `home/`, `sponsored/` and `tippytop/` under
  it: one surface, one home, one `locales/` for the strings they share.

### The alternative I did not choose

A full mirror: `overlay/browser/components/sadimtabs/`, `overlay/toolkit/themes/shared/sadim/` and so on, so that
every path in the repository is the path in the tree. It is the cleanest possible answer to "where does this land",
and it is what Tor Browser does.

I did not choose it because it moves 1,200 files to save a table, and because it separates every string from the code
that uses it: English in `overlay/browser/locales/`, Arabic in `overlay/l10n-base/ar/`, and the component somewhere
else. Every string Sadim has exists in both languages and the two are edited together; a rule that pulls them apart
costs more every day than a mirror saves once. If he wants the mirror later, this plan is a step toward it, not away:
the components are already named for their engine paths.

## 3. Step 0: the safety net

Before moving anything, make "the applied tree did not change" a check instead of a promise.

- `scripts/apply.sh --fingerprint` writes `sha256  path` for every file it writes, sorted. Nothing else changes.
- `tests/apply/tree.sha256` commits today's fingerprint for the ESR in `upstream.txt`.
- `upstream-check.yml` runs `scripts/apply.sh` and compares. A move that changes the output fails, and says which
  file.

The output is deterministic already: the ESR is pinned, the Tor bundle and the WireGuard bridge are hash-pinned, the
fonts and art come from this repository, and `SADIM_VERSION` is set. The one maintenance rule: when `upstream.txt`
moves, the fingerprint is regenerated in the same pull request, and the diff is reviewed like any other change.

This is the step that makes every later step safe to stop at, so it goes first and it goes alone. It goes into
CI (owner, 2026-12-20): one workflow run per pull request that touches the overlay is cheaper than arguing about
whether a move was safe.

## 4. The moves, in order

Each is one pull request. The order is from least to most entangled; stop wherever you like.

| # | Move | Touches | Risk |
| --- | --- | --- | --- |
| 1 | The documents (`docs/README.md`, `MAP.md`, `MAP.ar.md`, `LAYERS.md`, `PATCHES.md`, `ADDING-A-FEATURE.md`, `TESTING.md`, `GLOSSARY.md`), and the pointers in `ENGINEERING.md` | docs only | none |
| 2 | `scripts/check-map.py`: every top-level directory has a row in `MAP.md`, every patch named exists, every "lands at" path is written by `apply.sh` | one script, one workflow | none |
| 3 | Replace the 120 "internal … notes" references with the public document that holds the decision, or drop the reference | 120 files, comments only | none to the build; review the wording |
| 4 | `vpn/` → `components/sadimvpn/` | `apply.sh`, 17 files that name it | low |
| 5 | `features/` → `components/sadimfeatures/` | `apply.sh`, 13 files | low |
| 6 | `tabs/` → `components/sadimtabs/` | `apply.sh`, 19 files | low |
| 7 | `privacy/` → `components/sadimprivacy/` | `apply.sh`, 20 files | low |
| 8 | `arcimport/` → `components/sadimmigration/`, with a `README.md` naming Arc on its first line | `apply.sh`, 6 files | low |
| 9 | `components/tor/` → `components/sadimtor/` | `apply.sh`, `fetch-tor.sh`, `check-tor.sh`, docs | low |
| 10 | `homepage/`, `sponsored/`, `newtab/tippytop/` → `extensions/newtab/` | `apply.sh`, 20 files | medium: three blocks become one, and the string merge changes a loop |
| 11 | `scripts/`, `mozconfigs/`, `packaging/`, `ci/` → `build/` | every workflow, every script that calls another script, 101 files | medium: paths in CI are the ones that break quietly |
| 12 | `site/`, `worker/`, `waitlist/`, `shield/`, `sync/` → `services/` | workflows, `wrangler.toml` paths, `DEPLOYMENT.md` | medium: Cloudflare's build paths are set in the repository |
| 13 | `settings/prefs.js` split into layers (content, not paths) | one file becomes three, `apply.sh` concatenates them in today's order | low, and the fingerprint proves it |
| 14 | `apply.sh` reads a mapping table instead of 15 copy blocks | `scripts/apply.sh`, `scripts/overlay.map` | medium: do it last, when the paths have stopped moving |

### The template for a move

```sh
git switch -c karim/<slug>
git mv vpn components/sadimvpn
# apply.sh: the block that copied vpn/ now names components/sadimvpn/
#   and its target stays browser/components/sadimvpn: the engine path does not change
rg -l 'vpn/' scripts tests .github docs mozconfigs packaging | xargs sed -i 's#\bvpn/#components/sadimvpn/#g'
rg -n 'vpn/' scripts tests .github docs     # nothing left that means the old path
python3 scripts/check-patches.py
git diff --stat patches/                     # must be empty: a move never touches a patch
scripts/apply.sh engine linux-x86_64         # or let CI do it
python3 tests/apply/test_tree.py             # the fingerprint is identical
```

Then the pull request: the `build` label, both platforms, and a message that says "no behaviour change, the applied
tree is identical" with the fingerprint check as the evidence.

### What a move must never do

- Touch `patches/`. A patch refers to engine paths, which do not move. If a patch has to change, the move was not a
  move.
- Change a target path in the tree. `vpn/` becomes `components/sadimvpn/`; it still lands at
  `browser/components/sadimvpn/`.
- Rename an engine-facing name (`sadimtor`, `sadimvpn`, `browser/sadim/*.ftl`). Those are compiled into installed
  builds and read by Firefox's build files.
- Move anything during a release. See the timing note below.

## 5. The prefs split

`settings/prefs.js` is 894 lines and 271 preferences at `main` 24c8d2b (2026-12-20), and it mixes three kinds of
decision. Tor Browser splits the same material into layers, and the split is the model here: their
`browser/app/profile/000-tor-browser.js` is 165 lines and 68 prefs and begins with `#include 001-base-profile.js`,
whose 1,180 lines and 568 prefs are the hardening layer above upstream's 3,632-line `firefox.js`. Nearly every line of
theirs carries the issue id that argued for it, and the prefs that must not be overridden are `locked` where they are
declared, so the lock is visible where the value is. We take the boundary and the comment discipline, not the volume.

| File | What it holds | Test |
| --- | --- | --- |
| `settings/prefs/000-hardening.js` | what any privacy browser would want: telemetry off, speculative connections off, TLS and DNS policy, Safe Browsing off until a key is given | would a different fork want this? |
| `settings/prefs/001-sadim.js` | Sadim's product choices and its own behaviour: tabs and spaces, the home feed, SShield, focus mode, the savers, the update log, the help links | does it name something of Sadim's? |
| `settings/prefs/999-locked.js` | `locked-prefs.js` as it is today | must the user be unable to change it? |

`scripts/apply.sh` concatenates them in that order into `firefox-branding.js`, exactly as it already appends the
first-run screens, the Safe Browsing block and the locked prefs. The order today is defaults, first run, Safe
Browsing, locked; the split keeps it. No `#include`, no new packaged file, no patch.

The fingerprint from step 0 is the proof: the generated `firefox-branding.js` must be byte-identical before and after.
After the split, the comment on each pref keeps its reason, and a security review reads 000 and 001 as two questions
instead of one.

## 6. Timing

Sadim's first stable release is planned for 22 December 2026. Do not start the moves before it ships:

- Steps 1–3 (documents, the map check, the dead references) are safe at any time and can go now.
- Step 0 needs a CI run on the pinned ESR; do it after the release, or on a branch, so a red check cannot block the
  release.
- Steps 4–14 are one a day at most, and none of them on a release day.

## 7. What this plan does not do

- It does not change a single line of browser behaviour.
- It does not add a patch. If a step seems to need one, the step is wrong.
- It does not rename Sadim's own components in the engine, its strings, its prefs, or its build files. A Mozilla
  developer should be able to work in `browser/components/sadimtabs` without learning anything new.
- It does not fix the documentation's other weakness: some documents are audits that will age. That is why
  `docs/README.md` separates "understand" from "audits" and dates every audit.
- It does not touch the patch surface. The source audit's ordered list for that is separate work, after the release,
  in its own order: one patch per manifest instead of nine and nine (`patches/README.md`), a CI drift report that
  applies the set to a new ESR and names the patches and hunks that moved, and one `preferences.js` patch that loads a
  single module registering every Settings section instead of seven. All three reduce the patch surface; none of them
  is a move, and mixing them into this plan would put a build-file change in the same pull request as a `git mv`.
