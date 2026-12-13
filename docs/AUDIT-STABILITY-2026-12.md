# Stability audit, December 2026

A stability pass over Sadim at `main` c0345de (rebased on 7490ea2), built from Firefox ESR 153.9.0. The areas:
install, first run, updates, crash reports, memory, the Private window with Tor, the VPN, SShield, the Wasl panel,
the site panel, address bar actions, the new tab, the Arc importer, Hijri and regional features, and Arabic.

Each finding has an ID, a priority, the evidence and either the fix with its test or the reason it is open.
Priorities: P0 loses data or exposes the user, P1 breaks a feature for many users, P2 breaks it in some cases or
leaks a resource, P3 is noise, polish or a narrow edge.

How it was checked: by reading the code against the ESR 153.9.0 source, by unit tests written to fail on the old
code, and by driving the Linux build of `main` (commit da6cc33, `test` channel) through geckodriver under Xvfb in
English and Arabic, with a French language pack and a French system locale. What was not checked is listed at the
end.

## Summary

| ID | P | Area | Finding | State |
| --- | --- | --- | --- | --- |
| S-L2 | P1 | First run, languages | On a system in a language Sadim does not ship, first run downloaded and installed that language pack and switched the browser to it, without asking | Fixed |
| S-L1 | P1 | Languages | With a language pack installed, any Fluent file the pack lacks made every window or page that loads it fall back to English | Fixed |
| S-T1 | P1 | Tor window | A tor stopped while it started, or restarted quickly, could leave a tor process running and report the wrong one's exit | Fixed |
| S-V1 | P1 | VPN | A WireGuard bridge stopped before its process was spawned started anyway and kept running | Fixed |
| S-W1 | P1 | Crash intake | The crash intake had no rate limit, so one client could fill the day's D1 quota | Fixed in #62 |
| S-K1 | P1 | SShield, sponsored, new tab | The TEST signing key and the test fixtures were trusted on every channel | Fixed in #62 |
| S-L3 | P2 | Arabic | Ten Arabic messages without the `accesskey` attribute the English has were dropped by the l10n merge, so those menu items showed in English | Fixed |
| S-F1 | P2 | Fonts | Ten privileged pages had no `font-src chrome:`, so Sadim's faces could not load and they fell back to system fonts | Fixed |
| S-V2 | P2 | VPN | A connection that failed retried on every request, with no gap, and a retry that finished after a change of rule could overwrite the new one | Fixed |
| S-S1 | P2 | SShield | SShield's per-tab counts were never freed when a tab closed, and private windows' counts outlived the private session | Fixed |
| S-L4 | P2 | Languages | A language pack that failed to download or install failed silently, leaving the offer bar stuck | Fixed |
| S-W3 | P2 | Wasl panel | The panel's background threw when it posted to a panel that had closed, and the page actions were offered in private and Tor windows, where the add-on cannot run | Fixed |
| S-P1 | P2 | Preferences | `scripts/check-prefs.py` searched the copied `settings/prefs.js` itself, so every name passed; with that fixed, one default and one lock named prefs ESR 153 never reads | Fixed |
| S-N1 | P3 | Error pages | `aboutNetErrorHelpers.mjs:46` logs "RPMGetBoolPref is not defined" on a real error page (`http://127.0.0.1:9/`) | Open |
| S-N2 | P3 | Logins | `aboutLoginsImportReport.mjs:27` throws when the page is opened by address, with no import | Open |
| S-T2 | P3 | Tor window | Status polling in `about:sadim-tor` and Settings starts a new control-port request every 2 or 3 seconds even if the last has not answered, and a rejected request is unhandled | Open |
| S-T3 | P3 | Tor window | The circuit display can add duplicate rows when two refreshes overlap (`TorIndicator.sys.mjs`) | Open |
| S-H1 | P3 | New tab | The clock and prayer cards render every minute in hidden new tabs | Open |
| S-A1 | P3 | Async | Uncaught promise rejections in the shield panel, the home feed and `about:sadim-tor` | Open |
| S-L5 | P3 | Strings | `aboutGlean` and `aboutThirdParty` overlays are English only; the Arabic reading time plural has no `[many]`; some of Mozilla's Arabic access keys may no longer be letters of their labels after «لسان» became «تبويب» | Open |

## Findings fixed

### S-L2 (P1): first run installed a language pack without asking

Evidence: with `LANG=fr_FR.UTF-8`, a fresh profile's first run fetched `langpack-fr` from addons.mozilla.org,
installed it and switched the interface to French, with no screen asking. Firefox's `about:welcome` does this when
`intl.multilingual.aboutWelcome.languageMismatchEnabled` is true; Sadim's first-run screens do not include
Firefox's language switcher, which is why the console also showed `AboutWelcomeChild.sys.mjs:382`
"languageSwitcher, content is undefined". Sadim offers the system's language on its own bar, only on a button press
(`patches/0138`).

Fix: `settings/prefs.js` sets the pref false. A rerun on a French system installed nothing and kept English.
`docs/NETWORK.md` lists the connection that is now gone. Test: `tests/defaults/test_defaults.py`.

### S-L1 (P1): a language pack's missing message turned a whole menu English

Evidence: with the French pack, the File menu and Settings were English. A document's French bundle is built only
when every Fluent file it loads exists in French; Sadim's own `.ftl` files are in no pack, and a pack made for an
older Firefox lacks files ESR 153 added, so the document fell back to English as a whole.

Fix: `patches/0130` registers the app's and the toolkit's en-US Fluent folders as sources for the pack's languages,
first in `fileSources` so they are tried last, and removes them at shutdown. A file the pack lacks is read in
English and the rest of the document keeps the pack's language. Checked on the build
with a patched `omni.ja`: the File menu reads "Fichier", Settings "Paramètres", and Sadim's files resolve in the
French bundle with English only for their own messages.

```js
// patches/0130, Langpack.startup(): first in the list, so tried after every other source.
const fileSources = Object.entries(SADIM_ENGLISH_FTL).map(
  ([name, root]) =>
    new L10nFileSource(`sadim-english-${name}-${langpackId}`, langpackId, this.startupData.languages, root)
);
```

### S-T1 (P1): a restarted tor could be left running

Evidence: `TorProcess.sys.mjs` kept the process and control connection on `this` across awaits. A `stop()` during
`_start()` let the start finish and store a new process after the stop, and the old process's exit handler reported
as the new one. A failed start left `_starting` set, so the next start returned the failed promise.

Fix: a generation counter. `_start()` holds its process and control port in locals and checks the generation after
reading the bridge settings and the transport config, after spawning tor, on each poll for the port file, after
connecting the control port and after each `getInfo`. It kills what it started if it is stale and reports only the
current process's exit. A start stopped before one of those checks can still write the data folder and remove the
old port file before it gives up. Test:
`components/tor/tests/TorProcess.test.mjs`, six cases, all failing on the old code.

### S-V1 and S-V2 (P1, P2): the VPN bridge and retries

Evidence: `SadimVPNBridge.start()` did not check for a stop while wireproxy started. A `stop()` before the spawn
found no process to kill, so `start()` then spawned wireproxy and left it running after the connection had stopped.
`start()` still removed its config file (`bridge-<port>.conf` in the profile's `sadim-vpn` folder, which holds the
WireGuard private key) once wireproxy listened or timed out.
`SadimVPN` retried a failed connection on every request with no gap, and did not check after each await that the
connection was still the current one.

Fix: a stop during start kills the process, deletes the file and throws "stopped". Each connection counts failures
and waits `retryGap()` (15 seconds, doubling to 10 minutes; no retry for a bad or missing config) and stops a bridge
that is no longer current. Tests: `tests/vpn/bridge.test.mjs` (new) and `tests/vpn/config.test.mjs`.

### S-W1 and S-K1 (P1): the crash intake and the TEST key (pull request #62)

The crash intake (`worker/src/crash.js`) now limits each client to 5 reports a minute per Cloudflare location and
30 an hour per isolate, so a client spread across locations or isolates can send more, and limits the whole
intake to 10,000 summaries and 2,000 stacks a day, answering 429 past them. The SShield, sponsored and new tab TEST
key and test fixtures are trusted only when `AppConstants.MOZ_UPDATE_CHANNEL` is `test`.

`docs/RELEASE_ENGINEERING.md`, section 10, describes the new limits in the same pull request.

### S-L3 (P2): Arabic messages dropped by the l10n merge

Evidence: ten Arabic overlay messages (five in `tabs.ftl`, two in `aboutDialog.ftl`, three in `tabbrowser.ftl`) had
no `.accesskey`, because the owner's rule is no access keys in Arabic. compare-locales drops a localized message
whose attributes differ from en-US's, so those items showed in English.

Fix: each keeps `.accesskey = { "" }`, which the merge keeps and which shows no underline. `scripts/apply-l10n.py`
now fails when an overlay message's value and attributes differ from en-US's. Tests: `tests/identity/test_l10n.py`
(new), `tests/identity/test_about.py`.

### S-F1 (P2): pages that could not load Sadim's fonts

Evidence: a scan of every page that loads Sadim's skin found ten whose content security policy had no
`font-src chrome:`: about:logins and its import report, about:welcome, the AI window's first run, the ASRouter admin
and message preview, the migration dialog, about:buildconfig, about:license and about:mozilla. They drew in the
system font.

Fix: `patches/0157` adds `default-src 'none'; font-src chrome:;` to their policies. `scripts/check-font-csp.py`,
run by `scripts/apply.sh`, fails on a page with Sadim's skin and no `font-src chrome:`. Test:
`tests/identity/test_font_csp.py`.

### S-S1 (P2): SShield's per-tab counts

Evidence: `SadimShield.sys.mjs` kept a record per browsing context for the panel's counts and never deleted it.

Fix: it observes `browsing-context-discarded` (top-level contexts, not a process swap) and `last-pb-context-exited`,
which clears every private record. Test: `tests/shield/repo.test.mjs`.

### S-L4 (P2): a language pack that failed to install

Evidence: `LanguageOffer.sys.mjs` did not catch a failed negotiation or download; the bar's button stayed busy and
the rejection was unhandled.

Fix: the failure shows the failed bar and the button's callback catches. Test:
`tests/international/language-offer.test.mjs`, three cases failing on the old code; added to `unit-tests.yml`.

### S-W3 (P2): the Wasl panel after it closes, and in private windows

Evidence: `background.js` posted to panel ports that could have disconnected, which throws, and kept each window's
picked page after the window closed. `api/parent.js` set `window.SadimWasl` in private and Tor windows, where the
add-on does not run, so the address bar offered Wasl actions that did nothing.

Fix: one `post()` helper that ignores a closed port, the picked entry deleted on `windows.onRemoved`, and no hook in
private windows. Tests: `extensions/wasl/tests/background.test.mjs`, `rules.test.mjs`.

### S-P1 (P2): the preference check passed every name

Evidence: `scripts/check-prefs.py` runs after `scripts/apply.sh` has copied `settings/prefs.js` into the tree as
`firefox-branding.js` and the Tor window's prefs as `tor-window-prefs.js`, and its search included both, so each
name Sadim sets found itself. With them left out, two names failed:
`messaging-system.rsexperimentloader.enabled` (nothing in ESR 153 reads it) and the lock on
`toolkit.telemetry.dap_enabled` (DAP sends only with `datareporting.healthreport.uploadEnabled`, already locked
false).

Fix: the check leaves out `all.js`, `firefox.js` and Sadim's two pref files, reads the
`browser.tabs.crashReporting.` branch and names Firefox builds from a template (`browser.migrate.${key}.enabled`,
the backup download page per channel, `font.name-list.*`). Both names are removed; the lock count in
`docs/SECURITY.md` is 32. Test: `tests/rebase/test_check_prefs.py`, two of three cases failing on the old check. The
applied ESR 153.9.0 tree passes with all 224 names.

## Findings open

- S-N1: the call is Mozilla's (`VPN_ACTIVE` at the module's top); `patches/0071` adds a second pref to it, and both
  prefs are in the page's access list. Not yet checked against a stock ESR 153.9.0 build.
- S-N2: only when the page is opened by address; the import flow passes the data. Mozilla's code.
- S-T2, S-T3, S-H1, S-A1: no user-visible failure seen; each wants an in-flight guard or a visibility check with a
  Node test.
- S-L5: native Arabic review is deferred by the owner; the strings stay marked for it.

## Reported to other areas

- The Wasl add-on's listing in about:addons, the toolbar order, vertical tabs, Settings' General cards and
  highlights are being changed in other pull requests and were not touched here.

## Not verified

- The patch fixes were checked on this branch's Linux build (`9497346`, 2026-12-13): about:license, about:logins and
  about:buildconfig load Sora (and IBM Plex Sans Arabic in Arabic) where `main`'s loaded no face, and with the French
  language pack the File menu and Settings are French where `main`'s were English. The other fixes are checked by
  unit tests only.
- The built-browser checks (`tests/shield/smoke.py`, `tests/performance/test_performance.py`,
  `tests/privacy/site_panel.py`, `tabs/tests/check_browser.py`, `tests/warnings/settings.py`), `tests/bench/bench.py`
  and the Windows installers under Wine were not run.
- The VPN and Tor fixes were not exercised against a real WireGuard peer or the Tor network.
