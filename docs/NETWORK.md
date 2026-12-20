# Sadim: every connection a fresh profile makes

Every address Sadim contacts without the user asking, what it is for, the preference or patch that controls it, and
Sadim's decision. This file is the "nothing hidden" half of SShield (internal protection design notes, Trust).

Status: **measured on 2026-12-11** on two Linux builds from draft releases, before any of the decisions below.
Decisions are proposals, `[CONFIRM]` with the owner. Update this file in the same pull request as any change to
`settings/prefs.js`, a patch or a built-in add-on that adds, removes or moves a connection.

## How it was measured

- Builds: the newest Linux build of `iiGreenFOXYT/unique-features` (2026-12-11 02:20 UTC, `settings/prefs.js` as on
  `main` plus that branch's changes) and the `iiGreenFOXYT/privacy-features` build (#21, 01:11 UTC, with DNS over
  HTTPS to Quad9).
- A new, empty profile each; started on a blank page; left alone for 60 seconds; no page opened.
- Logged with Firefox's own network log: `MOZ_LOG=timestamp,nsHttp:3,nsHostResolver:3 MOZ_LOG_FILE=log ./sadim -profile <new>`.
  Every `uri=` line was counted by host. The sandbox is in a US data centre, so region answers are the US ones.
- Not covered: what happens after 60 seconds (hourly and daily timers: add-on updates, Remote Settings polls every
  24 hours, search engine updates), the first visit to a web page, Windows (which adds its own update and crash
  paths), and a profile with uBlock Origin (its first list check runs 37 seconds after start, then hourly;
  internal research notes section 15.6). Rerun with a 10 minute window before M2.

## What a fresh profile contacts

| Host | Requests in 60 s | What it is | Controlled by | Sadim's decision |
| --- | --- | --- | --- | --- |
| `firefox.settings.services.mozilla.com` | 38 | Remote Settings: one index call, then 37 collection changesets (list below) | `services.settings.server` | Keep for the security and blocking lists. Stop the collections for features Sadim turns off (below) |
| `content-signature-2.cdn.mozilla.net` | 45 | Certificate chains that prove each Remote Settings collection was signed by Mozilla | Remote Settings | Keep: without it the lists above cannot be trusted |
| `firefox-settings-attachments.cdn.mozilla.net` | 61 | Remote Settings files: tracking protection lists (16 files), certificate revocations (18), the startup bundle, intermediate certificates, language pack data, new tab wallpapers (4) | Remote Settings | Keep all but the wallpapers: `browser.newtabpage.activity-stream.newtabWallpapers.enabled` false, because Sadim's new tab has its own look |
| `location.services.mozilla.com/v1/country` | 2 | Guesses the country from the IP address, to pick search engines and regional features | `browser.region.network.url`, `browser.region.update.enabled` | Off. The `iiGreenFOXYT/international` branch already sets both and takes the region from the system's settings (`patches/0131-sadim-region-from-locale.patch`) |
| `detectportal.firefox.com` | 3 | Hotel and airport sign-in page detection (`canonical.html`) and IPv4 and IPv6 reachability (`success.txt`) | `network.captive-portal-service.enabled`, `network.connectivity-service.*` | Keep: it sends no identifier and makes public Wi-Fi work. Move to a Sadim address later `[CONFIRM]` |
| `aus5.mozilla.org` (GMP) | 1 | Checks for the OpenH264 video codec and the Widevine DRM module | `media.gmp-manager.url` | Keep `[CONFIRM]`: Widevine plays Netflix, Shahid and OSN+, OpenH264 is needed for some video calls |
| `ciscobinary.openh264.org` | 1 | Downloads OpenH264 (Cisco pays its patent licence only for this download) | `media.gmp-gmpopenh264.enabled` | Keep, same reason |
| `update.googleapis.com`, `www.google.com/dl` (and `edgedl.me.gvt1.com` in the #21 build) | 1 to 2 | Downloads Widevine from Google | `media.gmp-widevinecdm.enabled`, `media.eme.enabled` | Keep `[CONFIRM]`. Alternative: download only when a site first asks for DRM, as Firefox does on first use in some builds (UNVERIFIED in ESR 153) |
| `aus5.mozilla.org` (SystemAddons) and `archive.mozilla.org` | 2 | Mozilla's system add-on updates; downloaded `ipp-activator.xpi`, Mozilla's IP Protection (VPN) activator | `extensions.systemAddon.update.enabled` | Off. `settings/locked-prefs.js` on `iiGreenFOXYT/security-audit` (#15) locks it false; `main` does not yet, so today's builds fetch Mozilla's VPN promotion code |
| `services.addons.mozilla.org` | 0 after S12, not re-measured | Metadata for Firefox's four built-in themes | `extensions.getAddons.cache.enabled` | Off: `settings/prefs.js` sets it false, so the start-up request for the built-in themes' metadata is not made (internal audit notes S12). `extensions.getAddons.showPane` false keeps the add-ons pane out of Settings. Sadim's themes are its own |
| `push.services.mozilla.com` | 1 | WebSocket for site notifications (Web Push) | `dom.push.serverURL`, `dom.push.enabled` | Keep: sites that the user allowed to send notifications need it. It carries a random ID, not the profile |
| `wasl.saqrcorp.tech` | 1 (round 1's chatbot sidebar) | The Wasl add-on's gateway, from its background only: chat and sign-out (`/api/auth/logout` with the session token); the sign-in's tab ends on its `/connect/done` page. Firefox's chatbot sidebar, which loaded Wasl's web app at start, is off since round 2 (2026-12-12) | `extensions/wasl/extension/lib/address.js` (`DEFAULT_SERVER`) | Nothing at start: the add-on calls Wasl only when the user signs in or sends a message. Measure again with a round 2 build `[CONFIRM]` |
| `id.saqrcorp.tech` | 0 (added 2026-12-14, after the measurement) | Saqr ID, the account for Saqr Tech's products, with Wasl's accounts and sessions. "Sign in with Saqr ID" (in the Wasl panel, Settings, General, or the first run) opens its `/connect` page in a tab of a normal window, never a private or Tor one; the add-on's background then trades the one-time code at `/api/auth/connect/token` (no cookies). After "Sign out of Saqr ID", Settings offers its `/signout` page in a tab. Saqr ID's own cookie stays in the normal profile, so Saqr Tech's sites the user opens find it | `extensions/wasl/extension/lib/address.js` (`SAQR_ID_ORIGIN`) | Nothing at start and nothing in the background: every request follows the user's press. No silent (`prompt=none`) check from Sadim |
| A partner DNS over HTTPS resolver (Remote Settings `doh-config`) | 0 here; conditional | Mozilla's DNS over HTTPS rollout, on by region (the United States, Canada, Ukraine and Russia on 2026-12-11), through `doh-rollout.mode` even with `network.trr.mode` 0 | `doh-rollout.enabled` | Off since internal audit notes (S7): DNS over HTTPS starts only from Settings |
| `www.googleapis.com/geolocation/v1/geolocate` | 0 here; on a site's location request | Firefox's network location lookup: posts the nearby Wi-Fi networks. Sadim has no Google location key | `geo.provider.network.url` | Off since internal audit notes (S8). The weather asks Nour by IP or a picked city |
| `sadim-shield.sqr.workers.dev` | 2 when the browser is idle after start, then 1 every 30 minutes and 1 more every 6 hours, plus the changed list files (measured 2026-12-11; the check was added after that measurement); never from a Tor window | SShield's signed lists: `emergency.json` every 30 minutes, `manifest.json` every 6 hours, and the `files/<sha256>` it names when they change. Plain GETs with `If-None-Match`, no cookies, nothing about the user (`docs/SHIELD.md` section 6.1) | `sadim.shield.enabled`, `sadim.shield.server`, `sadim.shield.checkHours`, `sadim.shield.emergencyMinutes` | Keep. The key a bundle must verify against is pinned (`PINNED_KEYS` in `components/sadimshield/SadimShieldRules.sys.mjs`), so a shipped build checks as soon as it is idle; whether a bundle is published yet is `[CONFIRM]`. A Tor window makes none of these requests (`SadimShield.sys.mjs`, `#tick`): the engine still blocks with what is on disk, and a Tor window's own profile starts with no bundle; the server is the static-assets Worker `sadim-shield` (`docs/SHIELD.md` section 6.1). The list hosts (easylist.to, GitHub, GitLab, raw.githubusercontent.com for Phishing.Database) are fetched by Sadim's server job, never by the browser. The dangerous-site lists (`docs/SHIELD.md` section 12) are two more list files in the same bundle: no new host, and every page is checked against them on the device, never sent anywhere; the release gate (`scripts/check-protection.mjs`) reads the same server from CI only. A changed dangerous list is the largest file here, about 7.8 MB brotli or 9.2 MB gzip for both on 2026-12-11 `[CONFIRM]` |
| `services.addons.mozilla.org` (language packs) and `addons.mozilla.org` | 0 here; 2 on first run when the system's language is neither English nor Arabic (found 2026-12-13, `docs/AUDIT-STABILITY-2026-12.md` S-L2) | about:welcome's language mismatch step: asked for the system's language pack, then downloaded, installed and switched to it with no screen and no click | `intl.multilingual.aboutWelcome.languageMismatchEnabled` | Off since 2026-12-13: the offer bar (`patches/0138`) asks first, and Settings, Languages installs on demand |
| `dns.quad9.net` | 100 (#21 build only) | DNS over HTTPS, mode 2 (Quad9 first, the system's DNS if it fails) | `network.trr.mode`, `network.trr.uri` | Off by default since 2026-12-11 (`network.trr.mode` 0): the benchmark's Quad9 setups had 3 to 8 s page loads in stretches. Settings offers Quad9 first; when on, Quad9 sees every host name and the system resolver no longer does. `[CONFIRM]` on after a real-network test |

DNS lookups with no HTTP request (unique build): `www.youtube.com` and `www.wikipedia.org` (the new tab's default
shortcuts, preconnected), `www.google.com` (Widevine), `support.mozilla.org` (the captive portal page's redirect
target, `captivedetect.canonicalContent`), `example.org` and `cloudflare-dns.com` (the connectivity service's test
names, `network.connectivity-service.DNSv4.domain` and `DNS_HTTPS.domain`), and `ipv4only.arpa` (IPv6 to IPv4
translation check). Decision: no default shortcuts, so nothing to preconnect
(`browser.newtabpage.activity-stream.default.sites` is empty since 2026-12-11); keep the connectivity names.

### The new tab (added 2026-12-11, after the measurement above)

Requests made by the new tab's feed in the parent process, never by the page, without credentials. None in a private
or Tor window.

| Host | When | What it sends | Controlled by | Decision |
| --- | --- | --- | --- | --- |
| `search.nourengine.workers.dev/api/v1/here` | One request while a new tab is visible, at most every 30 minutes (cached in `sadim.home.here.cache`) | The connection's address, as any site sees it; with a city the user picked, its position as `?lat=&lon=` to two decimals `[CONFIRM]`. Nour reads the city from Cloudflare's `request.cf` and keeps nothing | `sadim.home.weather` (Weather in the panel and Settings, Home), `sadim.home.here.endpoint` | On by default (owner, 2026-12-11). Not deployed yet (SaqrCorp/NourSearch #49): until it is, the request fails and the widget stays hidden |
| `commons.wikimedia.org`, `upload.wikimedia.org` | Once a day, after the first new tab | The date; then the day's picture is saved in the profile | `sadim.home.background` | On by default (owner, 2026-12-11, again 2026-12-15); never in a Tor window |

Remote Settings collections fetched in 60 seconds, and the decision for each:

| Keep (security, blocking, Arabic, compatibility) | Stop (feature off in Sadim) |
| --- | --- |
| `security-state/cert-revocations`, `intermediates`, `onecrl`; `blocklists/addons-bloomfilters`, `gfx` | `main/nimbus-desktop-experiments` (Mozilla's experiments; `nimbus.rollouts.enabled` false is locked in #15, whether that stops the fetch is UNVERIFIED) |
| `main/tracking-protection-lists` (via attachments), `anti-tracking-url-decoration`, `url-classifier-skip-urls`, `cookie-banner-rules-list`, `hijack-blocklists` | `main/newtab-frecency-boosted-sponsors` (sponsored tiles are off) |
| `main/translations-models`, `translations-wasm`, `language-dictionaries` | `main/ai-window-prompts` (Mozilla's AI window is blocked) |
| `main/password-recipes`, `password-rules`, `websites-with-shared-credential-backends`, `fxmonitor-breaches` (warns when a saved login's site had a breach; only the list is downloaded) | `main/search-telemetry-v2` (telemetry is off) |
| `main/webcompat-interventions`, `url-parser-default-unknown-schemes-interventions`, `addons-manager-settings` | `main/top-sites`, `tippytop` (`browser.topsites.useRemoteSetting` is false; the fetch still happens, cause UNVERIFIED) |
| `main/search-config-v2`, `search-config-icons`, `search-config-overrides-v2`, `search-default-override-allowlist`, `urlbar-persisted-search-terms` | `main/sites-classification`, `moz-essential-domain-fallbacks` (UNVERIFIED what reads them in ESR 153; review) |
| `main/devtools-compatibility-browsers`, `devtools-devices` (only when developer tools open, but fetched at start) | |

A collection with no user in Sadim still costs a request and a signature check. Remote Settings fetches every
collection that a component registered, so stopping one means turning its component off; where no pref does that,
the fix is a small patch to the registration `[CONFIRM]`. Mozilla's position on forks using its Remote Settings
servers is UNVERIFIED.

## What nothing sends

Checked by the absence of any request in the logs above: no telemetry (`incoming.telemetry.mozilla.org`), no crash
reports, no Normandy or Mozilla's Normandy studies (`normandy.cdn.mozilla.net`; not SShield), no sponsored tiles or stories (`ads.mozilla.org`,
Contile, Pocket), no Safe Browsing (`safebrowsing.googleapis.com`), no Firefox Accounts or Sync, no search suggestions
until the user types, and no update check from Mozilla. Sadim's own updater is on in every build
(internal audit notes S5) and is listed below; it is not in the 60 s log because the first check waits for the
update timer (S11, row to measure).

### Requests a fresh profile never starts (added 2026-12-20)

Not visible in the log above, which records what was contacted, not what was avoided. Twelve preferences in
`settings/prefs.js` turn off work Firefox would otherwise do on its own, before the person opens anything, and the
table above already records one of them: `extensions.getAddons.cache.enabled` false, which is main's S12 fix and
stops the built-in themes' metadata being fetched at start. Ten of
them stop a server learning that this address is reading a page, sometimes before a click. One (`network.IDN_show_punycode`)
changes what the address bar draws, so a look-alike domain cannot hide in a familiar script, and one
(`network.ssl_tokens_cache_persistence`) stops a profile file being written. Two of the twelve
(`network.ssl_tokens_cache_persistence` and `security.tls.version.enable-deprecated`) already hold the value below in
ESR 153.9.0 and are kept as pins, so a later change cannot turn them on; they prevent nothing today.

| Pref | What it prevents |
| --- | --- |
| `network.http.speculative-parallel-limit` 0 | a handshake raced against a hovered link or a typed address |
| `network.prefetch-next` false | `<link rel=prefetch>` and `rel=next`: pages fetched that nobody opened |
| `network.dns.disablePrefetch`, `.disablePrefetchFromHTTPS` true | DNS lookups for every link on a page |
| `network.early-hints.preconnect.enabled` false (and `max_connections` 0) | connections opened by a 103 Early Hints answer |
| `network.IDN_show_punycode` true | a look-alike domain shown in its familiar script instead of punycode |
| `network.ssl_tokens_cache_persistence` false | TLS session tickets written into the profile (already false in 153.9.0; kept as a pin) |
| `security.tls.enable_0rtt_data`, `network.http.http3.enable_0rtt` false | a first flight a server cannot tell from a repeat |
| `security.tls.version.enable-deprecated` false | TLS versions Firefox has retired (already false in 153.9.0; kept as a pin) |
| `security.enterprise_roots.enabled`, `security.certerrors.mitm.auto_enable_enterprise_roots` false | a root certificate trusted because the machine has it, so TLS interception on the machine cannot read a page silently |

Set the same way in LibreWolf's `librewolf.cfg` for 162.0.1-1, which is where the list came from. Two more, outside
the twelve, do change what a page can do rather than what it reaches, and both are in: `dom.webserial.enabled` false
stops a page reaching a serial device, and `media.autoplay.default` 5 stops it starting sound. A third,
`network.http.referer.XOriginTrimmingPolicy` 2, is also outside the twelve and in: a request that leaves for another
origin carries the origin only, not the path of the page the reader came from. All three are the owner's decision. The
ones he keeps on are not here at all: WebGPU, scripting inside PDFs, and EME.

Out of scope for now, and still started by a fresh profile: `network.preconnect` (`<link rel=preconnect>` in a page),
`network.predictor.enabled` (Firefox's own predictor, which preconnects and prefetches from what it has learned), and
the captive-portal and connectivity check (`detectportal.firefox.com`, above). None of the three is off in this change,
so this section is not a claim that a fresh profile starts nothing.

## Sadim's updates and crash summaries

Not in the measurement above, which ran on a build without the updater. From Firefox ESR 153.9.0's source, not
measured on a Sadim build yet:

| Host | When | What it receives | Controlled by | Sadim's decision |
| --- | --- | --- | --- | --- |
| `github.com/SaqrCorp/SadimBrowser/releases/download/updates/<channel>-<target>.xml`, then GitHub's download host it redirects to | Soon after a new profile's first start, then every 6 hours while Sadim runs (`app.update.interval`); on Windows also every 7 hours while it is closed (`app.update.background.interval`). A `test` build asks too and always gets an empty file (`scripts/make-update-xml.py`, `ALWAYS_EMPTY`) | The channel and build target in the address, `?force=1` on "Check for updates"; GitHub sees the address, the IP and the user agent as for any download. No identifier | `patches/0030-sadim-update-host.patch`, `app.update.*` in `settings/prefs.js` | Keep: security updates. Static files; no Cloudflare request (`docs/RELEASE_ENGINEERING.md` section 4) |
| `github.com` release downloads | When an update is offered: the partial MAR first, if the update file names one, and the complete MAR only when the partial does not fit this install (SadimBrowser #130) | The MAR's address | The update file | Keep |
| `sadim.saqrcorp.tech/update-log/`, then the version's page `/<lang>/update-log/<version>/` | Once, on the first start of a higher version on the beta or release channel, as the selected tab (SadimBrowser #130). The site sends it on to the version's page, or to the list when its last deploy has no page for the version | The interface language, the version now running and the version the profile ran before, in the address (`?lang=en-US&to=153.9.0.1b3&from=153.9.0.1b2`) | `startup.homepage_override_url` in `settings/prefs.js`, `components/sadimupdate`, `patches/0032` | Keep: a static page, nothing stored (`docs/RELEASE_ENGINEERING.md` section 6) |
| `sadim.saqrcorp.tech/crash/submit` | Only after a crash, and only when the user ticks "send" in the crash window or on the tab crash page (unticked by default), or chose "always send" | Sadim's annotation list (`ProductName`, `Vendor`, `Version`, `BuildID`, `ReleaseChannel`, `OS`, `CPUArchitecture`, `ProcessType`, `StackTraces`); no memory dump, page address or comment. The Worker keeps a daily count per stack in D1, no address or identifier | `--with-crashreporter-url` in `mozconfigs/common`, `patches/0035` to `0037`, `browser.crashReports.unsubmittedCheck.autoSubmit2` and `browser.tabs.crashReporting.sendReport` in `settings/prefs.js` | Keep, opt-in (owner, 2026-12-11; `docs/RELEASE_ENGINEERING.md` section 10) |

## Rules

- A new connection is a review item. Add its row here in the same pull request, with the pref or patch that turns
  it off.
- Sadim's own hosts in this file come from `launch/hosts.json`; a host not declared there fails
  `scripts/launch-hosts.py check`. Moving them to Saqr Tech's domain rewrites these rows: `docs/LAUNCH-RUNBOOK.md`.
- Sadim adds no connection that identifies the user. Anything Sadim's own servers receive is listed with what it
  contains.
- When the owner confirms the decisions above, test them the same way: a fresh profile, 10 minutes, every host in
  the log has a row here.
