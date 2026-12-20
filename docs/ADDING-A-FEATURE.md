# Adding a feature, end to end

This walks one change from "I want the browser to do X" to "it is merged and shipped", touching each layer once. Read
[`LAYERS.md`](LAYERS.md) first if you have not: this page assumes you know that the repository is an overlay plus
patches.

## 1. Seven questions, in order

Each question has one answer and one file. Stop at the first yes.

| Question | If yes | Check that fails if you forget |
| --- | --- | --- |
| Does Firefox already do it, off by a pref? | add the pref to `settings/prefs.js` under the matching comment block, and say why in a comment | `scripts/check-prefs.py` (a name this ESR does not read fails the build) |
| Must the user not be able to change it? | `settings/locked-prefs.js` | the same check |
| Can a WebExtension do it? | a built-in add-on in `extensions/`, registered like `wasl` | `addon-tests.yml` |
| Is it new behaviour in the browser's own chrome? | a component in `components/`, `features/` or `tabs/`, with `moz.build`, `jar.mn` and `locales/` beside it | `scripts/apply.sh` fails on a missing target; `browser/components/moz.build` needs the registration patch |
| Is it a word, a name, a picture or a colour? | `l10n/` (Firefox's own messages), the component's `locales/` (Sadim's), `theme/` (styles at engine paths), `brand/` (the mark) | `scripts/check-font-csp.py`, `sync-icons.mjs`, and the Arabic string is missing |
| Does a Mozilla file itself have to change? | a patch, numbered in its area ([`PATCHES.md`](PATCHES.md)) | `scripts/check-patches.py` |
| Is it not the browser at all (a page, an endpoint, a list)? | `site/`, `worker/`, `waitlist/`, `shield/` | that surface's own tests |

## 2. One real feature, followed through

SShield's blocked count: the number on the new tab's card, which Clear browsing data can also clear. It is a good
example because it touches all six places and is small.

| Step | File | What it does |
| --- | --- | --- |
| 1. The code | `components/sadimshield/SadimShieldCount.sys.mjs` | keeps the count in the profile (`sadim-shield-count.json`) |
| 2. Where it lands | `scripts/apply.sh` copies `components/sadimshield/` to `browser/components/sadimshield/` | the component's own `moz.build` builds it |
| 3. Registered | `patches/0160-sadim-shield.patch` | one `DIRS` line in `browser/components/moz.build` |
| 4. In Firefox's own code | `patches/0168-sadim-shield-sanitize.patch` | adds the count as an item in `Sanitizer.sys.mjs`, a checkbox in `sanitize_v2.xhtml`, two prefs in `sanitizeDialog.js` |
| 5. Prefs | `settings/prefs.js`: `privacy.clearHistory.sadimShieldCount`, `privacy.clearOnShutdown_v2.sadimShieldCount`, both true | the two prefs the patch's checkbox reads |
| 6. Strings | `components/sadimshield/locales/en-US/shield.ftl` and `.../ar/shield.ftl` | the checkbox's label, in both languages |
| 7. Reason | `patches/README.md`, rows for `0160` and `0168` | why the patch exists, for the next rebase |

To read a feature's shape, read its row in `docs/MAP.md` section 2 and then its patch rows. That is the fastest path
into code you did not write.

## 3. Recipes

### Add a preference

1. Find the name in the fetched source: `modules/libpref/init/StaticPrefList.yaml`,
   `modules/libpref/init/all.js`, or `browser/app/profile/firefox.js`.
2. Add `pref("name", value);` to `settings/prefs.js` under the comment block for that area, with a comment saying why.
3. `scripts/check-prefs.py` runs at the end of `scripts/apply.sh` and fails if this ESR does not read the name.

A pref you add for Sadim's own code must be read by a file that is already in the tree when the check runs. Sadim's
modules are copied in before the check, so `sadim.*` names are fine.

### Add a string, in both languages

Every user-facing string exists in English and Arabic, and Arabic is written natively, never machine-translated
(`docs/DESIGN.md`, "Words").

- **A Firefox message Sadim words differently:** add it, with Firefox's message id, at its firefox-l10n path under
  both `l10n/en-US/` and `l10n/ar/`. `scripts/apply-l10n.py` replaces by id and fails if the file or id is gone.
- **Sadim's own interface:** a `locales/en-US/` and `locales/ar/` folder inside the component, which
  `scripts/apply.sh` copies to `browser/locales/<locale>/browser/sadim/`.
- **The new tab:** the home feed's and the sponsored shortcut's strings are appended to `newtab.ftl`; the script
  fails if a message id is already there.

### Add a component

1. `components/<name>/` with `moz.build`, `jar.mn`, your `*.sys.mjs`, and `locales/{en-US,ar}/<name>.ftl`.
2. A patch that adds the folder to `browser/components/moz.build` (and to `BrowserComponents.manifest` if it needs a
   `components.conf`).
3. A row in `patches/README.md`, a row in `docs/MAP.md`, and `scripts/check-patches.py`.

The folder name becomes the engine component name: `components/sadimfoo/` lands at
`browser/components/sadimfoo/`, and its strings at `browser/sadim/foo.ftl`.

### Add a Settings page

Two parts, and both are patches in the same area: the page's group module in the component (registered with
`Preferences.addSettingGroup`), and one line in `browser/components/preferences/preferences.js` that puts the group in
the sidebar order. `0185-sadim-settings-pages.patch` is the model.

### Add an icon

Every interface icon is a Saqr Icons icon. Add Firefox's path and the Saqr Icons name to `ICONS` in
`scripts/sync-icons.mjs`, run `node scripts/sync-icons.mjs`, and commit the script with the regenerated `theme/`
(`docs/ICON-LICENSES.md`). Never edit a generated icon by hand.

## 4. What "done" means

- It builds: the `build` label on the pull request, both platforms, and the checks are green.
- The Arabic string exists and the layout mirrors.
- A test covers the part that can break silently: a unit test for logic, `tests/defaults` for a pref's value, a
  built-browser check for anything you can only see (`docs/TESTING.md`).
- `docs/MAP.md` and `patches/README.md` have their rows.
- The pull request says what you ran, not what you believe.
