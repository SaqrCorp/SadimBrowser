# Patches

A patch here is a diff against the Firefox ESR named in `upstream.txt`, applied with `patch -p1` in name order. It is
the last resort: it costs work at every Firefox release, so the set stays small (105 patches, 1,943 lines added and
672 removed at `80491d7`, 2026-12-21) and every one of them says why it exists.

**The layer is thin; the conflict risk is concentrated.** Nine patches insert into
`toolkit/themes/shared/desktop-jar.inc.mn`, nine into `browser/components/moz.build`, seven into
`browser/components/preferences/preferences.js`, four into `browser/themes/shared/jar.inc.mn`. Adding a file means
editing a manifest patch, and a build-file mistake stops the build rather than a feature. That is the sentence that
costs a newcomer a day and the one a rebase breaks first; everything below it is detail.

The rest of the shape, measured at the same commit: 157 distinct upstream files touched, about 1.5 per patch; 69
patches touch upstream JavaScript (`.js`, `.jsm`, `.mjs`), 12 upstream CSS, 23 a manifest (`jar.mn`, `moz.build`,
`package-manifest.in`, and 32 if the two `jar.inc.mn` includes counted in the seams below are included too); 14
are installer, uninstaller, update or crash-reporter work (`0020`–`0027`, `0030`–`0032`, `0035`–`0037`), which no
layering can deliver and which earn their place permanently.

Older numbers are right at their commit and differ because the tree moved: the source audit measured 1,806 added
lines at `bb4803e`, then patch `0071` grew by 15 lines (1,821 at `9a871e8`), then three patches (1,880 at
`24c8d2b`), then `0197` (1,904 at `ee5e9d1b`), then `0199`–`0201` (1,943 at `80491d7`). The audit's "101 patches" is
the `patches/` directory listing, which includes `README.md`; there are 105 patch files.

`patches/README.md` is the register: one row per patch, one reason. `scripts/check-patches.py` fails a pull request
that adds a patch without a row, or names a patch that is not in `patches/`.

## Reading a patch in 60 seconds

```diff
--- a/browser/components/moz.build
+++ b/browser/components/moz.build
@@ -20,6 +20,7 @@ DIRS += [
     "sadimfeatures",
+    "sadimtabs",
```

The file name says what it is for, the two header lines say which Mozilla files it touches, and the reason in
`patches/README.md` says what it buys. Nothing else is needed to review a patch of this size, and most are this size:
the median is 12 changed lines. The largest, `0190-sadim-form-controls.patch`, is 182 lines in one file.

No patch creates or deletes a file. Everything Sadim adds comes from the overlay (`docs/LAYERS.md`), so a patch is
only ever *lines* in Mozilla's files.

## The numbering: first two digits are the area

| Range | Area | Patches |
| --- | --- | --- |
| `0000`–`0019` | Identity: vendor, theme registration, l10n, names in programs, user agent | 5 |
| `0020`–`0029` | Windows installer and first run | 8 |
| `0030`–`0039` | Updates and crash reports | 6 |
| `0040`–`0049` | About, Settings basics, search configuration, new tab basics | 10 |
| `0060`–`0069` | The Private window with Tor | 4 |
| `0070`–`0079` | The VPN | 3 |
| `0080`–`0089` | The site panel | 1 |
| `0090`–`0099` | Features: reader, dates, regional Settings, actions, split view, read later | 8 |
| `0100`–`0109` | Performance: memory and energy savers | 1 |
| `0110`–`0119` | The sponsored shortcut | 4 |
| `0120`–`0129` | The home feed | 4 |
| `0130`–`0139` | Languages, region, Arabic digits and typography | 8 |
| `0140`–`0149` | The Arc importer | 7 |
| `0150`–`0159` | Tabs, fonts, new tab chrome | 7 |
| `0160`–`0169` | SShield, warnings, the address bar, suggestions | 10 |
| `0170`–`0179` | Sidebar and the about: pages | 3 |
| `0185`–`0189` | Settings pages, surfaces, appearance | 4 |
| `0190`–`0199` | Form controls, date pickers, devtools, right-to-left details | 10 |
| `0200`–`0209` | The version line on every surface | 2 |

A new patch takes the next free number in its area. A new area takes the next free ten-block; write the area into this
table in the same pull request.

## The four seams

Patches concentrate on the files that register things, because that is where a fork has to tell Firefox "build this",
"package this", "show this". 23 of the 105 patches touch one of these four: nine `browser/components/moz.build`, nine
`toolkit/themes/shared/desktop-jar.inc.mn`, seven `browser/components/preferences/preferences.js`, four
`browser/themes/shared/jar.inc.mn`.

That is the shape of Gecko, not a mistake in the set: one line in a list is the cheapest way to make Firefox include
something, and a fork with 12 components and 40 stylesheets will touch those lists often. What it means in practice:

- **On a rebase, read those four files first.** A moved or reordered list is the most common reason a patch stops
  applying.
- **When you add a component or a stylesheet, expect to edit one of them.** That is the whole patch.
- **Do not merge those patches into one.** One registration per patch keeps the reason next to the line, and a
  revert of one feature does not take another feature's registration with it.

Full list of what touches what: `docs/MAP.md` section 3.

## Before you write a patch

Try these first, in this order, and stop at the first that works (`docs/LAYERS.md` section 2):

1. A preference in `settings/prefs.js`. `scripts/check-prefs.py` proves the name exists in this ESR.
2. A lock in `settings/locked-prefs.js`, only for what protects the user.
3. A policy: Sadim ships none, because any active policy makes Settings say the browser is managed by an organisation.
4. A built-in add-on in `extensions/`.
5. Sadim's own component, with a one-line registration patch.

If none of them reaches, the patch is justified. Write the reason in the row as what it buys, not what it changes:
"the vendor names the profile folder, so Sadim never shares Mozilla's" beats "change MOZ_APP_VENDOR".

## Writing one

Make a tree with Sadim's patches applied and committed, so `git diff` shows only your change:

```sh
scripts/fetch-source.sh engine
cd engine
git init -q && git add -A && git commit -qm "Firefox $(cat ../upstream.txt)"
for p in ../patches/*.patch; do patch -p1 < "$p"; done
git add -A && git commit -qm "Sadim patches"
# edit Mozilla's files, then:
git diff > ../patches/0200-what-it-does.patch
```

Then add the row to `patches/README.md`, run `scripts/check-patches.py`, and put the `build` label on the pull
request: a patch that applies is not the same as a patch that compiles.

Rules the checks enforce: the name is `NNNN-lowercase-words.patch`; the diff is in `a/` `b/` form; the number is
unique; the row exists and is not empty.

## Refreshing one

When the rebase check reports a patch failed, or applied with fuzz (`scripts/apply.sh` runs with `--fuzz=0`, so fuzz
is a failure): in a tree of the new version, apply the patches before it, apply it with `patch -p1 --merge < patch`
(or fix each `*.rej` by hand), then write it again with `git diff`. Keep the name and the reason unless the reason
changed. If the patch is no longer needed because the new ESR does it, delete the patch and its row in the same pull
request, and say so in the message.

## A patch that edits a patch

`patches/*.patch` files are themselves part of the tree, and a change to one arrives as a diff whose target is a patch.
`git apply --3way` **fails** on those with `patches/0185-…: does not match index`, because the three-way merge wants the
blob the patch records and the file it names is a patch, not a source file. It is not a conflict and there is nothing
to resolve: apply it with plain `git apply` on a clean tree, which is the only route that works. Found on 2026-12-21
with the shortcuts card, which edits `patches/0185-sadim-settings-pages.patch`.

## The series against Mozilla's own source

Measured on 2026-12-21, not against itself: `scripts/fetch-source.sh` fetched and signature-checked
`firefox-153.9.0esr.source.tar.xz` (sha256 `ddfc6ee6a3c1ee1af70630a09e1273325dfaec3de3ee42dd56e0c5397b04fd56`), and every
patch was then applied in order to that tree with `patch --strip=1 --forward --fuzz=0`, the flags `scripts/apply.sh`
uses. Result: **105 applied, 0 failed, 0 rejected, 0 fuzz, 20 with an offset**. An offset means a hunk landed a few
lines from where its author wrote it, which the apply step allows on purpose; fuzz would mean the context matched
loosely, which it does not allow.

| Patch | Hunk and offset |
| --- | --- |
| `0026-installer-sadim-window.patch` | #1 +2 |
| `0060-sadim-tor-build.patch` | #1 +2 |
| `0070-sadim-vpn-component.patch` | #1 +6 |
| `0072-sadim-vpn-settings.patch` | #1 +3 |
| `0080-sadim-privacy-panel.patch` | #1 +3 |
| `0090-sadim-features.patch` | #1 +2 |
| `0094-sadim-feature-styles.patch` | #1 +5 |
| `0100-sadim-performance.patch` | #1 +3 |
| `0110-sadim-sponsored-topsites.patch` | #4 +15, #5 +15 |
| `0122-sadim-home-settings.patch` | #1 +1, #2 +1, #3 +3, #4 -21 |
| `0123-sadim-private-clock.patch` | #1 +2 |
| `0134-sadim-settings-regional.patch` | #1 +2 |
| `0150-sadim-tabs.patch` | #1 +4, #1 +2 |
| `0152-sadim-fonts.patch` | #1 +1 |
| `0160-sadim-shield.patch` | #1 +1 |
| `0174-sadim-no-safebrowsing-ui.patch` | #1 +3, #2 +6, #3 +6, #4 +6 |
| `0185-sadim-settings-pages.patch` | #1 +1, #2 +1, #3 +1, #4 +1, #1 +1 |
| `0187-sadim-appearance.patch` | #1 -1 |
| `0191-sadim-date-time-pickers.patch` | #1 +3 |
| `0197-sadim-wasl-button.patch` | #1 +1 |

**What this proves and what it does not.** It proves the series applies to the real upstream tree in order, which is the
thing a rebase check can only guess at. It does **not** prove the result compiles, and it does **not** prove the rest of that tree is untouched by anything but these patches. "105 applied" is not "the tree is
sound": the build is what says that.
