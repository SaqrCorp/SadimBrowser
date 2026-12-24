# Map of the repository

This repository is not Firefox. It is three things laid over Firefox: **files** that a build copies into Mozilla's
source tree, **patches** that change Mozilla's files, and **services** that are not the browser at all. A build
downloads Firefox ESR (`upstream.txt`), applies the patches, copies the files in, and compiles
(`docs/ENGINEERING.md`).

So every path below answers one question: *where does this end up, and what puts it there?* If you only read one
table, read the second one.

- How the three layers fit together, and where a change belongs: [`LAYERS.md`](LAYERS.md)
- How a patch works, the number ranges and the four files most patches touch: [`PATCHES.md`](PATCHES.md)
- What looks wrong and is Firefox's, and why we leave it: [`STOCK.md`](STOCK.md)
- One feature, followed end to end: [`ADDING-A-FEATURE.md`](ADDING-A-FEATURE.md)
- The words Sadim and Gecko use: [`GLOSSARY.md`](GLOSSARY.md)

## 1. Top-level directories

`Lands at` is the path in the Firefox tree. `Registered by` is the patch that makes Firefox build, package or show
the files; a dash means the files are picked up by a file Firefox already reads.

| Directory | What it is | Lands at | Registered by |
| --- | --- | --- | --- |
| `patches/` | Diffs against Firefox's source, applied in name order by `scripts/apply.sh` | the whole tree | - |
| `components/` | Sadim's own browser components, one folder per engine component: `sadimaddons`, `sadimperformance`, `sadimshield`, `sadimupdate`, `sadimwarnings`, `tor` | `browser/components/<name>/` (a folder's own `locales/` become `browser/locales/<locale>/browser/sadim/<name>.ftl`) | `0032`, `0060`, `0070`, `0100`, `0160`, `0161`, `0187` |
| `features/` | Address bar actions, dates and Hijri, quick actions, read later, region, Saqr ID, suggestions, layout | `browser/components/sadimfeatures/` | `0090`–`0097` |
| `tabs/` | Tab layouts (top and sidebar), spaces, tab groups, focus mode, the panels | `browser/components/sadimtabs/` | `0150`, `0151` |
| `privacy/` | The site panel's controls and their strings | `browser/base/content/sadim/privacy/` | `0080` |
| `vpn/` | The VPN handler, its WireGuard bridge and its settings page | `browser/components/sadimvpn/` | `0070`, `0071`, `0072` |
| `homepage/` | The new tab's feed: greeting, weather, prayer times, the cards | `browser/extensions/newtab/sadim/` | `0120`–`0122` |
| `sponsored/` | The sponsored shortcut in the new tab, and its rules | `browser/extensions/newtab/lib/` | `0110`–`0113` |
| `arcimport/` | The Arc importer: profiles, spaces, pinned tabs | `browser/components/migration/sadim/` | `0140`–`0146` |
| `newtab/` | Site icons for the default shortcuts | `browser/components/topsites/content/tippytop/` | - (`scripts/apply.sh` edits `top_sites.json`) |
| `extensions/wasl/` | The Wasl panel, a built-in add-on with its own `README.md` | `browser/extensions/wasl/` | `0041` |
| `theme/` | Saqr Icons over Firefox's icons, and Sadim's styles, **at their engine paths** | same paths under `browser/`, `toolkit/`, `devtools/`, `layout/` | `0002` and each style's patch |
| `brand/` | The mark the art is drawn from (`sadim-mark*.svg`) | `toolkit/themes/shared/sadim/`, and over Firefox's logo | `0048`, `0152` |
| `branding/` | Names, icons, installer art, locale strings, and `firefox-art.tsv` (what replaces which Firefox picture) | `browser/branding/sadim/` | `0002`, `0004`, `0027` |
| `settings/` | `prefs.js` (defaults), `locked-prefs.js`, the first-run screens, the empty bookmarks file | `browser/branding/sadim/pref/firefox-branding.js`, `browser/base/content/default-bookmarks.html` | - (read by Firefox) |
| `l10n/` | Overlays on Firefox's own strings, by message id, English and Arabic | `browser/locales/…` and the Arabic l10n checkout | - (`scripts/apply-l10n.py`) |
| `international/` | Regional code and strings, **at their engine paths** | same paths under `browser/`, `l10n-base/` | `0133`, `0134`, `0135`, `0136` |
| `search/` | Nour, the default engine, and its icon | `services/settings/dumps/main/sadim-search-config*.json` (through `scripts/make-search-config.py`) | `0043` |
| `packaging/` | The Windows installer window, and the Linux desktop entry | `browser/installer/windows/nsis/sadim/` for Windows; the desktop entry is copied into the Linux archive by `build-linux.yml`, not into the engine tree | `0020`–`0027` |
| `licenses/` | The notice page Sadim adds to `about:license` | `toolkit/content/sadim-licenses.html` | `0162` |
| `mozconfigs/` | Build options: `common` plus one file per platform | `mozconfig` and `mozconfig-common` | - |
| `ci/` | Built-browser checks that need a running build beside `tabs/tests/check_browser.py`: moving several selected tabs, a tab in a group, a favicon swapped by script, the deck animation at real frame rates | not in the browser; run against a build on a draft release | - |
| `scripts/` | Fetch, apply, check, rebase, sign, package. `apply.sh` is the one that knows the mapping | - | - |
| `tests/` | Static checks, unit tests and the built-browser checks | - | - |
| `updates/` | Update channels and the MAR certificates | `toolkit/mozapps/update/updater/` | `0030`–`0032` |
| `launch/` | `hosts.json`: every public host in one place | - | - |
| `site/` | The website (`sadim.saqrcorp.tech`), built by `site/build.mjs`; its output goes to `site/dist/`, which is not committed, so nothing in this tree is a copy of a page that once shipped | not in the browser | - |
| `worker/` | The Cloudflare Worker: site, crash intake, waitlist | not in the browser | - |
| `sync/` | Sadim Sync: Firefox Sync 1.5 on a Worker over D1, with Saqr ID as the identity and a 25-word phrase as the key. The browser's half is in `sync/saqr-id-patch/` | not in the browser | - |
| `waitlist/` | The paid-features waitlist page | not in the browser | - |
| `shield/` | A copy of SShield's crawler and lists from `SaqrCorp/SShield-Extended`. **Never edit it here** (`docs/SHIELD.md` section 0) | not in the browser | - |
| `docs/` | These documents, and the audits | - | - |
| `.github/` | Workflows, the contribution rules, the pull request template | - | - |

Two directories already use their engine paths (`theme/`, `international/`). That is the convention the migration
in [`MIGRATION.md`](MIGRATION.md) finishes for the rest.

## 2. Where a feature lives

Every feature of Sadim is spread over the same six places. Read down a row to see all of one feature; read across to
see where a change of a given kind goes.

| Feature | Code | Strings | Preferences | Registration | Checks |
| --- | --- | --- | --- | --- | --- |
| SShield, the blocker | `components/sadimshield/` (JavaScript, C++ and `rust/`) | `components/sadimshield/locales/` | `sadim.shield.*` | `0160`, `0168` | `tests/shield/`, `shield-tests.yml` |
| Wasl panel | `extensions/wasl/extension/` | `extensions/wasl/extension/_locales/` | `wasl.*` | `0041` | `extensions/wasl/tests/`, `addon-tests.yml` |
| Private window with Tor | `components/tor/` | `components/tor/locales/` | `components/tor/profile/tor-window-prefs.js` | `0060`–`0063` | `components/tor/tests/`, `tests/security` |
| VPN | `vpn/` | `vpn/locales/` | `sadim.vpn.*` | `0070`–`0072` | `tests/vpn/`, `unit-tests.yml` |
| Tabs, spaces, focus mode | `tabs/` | `tabs/locales/` | `sadim.tabs.*`, `sadim.focus.*` | `0150`, `0151`, `0195` | `tabs/tests/`, `unit-tests.yml` |
| New tab feed | `homepage/lib/` | `homepage/locales/` | `sadim.home.*` | `0120`–`0122` | `homepage/tests/`, `home-tests.yml` |
| The new tab's default shortcuts, by region | `features/SadimDefaultSites.mjs` | - | `browser.newtabpage.activity-stream.default.sites`, `sadim.newtab.siteLabels` | `0047` | `features/tests/` |
| Sponsored shortcut | `sponsored/` | `sponsored/locales/` | `sadim.sponsored.*` | `0110`–`0113` | `sponsored/tests/` |
| Arc import | `arcimport/` | `arcimport/locales/` | - | `0140`–`0146` | `arcimport/tests/` |
| Dates, Hijri, region | `features/SadimDates.sys.mjs`, `features/SadimRegion.sys.mjs` | `features/locales/` | `sadim.regional.*` | `0092`, `0131`, `0132` | `tests/international/` |
| Address bar actions | `features/SadimActionsList.sys.mjs`, `features/SadimQuickActions.sys.mjs` | `features/locales/` | `sadim.actions.*` | `0095` | `tests/defaults/` |
| Reader date line | `features/SadimDates.sys.mjs` | `features/locales/` | `sadim.reader.*` | `0091`, `0097` | `tests/security` |
| Memory and energy savers | `components/sadimperformance/` | `components/sadimperformance/locales/` | `sadim.performance.*` | `0100` | `tests/performance/` |
| Themes and Appearance | `components/sadimaddons/`, `theme/` | `components/sadimaddons/locales/` | `sadim.theme.*` | `0187` | `tests/appearance/` |
| Update log after an update | `components/sadimupdate/` | `components/sadimupdate/locales/` | `startup.homepage_override_url` | `0032` | `tests/update/` |
| The first run's welcome, once per profile | `components/sadimupdate/` | - | `startup.homepage_welcome_url`, `sadim.firstrun.welcomeShown` | `0032` | `tests/update/` |

### SShield: read the right layer, or lose a day

The blocker is three languages doing three jobs, and a change in the wrong one is wasted work:

- **The matcher is Rust**, and it is not ours. `components/sadimshield/rust/core` is Brave's adblock-rust 0.12.1, the
  copy Firefox ESR 153 vendors. Nobody here writes a matcher, and a filter-syntax bug is not ours to fix in
  JavaScript: new syntax arrives with Firefox, on Firefox's schedule.
- **The network hook is C++.** `components/sadimshield/SadimShield.cpp` is called from Necko's URL classifier, wired
  by `patches/0160` (`netwerk/url-classifier/AsyncUrlChannelClassifier.cpp`, `toolkit/library/rust/shared`). Blocking
  happens in the network path, before a content script could run.
- **The JavaScript is rules, cosmetics, the danger set and the counts.** `SadimShield*.sys.mjs`: bundles and
  signatures, procedural rules on a `MutationObserver` in a window actor, look-alike sign-in pages in their own actor
  (no lists needed), and four numbers per ISO week kept on the device (`SadimShieldCount.sys.mjs`, cleared by
  `patches/0168`).

What we do not have, and should not be surprised by: no custom filter list for the user, and no per-API farbling of
our own (we add targets to Gecko's Fingerprinting Protection instead).

## 3. The four seams

A quarter of the patches (24 of 104) touch one of four Mozilla files that exist to *register* things: they are the
lists that tell Firefox what to build, what to package and what to show. That is not a design flaw, it is how Gecko is
built. It is also where a rebase breaks first and where a newcomer's change goes to die quietly, because a wrong edit
to one of these files usually fails silently rather than loudly.

| File | What it registers | If edited wrongly | Patches |
| --- | --- | --- | --- |
| `browser/components/moz.build` | which component directories the build compiles | a folder named here that does not exist stops the build; a folder you forgot is never built, and its `chrome://` address 404s at runtime with no error at build time | 9 |
| `toolkit/themes/shared/desktop-jar.inc.mn` | which files are packaged as `chrome://global/skin/` | a source that does not exist fails at `mach package`; a destination typo ships a file nothing can load, and the page renders unstyled | 9 |
| `browser/components/preferences/preferences.js` | which Settings groups a pane holds, and in what order | an id no module registered simply never appears: the page is missing and nothing fails | 7 |
| `browser/themes/shared/jar.inc.mn` | which files are packaged as `chrome://browser/skin/` | as `desktop-jar.inc.mn`, and a duplicate destination wins silently for the last line | 5 |

### `browser/components/moz.build`

Registers the directories under `browser/components/` that the build compiles. Sadim does not insert into Mozilla's
alphabetical list; it appends its own block, so a rebase conflict is one added block rather than a moved line:

```python
# Sadim: the tab layouts and spaces (tabs/ in SadimBrowser).
DIRS += ["sadimtabs"]
```

The shape of a correct edit: one quoted directory name, the folder that exists in this repository, a comment that
names the repository folder and what it is. A directory added here must exist at `browser/components/<name>/` when the
build reaches it, which means `scripts/apply.sh` copies it in before `mach build`.

### `toolkit/themes/shared/desktop-jar.inc.mn` and `browser/themes/shared/jar.inc.mn`

Jar manifests: one line per file, destination first and source in parentheses, source relative to the manifest's own
directory.

```
  skin/classic/global/sadim/tokens.css    (../../shared/sadim/tokens.css)
  skin/classic/browser/sadim/privacy-panel.css    (../shared/sadim/privacy-panel.css)
```

The destination is the address the CSS or SVG is loaded by (`chrome://global/skin/sadim/tokens.css`), so it is the
part a typo breaks at runtime rather than at build time. The shape of a correct edit: one line, aligned with the
column of its neighbours, placed next to the file it belongs with, and the same path `scripts/apply.sh` copies to. If
you add a file to `theme/**/sadim/`, this is the second half of the change; the first half is the copy.

### `browser/components/preferences/preferences.js`

Holds `CONFIG_PANES`, an object per Settings pane with a `groupIds` array: the groups that pane shows, in order.

```js
// Sadim: the browser's Saqr ID, where Firefox shows its own account
// (config/sadim-saqrid.mjs, imported by sadim-overview.mjs).
"sadimSaqrId",
```

The id must match the `id` a module registers with `Preferences.addSettingGroup`. Nothing checks that at build time:
an id with no group is a Settings page that never appears, which is the most expensive kind of bug to find because
there is no error to read. The shape of a correct edit: one quoted id in the array where it should appear, and a
comment naming the module that registers it and the patch number.

### The convention that makes the seams readable

74 of the 105 patches mark what they add with a `Sadim:` comment naming the repository folder and, usually, the patch
number. `rg 'Sadim:' patches/` is therefore a list of every place Sadim hooks into Firefox, 152 lines in all. Keep
the convention when you add one; it is what makes a rebase a reading job instead of a guessing job.

Full list of what touches what: [`PATCHES.md`](PATCHES.md), "The four seams".

## 4. What is not here, and why

Nine things a newcomer looks for and will not find, with where each one actually lives. Every one of them is a
decision, not an omission, and knowing which saves a search.

| Looking for | Where it actually is | What we do |
| --- | --- | --- |
| Downloads, history, the Library | Firefox's download panel and Places window | we restyle an icon and the app menu's badge states in `theme/browser/themes/shared/sadim/browser.css`; we own no module |
| Printing and PDF | Firefox's print preview and pdf.js | nothing: no `print.*` or `pdfjs.*` pref in `settings/prefs.js`, so pdf.js scripting stays at Mozilla's default, which is on |
| Split view | Firefox's own, two panes | we restyle the picker (`patches/0096`) and own the sidebar splitter (`0170`); none of the split itself |
| Reader extraction | `Readability.js` inside `about:reader` | a 76-line sheet (`theme/toolkit/themes/shared/sadim/reader.css`), reading time and the Hijri date (`patches/0091`), and Read Later (`features/SadimReadLater*.mjs`) |
| Media controls, picture-in-picture | Firefox's tab controls and the PiP button | nothing of ours: no media module, no playlist, no second copy of media on disk |
| Sync | Firefox's is off (`identity.fxaccounts.enabled` is false in `settings/prefs.js`). Ours is `sync/`: a storage server for the Firefox Sync 1.5 protocol, with Saqr ID as the identity and a phrase as the key, and the browser's half in `sync/saqr-id-patch/` | Saqr ID is the sign-on; `features/SadimSaqrId.sys.mjs` is its browser side |
| Installed web apps (PWA) | nothing | none, as in Zen; Brave inherits Chromium's |
| An add-on store or a mods API | nothing | `theme/` is a design we own, not a surface others can change |
| Accessibility of the platform | Firefox's | we write ARIA in our own surfaces (the spaces bar) and have no accessibility test in `tests/` |

## 5. Before you assume it is missing

Twice, work was planned for something already built, because the plan looked for a directory instead of reading a
module. These five exist, with the paragraph at the top of each file saying so:

| Looks missing | Actually here |
| --- | --- |
| The sidebar's motion | `tabs/SadimPanels.sys.mjs` (404 lines), on the spring curves in `SadimTabsModel.sys.mjs` |
| Spaces | `tabs/SadimSpaces.sys.mjs` (718 lines) |
| Focus mode, with its one-time hint | `tabs/SadimFocus.sys.mjs`; the hint is `sadim.focus.hintShown`, once per profile, no timer |
| Quick actions, and the address bar's actions list | `features/SadimQuickActions.sys.mjs` (589 lines), `features/SadimActionsList.sys.mjs` |
| The sidebar's page sheet | `patches/0178-sadim-sidebar-pages.patch` over the sidebar's own styles |

The rule that follows: read the module's header comment before writing a plan. Every Sadim module opens with what it
does and why, and that paragraph is the cheapest research in the tree.

## 6. Keeping this map true

The table in section 1 is meant to be checked by `scripts/check-map.py`: every top-level directory must have a row,
every `lands at` path must be a directory or file that a build actually writes (by `scripts/apply.sh` or by a
workflow), and every patch named must exist in `patches/`. A directory added without a row fails the check, the same
way a patch without a reason fails `scripts/check-patches.py`. That script does not exist yet; it is step 2 of
[`MIGRATION.md`](MIGRATION.md).

Until that script exists, `rg -n 'components/|features/|tabs/' scripts/apply.sh` is the map: it is the only file that
knows where a directory lands.
