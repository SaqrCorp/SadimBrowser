# Private window with Tor: design, preferences and research

Written 2026-12-13 for the round 4 redesign of the Private window with Tor (`components/tor/`). Code cites
section 4 (preferences), section 5 (the tor bundle) and section 7 (research). Every source in section 7 was
opened on 2026-12-13.

## 1. What the window is

A separate Sadim process with its own profile (`<profile>/tor-window/profile`), started by "New private window
with Tor" (menus, Alt+Shift+N, `about:sadim-tor`, Settings). It starts its own tor from `browser/tor/`, sends
every request through tor's SOCKS port and keeps nothing after its last window closes. It shares no cookies,
cache, history, add-ons or assistant with the main windows.

It is not Tor Browser. Sadim's own page says so ("It looks like other windows of its kind, but not like every
Tor user. For the strongest protection, use a browser built only for Tor."), as the Tor Project asks of other
browsers (section 7.8) and as Brave says of its own Tor windows (section 7.7).

## 2. What it promises, and how each is tested

| Promise on `about:sadim-tor` | Mechanism | Tested by |
| --- | --- | --- |
| Each site gets its own Tor circuit | SOCKS user name is the site of the tab's top page, password a per-window nonce (`IsolateSOCKSAuth`); "New circuit for this site" replaces the site's nonce | The circuit panel reads `GETINFO circuit-status` and matches `SOCKS_USERNAME`/`SOCKS_PASSWORD` (`TorConfig.circuitFor`, unit test); seen live in the panel screenshots |
| Site names are looked up through Tor | `network.dns.disabled`, SOCKS remote DNS, no DoH, no HTTP/3 | `components/tor/tests/leak-test.py`, section 8 |
| Pages load over HTTPS; the window asks before an unencrypted page | `dom.security.https_only_mode`; onion addresses are not upgraded | The leak test's http step loads through tor only |
| The page area keeps to a few common sizes | `privacy.resistFingerprinting.letterboxing` | Firefox's stepping (section 7.5) |
| Nothing is kept | private browsing autostart, no disk cache, no history | Firefox's private browsing |

What it does not promise is listed on the same page: it does not hide Tor use from the network provider, does
not stop a site the user signs in to, does not make the user look like every Tor user, and has no add-ons.

## 3. Fail closed

- Until tor answers, `network.proxy.socks_port` is 9 (`CLOSED_PORT`), which nothing answers: a load fails
  instead of going direct. The port goes back to 9 whenever tor stops.
- `network.proxy.failover_direct` and `allow_bypass` are false, so a proxy failure never falls back.
- In the Tor window, a top-level load before tor is connected is cancelled in `http-on-opening-request` and
  held on `about:sadim-tor?url=`. When tor connects, the page loads it with a null principal in the tab's own
  origin attributes, never the system principal (docs/SECURITY.md M13).
- `user.js` is rewritten before every launch: `tor-window-prefs.js`, then `TorConfig.settingsUserJS` (security
  level, `privacy.spoof_english`), then the interface language. Nothing changed inside a Tor window survives
  to the next launch except `bridges.json` and `settings.json`, which only Sadim writes.

## 4. Every preference and its reason

`components/tor/profile/tor-window-prefs.js`. `components/tor/tests/prefs-exist.sh` checks that every name,
and every name the security levels set, exists in the pinned Firefox source.

| Group | Preferences | Reason |
| --- | --- | --- |
| Marker | `sadim.tor.window.instance` | `TorStartup` starts tor and the Tor window's code only in this profile |
| Proxy | `network.proxy.type` 1, `socks` 127.0.0.1, `socks_port` 9, `socks_version` 5, `socks_remote_dns`, `socks5_remote_dns`, `no_proxies_on` "", `allow_hijacking_localhost`, `allow_bypass` false, `failover_direct` false, `share_proxy_settings` false | Every request, local names included, goes to tor's SOCKS port and names are resolved by tor; port 9 until tor is ready (section 3) |
| No lookups or UDP outside tor | `network.dns.disabled`, `network.trr.mode` 5, `network.http.http3.enable` false, `network.http.altsvc.enabled` false, `media.peerconnection.enabled` false, `media.navigator.enabled` false, `network.file.disable_unc_paths` | Firefox's resolver, DNS over HTTPS, QUIC and WebRTC can each reach the network without the proxy; UNC paths open SMB connections on Windows |
| No connection the user did not ask for | prefetch, DNS prefetch, speculative connections (`network.http.speculative-parallel-limit` 0, urlbar and places), `browser.send_pings`, captive portal and connectivity checks, region updates, search suggestions, sponsored suggestions, add-on updates and metadata, GMP and EME, geolocation, Normandy, health report, Safe Browsing lists | Each one connects in the background, through tor but on a schedule a site could correlate, or to a fixed service that learns a Tor exit asked |
| Nothing kept | `browser.privatebrowsing.autostart`, `browser.cache.disk.enable` false, `places.history.enabled` false | The window is a private window from its first page |
| One look | `privacy.resistFingerprinting`, `privacy.resistFingerprinting.letterboxing`, `webgl.disabled` | Firefox's fingerprinting resistance, shared with Tor Browser (section 7.5) |
| Onion sites | `dom.securecontext.allowlist_onions`, `network.http.referer.hideOnionSource`, `dom.security.https_only_mode`, `dom.security.https_only_mode.upgrade_onion` false | Onion pages are secure contexts and their address never leaves in a referrer; HTTPS everywhere else, while onion addresses, already encrypted end to end and mostly without certificates, are left as they are |
| Quiet start | assistant off, default browser check off, welcome pages off, home `about:sadim-tor`, new tab page off | No first-run page and no assistant in a window meant to share nothing |
| Sadim's new tab | `sadim.home.weather` false, `sadim.home.background` "plain", `sadim.home.news` false | The new tab blocks never fetch here |

Written at launch by `TorConfig.settingsUserJS`:

| Preference | Value | Reason |
| --- | --- | --- |
| Security level | `SECURITY_LEVEL_PREFS` in `TorConfig.sys.mjs` | Section 6 |
| `privacy.spoof_english` | 2 until the user answers, then 2 (English pages) or 1 (their language) | Firefox's own question is a modal dialog on the first web request when the interface is not English and this is 0 (`RFPHelper.sys.mjs` `_promptForLanguagePreference`). Sadim asks once on `about:sadim-tor` instead, in its own words, and asks for English pages until then, the choice that tells sites less (section 7.12) |
| `sadim.tor.securityLevel` | the level's name | Read back by the page |

## 5. The tor bundle

`components/tor/tor-bundle.txt` pins the tor expert bundle of a Tor Browser release (16.0.4: tor 0.4.9.18 and
lyrebird, which carries obfs4, meek, WebTunnel and Snowflake) with a sha256 per platform. `scripts/fetch-tor.sh`
checks the Tor Browser Developers signature on the release's `sha256sums-signed-build.txt` and those sums, then
unpacks tor, its libraries, the pluggable transports and `pt_config.json` (the built-in bridges) into
`browser/tor/`. Sadim compiles none of it. The bundle has no GeoIP files (`--GeoIPFile ""`), so the circuit
panel shows relay names and addresses, not countries. `scripts/check-tor.sh` reports a newer release.

## 6. The connection, the security level and New identity

**States.** `TorProcess.status.state` is starting, connecting, connected, blocked, error or stopped.
Blocked means no bootstrap progress for 30 seconds (`STALL_MS`), with a reason: the clock is wrong
(`STATUS_GENERAL CLOCK_SKEW`), a pluggable transport did not start, the network refused tor, or every
built-in bridge was tried. Each reason has its own words and next step on the page; none is shown in a danger
colour (Wasl rule 11).

**Bridges.** When the direct connection is blocked, the page offers "Try a bridge". Sadim tries obfs4, then
Snowflake, then meek (`AUTO_BRIDGES`), 30 seconds without progress each, and saves the first that connects to
`bridges.json` for the next launch. With "From now on, try the built-in bridges without asking" it starts at
once. Tor Browser's Connection Assist asks the Moat service for the bridges that work in the user's country
(section 7.1); Sadim does not, because that is a connection outside tor that tells the Tor Project's server
and its CDN the user's address, and because the service publishes no terms for other browsers (section 7.2).
The order puts obfs4 first because it needs no third party to start, and meek last because it is the slowest.

Switching a running tor to bridges turns its network off and on around the `SETCONF`
(`TorConfig.bridgeCommands`). Measured from this sandbox with tor 0.4.9.18, blocked for 40 seconds and then
given the seven built-in obfs4 bridges: without the toggle tor waited 79 seconds at "Asking for networkstatus
consensus" and connected after 105 seconds; with `DisableNetwork` 1 then 0 it connected after 11 seconds. The
first Sadim run without the toggle gave up on obfs4 at 30 seconds for that reason.

**Security level.** Standard, Safer, Safest, as Tor Browser names them (section 7.3), set through Firefox
preferences only:

| Preference | Safer | Safest |
| --- | --- | --- |
| `javascript.options.ion`, `baselinejit`, `native_regexp` | false | false |
| `javascript.options.asmjs`, `javascript.options.wasm` | false | false |
| `gfx.font_rendering.graphite.enabled`, `opentype_svg.enabled` | false | false |
| `mathml.disabled` | true | true |
| `media.autoplay.default` 5, `media.autoplay.blocking_policy` 2 | set | set |
| `javascript.enabled` | | false |
| `svg.disabled` | | true |
| `gfx.downloadable_fonts.enabled` | | false |

Differences from Tor Browser, said plainly: Tor Browser uses NoScript to allow scripts on HTTPS sites at Safer
and to make media click-to-play; Sadim bundles no NoScript, so Safer keeps scripts and stops autoplay instead.
Tor Browser keeps the WebAssembly preference on and blocks WebAssembly through NoScript, because the preference
"interferes with the correct functioning of the browser"; Sadim turns the preference off, which is simpler and
may break a page feature that needs WebAssembly. At Safest the Tor window's own page, toolbar and panel still
work (checked in a run, 2026-12-13); `gfx.downloadable_fonts.enabled` false also stops Sadim's own page fonts,
so `about:sadim-tor` falls back to a system font. A level chosen in the Tor window applies to its open pages on
reload; some JavaScript engine preferences only reach the next Tor window, which the page says. Settings, in
the main window, changes the next Tor window.

**New identity.** As Tor Browser (section 7.4): it opens one new Tor window, closes every other one with
`dom.disable_beforeunload` set so no page can hold it open, purges session history, clears all data
(`nsIClearDataService.CLEAR_ALL`), gives every site a new nonce, closes every circuit and sends
`SIGNAL NEWNYM`. It asks first, in the panel and on the page. The boundary: tor keeps its guard (the first
relay) or the bridge, as in Tor Browser, and the user's network still sees Tor use.

**Circuit view.** The indicator's panel shows This device, then Entry relay (or Bridge, never its address),
Middle relay, Exit relay and the site; for an onion site the relays and a note that the connection stays inside
Tor. Relay names and addresses come from `GETINFO ns/id/<fingerprint>`.

**Onion sites.** In a normal window an onion address cannot load; the tab shows `about:sadim-tor?onion=` with
the address and one button, "Open in a private window with Tor". Nothing is sent to the address. In the Tor
window a site's `Onion-Location` header shows ".onion available" in the address bar, and nothing opens until
the user presses it. There is no automatic "onion first": Tor Browser removed its "Prioritize .onion sites"
option in March 2024 over a fingerprinting risk in automatic Onion-Location redirects (section 7.6), so Sadim
does not add one.

## 7. Research

### 7.1 Tor Browser's Connection Assist

- Shipped in Tor Browser 11.5 (14 July 2022): it "will offer to automatically apply the bridge configuration we
  think will work best in your location", looked up "using your location (with your consent)" through Moat,
  "without needing to connect to the Tor Network first". https://blog.torproject.org/new-release-tor-browser-115/
- Strings on the 16.0 branch (`torConnect.properties`, `tor-browser.ftl`, branch `tor-browser-153.9.0esr-16.0-1`):
  "Connect to Tor", "Establishing a Connection", "Trying a bridge…", "Connected to the Tor network!", buttons
  "Connect", "Try a Bridge", "Try Again", title bar states "Not connected", "Connecting…", "Potentially
  blocked", "Connected". Built-in bridge descriptions: obfs4 "Makes your Tor traffic look like random data",
  Snowflake "to make it look like you’re placing a video call", meek "through a big cloud provider … usually
  very slow". https://gitlab.torproject.org/tpo/applications/tor-browser/
- Country advice: in Russia "Connection Assist tries Snowflake, then WebTunnel, then obfs4".
  https://support.torproject.org/tor-browser/circumvention/connecting-from-censored-regions/
- UX research: participants choosing bridges by hand "tended to try the various options at random"
  (tpo/ux/research#100, 2022). https://gitlab.torproject.org/tpo/ux/research/-/work_items/100

Taken: one Connect button, a plain reason when blocked, one "Try a bridge" that tries the built-in bridges in
turn, an indicator that names the state in one word. Not taken: the location lookup (section 7.2).

### 7.2 Moat and the circumvention settings API

- `https://bridges.torproject.org/moat/circumvention/settings` "Uses the location of the requester to give a
  list of circumvention mechanism that works on the location"; reached over domain fronting.
  https://gitlab.torproject.org/tpo/anti-censorship/rdsys/-/blob/main/doc/moat.md (last changed 2025-01-08)
- The code is BSD-3-Clause. No terms of service, rate limit statement or policy for other clients was found in
  the rdsys documentation, bridges.torproject.org, the trademark policy or the privacy policy. Briar and Brave
  use it. https://pkg.go.dev/gitlab.torproject.org/tpo/anti-censorship/rdsys/pkg/usecases/distributors/moat
- The privacy policy (effective 30 October 2025) calls these requests "brief non-Tor connections" and says no
  personally identifiable information is logged. https://www.torproject.org/about/privacy_policy/

Decision: Sadim makes no Moat request. Using it would need the anti-censorship team's agreement first.

### 7.3 Security levels

- Manual: Standard "all Tor Browser and website features are enabled"; Safer "JavaScript is disabled on all
  non-HTTPS sites", "Some fonts and math symbols are disabled", "Audio and Video (HTML5 media) are
  click-to-play"; Safest "Javascript is disabled by default on all sites", "Some fonts, icons, math symbols,
  and images are disabled". https://support.torproject.org/tor-browser/features/security-levels/
- Implementation (`toolkit/components/securitylevel/SecurityLevel.sys.mjs`, 16.0 branch): JIT, native regexp,
  Graphite and SVG fonts off and MathML disabled at Safer and Safest, `svg.disabled` at Safest, asm.js off at
  every level, WebAssembly left on and handled by NoScript (tor-browser#44234).

### 7.4 New identity and the circuit display

- New Identity "will close all your open tabs and windows, clear all private information such as cookies and
  browsing history, and use new Tor circuits for all connections"; "New Tor circuit for this site" reloads the
  tab over a new circuit and "does not clear any private information".
  https://tb-manual.torproject.org/managing-identities/
- `newidentity.js` (16.0 branch) closes tabs and windows, clears caches, cookies, storage, permissions and
  connections, then `SIGNAL NEWNYM`. Panel strings: "Circuit for { $host }", "This browser", "Bridge:
  { $bridge-type }", "Your guard node may not change".
- Users "treat it more so as a restart button" (tpo/ux/research#142, 2024-06-18).
  https://gitlab.torproject.org/tpo/ux/research/-/work_items/142
- Non-technical users "don't understand that Tor works connecting through at least 3 relays" (#34, 2021), and
  "3/6 participants thought that all the relays were bridges" (#148, 2024).

Taken: New identity asks first and says what it closes; the circuit is a short labelled path from "This
device" to the site, with the bridge's address left out.

### 7.5 Letterboxing

- Tor Browser 9.0 (22 October 2019) introduced it; 13.5 (20 June 2024) notes that "What are those gray bars?"
  is a frequent question. https://blog.torproject.org/new-release-tor-browser-135/
- Firefox's `RFPHelper.steppedSize`: no stepping up to 50 px, steps of 50 px up to 500 px, then 200 px wide and
  100 px high up to 1600 px, then 200 px. Sadim's page explains it in one line ("The page area keeps to a few
  common sizes").

### 7.6 Onion sites

- Onion-Location shows ".onion available" in Tor Browser.
  https://support.torproject.org/tor-browser/features/onion-services/
- Tor Browser 13.0.12 (19 March 2024): "we have removed the 'prioritize .onion sites when known' option" after
  "a potential fingerprinting vulnerability with automatic Onion-Location redirects".
  https://blog.torproject.org/new-release-tor-browser-13012/

### 7.7 Brave's Tor windows

- "Private Windows with Tor Connectivity in Brave are just regular private windows that use Tor as a proxy.
  Brave does NOT implement most of the privacy protections from Tor Browser." "If your personal safety depends
  on remaining anonymous, we highly recommend using Tor Browser instead of Brave Tor windows." (updated
  16 October 2025)
  https://support.brave.app/hc/en-us/articles/360018121491-What-is-a-Private-Window-with-Tor-Connectivity
- Leaks it shipped: DNS requests for onion sites from its ad blocker (ESET, 22 February 2021); "Locale and lang
  is leaked in Tor" (brave-browser#15247, open). https://www.welivesecurity.com/2021/02/22/brave-browser-tor-mode-exposed-dark-web-activity/

Taken: say what the window is not; keep every background service off; test for leaks on a real build.

### 7.8 What the Tor Project says about other browsers

- "We strongly recommend against using Tor in any browser other than Tor Browser." Other browsers can leak
  "Your real IP address, through DNS leaks or WebRTC".
  https://support.torproject.org/tor-browser/security/using-tor-with-other-browsers/
- Tor Browser's design: "The browser MUST NOT bypass Tor proxy settings for any content", and "MUST NOT provide
  the content window with any state from any other browsers or any non-Tor browsing modes".
  https://2019.www.torproject.org/projects/torbrowser/design/ (15 June 2018)

Sadim's answer to both: a separate profile and process, and the leak test in section 8.

### 7.9 Telling the windows apart

- Norcie et al., "Why Johnny Can't Blow the Whistle" (USEC 2014): users "wasn’t sure which window was the TBB
  and which was a normal browser"; a distinct icon gave "a large and statistically significant drop" in that
  confusion. https://www.ndss-symposium.org/wp-content/uploads/2017/09/04_1-paper.pdf
- Gallagher et al. (SOUPS 2017): users saw Tor as "an abstract and opaque 'black box'".
  https://www.usenix.org/system/files/conference/soups2017/soups2017-gallagher.pdf

Taken: the violet line across the top of every Tor window stays, and the indicator before the address bar
always names the state ("Tor", "Connecting", "Not connected", "Onion site").

### 7.10 Trademarks and artwork

- Tor's policy (updated 1 February 2025): software that "interacts with the Tor network" may use Tor's word
  marks "in truthfully describing your offering", "but not logos or design marks, unless otherwise authorized
  in writing"; Tor Marks may not be part of a product name. https://www.torproject.org/about/trademark/
- Mozilla: forks must not use Mozilla trademarks in their name or branding.
  https://www.mozilla.org/en-US/foundation/trademarks/policy/

Checked: Sadim writes "Tor" only to describe what the window does ("Private window with Tor", "the Tor
network"); the product name is Sadim. Every icon is from Saqr Icons (`components/tor/sync-icons.mjs`); no onion
logo, Tor Project or Firefox artwork is used.

### 7.11 Language

- Firefox's question when the interface is not English: "Changing your language setting to English will make
  you more difficult to identify and enhance your privacy. Do you want to request English language versions of
  web pages?" (`resistFingerPrinting.ftl`), a modal `Services.prompt.confirmEx` on the first web request.
  Values: 0 will prompt, 1 don't spoof, 2 spoof (`StaticPrefList.yaml`). Tor Browser keeps the dialog.

### 7.12 Who uses Tor and what hurts

- The Tor user survey (23 November 2026, over 50,000 answers): "Website breakage was the most frequently
  reported pain point, selected by 47%". https://blog.torproject.org/the-future-of-private-browsing/

So the security level stays Standard by default and every level says what breaks.

## 8. Measurements

**Leak test.** `components/tor/tests/leak-test.py` runs a build's Tor window profile under `strace -f`, loads
an https page, an http page, an onion site, tries WebRTC with a public STUN server, asks for a new circuit for
the site and a new identity, and counts every TCP connection and UDP packet to an address outside loopback, and every DNS request (port 53 on
any address, loopback included, since a local stub resolver passes the name on, or an open resolver socket), by
any process except tor and its transports. `--control`
runs the same steps in a normal profile and must count leaks, which shows the test sees them.

Run on 2026-12-13 against the build before this change and the build after it (same binary, the new
profile files and preferences), then with `--control`. Counts are TCP / UDP / DNS.

| Step | Before | After | Normal profile (`--control`) |
| --- | --- | --- | --- |
| Start and connect | 0 / 0 / 2 | 0 / 0 / 2 | 4 / 1304 / 6 |
| https page | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 11 / 2 |
| http page (HTTPS-only asks first) | 0 / 0 / 0 | 0 / 0 / 0 | 7 / 0 / 8 |
| Onion site (loaded through tor) | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0, the normal window offers the Tor window instead |
| WebRTC with a public STUN server | 0 / 0 / 0, no `RTCPeerConnection` | 0 / 0 / 0, no `RTCPeerConnection` | 3 / 36 / 7 |
| New circuit for this site | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 2 / 0 |
| New identity | 0 / 0 / 0 | 0 / 0 / 0 | 2 / 9 / 0 |
| Quit | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |

The two DNS requests at start are not the Tor window's: `strace -k` puts them in `PR_GetHostByName`, called by
Firefox's profile lock (`toolkit/profile/nsProfileLock.cpp`), which resolves the computer's own name before any
preference loads. The query carried the sandbox's host name. Firefox skips that lookup only when built with
`--enable-proxy-bypass-protection`, the option Tor Browser's mozconfigs set, so `mozconfigs/common` now sets it.
It takes a new build to show, so the "After" column above, which reuses the old binary, still has the two
requests; the next build's leak test should read 0 / 0 / 0 at start.

**Held address.** A page opened before tor is ready waits on `about:sadim-tor?url=`. Loading
`about:sadim-tor?url=https%3A%2F%2Fexample.com%2F` in the patched build replayed example.com with a null
triggering principal whose `privateBrowsingId` is 1 (read from the session history entry over Marionette), not
the system principal (docs/SECURITY.md M13).

**Bridge fallback.** On a network where the browser's user can reach nothing but the seven built-in obfs4
bridges (iptables owner match), the Tor window showed "Tor seems to be blocked on this network" after 30 seconds,
"Try a bridge" tried obfs4 and connected through it in each of four runs (English and Arabic, light and dark).

## 9. Not done

- Countries in the circuit view: the bundle has no GeoIP files.
- Snowflake and meek fallbacks were not exercised on a blocked network (obfs4 connected first).
- No Moat, no location-based bridge choice (section 7.2).
- Windows: the leak test and fallback runs were on Linux only.
- `--enable-proxy-bypass-protection` (section 8) is set but not yet measured: it needs a new build.
