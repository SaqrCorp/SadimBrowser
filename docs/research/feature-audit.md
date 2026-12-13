# Audit of Sadim's own features on Linux

Date: 2026-12-12 and 2026-12-13. Build: the "Test build: main" draft release,
`sadim-153.9.0.1a0.en-US.linux-x86_64.tar.xz` (English and Arabic in one package), BuildID 20261212210330, update
channel `test`. Run under Xvfb (1440 × 900) with a fresh profile per run, driven by geckodriver 0.37.1, with real
keys and right clicks sent by xdotool. Dark mode is `ui.systemUsesDarkTheme` = 1.

The screenshots were taken from the same build with this change's JavaScript and Fluent files packed into its
`omni.ja` (look-alike bar fix, Arc layout fix, Tor menu label, Retype in Arabic and English); everything else is the
build as released. Each item has four captures (English and Arabic, light and dark), shown under a heading of the same
name in the pull request.

How each feature was judged:

- **Works**: it does what its documentation says, end to end, in both languages.
- **Reach**: how the user gets to it; "one step" means a key, a button or a menu item.
- **Names**: the name in English and Arabic as the user sees it.
- **Breaks**: what failed, and whether this change fixes it.

## Summary

| Feature | Works | Reach | Fixed here | Open |
| --- | --- | --- | --- | --- |
| SShield blocking and site panel | Yes | Site panel (address bar icon); Settings | | No toolbar entry, by design |
| SShield dangerous-site page | Yes | Automatic | | |
| SShield look-alike bar | **No** on the build | Automatic | Yes | |
| Wasl | Yes (sign-in needed to chat) | Ctrl+Alt+W, sidebar | Mark in Sadim's colours | |
| Actions list (F2 or ">") | Yes | F2 | Last row cut in half | |
| Nour search | Yes | Address bar | Adult suggestions dropped; Sadim suggested | Suggestions quality on Nour's side |
| Tor window | Yes | File menu, main menu, Alt+Shift+N, F2 | Menu label cut off in English | Arabic: a language prompt holds the first page |
| VPN handler and kill switch | Yes with a SOCKS5 proxy | Toolbar button after the first connection; Settings, VPN | Kill-switch page redesigned | WireGuard not tested |
| Tabs: horizontal, vertical, spaces, compact | Yes | Settings, Tabs; tab context menu; Ctrl+Alt+C | | |
| Arc import | Yes | Settings, Import; first-run import | Spaces stayed hidden after import; profile name in capitals | |
| Memory and energy savers | Yes | Settings, Tabs | | |
| Hijri dates | Yes | Settings, Languages, Regional | Reading time without a dash | |
| Updates and About | Yes ("up to date") | Settings, About; Help, About | About window redesigned and translated | |
| Data collection | Off by default | Settings, Data | | |
| Tab crash page | Shows | Automatic | Sadim's wording | Crash report not offered (unverified) |
| Retype in Arabic and English | New | Context menu on a text field | Added | Off by default (regional) |

## Features

### SShield: blocking and the site panel

- **Works.** The build downloads the signed live bundle (serial 1797087082, 13 lists) and blocks on youm7.com,
  cnn.com, alarabiya.net and speedtest.net. The site panel lists what was blocked on the page (5 trackers on
  alarabiya.net in the capture), with the "SShield on this site" switch. `tests/shield/smoke.py` passes on the build
  after this change updates two stale checks (below).
- **Reach.** The site panel, from the icon at the start of the address bar, and Settings, Privacy and Security,
  SShield. There is no toolbar button, menu item or key; `docs/SHIELD.md` section 2 makes this a design choice.
- **Names.** "SShield" in both languages (Latin in Arabic by owner decision, still marked `[CONFIRM]` in `shield.ftl`).
- **Screenshots:** `sshield-panel`, `settings-sshield`.

### SShield: dangerous-site page

- **Works.** A host taken from the live `phishing-domains` list, pointed at a local server with
  `network.dns.localDomains` so nothing reached the real site, got the deceptive-site page: "Dangerous site ahead" /
  «أمامك موقع خطِر», with Go back and See details.
- **Screenshot:** `sshield-dangerous`.

### SShield: look-alike login bar

- **Broken on the build, fixed here.** `SadimShieldLoginParent.sys.mjs` read `browser.ownerGlobal`, which ESR 153
  removed from elements (renamed `documentGlobal`), so the bar never appeared. With `documentGlobal` the bar shows on
  a fake Absher login page at `absher-sa.com`, in both languages.
- **Wording fixed here.** The English bar said "is not a Absher address"; it now reads "absher-sa.com does not belong
  to Absher, but it looks like it does, and this page asks for a password or a card number."
- A new test in `tests/shield/repo.test.mjs` fails if any Sadim chrome module reads `.ownerGlobal` again.
- **Screenshot:** `sshield-lookalike`.

### Wasl

- **Works.** Ctrl+Alt+W opens and closes the Wasl sidebar in both languages; right to left is correct. Chatting
  needs sign-in ("Continue with Wasl"), which was not done in this audit.
- **Names.** "Wasl" / «وصل».
- **Fixed here (owner, 2026-12-13).** The Wasl mark (`extensions/wasl/extension/icons/wasl.svg`) used `#daa842` for
  the eyes and `#b38327` for the outline. It is recoloured, never redrawn: the line in steel `#3a5a7a` and the eyes
  in violet `#6c4f98`, lighter in dark mode. The Wasl panel's own interface keeps Wasl's colours.
- **Screenshot:** `wasl`.

### Actions list (F2)

- **Works.** F2 opens the address bar's Actions list in groups (Tabs, Page, Sadim, Settings) with shortcuts, in both
  languages; ">" opens the same list.
- **Fixed here.** The list's height cut its last row in half in Arabic, whose rows are taller.
  `SadimActionsList.fitRows()` sets the height to whole rows, measured once the list opens.
- **Screenshot:** `f2`.

### Nour search

- **Works.** Nour is the default engine; results come from `search.nourengine.workers.dev` with `hl=en` or `hl=ar`
  following the interface language.
- **Fixed here, on the device.** `patches/0167` passes every engine's suggestions through
  `features/SadimSuggestions.sys.mjs`: adult terms are dropped in English and Arabic, and typing Sadim's
  name («سديم», "sadim") offers searches for Sadim.
- **Open (SaqrCorp/NourSearch).** Suggestions are raw Wikipedia titles ("weather" offers "Weathering", "Weather
  front", "Weatherford International"); an English search for "weather" shows an Arabic Wikipedia panel («طقس») first. The adult filter belongs on
  Nour's server too; the device filter is a floor.
- **Correction.** The first pass said "weather" offered no suggestion. That was the test driver: Marionette's
  recommended preferences turn `browser.urlbar.suggest.searches` off. The captures of this round turn it back on.
- **Screenshots:** `nour-suggest` ("weather" / «طقس»), `nour-results`, `nour-face`, `nour-sadim`.

### Tor window

- **Works.** "New private window with Tor" opens a separate window that connects to 100% and loads
  check.torproject.org, which confirms Tor. Alt+Shift+N and the F2 action "Open a new Tor window" open it too.
  about:sadim-tor shows the bridge choices.
- **Fixed here.** In the English main menu the label was cut to "New private window wit…" because the shortcut
  column takes room; the main menu now says "New Tor private window". The File menu keeps the full label.
- **Kept (owner, 2026-12-13).** With the Arabic interface, the Tor window's resist-fingerprinting setting asks on the
  first page whether to request English pages («بتغيير إعداد اللغة إلى الإنجليزية…»). The owner keeps the question; it
  now takes Sadim's notification style.
- **Note.** The captures of the Tor window show Firefox's red remote-control stripes in the address bar: the Tor
  window inherits the automation flag from the test driver. A normal start has no stripes.
- **Screenshots:** `tor-menu`, `tor-about`, `tor-window`, `tor-prompt` (Arabic), `settings-tor`.

### VPN handler and kill switch

- **Works with a SOCKS5 proxy.** A local SOCKS5 proxy added as "Home proxy" carried the traffic; the toolbar panel
  shows "Connected through Home proxy" and the exit country. With the proxy stopped, the next page shows "Your VPN is
  not connected" and the state turns failed within about 10 seconds.
- **Not tested.** A real WireGuard tunnel (no server was available).
- **Fixed here.** The kill-switch page, like every network error page, showed Firefox's fox illustration
  (`no-connection.svg`); it is now one Sadim card with the plain mark and Sadim's wording (row I31).
- **Screenshots:** `vpn-panel`, `vpn-killswitch`, `settings-vpn` (no connection saved in that profile).

### Tabs: horizontal, vertical, spaces, compact mode

- **Works.** Horizontal tabs by default; vertical tabs with the address bar at the top of the sidebar; the spaces bar
  at the bottom; compact mode (Ctrl+Alt+C) hides the sidebar until the pointer reaches the edge. The Settings rows for
  compact mode and spaces appear only with vertical tabs on. `tabs/tests/check_browser.py` passes.
- **Note.** The Arabic vertical-tabs capture shows Firefox's "Speech Dispatcher is missing" notice: the test machine
  has no speech service, and the notice came from reader view earlier in the run.
- **Screenshots:** `tabs-horizontal`, `tabs-vertical`, `tabs-spaces`, `tabs-compact`, `settings-layout`,
  `settings-layout-vertical`.

### Arc import

- **Works.** With an Arc profile fixture, the import wizard lists Arc and imports 28 bookmarks and 5 spaces (7 pinned
  tabs, 7 tabs in 3 tab groups).
- **Fixed here.** The spaces bar lives in the vertical-tabs sidebar, so with the default horizontal tabs the imported
  spaces were there but invisible. After importing spaces, `SadimArcWorkspaces.showSpaces()` turns vertical tabs on
  (only when spaces are enabled and vertical tabs are off) and reports it as `sidebarLayout`; 20 tests pass, and the
  captures show `sidebar.verticalTabs` true after the import.
- **Fixed here.** The wizard showed the Arc profile name in capitals ("PERSONAL"), from Firefox's wizard style;
  `patches/0145` drops the `text-transform`.
- **Notes.** Before the
  import it counts every tab in the pinned sections ("14 pinned tabs, 7 folders"), after it counts top-level pinned
  tabs and tabs in groups ("7 pinned tabs, 7 tabs in 3 tab groups"); the totals agree but the two lines read
  differently.
- **Screenshots:** `arc-before`, `arc-after`.

### Memory and energy savers

- **Works.** `tests/performance/test_performance.py` passes (memory and energy savers).
- **Screenshot:** `settings-performance`.

### Hijri dates and the Regional group

- **Works.** With Hijri dates on, reader view shows "Published December 10, 2026, Rajab 1, 1448 AH" / «نُشر في 10
  ديسمبر 2026، الموافق 1 رجب 1448 هـ»; Settings shows today's Hijri date under the switch.
- **Fixed here.** The reading time joined its two numbers with an en dash (U+2013) in both languages.
  `SadimDates.showReaderTime()` (`patches/0091`) words it with Sadim's strings: "7 to 9 minutes",
  «من 13 إلى 17 دقيقة».
- **Screenshots:** `reader-hijri`, `settings-regional` (it also shows the new Retype row).

### Updates and About

- **Works.** The About window reports "Sadim is up to date" on the `test` channel.
- **Fixed here.** The Arabic About window showed "Extended Support Release" in English (`#release` in
  aboutDialog.xhtml is not localised) and the Latin "Sadim" wordmark. `patches/0172` gives the label an id, the
  wordmark is text in the interface's language, and the window is redesigned (row I33).
- **Screenshots:** `about`, `settings-updates`.

### Data collection

- **Works.** Telemetry and studies are off by default; Global Privacy Control, Strict tracking protection and
  HTTPS-Only are on.
- **Screenshot:** `settings-data`.

### Tab crash page

- **Shows** in both languages after `about:crashcontent` (run without the test driver, which closes the browser on a
  content crash).
- **Fixed here.** The wording was Firefox's ("Gah. Your tab just crashed."); the overlays in
  `l10n/*/browser/browser/aboutTabCrashed.ftl` give Sadim's, in both languages.
- **Unverified.** A minidump was written, but the page did not offer to send a crash summary; whether it would after
  the dump is ready is not known.
- **Screenshot:** `crashpage`.

### Retype in Arabic and Retype in English (new in this change)

- **Works.** Right-clicking a text field with "lvpfh hgsghl ugd;l" offers "Retype in Arabic: مرحبا السلام عليكم"; a
  text area with «اثممخ صخقمي» offers "Retype in English: hello world"; a chat box (an editable `div`) with
  «اخص شقث غخع؟» offers "Retype in English: how are you?". Each one changed the text, and Ctrl+Z brought the old text
  back. A field with "hello world" offers nothing, and nothing is offered with the preference off.
- **Reach.** The context menu on a text field, after Select All. Settings, Languages, Regional has the switch
  ("Fix text typed with the wrong keyboard layout"); off by default like every regional feature.
- **Names.** "Retype in Arabic" / «أعِد الكتابة بالعربية», "Retype in English" / «أعِد الكتابة بالإنجليزية».
- **Security.** It adds a window actor, which `docs/SECURITY.md` R2.1 forbids unless it is listed. It is listed as
  R2.5: the browser side has no message handler, so a page can make it do nothing; the browser asks only when the
  user opens the menu or picks the item, and the page side returns at most 1,000 characters.
- **Screenshots:** `layout-menu-arabic`, `layout-menu-english`, `layout-after`, `settings-regional`.

## Defects

Fixed in this change:

1. Look-alike bar never shown (`browser.ownerGlobal` removed in ESR 153): `components/sadimshield/SadimShieldLoginParent.sys.mjs`.
2. Look-alike bar English wording ("is not a Absher address"): `components/sadimshield/locales/en-US/shield.ftl`.
3. Imported Arc spaces hidden behind horizontal tabs: `arcimport/SadimArcWorkspaces.sys.mjs`.
4. Tor item cut off in the English main menu: `components/tor/locales/en-US/sadimTor.ftl`.
5. Stale test checks: `tests/shield/smoke.py` (8 Settings labels, now 9 with the look-alike switch; the Settings tab
   left open after step 9; the report link check) and `tests/warnings/settings.py` (passed
   `-remote-allow-system-access` to the browser, which geckodriver 0.37 refuses).

Listed for their owners at first, fixed in this change after the owner's review (2026-12-13):

1. Network error pages, including the VPN kill-switch page, showed Firefox's fox illustration: one Sadim card with the
   plain mark (`docs/design/IDENTITY.md` row I31).
2. Reader view reading time used an en dash in both languages: `SadimDates.showReaderTime()`.
3. The Arabic About window showed "Extended Support Release" in English, "Mozilla Firefox" in Latin breaking the line
   order, and the Latin "Sadim" wordmark: translated (`patches/0172`), Latin runs isolated, the wordmark as text in
   the interface's language (row I33).
4. Nour suggestions included an adult term for "face" and offered nothing for "sadim": filtered and added on the device
   (`patches/0167`). Raw Wikipedia titles and the Arabic panel for an English "weather" stay with SaqrCorp/NourSearch.
5. `homepage/lib/SadimHomeFeed.sys.mjs` read `browser?.ownerGlobal`: now `documentGlobal`.
6. The tab crash page used Firefox's wording: Sadim's, in both languages.
7. The import wizard showed the profile label in capitals: `patches/0145`.

Found in the review and fixed:

8. The actions list (F2) cut its last row in half in Arabic.
9. Context menus had no icons and underlined access keys on Arabic letters (row I30).
10. The Tor window's language question was a parentless window over its card, with grey buttons (row I32,
    `patches/0063`).
11. Arabic text in Settings and Firefox's pages sat at 1.6 of the font size, about 1.2 of the drawn letter: now 2.2.
12. The address bar put an em dash between a result and its action: a middle dot.
13. `patches/0167` as first written read a name `SadimSuggestions.sys.mjs` did not export, which stopped every
    suggestion; found on the packed build, fixed, guarded and covered by `features/tests/lazy-names.test.mjs`.

Listed for decisions:

1. The Wasl mark used `#daa842`: the owner chose Sadim's colours (2026-12-13), done.
2. The Arabic Tor window asks about requesting English pages before loading the first page (`privacy.spoof_english`):
   the owner keeps the question (2026-12-13); it now opens in its tab in Sadim's style.
3. Retype in Arabic and English is off by default because the Regional group's rule says every regional feature is;
   it shows nothing unless a field holds wrong-layout text, so it could be on by default if the owner agrees. Still
   waiting on the owner.

Stale documentation found:

- `docs/SHIELD.md` says `PINNED_KEYS` is empty and SShield ships no lists until a key is pinned; `SadimShieldRules.sys.mjs`
  pins one key and the build downloads and uses the live lists.
- `updates/README.md` says the MAR certificates are placeholders.
- The beta channel's `detailsURL` returns 404.
- `patches/README.md` gave a patch count that was out of date; it now points at `scripts/check-patches.py`.
- Many files cited `docs/research/*.md` documents (22 names), which are not in the repository. They now cite
  `SadimBrowser-internal/docs/research/`, and `tests/identity/test_citations.py` fails on a new citation of a missing
  file.

All four items above are fixed in this change.

## Not verified

- A real WireGuard tunnel through the VPN handler.
- Whether the crash page offers a crash summary once the minidump is ready.
- Wasl chat after sign-in.
- Nour's own suggestions filter (SaqrCorp/NourSearch).
- Windows and macOS builds; everything here is the Linux build.

## How to repeat

The tests that passed on the build: `tabs/tests/check_browser.py`, `tests/privacy/site_panel.py`,
`tests/performance/test_performance.py`, `tests/warnings/settings.py`, `tests/shield/smoke.py`, plus
`node --test` for `tests/shield`, `arcimport/tests`, `features/tests` and `tabs/tests`, and
`python3 -m unittest discover -s tests/security`.
