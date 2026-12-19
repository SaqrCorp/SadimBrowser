# Icon licences

All interface icons Sadim adds come from **Saqr Icons** (https://icons.saqrcorp.tech/, source
https://github.com/SaqrCorp/icons.saqrtech.github.io), pulled by `node scripts/sync-icons.mjs` into `theme/`. The
icons used are listed in `scripts/sync-icons.mjs`. This follows Wasl's `docs/ICON-LICENSES.md` and its
`scripts/sync-icons.mjs`.

The VPN button, its panel and its Settings section use a second set, pulled by `node scripts/sync-vpn-icons.mjs`
into `vpn/icons/` at the same commit with the same checks. They are new files in Sadim's VPN component rather than
replacements for Firefox files, so they live beside it. CI does not rerun this script yet; rerun it and commit
`vpn/icons/` together.

The site panel's shields (`shield-check`, `shield-off`, `triangle-exclamation-point`) are a second set, pulled by
`node scripts/sync-privacy-icons.mjs` into `theme/browser/themes/shared/sadim/privacy/` at the same commit with the
same checks. They are new files, not replacements for Firefox files, so they live in a `sadim/` folder that
`scripts/sync-icons.mjs` leaves alone. CI does not rerun this script yet; rerun it and commit the folder together.

The illustrations on the error pages, the empty states, the crashed tab, about:license and the privacy shields are
not icons: Sadim draws them by hand in `theme/toolkit/themes/shared/sadim/illustrations/`, under this repository's
MPL-2.0, with no outside artwork (`docs/design/ILLUSTRATIONS.md`).

## Source and version

- The script reads Saqr Icons at one pinned commit, `c51c2452f5b4608e3c944fbc9781f37bc9731cf0` (the `COMMIT`
  constant in `scripts/sync-icons.mjs`), the same commit Wasl pins. Each generated file names the commit in its
  header.
- `@saqr-tech/icons-react` is not published to npm, so Sadim vendors the artwork through the script instead of
  installing a package. Only the icons Sadim draws are fetched.
- Before writing anything, the script checks every name against the catalogue (`metadata/icons.json` at the
  pinned commit, outline style). An unknown name, a missing file or an SVG containing script stops the run; no
  placeholder is ever written.
- CI reruns the script before the Windows build and fails if `theme/` or the Wasl panel's icons differ from what is
  committed.

## Names and geometry

Icons use the catalogue's own kebab-case names, exactly as shown on icons.saqrcorp.tech, for example
`arrow-left`, `rotate-cw`, `puzzle`. There are no aliases or Sadim-specific names.

The geometry is Saqr Icons' own: 24 grid, 1.75 stroke, square caps, mitred joins. In the Firefox frame,
`currentColor` becomes `context-fill`, because Firefox colours chrome icons through `-moz-context-properties`; the
files keep Firefox's 16 px (or 12 px) intrinsic size. Icons mirror in right-to-left layouts only when they point a
direction (back, forward).

## Adding an icon

1. Find the icon on https://icons.saqrcorp.tech/ and copy its name.
2. Add the Firefox path it replaces and the name to `ICONS` in `scripts/sync-icons.mjs`, keeping the list sorted.
   An icon for the Wasl panel goes in `ADDON_ICONS` instead: it is written to `extensions/wasl/extension/icons/` in
   `currentColor` (the panel draws it as a CSS mask), with the same three notices beside it. Icons for Sadim's
   address bar actions go in `FEATURE_ICONS`, by name only; the script rewrites
   `theme/browser/themes/shared/sadim/icons/` whole from that list (served as
   `chrome://browser/skin/sadim/icons/<name>.svg`, registered by `patches/0094-sadim-feature-styles.patch`). An
   icon for the new tab's home page blocks goes in `HOME_ICONS`, written to `homepage/lib/icons/` the same way (the
   gear, the privacy shield, the qibla needle and nine weather icons). The tab layouts' icons (space icons, one per
   Firefox container icon, the main space, adding a space, and the open and closed folder for tab groups) are listed
   under `TABS_ICONS` and written to `theme/browser/themes/shared/sadim/tabs/`, which `tabs/jar.mn` packages. Icons
   for Sadim's other pages (search choice, the catalogue) get their own output when those pages land.
3. Run `node scripts/sync-icons.mjs`. It needs network access to GitHub.
4. Commit the script and the regenerated `theme/`, `extensions/wasl/extension/icons/` and `homepage/lib/icons/`
   files together. Never edit them by hand (the Wasl mark is hand-kept there: `wasl.svg`, the mark in Sadim's steel and violet, and
   `wasl-16.svg`, a copy of the theme's one-colour 16 px mark).

Since 2026-12-11 (internal identity notes row I13) `ICONS` covers every icon the toolbar, the main menu, the
sidebar, the address bar's identity block, the downloads and extensions panels and Firefox's pages draw from
Firefox's skin: 110 Saqr Icons over 138 Firefox files (counted 2026-12-18). Since 2026-12-18 that includes the
update icon: `circle-arrow-up` over Firefox's `update-badge.svg`, which the update rows at the top of the main menu
and the update prompt draw in Sadim's accent (Firefox paints them green) and Settings' Updates heading draws in the
text colour. The menu button itself is `menu` over `menu.svg` and `menu-badged.svg`, three lines, not the Sadim mark:
SadimBrowser #130's answer to the owner's report of 2026-12-18, "why sadim menu is just sadim logo?".
The size comes from the Firefox file's name (`-12`, `-16`,
`-20`, `-24`, else 16 px). Two lists change how an icon is painted: `FILLED` (the bookmarked star, filled as Firefox
draws it) and `FALLBACK` (icons Firefox also uses in pages that set no `fill`, painted `context-fill` with a black or
white fallback so they never draw invisible).

To move to a newer Saqr Icons release, change `COMMIT` in the script, re-run it, and check that every name still
exists.

The Private window with Tor has its own icons in `components/tor/content/icons/`, pulled the same way at the same
commit by `node components/tor/sync-icons.mjs`: `globe-lock` (the Tor window), `waypoints` (onion sites),
`bridge`, `circle-exclamation-point`, `refresh-cw` and `shield-check` (`about:sadim-tor`). Never edit them by hand;
change both scripts' `COMMIT` together.

## Attribution

Attribution, as Saqr Icons asks for it:

> Icons provided by Saqr Icons (https://icons.saqrcorp.tech/), based on Lucide (https://lucide.dev/).
> Licensed under CC BY 4.0 and ISC.

- Saqr Tech's changes to the artwork (1.75 stroke, square caps, mitred joins): CC BY 4.0.
- The underlying Lucide artwork: ISC. Some Lucide icons derive from Feather: MIT. The full notices are in
  `LICENSE-LUCIDE` in the Saqr Icons repository and must travel with any copy of the artwork. The script copies
  `LICENSE-CC-BY-4.0`, `LICENSE-LUCIDE` and `NOTICE` from the pinned commit into `theme/`.

The same attribution is in the header of every generated file. It also appears in `about:license`, in the "Sadim
additions" section (`licenses/sadim-licenses.html`, `patches/0162-sadim-licenses.patch`), which includes `NOTICE`,
`LICENSE-CC-BY-4.0` and `LICENSE-LUCIDE` from `theme/` and the two fonts' OFL texts.

IBM Plex Sans Arabic, in `theme/toolkit/themes/shared/sadim/fonts/`, is a font, not an icon: SIL Open Font License
1.1, © 2017 IBM Corp. Its licence text (`IBMPlexSansArabic-OFL.txt`) is packaged next to the font files in Sadim.

The Sadim mark (`brand/sadim/`, `branding/sadim/`) and the Wasl mark are Saqr Tech brand marks and are not covered
by these licences.

## SShield's mark

`components/sadimshield/content/sshield-icon.svg` is SShield's own mark, shown on the address bar's SShield button and
before SShield's name in the site panel (owner, 2026-12-12). It is a byte for byte copy of `brand/sshield-icon.svg` in
SaqrCorp/SShield-Extended at commit `5ece7f2020123b4f895d448b93a59e7cf3303a58` (SHA-256
`332571859373de0d88ab89dac376042b8a2706fc916f2b9316582088c47c37b7`, checked by `tests/identity/test_identity.py`). It is
a Saqr Tech brand mark, not covered by the icon licences above; SShield's `TRADEMARK.md` says its logo files are used
as they are, so it is never redrawn or recoloured here. Where its gold is under 3:1 (the light theme), the CSS puts it
on an ink disc instead. To update it, copy the file again from a newer SShield commit and change the hash and this
paragraph together.

## Site icons on the new tab and in search

`newtab/tippytop/` and `search/nour.svg` are not interface icons: they are sites' own marks, shown where Firefox shows
a site's icon (a new tab shortcut, the search engine). They are bundled so that no default tile is a letter, a host
name or a screenshot, and so Firefox never loads a site in a hidden tab to picture it (internal content-and-ranking notes
section 3).

| File | Site | Taken from (2026-12-10) | Owner |
| --- | --- | --- | --- |
| `newtab/tippytop/images/wasl@2x.png`, `favicons/wasl.png` | Wasl | `https://wasl.saqrcorp.tech/icon-192.png`, byte for byte Wasl's `apps/web/public/icon-192.png` in SaqrCorp/Wasl (blob `ff6fd9bc`, checked 2026-12-11 at Wasl `45d93e3`); the 32 px favicon resized from it | Saqr Tech |
| `newtab/tippytop/images/nour@2x.png`, `favicons/nour.png` | Nour | `https://search.nourengine.workers.dev/apple-touch-icon.png` (resized to 192 px) and `favicon-32.png` | Saqr Tech |
| `search/nour.svg` | Nour | `https://search.nourengine.workers.dev/favicon.svg`, Nour's mark from `docs/design/Branding.svg` row 3 | Saqr Tech |
