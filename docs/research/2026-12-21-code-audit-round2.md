# Code audit, round 2 — 2026-12-21

A read of Sadim's own modules on `main` (0256fbd), with the local test suite run
first (all green), and a compare against the live sites and the source of the
same competitors as [2026-12-20-source-audit.md](2026-12-20-source-audit.md):
Brave (`brave/brave-core` master `6b2e723db42a`, 2026-12-21) and
Zen (`zen-browser/desktop` dev `0e3587b6ce6c`, 2026-12-21), plus the public
reports of LibreWolf, Floorp, Vivaldi, Waterfox and Mullvad.

The earlier audits hold: most explicit failures were already fixed on `main`
(Arc importer principal and scheme checks, feed timeouts and https redirects,
fetch-source TLS pin, apply `--fuzz=0`, rebase-check prefs, upstream-check
deadlines, Tor poll guard, TEST key gated to the test channel). This round
looks for the quiet defects: places that work when the happy path runs and do
the wrong thing when a promise rejects, a file is missing, or a server lies.

## Fixed in this change

1. **SShield download had no streamed size ceiling**
   (`components/sadimshield/SadimShieldBundle.sys.mjs`). `download()` checked
   `Content-Length`, then called `response.arrayBuffer()` with no cap. A server
   that sends no length, or sends a false one, could make the parent process
   hold the whole body in memory. `readCapped()` in `SadimShieldRules.sys.mjs`
   now reads the stream chunk by chunk and cancels the reader the moment the
   body passes `maxBytes`; the updater throws `UpdateRefused("too-large")`.
   Test: `tests/shield/readcapped.test.mjs` (streamed body, lying body, and
   the no-stream fallback).

2. **Saqr ID sign-out page had an unhandled rejection**
   (`features/SadimSaqrId.sys.mjs`). The `openSignOutPage` request had `.then()`
   only. A rejected request left the sign-out entry hidden with no message. It
   now logs and, when there is no account, shows the web sign-out entry again.

3. **SShield site panel toggle had no rejection handler**
   (`components/sadimshield/content/panel.js`). `_askWorking(...).finally(...)`
   propagated a save failure as an unhandled rejection. It now logs the error
   and still reloads in `finally`.

4. **Sadim Tor pages had several unhandled rejections**
   (`components/tor/content/aboutSadimTor.mjs`). The retry and bridge buttons,
   the automatic-bridge switch, the security-level and page-language changes,
   the language answer, and the three startup calls at the bottom of the file
   ran without a `.catch`. Each now logs `Sadim Tor: <error>`; the Tor panel
   `popupshowing` handler in `TorIndicator.sys.mjs` catches `_fill()` the same
   way.

5. **New tab minute timer still ran in hidden tabs** (`homepage/lib/SadimHome.mjs`).
   The earlier fix (S-H1) stopped the redraw while hidden but still re-armed a
   minute timer in every hidden new tab. The timer is now cleared on hide and
   scheduled again on show; the existing visibility test was extended.

6. **Arabic reader-time plurals lacked `[many]`** (`features/locales/ar/features.ftl`).
   Fluent fell through to `*[other]`, which is the same word for 11–99 here,
   but the forms are now explicit as the other Arabic plural messages are.

7. **README and INSTALL pointed to a download page that has no files**
   (`README.md`, `docs/INSTALL.md`). The site moved to the waitlist on
   2026-12-20 (commit d4184fa) and opens downloads at 1.0. Both documents now
   say that, point beta users to the releases page (size and SHA-256), and no
   longer call the December b1 build "the newest".

## Competitor comparison (what to copy in idea, not in code)

- **Custom filters.** Brave's `AdBlockCustomFiltersProvider`
  (`components/brave_shields/core/browser/ad_block_custom_filters_provider.cc`)
  gives user filters `UINT8_MAX` permissions — every permission the engine has,
  including scriptlets. Sadim has no user filter box; if one is added, do not
  copy that model: user lines should be parsed as network and cosmetic rules
  only, never with elevated scriptlet permissions.
- **Editable shortcuts and media controls.** Zen ships
  `src/zen/kbs/ZenKeyboardShortcuts.sys.mjs` and
  `src/zen/media/ZenMediaController.sys.mjs`; both exist today. Sadim still
  lists shortcuts in `about:keyboard` without rebinding, and has no media
  control surface. Idea worth taking later; not a defect this round.
- **Vertical tabs and workspaces.** Brave's
  `vertical_tab_strip_region_view.cc` and Zen's `vertical-tabs.css` exist as
  expected; Sadim's own tab model, spaces and group code was read in this
  round and shows no equivalent breakage.
- **Release page and waitlist.** Zen labels downloads by platform; Waterfox
  lists version, SHA-512 and requirements beside each file. Sadim's waitlist
  page has no file list by owner decision, and the releases page already
  carries size and SHA-256; keep that when 1.0 opens.
- Wording and assets of other browsers are not copied into the repository;
  see [2026-12-21-competitor-scripts.md](2026-12-21-competitor-scripts.md).

## Left for the owner or upstream (not changed here)

- Release steps G-1..G-5: `release.yml` for the first stable build, unsigned
  Windows notes, publishing the draft release entry
  (`site/releases/153.9.0-1.json` is still `draft: true`), social cards
  (`node site/scripts/social.mjs`), branch protection on `main`.
- S-N1/S-N2, H1 Safe Browsing decisions, L11 privacy copy, L13 Wasl inspector
  guard (Mozilla patch upstream), native-speaker review of the new Arabic
  plural forms.
- `wrangler` transitive pin in the Worker toolchain.
- Open PRs are still not merged: `#205` (`fix/first-run-welcome`, dirty and
  large) and `#204`, `#203`; old SadimBrowser-internal doc PRs `#63`..`#39`
  remain untouched.

## Checks run

- `node --test homepage/tests/*.test.mjs tests/shield/*.test.mjs features/tests/*.test.mjs site/tests/*.test.mjs`
  — 410 tests, 410 pass, 0 fail.
- `node --check` on every edited `.mjs`/`.js` file — no syntax errors.
