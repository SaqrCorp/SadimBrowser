# Patch and override audit against Firefox ESR 153.9.0

Audit of all 104 patches in `patches/` and of the overrides that
`scripts/apply.sh` copies or generates on top of Firefox ESR
`FIREFOX_153_9_0esr_RELEASE`. Every patch was read in full and compared with
the upstream ESR file it changes. Every override script and copy step was read.

## Method and checks

- Fetched every ESR file touched by a patch (157 paths) from
  `mozilla-firefox/firefox` at tag `FIREFOX_153_9_0esr_RELEASE`.
- Applied all patches in name order with
  `patch --strip=1 --forward --fuzz=0 --silent --batch`: 104 applied, 0 failed,
  0 rejected hunks.
- Checked every hunk header line count with a script: 0 mismatches.
- Ran `scripts/check-patches.py`: 104 patches, each with a row in
  `patches/README.md`.
- Parsed every JavaScript file produced by the patched tree with `node --check`
  (66 files, 0 failures).
- Checked suspect hunks against the real ESR source: `ThemeColors.h`,
  `mfbt/Units.h`, `urlbar/content/UrlbarInput.mjs`, `BlockedSiteChild.sys.mjs`,
  `blockedSite.xhtml`, `blockedSite.js`, `aboutDialog.js`, `aboutDialog.xhtml`,
  `aboutDialog.css`, `LocaleService.cpp`, `Extension.sys.mjs`,
  `l10nregistry-rs/src/source/mod.rs`, `adblock/src/resources/mod.rs`,
  `TopSitesFeed`, `QuickSuggest`, `DefaultBrowserCheck`, `RemotePageAccessManager`.
- Ran `scripts/check-names.sh`: 133 branding and string files pass.
- Read the override scripts: `scripts/apply.sh`, `scripts/apply-l10n.py`,
  `scripts/plain-mark.py`, `scripts/make-search-config.py`,
  `scripts/check-prefs.py`, `scripts/check-font-csp.py`,
  `scripts/sadim-version.py`, `scripts/fetch-tor.sh`, `scripts/fetch-source.sh`,
  `scripts/fetch-l10n.sh`, `scripts/check-tor.sh`, `scripts/check-names.sh`,
  `scripts/check-package-names.py`, `scripts/gpg-status.sh`.
- Read the copied override inputs: `settings/prefs.js`,
  `settings/locked-prefs.js`, `settings/firstrun.json`,
  `settings/default-bookmarks.html`, `branding/sadim/` (`configure.sh`,
  `branding.nsi`, `content/aboutDialog.css`), `packaging/windows/installer/*`
  (NSIS, HTML, ES5 page script, icon data), `theme/` (SVG sources and fonts),
  and key files in `components/sadimupdate`, `components/sadimwarnings`,
  `components/sadimperformance`, `components/sadimaddons`,
  `international/`, `components/sadimshield/rust/core/src/lib.rs`,
  `shield/tools/resources.mjs`.

## Fixes made in this round

### Patch 0163 (dangerous page): validate the source link

`sadimDangerousPage()` validated the report URL with `startsWith("https://")`
but set the `learn_more_link` href from `sadim.shield.dangerous.sourceURL`
without a scheme check. A profile or policy that sets that pref to a
`javascript:` or `data:` URL would put it in a privileged `about:blocked`
page. The patch now requires an `https://` source URL; if the pref is empty or
not HTTPS, it removes the whole `#learn_more` paragraph instead of leaving a
dead or unsafe link. The report link logic is unchanged.

### Patch 0123 (private-window clock): stop the timer while hidden

The private-window clock rescheduled its one-minute `setTimeout` even when the
tab was in the background, unlike the new tab clock fixed earlier (S-H1). The
patch now clears the timer while `document.hidden` is true and restarts on
`visibilitychange`, so a hidden private window does no clock work.

### `scripts/fetch-tor.sh` and `scripts/check-tor.sh`: block HTTPS redirects to HTTP

Both scripts passed `--proto '=https'` but not `--proto-redir '=https'`, unlike
`scripts/fetch-source.sh` (audit B5). curl's `--proto` does not constrain
redirects by itself. Added `--proto-redir '=https'` to both download helpers.
Integrity still rests on the Tor Browser Developers signature and pinned
SHA-256, but the transfer now stays HTTPS end to end.

## Suspects checked and cleared

- **0130 langpack branding index.** `L10nFileSource` forwards its sixth
  argument to `FileSource::new_with_index(pre_path, index)`. ESR
  `get_path()` returns `pre_path + resource_id.value`, and `has_file()` tests
  `index.iter().any(|p| p == &full_path)`. Passing `[root + path]` therefore
  matches what ESR compares. The 104 dry-run applications confirm the hunks.
- **0190 form controls.** `ThemeColors::IsDark()` exists in ESR
  `widget/ThemeColors.h`; `ThemeAccentColor::GetDark()`, `GetDarker()` and
  `IsCustom()` exist there too. `LayoutDeviceCoord / CSSToLayoutDeviceScale`
  returns a CSS coordinate and is already used in `Theme.cpp`
  (`LayoutDeviceCoord(aRect.Size().width) / aDpiRatio`). The patch keeps
  High Contrast on Firefox system colours and page accent-color overrides.
- **0169 host at rest.** ESR `UrlbarInput.mjs` sets `focused` before `_on_focus`
  runs; `_setValue()` sets `#hostOnlyValueShown` only while unfocused, and
  `_on_focus` restores `_untrimmedValue` before `formatValue()`. Typing,
  selection and navigation keep using the full address.
- **0163 override test.** `/&o=1&/` is the same check Firefox's own
  `blockedSite.js` uses (`url.match(/&o=1&/)`); the page details switch
  correctly for override and no-override states.
- **0168 duplicate IDs.** `sanitize_v2.xhtml` repeats `sadimShieldCount` and
  `sadim-shield-count-description` in two dialog sections, matching Firefox's
  own duplicate IDs in that file (`browsingHistoryAndDownloads`,
  `cookies-site-data-description`). The dialog binds by `preference` on
  `.clearingItemCheckbox`, not by unique ID.
- **0172 about dialog.** `AppConstants.IS_ESR` is true because Sadim's display
  version ends in `esr`, so `aboutDialog.js` unhides `#release`; the new
  localization key exists in both `l10n/en-US` and `l10n/ar`. Removing the
  trailing `esr` from `MOZ_APP_VERSION_DISPLAY` shows `1.0` or
  `153.9.0.1b2` while keeping `MOZ_ESR`. The brand `aboutDialog.css` replaces
  Firefox's `#leftBox` logo background and `#rightBox` wordmark, so the mark
  and wordmark appear once.
- **0132 LocaleService.** Both hunks apply inside `GetRegionalPrefsLocales` and
  `GetWebExposedLocales`; the fallback return was checked in the patched file.
- **0049 QuickSuggest, 0044 DefaultBrowserCheck, 0110 TopSitesFeed,
  0071 RemotePageAccessManager.** Patch context and added pref names match the
  ESR sources; `sadim.newtab.siteLabels` has its default in `settings/prefs.js`.
- **0190 unused colour.** The one remaining `sColorGrey40Alpha50` reference is
  in the High Contrast branch and still compiles; removed constants are not
  referenced elsewhere in the patched file.
- **SShield trusted permission mask.** `TRUSTED = 1` in Rust core matches
  `const TRUSTED = 1` in `shield/tools/resources.mjs`, which stamps
  `requiresTrust` scriptlets and redirect resources with permission 1. Tests
  cover that an untrusted list cannot run a trusted scriptlet and a trusted
  list can.

## Override audit

All `scripts/apply.sh` steps were checked:

- Patches run with `--fuzz=0`, so a moved hunk fails instead of landing in the
  wrong place.
- Tor and VPN copies check platform, pinned hashes and signatures; Tor bundle
  files are unpacked from a signed archive and listed by a generated
  `bundle.mozbuild`. wireproxy is extracted from its pinned archive.
- Components copy refuses to replace an existing Firefox folder and refuses
  duplicate Fluent file names.
- Branding starts from Mozilla's `unofficial` branding and overlays
  `branding/sadim`; `settings/prefs.js` and `locked-prefs.js` are appended to
  the same branding pref file so locks win.
- The Windows installer page uses ES5 for MSHTML, sets dynamic text through
  `textContent`/DOM nodes, and only uses `innerHTML` for static icon markup
  from fixed `sadim-icons.js`. It does not load network resources.
- First-run JSON is parsed with `json.loads` before being written as a pref;
  missing art files fail the build; inline SVGs are percent-encoded into
  `data:` URLs.
- Safe Browsing prefs are only added when the key file exists and is non-empty.
- Search config is written from `search/nour.json` into the renamed
  `sadim-*` collections; icons and overrides are packaged.
- `plain-mark.py` rewrites the listed files and fails if a new Firefox file
  uses a branding PNG, or if a listed file stops having one.
- `apply-l10n.py` fails on a missing original or message id, checks Fluent
  value/attribute shape against en-US before replacing, and its Arabic passes
  fail on unknown forms of «لسان». The run order in `apply.sh` copies
  component and Sadim strings before the overlays, so appended `newtab.ftl`
  strings are preserved.
- `check-prefs.py` rejects unparseable prefs and decimal values, and searches
  StaticPrefList and source in the built tree. `check-font-csp.py` scans pages
  that load chrome styles under `default-src 'none'` and requires
  `font-src chrome:`. Both are run by `apply.sh` on the full tree.
- `sadim-version.py` validates `version.txt` against `upstream.txt`, keeps
  versions in `nsVersionComparator` order, and resets nothing silently.
- `fetch-source.sh` and `fetch-l10n.sh` pin the source and l10n revisions and
  verify signatures/hashes; `fetch-l10n.sh` checks the checkout HEAD equals the
  pinned revision.
- `check-names.sh` and `check-package-names.py` skip comments and the
  trademark statement, and allow only documented exceptions.
- `components/sadimupdate`, `components/sadimwarnings`,
  `components/sadimperformance`, `international/` and `components/sadimaddons`
  modules read in this round contain no `eval`, `new Function`, dynamic
  `innerHTML`, or unvalidated fetch sinks; their logic modules are covered by
  Node tests.

## Remaining limits

- No full Firefox ESR build or browser run is possible in this workspace. The
  104 patches were checked by clean application, syntax checks, source
  comparison and the repository's tests, not by compiling Gecko.
- `check-prefs.py` and `check-font-csp.py` need the full extracted Firefox tree;
  only the 157 touched ESR files were downloaded here. They run in `apply.sh`
  during every build and were not run over the full tree in this audit.
- Run-time behaviour of patches that depend on Gecko UI (urlbar host-at-rest,
  private clock, dangerous page, about dialog, theme painting) is unverified in
  a browser.
- Older internal PRs were not merged or changed; incoming PRs remain untouched.

## Full patch inventory

All 104 patches read and confirmed to apply with `--fuzz=0` against ESR
`FIREFOX_153_9_0esr_RELEASE`.

- **Identity, build and theme:** `0001`, `0002`, `0004`, `0005`, `0010`
- **Installers and first run:** `0020`, `0021`, `0022`, `0023`, `0024`, `0025`,
  `0026`, `0027`
- **Updates and crash reporting:** `0030`, `0031`, `0032`, `0035`, `0036`,
  `0037`
- **Browser chrome, settings, about, search:** `0040`, `0041`, `0042`, `0043`,
  `0044`, `0045`, `0046`, `0047`, `0048`, `0049`
- **Tor and VPN:** `0060`, `0061`, `0062`, `0063`, `0070`, `0071`, `0072`
- **Privacy, features, performance, sponsored, home:** `0080`, `0090`, `0091`,
  `0092`, `0093`, `0094`, `0095`, `0096`, `0097`, `0100`, `0110`, `0111`,
  `0112`, `0113`, `0120`, `0121`, `0122`, `0123`
- **International, language and fonts:** `0130`, `0131`, `0132`, `0133`,
  `0134`, `0135`, `0136`, `0138`
- **Arc import, tabs and layout:** `0140`, `0141`, `0142`, `0143`, `0144`,
  `0145`, `0146`, `0150`, `0151`, `0152`, `0153`, `0154`, `0155`, `0156`,
  `0157`
- **SShield, urlbar, sidebar, settings and appearance:** `0160`, `0161`,
  `0162`, `0163`, `0164`, `0165`, `0166`, `0167`, `0168`, `0169`, `0170`,
  `0172`, `0173`, `0174`, `0178`, `0185`, `0186`, `0187`, `0188`, `0190`,
  `0191`, `0192`, `0193`, `0194`, `0195`, `0196`, `0197`
