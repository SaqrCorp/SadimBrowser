# Research: how browsers download an update, say it is ready and show what changed

Written 2026-12-18, from the owner's report on the 153.9.0.1 beta. It looks at how Chrome, Brave, Firefox and Zen
download an update, how they tell the user it is ready, and what opens after the restart, and sets Sadim's old and
new behaviour beside them. Sadim's partial updates were measured on the published beta MARs. Every claim names its
source and the date it was read; anything not checked is marked UNVERIFIED. What Sadim does now is in
`docs/RELEASE_ENGINEERING.md` sections 6 and 8 and `docs/RELEASING-UPDATES.md` sections 1 and 6.

The owner's words, 2026-12-18:

- "for updates it redownloads the entire browser ... make download the new changes properly and merge like real
  browsers not redownloading from scratch the 100MBs"
- "when a new update release how would the user know there is update? there is no update tag behind the sadim menu"
- "why sadim menu is just sadim logo?"
- "it also does not open whats new page after restart after update"
- "please do real research on the web and record and use browsers like zen and brave"
- "browse zen's website and zen's browser visually and record how they work in all cases and modes"

## 1. How this was done

- **Source code**, read on 2026-12-18: Firefox ESR 153.9.0 from Mozilla's signed tarball (the source Sadim builds);
  one file from Firefox's `main` and `release` branches on GitHub (`mozilla-firefox/firefox`); Chromium's `main` on
  GitHub (`chromium/chromium`); Zen's `desktop` repository at commit `121f8ee`, and the preferences Zen 1.26b ships in
  its `omni.ja`.
- **Pages**, opened on 2026-12-18: Brave's issues, pull requests, help centre and community forum; Zen's issues;
  Mozilla's Bugzilla; Mozilla Connect (it answers 403 to scripts, so idea 62399 was read from the Internet Archive's
  copy of 2025-12-11); Google's Chrome Enterprise help; Microsoft's Edge help.
- **Hands-on**, in a Linux sandbox on 2026-12-18: Zen 1.26b updating itself to 1.27b on a fresh profile, recorded;
  Brave 1.101.67 with Chromium's simulated update; Sadim 153.9.0.1b2 before and after this change, in English and
  Arabic. The captures and the recording of Zen and Brave show other companies' products and their reuse rights are
  UNVERIFIED, so they are private research and stay out of this public repository: SaqrCorp/SadimBrowser-internal
  #84, which is private, links them, and section 5 says in words what each one showed. Sadim's own before and after
  pictures are in SadimBrowser #130's description.
- **Sadim's partials**: made from the published beta MARs with Mozilla's `mar` and `mbsdiff`, compiled from
  153.9.0esr's signed source, on one 8 vCPU Linux machine, then signed with a throwaway key and served locally to a
  real install.
- **Not tested**: macOS; Brave or Chrome updating for real (Brave's update was simulated); a Sadim update through
  GitHub Releases signed with Sadim's own key, which this work did not use.

## 2. Downloading an update

| Browser | What it downloads | When the small download does not fit | Source |
| --- | --- | --- | --- |
| Chrome (Windows) | A patch against the installed version. Google's help: updates from one version to the next are about 10 to 15 MB, patch updates typically 3 to 5 MB, and skipping major versions usually needs a complete installation | The full installer | Chrome Enterprise help, "Manage Chrome updates (Windows)" |
| Brave (Windows) | A delta installer, "the small (10 MB) delta update file" | "Brave falls back to downloading and running the full (100 MB) installer"; in 2023 some releases always fell back | brave-browser #28989 (2023-03-10, closed 2023-10-06) |
| Brave (macOS) | A Sparkle delta | A bug fetched the full disk image after the delta as well: "after getting the `delta` update, the full `dmg` is also downloaded"; fixed in 1.94.117 | brave-browser #45447 (2025-04-15, closed 2026-06-26); Brave's release notes |
| Brave (Linux) | No updater of its own: the system's package manager installs each new package from Brave's apt or rpm repository | | brave.com/linux |
| Firefox | A partial MAR for the build that asks, and the complete MAR, in one update file. Balrog, Mozilla's update server, picks the partial; release management chooses which earlier versions get one | The complete MAR named in the same file (`handleFallbackToCompleteUpdate`, `UpdateService.sys.mjs:1817`) | `taskcluster/docs/partials.rst` in 153.9.0esr |
| Zen | Only the complete MAR: one `<patch type="complete">` in a static file per platform | | `updates.zen-browser.app/updates/browser/<target>/release/update.xml`, fetched 2026-12-18 |
| Sadim before | Only the complete MAR | | `docs/RELEASING-UPDATES.md` at `1363437`: "There are no partial updates" |
| Sadim now | A partial MAR from the release the channel offered before, and the complete MAR, in one static file | The complete MAR in the same file, Firefox's own fallback | `docs/RELEASING-UPDATES.md` section 6 |

Firefox's diff format. Firefox's partials are made with `mbsdiff`, Mozilla's bsdiff. Zucchini, Chromium's format, is
on its way in: the 153.9.0esr updater can already apply it on Linux, macOS and Windows
(`build/moz.configure/zucchini.configure`, on unless `--disable-zucchini`), Nightly's partials use it, and beta,
release and ESR partials still use `mbsdiff` (`taskcluster/gecko_taskgraph/transforms/zucchini_partial_rollout.py`,
the same in Firefox's `release` branch on 2026-12-18). On Firefox's `main` branch the same file moves everything but
ESR to Zucchini.

Sizes:

| Update | Partial | Complete | Share |
| --- | --- | --- | --- |
| Sadim 153.9.0.1b2 to b3, Linux | 8,648,215 bytes | 97,287,681 bytes | 8.9% |
| Sadim 153.9.0.1b1 to b2, Linux | 8,705,575 bytes | 97,251,801 bytes | 8.95% |
| Sadim 153.9.0.1b2 to b3, Windows | 119,644 bytes | 104,962,575 bytes | 0.11% |
| Firefox 153.8.0esr to 153.9.0esr, win64 (internal release-engineering notes) | 14,529,754 bytes | | 14.9% |
| Zen 1.26b to 1.27b, Linux (observed, section 5) | none offered | 119,586,912 bytes | |

Most of Sadim's Linux partial is the diff of `libxul.so` (8,199,696 bytes), which profile-guided and link-time
optimisation change at every release build; the Windows build has neither, and its b2 to b3 partial carries 37
files. Each partial took 3 to 5 minutes to make.

What users said:

- Zen #14184 (2026-06-14, open): an update from About downloads "double (or maybe triple, I can't tell)", and "by
  the end of the downloads it says update failed". The reporter suspects it behind their mobile data: "I already
  consumed ~400MB of data".
- Brave community, "Why do I have to reinstall on every update?" (Tony, 2024-03-26, macOS): "Whenever there is an
  available update to Brave, I have to re-install the app instead of just downloading an update and installing that.
  Surely this isn’t right."

What this means for Sadim: download only what changed when the install is on the release before, fall back to the
complete MAR when it is not, and never download the same thing twice. Firefox's updater already does all three;
what Sadim lacked was the partial file.

## 3. Saying an update is ready

| Browser | First sign | When | Later | Source |
| --- | --- | --- | --- | --- |
| Chrome | A mark on the menu button, whose menu gains a relaunch row | On the stable channel 2 days after the update is ready ("low"), stronger at 4 days ("elevated") and 7 days ("high"); the 1 hour stage ("very low") shows only on Dev and Canary | | `chrome/browser/upgrade_detector/upgrade_detector_impl.cc:55` to `58`; `chrome/browser/ui/toolbar/app_menu_icon_controller.cc:57` to `69` |
| Brave | An "Update" chip on the menu button, and the menu's first row "Relaunch to update Brave" | Chromium's delays. Brave's own issue: "there is an artificial delay before the button gets shown", and "@BrendanEich said that we should show the button immediately when an update is available" | | brave-browser #41446 (2024-10-07, open); Brave's help, "How do I update Brave?"; observed, section 5 |
| Firefox | A badge on the menu button and a row at the top of the menu, "Update available" and "restart now" joined by a dash (`appmenuitem-banner-update-restart`, `browser/locales/en-US/browser/appmenu.ftl:19`) | 4 days after the update is ready | A prompt from the menu button after 8 days | `browser/branding/official/pref/firefox-branding.js:13` and `44`; `toolkit/mozapps/update/UpdateListener.sys.mjs:395` to `445` |
| Zen | Firefox's | 4 days: Zen sets no `app.update.badgeWaitTime`, so Firefox's default applies (`UpdateListener.sys.mjs:69`) | The prompt after 8 days | Zen 1.26b's `firefox-branding.js`; observed, section 5 |
| Sadim before | Firefox's badge and row | 4 days (`app.update.badgeWaitTime` 345600) | The prompt after 8 days | `settings/prefs.js` at `1363437` |
| Sadim now | A dot on the menu button in Sadim's accent, and the row "Restart to update Sadim" («أعِد التشغيل لتحديث سديم») | As soon as the update is downloaded and staged (`app.update.badgeWaitTime` 0) | The prompt after 8 days, unchanged | `settings/prefs.js`, `theme/browser/themes/shared/sadim/browser.css` |

Why Firefox waits. The 4 days came from Developer Edition, which updated every day; the proposal was to "show the
update indicator in the hamburger at most once every 4 days" (bug 1102409, comment of 2015-05-05). The prompt waits
8 days because "8 days was chosen since some users keep their browser open all week and restart over the weekend
and this will make it so those users don't see the dialog" (bug 1268340, 2016-04-28). Firefox's unofficial branding,
which Sadim's branding replaces, badges at once and prompts after a day
(`browser/branding/unofficial/pref/firefox-branding.js:13` and `28`).

What users said:

- Brave community, "Have Brave install updates automatically in the background on Mac" (2023-09-13): "Brave prompts
  me to download and install an update about every other day. Frustratingly, it doesn’t install the update in the
  background after downloading it". The reporter has to remember the prompt and restart; forget, and the next start
  begins again.
- Zen #7367, "Extremely annoying update popups" (2025-04-05, closed): "I have just permanently removed Zen Browser,
  as it is nagging me on updates every time I open it, every few days."

What this means for Sadim: one quiet mark at once, the restart offered where people look for it (the menu's first
row), and no prompt for 8 days. Sadim's betas come every few days at most and its releases follow Mozilla's ESR point
releases, so a dot at once does not come back every day, which was the reason for Firefox's 4 days.

## 4. What opens after the restart

| Browser | When | What | Source |
| --- | --- | --- | --- |
| Chrome | Once per major version, at the first start after it | A `chrome://whats-new/?auto=true` tab, added only if its page loads; never when promotional tabs are off | `chrome/browser/ui/webui/whats_new/whats_new_util.cc` (`ShouldShowForState`); `whats_new_fetcher.cc` (`AddWhatsNewTab` only on success) |
| Firefox | Only when Gecko's version changes (`OVERRIDE_NEW_MSTONE`); a new build ID alone opens nothing | `startup.homepage_override_url`, or the update file's `openURL` when its `actions` include `showURL` | `browser/components/BrowserContentHandler.sys.mjs:131` to `208`, `844` and `1005` |
| Zen | A new version; a new build ID; and Firefox's rule when Gecko's version changes | A sidebar card, "Update Complete!", for 15 s, linking the release notes, donations and safe mode (`ZenUpdates.mjs:10` to `53`); a sweep across the window for a new build ID, skipped under reduced motion (`ZenUpdates.mjs:55` to `65`); and a `zen-browser.app/whatsnew?v=%VERSION%` tab when Gecko's version changed | Zen `src/zen/common/modules/ZenUpdates.mjs`; Zen 1.26b's `firefox-branding.js:6` |
| Sadim before | Never. Every Sadim release on one ESR keeps Gecko 153.9.0, so each update was only a new build ID to Firefox, and `startup.homepage_override_url` was empty | Nothing | `settings/prefs.js` at `1363437` |
| Sadim now | Once, at the first start of a higher Sadim version on beta or release | That version's page in the update log, in English or Arabic, as the selected tab beside the restored tabs | `components/sadimupdate`, `patches/0032`, `docs/RELEASE_ENGINEERING.md` section 6 |

What users said:

- Mozilla Connect idea 62399 (2024-07-15): "After every update, there is an automated What's New in Firefox tab being
  appended to the very last tab. It is quite inconvenient." And: "This should be optional right from the updates
  page in settings."
- Brave community, "'What's New' tab opens everytime brave is started" (2023-12-07): "Everytime I start brave it
  opens a “What’s New” tab."
- Zen #9646 (2025-07-27, closed): "The first tab of this space was replaced with the release notes."
- Zen #10976 (2025-10-23, open): "Release Notes tab is opened on top of the tab's list", wherever the user keeps new
  tabs.

What this means for Sadim: the page opens once per version and never at a later start, in a new tab that replaces
none, and it follows Sadim's version rather than Gecko's. Rule 15 of the user research in the internal
release-engineering notes also asks for the page after feature releases only, as a background tab or a small panel.
SadimBrowser #130 opens it after every higher version, and a release with only Mozilla's fixes gets a short page
(section 7): that part is #130's choice, not the owner's, `[CONFIRM]`. The page opens as the selected tab (section
5), not in the background.

## 5. Zen, Brave and Sadim in the sandbox

All on Linux x86_64, 2026-12-18.

**Zen 1.26b to 1.27b.** Zen 1.26b (Gecko 162.0, build 20261210081844) from its tarball, on a fresh profile.

- It checked for updates right at startup. Its update file offered 1.27b with one complete MAR, `linux.mar` from
  GitHub Releases, 119,586,912 bytes, downloaded once and staged (status `applied`) about 2 s later on the sandbox's
  fast network. The double download of Zen #14184 did not happen in this run.
- Nothing appeared on the menu button or in the menu: the 4 day default applies. About Zen said "The update is ready
  to install", with a "Restart to update" button.
- After the restart it ran 1.27b (build 20261217071957, Gecko 162.0.1). It opened
  `https://zen-browser.app/whatsnew/?v=1.27b`, "What's New in 1.27b!", at the top of the tab list, through Firefox's
  own rule, because Gecko went from 162.0 to 162.0.1. The sidebar showed "Update Complete!" for 15 s, with "What's new
  in Zen" (`app.releaseNotesURL.prompt`, `https://zen-browser.app/release-notes/%VERSION%/`), "Support Zen" and
  "Something broke?" (restart in safe mode).
- From the code, not observed: a Zen release on the same Gecko version shows the card and opens no tab.
- At about 17:30 UTC the same address offered 1.26b again (Linux 119,647,740 bytes, Windows 131,268,788 bytes),
  still one complete MAR.

**Brave 1.101.67** (Chromium 159.0.8154.113), from Brave's Linux zip, run with `--simulate-upgrade
--check-for-update-interval=10`. In this mode Chromium counts a day as 10 s (`upgrade_detector_impl.cc:221`), and
nothing is downloaded.

- English, light: the menu button became an "Update" chip, first beige, then red, within about a minute. The menu's
  first row read "Relaunch to update Brave"; About said "Nearly up to date", with a Relaunch button.
- Arabic, dark: the chip sat on the left, mirrored correctly, and turned from green to yellow. It read «تعديل»
  ("edit") where «تحديث» ("update") was meant. Chromium's Arabic gives every bare "Update" message one translation,
  «تعديل» (`chrome/app/resources/generated_resources_ar.xtb`, message 473775607612524610, the id of
  `IDS_APP_MENU_BUTTON_UPDATE`). The menu's relaunch row was right. UNVERIFIED: whether Chrome in Arabic shows the
  same word.

**Sadim 153.9.0.1b2, before.** The published b2, with b3 served locally and signed with a throwaway key. The partial
downloaded and was ready to restart in about 4 s. The menu button stayed Sadim's mark, labelled "Sadim", with
Firefox's tooltip "Open application menu"; no dot, no restart row.

**Sadim 153.9.0.1b2, after.** b2 with this change's files in its `omni.ja`. The menu button showed three lines,
labelled "Menu" with the tooltip "Open menu", and the dot at the top right with the top line stopping short of it;
the menu's first row read "Restart to update Sadim". In Arabic, dark: the dot at the top left, «القائمة»,
«افتح القائمة» and «أعِد التشغيل لتحديث سديم». Changing `omni.ja` changed a file the partial was made from, so the
updater refused the partial before touching anything and Firefox downloaded the complete MAR, ready after 11 s: the
fallback, as designed. A real b4 partial is made from b3's published files.

**The update log.** A fresh b2 profile, updated to b3.

- The published b3 restored the session (the home page and the Sadim site) and opened no update log.
- b3 with `patches/0032`, `components/sadimupdate` and an earlier form of `startup.homepage_override_url`,
  `/update-log/%VERSION%/?lang=%LOCALE%&from=%OLD_VERSION%`, opened a third tab, selected:
  `https://sadim.saqrcorp.tech/en/update-log/153.9.0.1b3/`. The live site's redirect dropped `from=153.9.0.1b2`: its
  `route.js` predates this change, and the next deploy of the site carries it.
- That earlier form is a 404 for a version the site's last deploy did not see (`/en/update-log/153.9.0.1b4/`
  answered 404 on 2026-12-18), so the address now goes through the list:
  `/update-log/?lang=%LOCALE%&to=%VERSION%&from=%OLD_VERSION%`. On 2026-12-18 the live site's `route.js` sent
  `?lang=en-US&to=153.9.0.1b3&from=153.9.0.1b2` to the same b3 page, and a `to` it did not know to the list.
- A second start of the same b3 opened no update log.

## 6. Ideas weighed

| Idea | Seen in | What Sadim does |
| --- | --- | --- |
| A partial from the release before, the complete MAR behind it in the same file | Firefox | Taken, with Firefox's own updater, checks and fallback. Mozilla's `make_incremental_update.sh` makes it with `mbsdiff`, as Firefox's release and ESR partials are made |
| A partial for whichever build asks, picked by a server | Firefox (Balrog), Chrome, Brave | Not taken: Sadim's update path runs no code on a server (owner, 2026-12-11). An install more than one release behind downloads the one partial for nothing (about 9 MB on Linux), then the complete MAR |
| An update file per build, with `%BUILD_ID%` in the address, so static files can still give each build its own partial | Firefox's address placeholders (`toolkit/modules/UpdateUtils.sys.mjs:86`) | Not taken now. The address is compiled into every build (`patches/0030`), so a new one helps only after a release that carries it, and `publish-updates.yml` would write a file per build. Worth it if many installs skip releases |
| Partials from several earlier releases | Firefox (release management picks them) | Not taken: a static file per channel and platform can name one partial |
| Zucchini diffs | Chrome, Brave (Windows), Firefox Nightly | Not taken now. The 153.9.0esr updater can apply them, but Firefox's own beta, release and ESR partials do not use them yet, and `release.yml` would need Mozilla's `linux64-zucchini-bin` toolchain built. The Windows partial is already 0.11%; the Linux one is mostly `libxul.so`, where Zucchini may do better. UNVERIFIED by how much |
| The badge after days: 2 to 7 in Chrome, 4 in Firefox and Zen | Chrome, Firefox, Zen | Not taken: the dot shows at once, which Brave's own #41446 asks for. The prompt still waits 8 days |
| A coloured "Update" chip that grows louder with time | Chrome, Brave | Not taken: one dot in the accent that does not change. Firefox's shapes stay |
| Restarting by itself while the user is away | Chromium's SmartRestart (no window open, or the screen locked), which Brave ships; Edge's opt-in "Restart to update on idle"; Chrome is reported to be testing "Restart when I'm idle" (not checked) | Not taken: Gecko has no such restart, and one the user did not ask for can cost unsaved work. Brave turned SmartRestart off on macOS after it started the old version during an update and crashed (brave-core #40490, merged 2026-10-04; brave-browser #58699) |
| A card in the sidebar after the update, for 15 s, with a safe mode link | Zen | Not taken: the update log says the same once, and a second surface is one more thing to dismiss |
| Open the page only if it loads | Chrome | Not taken: the site builds a page for every published version, from its notes file or from its GitHub release, and the address goes through `/update-log/?to=`, which sends a version the last deploy did not see to the list instead of a 404, so a check would only add a request before the first window. If the site cannot be reached, the tab shows the error, once |
| What's new once per version, in a new tab that replaces nothing | Chrome (once per major version); asked for by users of Firefox, Brave and Zen | Taken |
| An off switch for the page in Settings | Mozilla Connect 62399 | `[CONFIRM]`, not built: a small patch to Settings, Updates. Today `browser.startup.homepage_override.mstone` set to `ignore` in `about:config`, or the `OverridePostUpdatePage` policy, turns it off |

## 7. Rules SadimBrowser #130 changed

Each was a rule in Sadim's documents. SadimBrowser #130 changed it in answer to the owner's report of 2026-12-18,
quoted at the top of this note.

1. **The update log.** Before: it opened only for a beta or release with its own published notes
   (`site/releases/<version>.json`), so a release with nothing but Mozilla's security fixes opened nothing. Now:
   every update to a higher Sadim version on beta or release opens that version's update log once, as the selected
   tab, through `/update-log/?to=`. A release with no notes file opens the page the site builds from its GitHub
   release: the version, the date, the security line and Mozilla's advisory. `[CONFIRM]` Opening it after a release
   with only Mozilla's security fixes is #130's choice, not the owner's.
2. **The menu button.** Before: Sadim's mark, labelled "Sadim". Now: three lines (Saqr Icons `menu`), labelled "Menu"
   with the tooltip "Open menu", in Arabic «القائمة» and «افتح القائمة».
3. **The update badge.** Before: 4 days after an update is ready, as Mozilla's release branding. Now: at once
   (`app.update.badgeWaitTime` 0). The prompt still waits 8 days.
4. **Partial updates.** Before: "There are no partial updates", complete MARs "until there are users". Now: beta and
   release offer a partial MAR from the release before, with the complete MAR behind it.
5. **The update colour and icon.** Before: Firefox's green and Firefox's update icon. Now: Sadim's accent
   (`--sadim-accent`) for the dot, the menu's update row and the prompt's icon, and Saqr Icons' `circle-arrow-up` for
   the icon.
6. **`openURL`.** Before: `release.yml` wrote `openURL` with `showURL` into the update file for a release with
   published notes. Now: no `openURL`; the build opens the update log itself, so an update by the full installer
   opens it too.

## 8. Left for others

- **Settings.** The same report found Settings messy, scrolling sideways, its shortcuts too complex and the regional
  shortcut in the way. That belongs to the Settings work, not to this one.
- **An off switch for the update log** in Settings, Updates (section 6), `[CONFIRM]`, with the Settings work.
- **Zucchini partials** need a Zucchini build in `release.yml` or `build-linux.yml`; measure a Linux partial with it
  before deciding.
- **The website**: the update log's `from=` line shows once the site is deployed again from `main`.

## 9. UNVERIFIED

- Chrome's colours for the low, elevated and high stages; only Brave's were seen.
- Whether Chrome in Arabic shows «تعديل» on the chip.
- The size of a Sadim partial across an ESR point release, which changes Gecko itself; Firefox's own 14.9% is the
  best guide.
- Whether the update log opens in a window that starts in permanent private browsing mode.
- Brave's and Chrome's stages in real days: Brave's were simulated, with a day counted as 10 s.

## 10. Sources

Read on 2026-12-18 unless a date is given.

- Firefox ESR 153.9.0 source: `toolkit/mozapps/update/UpdateService.sys.mjs`, `UpdateListener.sys.mjs`,
  `updater/updater.cpp`; `browser/components/BrowserContentHandler.sys.mjs`; `browser/branding/official/` and
  `unofficial/pref/firefox-branding.js`; `toolkit/modules/UpdateUtils.sys.mjs`; `build/moz.configure/zucchini.configure`;
  `taskcluster/docs/partials.rst`; `taskcluster/gecko_taskgraph/transforms/zucchini_partial_rollout.py`, also on
  `main` and `release` at https://github.com/mozilla-firefox/firefox.
- Mozilla Bugzilla: https://bugzilla.mozilla.org/show_bug.cgi?id=1102409 and
  https://bugzilla.mozilla.org/show_bug.cgi?id=1268340.
- Mozilla Connect: https://connect.mozilla.org/t5/ideas/option-to-disable-what-s-new-tab-after-every-update/idi-p/62399,
  read from the Internet Archive's copy of 2025-12-11.
- Chromium `main`: `chrome/browser/upgrade_detector/upgrade_detector_impl.cc`,
  `chrome/browser/ui/toolbar/app_menu_icon_controller.cc`, `chrome/browser/ui/webui/whats_new/whats_new_util.cc`,
  `whats_new_fetcher.cc`, `chrome/app/generated_resources.grd`, `chrome/app/resources/generated_resources_ar.xtb`.
- Chrome Enterprise help, "Manage Chrome updates (Windows)": https://support.google.com/chrome/a/answer/6350036.
- Microsoft, "Update Microsoft Edge when your browser is idle":
  https://support.microsoft.com/en-us/edge/automatically-update-microsoft-edge-when-your-device-is-idle.
- Brave: https://github.com/brave/brave-browser/issues/28989, https://github.com/brave/brave-browser/issues/41446,
  https://github.com/brave/brave-browser/issues/45447, https://github.com/brave/brave-browser/issues/58699,
  https://github.com/brave/brave-core/pull/40490, https://brave.com/linux/, and the help article
  https://support.brave.app/hc/en-us/articles/37970926931853-How-do-I-update-Brave.
- Brave community: https://community.brave.app/t/why-do-i-have-to-reinstall-on-every-update/539786,
  https://community.brave.app/t/have-brave-install-updates-automatically-in-the-background-on-mac/505600,
  https://community.brave.app/t/whats-new-tab-opens-everytime-brave-is-started/520114.
- Zen: https://github.com/zen-browser/desktop at `121f8ee` (`src/zen/common/modules/ZenUpdates.mjs`,
  `prefs/firefox/browser.yaml`); issues https://github.com/zen-browser/desktop/issues/14184, `/7367`, `/9646` and
  `/10976`; the update files at `https://updates.zen-browser.app/updates/browser/<target>/release/update.xml`.
- Sadim: the published 153.9.0.1b1 to b3 MARs on this repository's releases, and `1363437` for the behaviour before
  this change.
