# Tests and checks

Sadim has four kinds of check. Three of them run on every pull request without a build; the fourth needs a built
browser. Knowing which is which is the difference between a ten-second answer and a two-hour one.

| Kind | Runs | Where | Time |
| --- | --- | --- | --- |
| Static checks | every pull request | `.github/workflows/security.yml`, `upstream-check.yml` | seconds |
| Unit tests | every pull request | `unit-tests.yml`, `addon-tests.yml`, `home-tests.yml`, `sponsored-tests.yml`, `shield-tests.yml`, `updates.yml`, `shield-crawler-tests.yml` | a minute |
| The build | a pull request with the `build` label, every push to `main`, every release | `build-linux.yml`, `build-windows.yml` | hours |
| Built-browser checks | by hand, on a build | `tests/*/*.py` with geckodriver | minutes each |

## If you changed this, run that

| You changed | Run | It catches |
| --- | --- | --- |
| A preference | `scripts/check-prefs.py`, `tests/defaults` | a name this ESR does not read; a default that changed by accident |
| A patch | `scripts/check-patches.py`, `scripts/check-patch-upstream.sh PATCH <pristine source>`, `tests/rebase`, then a `build` run | a missing reason; a patch that does not apply to Mozilla's source; a patch that no longer applies or applies with fuzz |
| A string, English or Arabic | `scripts/check-names.sh`, a build with the `build` label | a message id that Firefox renamed; a missing Arabic file |
| An icon or art | `node scripts/sync-icons.mjs --check`, `scripts/check-package-names.py` | generated output that does not match the script; a leftover Mozilla picture |
| A path or a name that lands in the tree | `scripts/launch-hosts.py check`, `tests/identity`, `tests/security` | a host or a name in the wrong place |
| SShield | `node scripts/sync-sshield.mjs --check`, `tests/shield`, `cargo test` in `components/sadimshield/rust/core` | a rules regression; a bundle that no longer verifies |
| The VPN | `tests/vpn`, `node --test` | a config that loses a rule, a retry that overwrites one |
| The Wasl add-on | `node --test tests/*.test.mjs` in `extensions/wasl/` | a rule that stops matching, a message that leaks the page |
| The home feed | `node --test homepage/tests/*.test.mjs` | a card that renders the wrong thing |
| The new tab's default shortcuts | `node --test features/tests/defaultsites.test.mjs` | a list from the wrong country, a shortcut that shows its host name instead of its name |
| The new tab's sponsored shortcut | `node --test sponsored/tests/*.test.mjs`, the signature list | a shortcut shown on a sensitive page |
| The website | `node site/build.mjs` then `node --test site/tests/*.test.mjs` | a broken page, a broken link |
| The Worker | `node --test` in `worker/` | the crash intake, the waitlist |
| Update files or versioning | `tests/update` | a channel that points at the wrong build |
| The first run's welcome | `node --test tests/update/firstrun.test.mjs`, then a build on an empty profile | a first start that opens a new tab instead of the welcome, or a welcome that opens twice |

## The static checks

`security.yml` runs the Python suites in `tests/` (`security`, `defaults`, `search`, `identity`, `launch`),
`scripts/launch-hosts.py check`, `scripts/check-names.sh`, shellcheck and actionlint. `upstream-check.yml` runs
`scripts/check-patches.py`, `tests/rebase`, and a dry run of every patch and overlay against the pinned source; once a
day it proposes a newer ESR.

These are the checks that fail fastest and say the most, so run them locally before pushing:

```sh
python3 scripts/check-patches.py
python3 -m unittest discover -s tests/defaults
```

A patch you add gets a dry run against pristine source before it enters a series:
`scripts/check-patch-upstream.sh patches/0197-sadim-wasl-button.patch <pristine 153.9.0esr tree>`. It fails on a rejected
hunk or a fuzz match and warns on an offset (`--strict` fails on that too). A patch written against our built tree applies
to our tree and can still have no anchor in Mozilla's: `browser.xhtml` is assembled from `#include`s at build time, so the
assembled file's line numbers do not exist in the source. That is how 0197 reached a series without ever being applied to
upstream (owner, 2026-12-20).

## The workflows

One workflow per area, so a failure names the area before you read a log.

| Workflow | What it runs |
| --- | --- |
| `security.yml` | `tests/security`, `tests/defaults`, `tests/search`, `tests/identity`, `tests/launch` (Python unittest), `scripts/launch-hosts.py check`, `scripts/check-names.sh`, shellcheck, actionlint |
| `upstream-check.yml` | `scripts/check-patches.py`, `tests/rebase`, a dry run of every patch and overlay on the pinned source; daily, it proposes a newer ESR |
| `addon-tests.yml` | `node --test tests/*.test.mjs` in `extensions/wasl/` |
| `home-tests.yml`, `sponsored-tests.yml` | `node --test homepage/tests/*.test.mjs`; `node --test sponsored/tests/*.test.mjs` and the test list's signature |
| `shield-tests.yml` | `node scripts/sync-sshield.mjs --check`, `node --test tests/shield/*.test.mjs`, `cargo fmt --check`, `cargo test` and the examples in `components/sadimshield/rust/core` |
| `shield-crawler-tests.yml` | `npm test` in `shield/crawler/` and `shield/crawler-worker/` |
| `unit-tests.yml` | `node --test` over `tests/vpn`, `tests/performance`, `tests/warnings`, `features/tests`, `tabs/tests`, `arcimport/tests`, `components/tor/tests`; `node tests/arabizi/run.mjs`; `tests/bench/test_bench.py` |
| `updates.yml` | Update and version tools (`tests/update`), the Worker (`node --test` in `worker/`), `tests/crash`, `node site/build.mjs` then `node --test site/tests/*.test.mjs` |

The suites that live beside their code rather than under `tests/` are the ones worth remembering: `tabs/tests/`,
`features/tests/`, `arcimport/tests/`, `components/tor/tests/`, `homepage/tests/`, `sponsored/tests/`,
`extensions/wasl/tests/`, `components/sadimshield/rust/core`.

## Running these locally

Most Python suites run as they are:

```sh
python3 -m unittest discover -s tests/identity
```

Three of them need a package installed first. Without it they do not fail a test, they fail to import, and the report
reads `Ran 1 test ... FAILED (errors=1)` with `ModuleNotFoundError` underneath - which looks like a broken tree and is
not one:

| Suite | Needs | Then |
| --- | --- | --- |
| `tests/bench`, `tests/performance` (the Python half) | `pip install -r tests/bench/requirements.txt` (selenium) | `python -m unittest tests/bench/test_bench.py` |
| `tests/update` | a venv with `pip install --require-hashes --no-deps --only-binary=:all: -r scripts/requirements-updates.txt` | `python -m unittest discover -s tests/update` |

`scripts/requirements-updates.txt` pins need Python 3.11 or newer: `pycparser==3.12` refuses 3.10, so on an older
interpreter the two MAR tests (`test_make_update_xml`, `test_sign_mar`) cannot import at all and the rest of the suite
runs without them (12 tests instead of 45). CI is ubuntu-24.04, whose `python3` is 3.12, so CI runs all 45.

## The built-browser checks

These need a build and a display. They are the only way to see what a person sees:

| Script | What it checks |
| --- | --- |
| `tests/shield/smoke.py` | a page loads with SShield on, and the counts are one number per site |
| `tabs/tests/check_browser.py` | the tab layouts, the space switch, the sidebar |
| `tests/performance/test_performance.py` | the budgets in `docs/RELEASING.md` |
| The address bar panel or the loading band | `tests/appearance/test_urlbar_built.py` on a build: a panel that lost its contrast, a band that blinks |
| `tests/privacy/site_panel.py` | the site panel's controls |
| `tests/warnings/settings.py` | Settings warns only when the warning is true |
| `tests/update/apply_update.py` | an update applies and the update log opens |
| a build on an empty profile (`sadim --profile <new folder>`) | the first start opens the welcome, and the second start of the same profile does not |

The benchmark (`tests/bench/bench.py`) compares a Sadim build with stock Firefox ESR of the same version on one
machine, interleaved; `docs/PERFORMANCE.md` holds the numbers and `docs/ENGINEERING.md` the command.

## A menu item is a promise: test the pref behind it

A menu entry that is live while the preference it depends on does not exist is worse than a feature that is absent: an
absent feature is a decision, a dead menu item is a bug a person finds by clicking it. The defaults in
`settings/prefs.js` were dropped once (patch `0001-prefs-restore-the-34-defaults`), and the runtime pass found the
result on the build without the patch: the tab context menu offered a live "Focus mode" item (Ctrl+Shift+F) while
`sadim.focus.enabled` did not exist, so clicking it did nothing.

The acceptance test for those defaults is therefore not "is the pref in about:config" but the click:

1. Right-click a tab and choose **Focus mode** (Ctrl+Shift+F). The toolbar must thin to one line and the sidebar's
   tools must move out of the way. Ctrl+Shift+F again brings them back.
2. Right-click the toolbar and choose **Turn on vertical tabs**. The tab strip must move to the sidebar and the space
   chip must appear at its foot.
3. Open the spaces switcher and pick a space. The tabs of that space must show and the others must go.

Every menu entry that reads one of those defaults, and the pref each one needs:

| Entry, where it is | Pref |
| --- | --- |
| "Focus mode", the tab context menu; the Focus mode button; the Focus mode menu (`tabs/locales/en-US/tabs.ftl` 20, 36, 58) | `sadim.focus.enabled` |
| "Turn on vertical tabs", the toolbar's context menu (`tabs/locales/en-US/tabs.ftl` 11) | `sadim.spaces.enabled` |
| The space chip's switcher and a tab's "move to space" menu (`tabs/SadimSpaces.sys.mjs`) | `sadim.spaces.enabled`, `sadim.spaces.ids` |
| The space switch's arrival motion (`tabs/SadimSpaces.sys.mjs`) | `sadim.spaces.motion` |
| Arc's import (`arcimport/SadimArcWorkspaces.sys.mjs`) | `sadim.spaces.enabled`, `browser.migrate.arc.enabled` |

`tests/defaults/test_defaults.py` holds the list of defaults and fails when one is missing, so the click above is the
second half of the same check, not a substitute for it.

## What no check covers

Behaviour that needs a person: whether the first run reads well in Arabic, whether a screen looks right at 1366 by
800, whether a prompt is worded the way the owner wants. Those are in the audits
(`docs/AUDIT-STABILITY-2026-12.md`, `docs/AUDIT-RELEASE-2026-12.md`) and in `docs/DESIGN.md`. A green build says
nothing about them.
