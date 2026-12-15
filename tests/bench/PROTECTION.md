## Method: SShield benchmark

What it answers: on real sites, how much data, CPU time, memory and page load time each browser's blocking
saves or costs, how many requests it stops, and what it breaks. The harness is `protection_bench.py`
(MPL-2.0); `protection_chart.py` draws the summary.

**Browsers.** All Linux x86_64, on one machine, one at a time:

| Name | Build | Blocking |
| --- | --- | --- |
| esr | Firefox ESR 153.9.0, fresh profile | Firefox defaults: Enhanced Tracking Protection (ETP) Standard |
| sadim | Newest Sadim CI build (on Firefox ESR 153.9.0) | Sadim defaults: ETP Standard |
| sadim-privacy | Sadim with PR #21 | ETP Strict (set once per profile at first start), HTTPS-Only, DNS over HTTPS |
| sadim-ubo | sadim-privacy plus uBlock Origin 1.77.4 | as sadim-privacy, plus uBlock Origin's default lists |
| brave | Brave 1.101.63 (Chromium 159) | default Shields (Standard) |
| esr-ubo | esr plus uBlock Origin 1.77.4 | ETP Standard and uBlock Origin's default lists |
| shield | A Sadim build with SShield (`docs/SHIELD.md`), named as `shield=<path>` | Sadim's defaults, SShield at Standard with the bundle `--shield-bundle` serves |
| shield-off | The same build | Sadim's defaults with `sadim.shield.enabled` false |
| shield-off-ubo | The same build | shield-off plus uBlock Origin 1.77.4 |

Chrome and Edge are entries in the script (`chrome=chromium:<path>`) but were not installed, so not measured.
The default run is the first five; name the others in `--browsers`.

**SShield.** With `--shield-bundle <dir>` the script serves `<dir>/shield/` (a bundle built with
`shield/tools/build.mjs` and signed with `shield/tools/sign.mjs sign --test`) over HTTPS on localhost with a
self-signed certificate made for the run. Only the `shield` browser is pointed at it (`sadim.shield.server`), told to
accept that certificate and to accept the TEST key (`sadim.shield.testKey`, which a release build ignores). Its
set-up waits until SShield reports a serial, and every round records SShield's status (level, serial, lists, engine
size). The pairs (shield-off, shield) and (shield-off, shield-off-ubo) compare SShield and uBlock Origin on the same
build.
With `--shield-live` instead, the `shield` browser keeps its own server and downloads the signed bundle SShield's
server publishes, as a person's browser does; the run then measures the lists in production, not a local build. Its
profile is `shield-live`, apart from the local bundle's, and a start that installs no bundle fails.

**Sites.** A fixed list of 50 pages in `sites.json`: 25 international and 25 Arabic (news, reference, shopping,
sport, recipes, technology), plus one YouTube video (Big Buck Bunny). Pages are fixed URLs. A challenge or
"access denied" page counts as a failed load; no site is dropped.

**Setup, once per profile.** Each browser has its own persistent profile. The first start loads Firefox's
tracking lists (Safe Browsing protocol, provider `mozilla`), applies Strict in sadim-privacy (start, quit),
lets uBlock Origin load its lists and stay up 70 s so it writes its selfie (its `selfieDelayInSeconds` is 53),
and runs Brave for 90 s so its ad-block lists arrive through its component updater; the versions shown on
`brave://components` are recorded. Brave is started by the script itself with `--user-data-dir`,
`--no-first-run`, `--no-default-browser-check`, `--password-store=basic` and `--remote-debugging-port`, and
driven over the Chrome DevTools Protocol, because drivers that launch Chromium add
`--disable-component-update` and `--disable-extensions`, which would leave Shields without its lists. The Gecko
browsers run through geckodriver 0.37.1 with `--allow-system-access` (Marionette's chrome context). geckodriver
points Remote Settings at a dummy server and Marionette applies test preferences (the pop-up blocker off among
them); the script undoes both (`services.settings.server`, `remote.prefs.recommended`), so the browsers keep
their own defaults. uBlock Origin is installed by copying its signed `.xpi` into the profile's `extensions`
folder with `extensions.autoDisableScopes=0` and `extensions.enabledScopes=15`.

**Warm browser.** At the start of each round every browser is started on its profile (Brave may reopen tabs
from an earlier session; the script closes every tab but one) and checked: an ad
script (`pagead2.googlesyndication.com/pagead/js/adsbygoogle.js`) is injected into example.com and the script
records whether the browser stopped it. Strict, uBlock Origin and Brave stop it; Standard does not, by design
(it blocks tracking content only in private windows). Brave's ad-block component versions are read from
`brave://components` each round. A browser that fails to start or to pass the check is tried three times; every
failed attempt is recorded with its time, and a browser still down is tried again before its next site. Before
each round the script times DNS lookups for three hosts, and before each site the lookup of that site's host, to
spot network trouble on the machine.

**Order.** Per round, each site is loaded in every browser before the next site (esr, sadim, sadim-privacy,
sadim-ubo, brave), and the first browser rotates by one each site. Default 3 rounds. Browsers stay open for
the round and idle while another browser measures. The load average and the number of other browser
processes on the machine are recorded before each round.

**One measurement.** The HTTP cache is cleared (Firefox: `Services.cache2.clear()`; Chromium:
`Network.clearBrowserCache`), a new tab opens and loads the page. After the measurement the tab is closed and the
script records how many tabs are left (one, the blank tab, is expected), so every page is measured with only the
blank tab beside it. Cookies and other site data stay in the profile between rounds, the same for every browser.

| Measure | How |
| --- | --- |
| Page load | Navigation start to the end of the load event (Navigation Timing, read in the page) |
| Network quiet | Navigation to the tab's last request before 3 s without a new one, capped at 30 s from navigation |
| Data | Bytes over the wire, headers included, for every request of the tab and of the site's service worker. Firefox: the sum of `nsIHttpChannel.transferSize` of the tab's channels, seen by an `http-on-opening-request` observer in the parent process, plus channels Firefox opens by internal redirect when a service worker lets a request through (seen by a global channel event sink, as Firefox's devtools do), plus the service worker's own fetches. Brave: `Network.loadingFinished` `encodedDataLength` plus redirect responses, for the page, every out-of-process frame and worker it auto-attaches (service worker included); responses served from cache or answered by the service worker count 0 |
| Requests, blocked | Every HTTP(S) request the page made, redirects counted per hop; a service worker's fetches are counted apart. Blocked in Firefox: a URL classifier error (tracking, fingerprinting, cryptomining, social, email tracking lists), an add-on's webRequest cancel (`NS_ERROR_ABORT` with blocking reason `EXTENSION_WEBREQUEST`), or a request replaced by a local stand-in script (a redirect to a non-HTTP URL: Firefox's SmartBlock shims in Strict, uBlock Origin's `redirect=` surrogates). Blocked in Brave: Brave's own CDP event `Network.requestAdblockInfoReceived` with `blocked` true, or `Network.loadingFailed` with `net::ERR_BLOCKED_BY_CLIENT`; a stand-in Shields serves (`hasMockData`) counts as blocked and its bytes as 0. Other blocks (CSP, mixed content) and aborted requests (beacons, CORS failures) are recorded separately, not as blocked |
| CPU time | utime + stime of the browser's whole process tree, from navigation to network quiet. Every process in the tree is read from `/proc/<pid>/stat` every 200 ms and its last value kept, so processes that exit during the load count up to their last sample |
| Memory | PSS of the whole process tree (`/proc/<pid>/smaps_rollup`) after network quiet, with one blank tab and the page open |
| Breakage | A load error (an error page, or no load event within 30 s), under 500 characters of text, or a title that matches a challenge or "access denied" page ("Just a moment", "Access denied" and its Arabic «تم رفض الوصول», "Robot or human?", "confirm you are human", "Verification required"; the summary checks stored titles again with the final pattern); plus a 1366x900 JPEG screenshot of each page, under 150 KB, to check by eye |
| Video | YouTube: wait for the load event (up to 30 s) and 3 s, start playback if it has not started (`video.play()` unmuted, else a click on the play button), play 60 s. Over the 60 s: dropped and total frames (`getVideoPlaybackQuality()`), CPU time and bytes; also bytes and CPU from navigation, whether an ad played (`.ad-showing` on the player, checked every second), whether YouTube asked to "Sign in to confirm", and whether it showed its ad-blocker wall (text such as "Ad blockers are not allowed"), and whether the player showed an error (`.ytp-error`) and when. Frames and time played are taken from the last state before an error, because an error resets the video element. Flags: sign-in wall, ad-blocker wall, player error, or under half the time played. Brave starts the video with sound by itself; the Firefox builds block that and need the click, so a few seconds more of video reach Brave before the window starts |
| Battery | Not measurable on this machine: it needs a real laptop. CPU time is the proxy |

**Summary** (`out/summary.md`, rebuilt from `results.json` with `--summarize`).
- Per setup and per group (all, international, Arabic): each site's median over rounds, then the median over
  sites, with the lowest and the highest site median. Run to run spread: the median over sites of each round,
  lowest to highest round (and the interquartile range from 4 rounds in `results.json`).
- Like for like: the same medians over only the sites every setup loaded without any flag in at least one
  round, each site's median taken over its unflagged rounds.
- Lab cost per blocked request, for sadim against sadim-ubo, sadim against sadim-privacy, and sadim-privacy
  against sadim-ubo (uBlock Origin alone, both with Strict and DNS over HTTPS): per site, the difference of the
  two setups' median load time (and quiet time, and bytes) divided by the protected setup's median blocked count
  on that site; then the median and the 25th to 75th percentile over sites, the number of sites where the
  difference is negative, and a pooled ratio (summed differences over summed blocked counts). Sites where the
  protected setup blocked nothing, load errors and challenge pages are left out. The bytes include everything a
  blocked script would have loaded in turn, so they are not the size of the blocked requests alone; bytes per
  avoided request (the byte difference over the difference in requests made) is the like-for-like figure, set
  beside HTTP Archive's per-request medians (script 4.7 KiB, image 7.9, font 22.5, css 1.7, html 0.2, json 0.2)
  as a sanity check.
- YouTube per setup and round; the breakage flags, one row per site and setup with the rounds, titles and
  screenshot files, marked "every setup" when all setups were flagged on that site (the site refusing the
  machine, not a blocker); and the run's health: round times, load average, DNS times, browser start times and
  failed starts, failed measurements.
- `out/notes.md`, if present, is appended (observations written by hand). `--exclude-rounds 2` leaves a round
  out of every table and chart, for example one hit by a network fault; it stays in `results.json`.

**Limits.**
- One datacenter machine (US address, no GPU, Xvfb); sites may serve it challenges or other content than a
  home connection, and ads differ by country.
- Firefox under Marionette reports `navigator.webdriver` true, and no preference hides it. To keep the
  browsers comparable, Brave's tabs report it too (CDP `Emulation.setAutomationOverride`); `--no-automation-flag`
  turns that off.
- A service worker has no tab. Its fetches are given to the tab under measurement when the worker belongs to the
  same site (one site is measured at a time); a worker of another site that wakes up meanwhile is left out.
- The observers and the polling run inside the browsers and cost a little CPU in each; the cost is the same kind
  in both engines but not identical.
- Sites change between loads; read medians over rounds, not single loads.
- sadim-privacy and sadim-ubo resolve names over DNS over HTTPS (Quad9); the other setups use the machine's
  resolver. The script times the machine's resolver, not DNS over HTTPS, so a slow DoH period shows only as slow
  loads with little CPU time in those two setups.
- YouTube may stop playback for a datacenter address or an automated session; the player error and its time
  are recorded.

**Charts.** `protection_chart.py` draws four panels (page load, data, CPU time, memory), one colour per setup; bars are the
median per site and whiskers the lowest to the highest round. `out/chart.png` shows international and Arabic
sites side by side (plain and hatched bars) with the median over all sites as a black tick; `--group all`,
`international` or `arabic` draws one group.

**Run.**
```
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
# geckodriver 0.37.1 beside protection_bench.py
Xvfb :86 -screen 0 1440x900x24 -nolisten tcp &
.venv/bin/python protection_bench.py --display :86 --rounds 3 --reset-profiles --out out
.venv/bin/python protection_chart.py out/results.json out/chart-international.png --group international
.venv/bin/python protection_chart.py out/results.json out/chart-arabic.png --group arabic
.venv/bin/python protection_bench.py --summarize --out out   # rebuild summary.md and chart.png
.venv/bin/python protection_rounds.py out/results.json      # does each round agree with the pooled IQR?
# SShield against uBlock Origin and Brave, on one Sadim build:
.venv/bin/python protection_bench.py --display :86 --rounds 2 --out out-shield --shield-bundle <bundle dir> \
  --browsers shield=<sadim>,shield-off=<sadim>,shield-off-ubo=<sadim>,esr-ubo,brave
```
The browsers under test are unpacked under `browsers/` beside the script, or the folder `BENCH_BROWSERS` names.
`ubo_startup.py` is the separate uBlock Origin start-up test (internal protection-benchmark notes section 3).
`--sites` and `--browsers` limit a run; `--reset-profiles` starts from new profiles (setup runs again). Results
are written to `out/results.json` after every measurement; `out/summary.md` has the tables, `out/chart.png` the
chart and `out/shots/` the screenshots.
