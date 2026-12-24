/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Sadim's default preferences. scripts/apply.sh writes this file as
// browser/branding/sadim/pref/firefox-branding.js. Firefox loads that file
// after browser/app/profile/firefox.js, so a value set here wins over
// Firefox's default. These are defaults, not locks: a user can still change
// them in about:config. Every name here is read by the pinned source or
// Sadim's own code.

// Language: follow the system's (English on an English system, Arabic on an
// Arabic one). An empty value means the system's locales
// (intl/locale/LocaleService.cpp). Both are built in; Settings switches.
pref("intl.locale.requested", "");

// Start pages: no Mozilla "what's new" pages. The first start opens Sadim's
// own first-run screens (language, tab position, default browser), which
// scripts/apply.sh adds from settings/firstrun.json as
// browser.aboutwelcome.screens; none of Mozilla's onboarding screens show.
// That start opens them once and never again: the start page below is the last
// session, and a profile that has never started has none, so the first window
// would land on a new tab instead of the welcome. components/sadimupdate
// answers for the page itself on a first start and records
// sadim.firstrun.welcomeShown, so the screens appear exactly once (patches/0032,
// N1).
// After an update to a higher Sadim version on the beta or release channel,
// the first start opens Sadim's update log for that version once, as the
// selected tab beside the tabs the start opens anyway (components/sadimupdate,
// patches/0032): SadimBrowser #130's answer to the owner's report of
// 2026-12-18, "it also does not open whats new page after restart after
// update". Firefox fills %VERSION% and %LOCALE%, Sadim fills %OLD_VERSION%
// with the version the profile ran before. The site's /update-log/ sends ?to=
// to that version's page, or to the list while its last deploy has no page
// for the version, where /update-log/<version>/ would be a 404
// (site/assets/route.js). Empty opens nothing.
pref("startup.homepage_override_url", "https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%&to=%VERSION%&from=%OLD_VERSION%");
pref("startup.homepage_welcome_url", "about:welcome");
pref("startup.homepage_welcome_url.additional", "");
pref("browser.aboutwelcome.enabled", true);
// Ask once. The first run already asks to make Sadim the default browser, so
// no second dialog asks at every start (browser.shell.checkDefaultBrowser,
// BrowserGlue), and none of Firefox's own messages run: the app menu's "make
// it your primary browser" card with Mozilla's fox, feature recommendations
// and add-on recommendations all need cfr.features or cfr.addons
// (OnboardingMessageProvider.sys.mjs at ESR 153.9.0), and remote messages
// come from Mozilla's servers (owner, 2026-12-12; internal redesign notes).
pref("browser.shell.checkDefaultBrowser", false);
pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features", false);
pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons", false);
// Firefox's message sources off (round 2, internal redesign notes): the local
// one still shows Mozilla's fox on the tab group and profile tips
// (FeatureCalloutMessages.sys.mjs, groups []) and offers Firefox's infobars;
// the remote one is Mozilla's live feed of messages. The first run
// is about:welcome's screens pref and does not read either.
pref("browser.newtabpage.activity-stream.asrouter.providers.onboarding", "{\"id\":\"onboarding\",\"type\":\"local\",\"localProvider\":\"OnboardingMessageProvider\",\"enabled\":false,\"exclude\":[]}");
pref("browser.newtabpage.activity-stream.asrouter.providers.cfr", "{\"id\":\"cfr\",\"enabled\":false,\"type\":\"remote-settings\",\"collection\":\"cfr\",\"updateCycleInMs\":3600000}");
// No motion on the first run: with this on, about:welcome brings each screen
// in with a staggered 0.6 s fade, scale and slide (aboutwelcome.css, the
// transition-in rules) and takes it out the same way. Nothing there shows
// where something came from or went, so screens change at once
// (AboutWelcomeDefaults.sys.mjs reads this pref).
pref("browser.aboutwelcome.transitions", false);
// No first-run dialog asking to accept Mozilla's terms of use. Sadim's own
// builds already skip it (it shows only in Mozilla's official builds); the
// value is set here so it never depends on that.
pref("termsofuse.bypassNotification", true);
pref("browser.preonboarding.enabled", false);

// Tabs (internal research notes section 9, the feature matrix). The sidebar that
// holds vertical tabs is on; a new profile starts with horizontal tabs and
// its toolbar is set in "Tab layouts" at the end of this file, the only place
// sidebar.verticalTabs and browser.uiCustomization.state are set.
// Tab groups and split view are on in Firefox already and stay on. Smart tab
// groups are off: their model downloads from Mozilla's model hub.
pref("sidebar.revamp", true);
// The sidebar's tools strip: empty, because the panel it opens is being removed
// (owner, 2026-12-21: "the Firefox sidebar is a Firefox idea and it should go at
// the root"). Empty is the interim: with no entries the strip draws nothing and
// no panel opens from it, while #sidebar-container stays because the vertical tab
// strip lives in it. Wasl's own button is the route to Wasl once Wasl has a
// surface that is not the sidebar.
pref("sidebar.main.tools", "");
// No Mozilla card with its fox mascot over the pinned tabs.
pref("sidebar.verticalTabs.dragToPinPromo.dismissed", true);
pref("browser.tabs.groups.enabled", true);
pref("browser.tabs.groups.smart.userEnabled", false);
pref("browser.ai.control.smartTabGroups", "blocked");
pref("browser.tabs.splitView.enabled", true);
// Tab groups (internal tab-groups notes, "What Sadim does"): Firefox's Tab
// groups button and app menu item list open and saved groups, the one place to
// reopen a saved group; tabs/SadimTabGroups.sys.mjs puts the button on the
// toolbar once. Split view is a plain menu item, without Firefox's "New" badge.
pref("browser.tabs.groups.alternateMenu", true);
pref("browser.tabs.splitview.hasUsed", true);
// Unload unused tabs when memory runs low on every platform (Firefox does it
// on Windows and macOS only).
pref("browser.tabs.unloadOnLowMemory", true);
// A tab that is not loaded shows a grey, faded icon, whether Sadim or the
// user unloaded it or a restored session has not loaded it yet; its title keeps
// full contrast (internal browser-ux-feedback notes, A4).
pref("browser.tabs.fadeOutUnloadedTabs", true);
// Compact density one click away in Customize, as before Proton
// (internal browser-ux-feedback notes, B1).
pref("browser.compactmode.show", true);

// Wasl in the sidebar (internal architecture notes section 5): one Wasl, the built-in
// Wasl panel add-on (extensions/wasl/, patches/0041), which holds the browser's
// one Saqr ID sign-in ("Sign in with Saqr ID", on Saqr ID's site; Settings,
// General shows it) and opens with Ctrl+Alt+W. Firefox's
// chatbot sidebar is off and lists no provider, so the sidebar has no second
// Wasl entry (redesign round 2, internal redesign notes). Its Ctrl+Alt+X key
// stays in Firefox's keyset and does nothing while this is off. The chatbot's
// page and shortcut prefs stay off (and locked, settings/locked-prefs.js) in
// case someone turns it back on.
pref("browser.ml.chat.enabled", false);
pref("browser.ml.chat.hideLocalhost", true);
pref("browser.ml.chat.shortcuts", false);
pref("browser.ml.chat.page", false);
pref("browser.ml.chat.menu", false);
// Firefox's other AI features call Mozilla's servers or download Mozilla's
// models: off.
pref("browser.smartwindow.enabled", false);
pref("browser.ai.control.smartWindow", "blocked");
pref("browser.ai.control.linkPreviewKeyPoints", "blocked");
// No "AI controls" section in Settings (internal identity notes row I23): it
// shows Mozilla's fox and offers Claude, ChatGPT, Copilot, Gemini and Le Chat,
// none of which Sadim lists. The pref only hides the section; the chatbot
// sidebar is off above.
pref("browser.preferences.aiControls", false);

// Updates: Firefox's updater reads static update files from Sadim's GitHub
// Releases (patches/0030) and installs only MARs signed with Sadim's keys
// (docs/RELEASING-UPDATES.md). This file replaces Mozilla's branding prefs,
// so the update timings Firefox keeps there are set here: check every 6 hours
// and open the restart prompt from the menu button only after 8 days, as
// Mozilla's release branding does, but badge the menu as soon as an update is
// ready, where the menu's first row offers the restart: SadimBrowser #130's
// answer to the owner's report of 2026-12-18, "there is no update tag behind
// the sadim menu". Mozilla's release branding waits 4 days for the badge. The
// manual download and the release notes are on Sadim's site (site/); Firefox
// fills %LOCALE%, the bare site picks Arabic or English and keeps the
// #download fragment.
pref("app.update.url.manual", "https://sadim.saqrcorp.tech/?lang=%LOCALE%#download");
pref("app.update.url.details", "https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%");
// The About window's links are Sadim's: What's new opens the update log, and
// Send feedback opens Sadim's issues instead of Mozilla's ideas site (its Help
// link is hidden until Sadim has a help site, branding/sadim/content/aboutDialog.css).
pref("app.releaseNotesURL.aboutDialog", "https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%");
// The update prompt's "What's new" link reads app.releaseNotesURL.prompt, and
// the rest of the interface's release notes link reads app.releaseNotesURL.
// Firefox's branding file sets both; this file replaces that one, so leaving
// them out left the prompt with nothing to open. Both take the update log with
// ?to=, the address the page after an update uses: that version's notes, or
// the list while the last deploy has no page for it (site/assets/route.js).
pref("app.releaseNotesURL", "https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%&to=%VERSION%");
pref("app.releaseNotesURL.prompt", "https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%&to=%VERSION%");
// Send feedback goes to the product site, not to the repository: the repository is public but nothing of ours links
// to it, and no page of ours calls the project open source until the release actually is (owner, 2026-12-20).
pref("app.feedback.baseURL", "https://sadim.saqrcorp.tech/en/");
// Help links (Settings' "Sadim support", every "Learn more", the Help menu) go to
// Saqr Tech's Community, not Mozilla's Firefox help: Sadim has no help pages yet.
// Firefox adds the topic to this address. English here; SadimHelp.sys.mjs
// (features/) puts the Arabic Community first for an Arabic interface.
pref("app.support.baseURL", "https://community.saqrcorp.tech/en/?topic=");
pref("app.update.interval", 21600);
pref("app.update.promptWaitTime", 691200);
pref("app.update.checkInstallTime.days", 63);
pref("app.update.badgeWaitTime", 0);

// The User Agent keeps Firefox's token and adds Sadim's after it (owner's audit,
// 2026-12-21, approved by him the same night): "Mozilla/5.0 (X11; Linux x86_64;
// rv:153.0) Gecko/20100101 Firefox/153.0 Sadim/153.0". The Sadim token is
// MOZ_APP_UA_NAME, implied as "Sadim" in patches/0010-ua-name.patch, because
// configure accepts that option only from the project and refuses it from a
// branding confvars. This pref is what keeps the "Firefox/153.0" compat token
// once the app is no longer named Firefox (nsHttpHandler.cpp:1078-1081 appends
// the Firefox token when the app is Firefox or this pref is on, and the app's
// own token when it is not; the pref itself is read at 1321-1323 through
// UA_PREF). Never a replacement for the Firefox token: sites branch on it,
// addons.mozilla.org among them.
pref("general.useragent.compatMode.firefox", true);
// Windows installs are per user with no maintenance service, so background
// updates need this (firefox.js:197; firefox-engineering.md section 4.7).
pref("app.update.background.allowUpdatesForUnelevatedInstallations", true);
// System add-ons update from Mozilla's server (aus5.mozilla.org,
// archive.mozilla.org) and need Mozilla's signature; Sadim's built-in add-ons
// ship inside the browser and update with it. Widevine and OpenH264 updates
// stay on: video and calls need them (internal usable-browser-checklist notes
// row 59).
pref("extensions.systemAddon.update.enabled", false);
pref("extensions.systemAddon.update.url", "");
// No location lookup through Google: Sadim has no Google location key, so
// Firefox's default would post the nearby Wi-Fi networks to googleapis.com for
// an answer it cannot get (internal audit notes S8). The weather asks Nour by
// IP or a picked city and never uses geolocation.
pref("geo.provider.network.url", "");

// ---- What a page can do, not what it can reach (the audit's inventory, dev1, 2026-12-20) ----
// These three do change what a page can do once it is opened: no sound of its
// own, no serial device, and no full address of the page it came from handed to
// another origin. The owner decides each of them, and the ones he keeps on stay
// in his inventory.
// No page starts playing sound on its own, muted or not; a site's play button
// still works, and Settings, Privacy and security keeps Firefox's own switch.
// 5 is Firefox's "block audio and video" for every site.
pref("media.autoplay.default", 5);
// Web Serial is off, and its gate stays on, so a page cannot ask to talk to a
// device on the machine's serial ports. The setting stays in Settings, where a
// person can turn it on.
pref("dom.webserial.enabled", false);
pref("dom.webserial.gated", true);
// WebGPU off (the owner's list, docs/improvements-inventory-2026-12-20.md row 34): it is a new device API with its
// own fingerprinting surface, and a page that wants it falls back to canvas or WebGL. Nothing in Sadim uses it.
pref("dom.webgpu.enabled", false);
// PDF scripting off (row 36): a PDF is a document, and a script inside one runs with the browser's own privileges.
// The cost is stated where the decision is recorded: a scripted PDF form stops working, and a form that needs a
// script has to be filled in another reader.
pref("pdfjs.enableScripting", false);
// A page cannot hand the referrer to another site's origin with the whole
// address on it: cross-origin requests send the origin only, same-origin
// requests keep the full path. The path is often the thing that names the
// reader (docs/NETWORK.md).
pref("network.http.referer.XOriginTrimmingPolicy", 2);

// ---- Requests the browser would otherwise start on its own ----
// Before the person asks for anything: a DNS lookup, a TCP or TLS handshake, a
// whole page fetched because a site guessed it comes next. Each one tells
// another server that this address is reading this page, and some of them tell
// it before the person has clicked anything. Firefox reads them in Necko
// (netwerk/base, netwerk/protocol/http) and in the address bar's speculative
// connect (browser/components/urlbar). Set the same way in LibreWolf's settings
// file for 162.0.1-1; docs/NETWORK.md records what a fresh profile contacts,
// and these are the requests it never makes.
// No parallel speculative connections when a link is hovered or an address is
// typed: the handshake waited for the click instead of racing it
// (browser.urlbar.speculativeConnect is already off in this file).
pref("network.http.speculative-parallel-limit", 0);
// No <link rel="prefetch">, rel="next" or rel="dns-prefetch": a page could
// otherwise make the browser fetch pages the person never opens.
pref("network.prefetch-next", false);
pref("network.dns.disablePrefetch", true);
pref("network.dns.disablePrefetchFromHTTPS", true);
// A 103 Early Hints answer cannot open connections ahead of the response.
// Early Hints' preconnect has its own switch; max_connections 0 alone only leans on
// network.http.speculative-parallel-limit being 0 (StaticPrefList.yaml says so), so both are set
pref("network.early-hints.preconnect.enabled", false);
pref("network.early-hints.preconnect.max_connections", 0);
// An address in another script is shown in its punycode form, so a look-alike
// domain cannot pass for a familiar one in the address bar (network.IDN).
pref("network.IDN_show_punycode", true);
// TLS session tickets are kept for this run only, not written to the profile,
// so a copied profile cannot resume someone else's sessions.
pref("network.ssl_tokens_cache_persistence", false);
// No 0-RTT: the first flight of TLS 1.3 and of HTTP/3 is replayable, and the
// millisecond it saves is not worth a request the server cannot tell from a
// repeat.
pref("security.tls.enable_0rtt_data", false);
pref("network.http.http3.enable_0rtt", false);
// Deprecated TLS versions stay off, and an operating system's or a security
// product's root certificate is not trusted because it is installed: Sadim
// trusts the roots it ships with, so nothing that intercepts TLS on the
// machine can read a page without the warning Firefox shows for it.
pref("security.tls.version.enable-deprecated", false);
pref("security.enterprise_roots.enabled", false);
pref("security.certerrors.mitm.auto_enable_enterprise_roots", false);

// Stricter certificate checks, approved on 2026-12-20 for dev2 with their cost known and written here.
// The cost, once, for all of them: a corporate proxy or an antivirus that reads TLS by re-signing it fails these
// checks, and the page shows a certificate error until that root is trusted by hand - security.enterprise_roots
// above stays false, so nothing trusts it automatically. That is the trade the owner chose.
// CRLite asks Mozilla's own revocation data first (mode 2: enforced, not merely reported); OCSP stays on as the fallback
// for a certificate CRLite has no answer for, but it is advisory, not required. A responder that cannot be reached must
// not refuse a certificate: a page failing to load for a reason the reader cannot see is the thing the owner ruled out
// on 2026-12-20 - "شوف ايه الي ينفع يتطبق وميأثرش" (apply what can be applied and does not affect anything). This is
// the one setting in this group that could break a page without the certificate being wrong, so it is the one that is
// off. Do not turn it back on with the others: the rest are set together, this one is set apart on purpose.
pref("security.pki.crlite_mode", 2);
pref("security.OCSP.enabled", 1);
pref("security.OCSP.require", false);
// Pinning is enforced: a certificate that is valid but not the one the site pinned is refused, and so is a chain that
// fails to build. This is the setting that breaks a TLS-intercepting middlebox hardest, because the interception
// presents a different certificate, not a bad one.
pref("security.cert_pinning.enforcement_level", 2);
// A server that cannot negotiate safely is refused instead of being allowed to fall back to an unsafe renegotiation.
// This one stays on under the same owner's rule: it refuses a server that is itself unsafe, not a page whose certificate
// is fine but whose responder went quiet. The two are deliberately different settings and must not be read as a pair.
pref("security.ssl.require_safe_negotiation", true);

// ---- The feel of scrolling ----
// Zen's own set (zen-browser/desktop, prefs/fastfox/
// smoothscroll.yaml at 74e8945), applied in dev1 on 2026-12-20. Zen sets these
// only off macOS, where the system's own scrolling already does this; this file
// has no per-platform branch, so they apply on every platform here and macOS
// gets them too, which is the one place this differs from Zen.
pref("general.smoothScroll.msdPhysics.enabled", true);
// These two are declared as strings on purpose. Firefox's prefs file parser has no float type: an unquoted 0.15 is
// "pref parse error: unexpected character" and the line is dropped, so the preference never applied at all - which is
// what the build log said twice on every launch until 2026-12-20. Mozilla's own all.js declares them the same way, as
// strings, and the code that reads them asks for a float and converts.
pref("general.smoothScroll.currentVelocityWeighting", "0.15");
pref("general.smoothScroll.stopDecelerationWeighting", "0.6");
pref("general.smoothScroll.mouseWheel.durationMinMS", 80);
pref("general.smoothScroll.msdPhysics.continuousMotionMaxDeltaMS", 12);
pref("general.smoothScroll.msdPhysics.motionBeginSpringConstant", 600);
pref("general.smoothScroll.msdPhysics.regularSpringConstant", 650);
pref("general.smoothScroll.msdPhysics.slowdownMinDeltaMS", 25);
pref("general.smoothScroll.msdPhysics.slowdownSpringConstant", 250);
pref("mousewheel.min_line_scroll_amount", 10);
pref("mousewheel.default.delta_multiplier_y", 200);

// Telemetry and data reporting. Upload is also compiled out: the build sets
// neither MOZILLA_OFFICIAL nor MOZ_TELEMETRY_REPORTING.
pref("datareporting.policy.dataSubmissionEnabled", false);
pref("datareporting.healthreport.uploadEnabled", false);
pref("datareporting.usage.uploadEnabled", false);
pref("toolkit.telemetry.unified", false);
pref("toolkit.telemetry.archive.enabled", false);
pref("toolkit.telemetry.newProfilePing.enabled", false);
pref("toolkit.telemetry.shutdownPingSender.enabled", false);
pref("toolkit.telemetry.firstShutdownPing.enabled", false);
pref("toolkit.telemetry.updatePing.enabled", false);
pref("toolkit.telemetry.bhrPing.enabled", false);
// A fixed client id, as Tor's pref layer sets it: with telemetry off this is
// never sent anywhere, but Firefox derives and keeps a per-profile identifier
// under this name, and it is the one value that would follow a person across
// sessions if anything ever did read it. Fixed here, so there is nothing
// unique to follow.
pref("toolkit.telemetry.cachedClientID", "c0ffeec0-ffee-c0ff-eec0-ffeec0ffeec0");
pref("toolkit.coverage.opt-out", true);

// Studies, experiments and recommendations.
pref("app.shield.optoutstudies.enabled", false);
pref("app.normandy.enabled", false);
pref("app.normandy.api_url", "");
pref("nimbus.rollouts.enabled", false);
pref("browser.discovery.enabled", false);

// Crash reports (owner, 2026-12-11): opt-in, a summary only, to Sadim's
// Worker (mozconfigs/common, patches/0035 to 0037). Nothing is sent until the
// user ticks "send" in the crash window or on the tab crash page; both
// remember the answer. "Always send" stays the user's to turn on, in Settings
// or the tab crash page, so it is not locked. No memory test after a crash.
// Firefox's bar that re-offers unsent reports stays off, as on Firefox's
// release channel [CONFIRM].
pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false);
pref("browser.tabs.crashReporting.sendReport", false);
pref("browser.crashReporter.memtest", false);

// New tab: none of Mozilla's sponsored tiles, sponsored stories or Pocket
// stories. Sadim's own sponsored shortcut is set at the end of this file.
pref("browser.newtabpage.activity-stream.showSponsored", false);
pref("browser.newtabpage.activity-stream.showSponsoredCheckboxes", false);
pref("browser.newtabpage.activity-stream.system.showSponsored", false);
pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
pref("browser.newtabpage.activity-stream.telemetry", false);
pref("browser.topsites.contile.enabled", false);
// No weather card (it calls Mozilla's Merino service): showWeather for the
// classic new tab, widgets.weather.enabled for Nova, which ignores showWeather.
// No search shortcut tiles ("@google"): the address bar is where search goes.
// The default shortcuts are Sadim's, not Mozilla's list from Remote Settings.
pref("browser.newtabpage.activity-stream.showWeather", false);
pref("browser.newtabpage.activity-stream.widgets.weather.enabled", false);
pref("browser.newtabpage.activity-stream.improvesearch.topSiteSearchShortcuts", false);
pref("browser.topsites.useRemoteSetting", false);
// No pinned shortcuts, and the default ones follow the person's country
// (owner, 2026-12-21, row ص5: default sites that are not the same for every
// user but follow where the person is): features/SadimDefaultSites.mjs writes
// default.sites and sadim.newtab.siteLabels on the default branch at each
// start, from features/SadimRegion.sys.mjs, and Firefox's own top sites let the
// sites the person visits most take the slots from them. Both are empty here,
// so a build that never ran that step shows the add tile rather than a list
// from the wrong place. The block itself is on (owner, 2026-12-21: "خلي ال
// shortcuts في ال new tab شغالة by default"), so it shows the user's own sites
// from history, and "Add Shortcut" stays.
pref("browser.newtabpage.activity-stream.default.sites", "");
pref("sadim.newtab.siteLabels", "{}");
// No Firefox wallpapers: the picture behind the new tab is Sadim's (the
// picture of the day, sadim.home.background below), and Firefox's customize
// button is hidden (content.css) for Sadim's own panel.
pref("browser.newtabpage.activity-stream.newtabWallpapers.enabled", false);

// Address bar: no Firefox Suggest results. Firefox sets these on the default
// branch at run time for English in the US, the UK and more, over this file;
// patches/0049 stops that, so these values hold.
pref("browser.urlbar.quicksuggest.enabled", false);
pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
// No trending searches when the address bar is empty: they are chosen by a
// server, not by the user (internal content-and-ranking notes section 2.3).
// Top sites and the user's recent searches stay. Search suggestions while
// typing stay on and come from Nour, the default engine (patches/0043).
pref("browser.urlbar.suggest.trending", false);
pref("browser.urlbar.trending.featureGate", false);

// No Mozilla product promotions. The private window's card ("Download Firefox
// Focus", Mozilla VPN, pin the private window) is chosen by
// ASRouter.sendPBNewTabMessage from these switches (firefox.js at ESR 153.9.0:
// pref("browser.promo.focus.enabled", true); pref("browser.vpn_promo.enabled",
// true); pref("browser.promo.pin.enabled", true)).
pref("browser.preferences.moreFromMozilla", false);
pref("browser.promo.focus.enabled", false);
pref("browser.vpn_promo.enabled", false);
pref("browser.promo.pin.enabled", false);
pref("browser.promo.cookiebanners.enabled", false);
pref("browser.contentblocking.report.hide_vpn_banner", true);
// about:protections: no "Sadim Browser for Android and iOS" card; it links to
// Firefox's app store pages, and Sadim has no mobile app (protections.mjs).
pref("browser.contentblocking.report.show_mobile_app", false);
// The site panel: no data breach card with Mozilla's fox and a "Start free
// scan" button for Mozilla Monitor, and no switch for it in Settings
// (browser-trustPanel.js, config/privacy.mjs).
pref("browser.urlbar.trustPanel.breachAlerts.featureGate", false);
pref("browser.urlbar.trustPanel.breachAlerts", false);
// The account menu: no Mozilla Monitor, Relay and VPN entries (browser-sync.js).
pref("identity.fxaccounts.toolbar.pxiToolbarEnabled", false);
// A backup's archive page links a reader without Sadim to Sadim's site, not to
// firefox.com (BackupService.resolveDownloadLink reads the pref of the build's
// update channel; other channels fall back to firefox.com).
pref("browser.backup.template.fallback-download.release", "https://sadim.saqrcorp.tech/");
pref("browser.backup.template.fallback-download.beta", "https://sadim.saqrcorp.tech/");

// Passwords stay on the device. Relay masks need a Mozilla account. Empty, not
// "disabled": "disabled" still counts as available and Settings shows an
// unticked "Suggest Firefox Relay email masks" (LoginHelper OptInFeature).
pref("signon.firefoxRelay.feature", "");

// Add-ons come from addons.mozilla.org and must carry Mozilla's signature.
pref("xpinstall.signatures.required", true);
pref("extensions.getAddons.showPane", false);
// Firefox asks services.addons.mozilla.org at start for its four built-in
// themes' metadata, the only request that host gets here. Sadim's themes are
// its own, so the cache is off and the request is not made (internal audit
// notes S12; docs/NETWORK.md lists the host as off).
pref("extensions.getAddons.cache.enabled", false);
pref("extensions.htmlaboutaddons.recommendations.enabled", false);

// Mozilla accounts and Sync: off (internal architecture notes section 3).
//
// Sadim's own sync is not Mozilla's: a Saqr ID assertion becomes a sync token at
// sync.saqrcorp.tech (sync/docs/SYNC-TOKEN.md, the contract; sync/README.md, the
// server). The token server is named here, and nothing else is, because the rest
// of the wiring is not a value that can be written down yet: Firefox reaches an
// identity through an OAuth flow Sadim has no counterpart for, and the assertion
// that replaces it comes from Wasl's branch sync/assertion (commit 4eb4f2c3),
// which is not live. Until it is, this pref points at a server the browser never
// calls, and identity.fxaccounts.enabled stays false below: turning it on before
// the assertion exists would put a sign-in screen in front of a person that ends
// at Mozilla's accounts, on a browser that is not Mozilla's.
pref("identity.sync.tokenserver.uri", "https://sync.saqrcorp.tech/1.0/sync/1.5");
pref("identity.fxaccounts.enabled", false);

// Safe Browsing: off, and not offered. It needs Google's key and an agreement,
// and the owner decided on 2026-12-20 not to pursue either: SShield's own lists
// do this job (patches/0174 hides every Safe Browsing row in Settings, so nothing
// on screen says protection is off). Mozilla's own blocked-URI list stays on.
pref("browser.safebrowsing.malware.enabled", false);
pref("browser.safebrowsing.phishing.enabled", false);
pref("browser.safebrowsing.downloads.enabled", false);
pref("browser.safebrowsing.downloads.remote.enabled", false);

// Product UI (docs/DESIGN.md). Settings opens without Firefox's "Same
// settings, new look" card: Sadim has no old settings to compare with. The
// data collection section links to no Mozilla privacy notice; it says Sadim
// sends nothing (patches/0042, l10n/*/browser/browser/preferences/).
pref("browser.settings-redesign.promo.dismissed", true);
pref("toolkit.datacollection.infoURL", "");

// Start where the user left off (internal behaviour notes section 10)
// [CONFIRM]. With this setting the last session always comes back, after a
// crash too: Firefox reports a resumed session before it checks for repeated
// crashes, so its "restore previous session" page does not appear
// (SessionStartup.sys.mjs; internal usable-browser-checklist notes row 54).
pref("browser.startup.page", 3);

// Settings: no Firefox Labs section (its features come from Mozilla's
// experiment server, which is off). Firefox's Labs page rewrites
// browser.preferences.experimental.hidden itself, so the switch that holds is
// sadim.labs.enabled (patches/0046), which also keeps Nimbus from fetching
// Labs experiments. The account section is Settings' General section in Sadim
// (patches/0045).
pref("browser.preferences.experimental.hidden", true);
pref("sadim.labs.enabled", false);

// ---- Private window with Tor (components/tor/, internal tor-window notes) ----
// The Tor window runs as its own Sadim process on its own profile; its
// preferences are components/tor/profile/tor-window-prefs.js, written to that
// profile's user.js at every launch, so nothing here changes how it connects.
// Show a ".onion available" button in the address bar when an HTTPS site sends
// an Onion-Location header. Nothing opens until the user presses it.
pref("sadim.tor.onionLocation.enabled", true);
// ---- end of Private window with Tor ----

// VPN handler (vpn/, internal vpn-handler notes).
// Read the exit's country through a new connection; off shows no country.
pref("sadim.vpn.exitCheck", true);
pref("sadim.vpn.exitCheck.url", "https://www.cloudflare.com/cdn-cgi/trace");
// The kill switch's three network.proxy locks are in settings/locked-prefs.js.
// WebRTC in a page loaded through a VPN uses only the proxy, never a direct UDP
// path that would show the real address.
pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true);

// --- Privacy (internal privacy-security notes) -----------------------------
// Tracking protection is Strict: privacy/chrome/SadimPrivacy.sys.mjs sets it
// once per profile, because Firefox resets a category that is only a default
// back to "standard" (ContentBlockingPrefs.matchCBCategory). Strict brings
// Total Cookie Protection, query parameter stripping, fingerprinting
// protection and bounce tracking protection; Sadim sets none of them here.
// HTTPS-Only: every page over HTTPS. A site without HTTPS shows a warning page
// first, with a button to continue; the site panel turns it off per site.
pref("dom.security.https_only_mode", true);
// Cookie banners: reject them where Firefox has a rule for the site (mode 1
// only rejects; a banner it cannot reject stays). Mozilla took the switch out
// of Firefox's settings, but ESR 153 still ships the code and 558 rules
// (services/settings/dumps/main/cookie-banner-rules-list.json), updated from
// Remote Settings.
pref("cookiebanners.service.mode", 1);
pref("cookiebanners.service.mode.privateBrowsing", 1);
// Ask sites not to sell or share the user's data (Global Privacy Control).
pref("privacy.globalprivacycontrol.enabled", true);
// DNS over HTTPS is off by default (mode 0, Firefox's default): both benchmark
// setups that resolved through Quad9 had stretches of 3 to 8 s page loads that
// the others did not (internal protection-benchmark notes, "Slow windows").
// [CONFIRM] turning it on after a test on a real network. Settings offers it
// with Quad9 first: Quad9 keeps no IP addresses and blocks known malware
// domains, which partly covers Safe Browsing being off. Settings lists these
// three to choose from; Cloudflare and NextDNS are in Mozilla's resolver
// program, Quad9 is not.
pref("network.trr.mode", 0);
pref("network.trr.uri", "https://dns.quad9.net/dns-query");
pref("network.trr.default_provider_uri", "https://dns.quad9.net/dns-query");
pref("doh-rollout.provider-list", "[{\"uri\":\"https://dns.quad9.net/dns-query\",\"UIName\":\"Quad9\"},{\"uri\":\"https://mozilla.cloudflare-dns.com/dns-query\",\"UIName\":\"Cloudflare\"},{\"uri\":\"https://dns.nextdns.io/dns-query\",\"UIName\":\"NextDNS\"}]");
// Mozilla's DoH rollout stays off in every region. Remote Settings' doh-config
// turns it on by region (the United States, Canada, Ukraine and Russia on
// 2026-12-11), which sets doh-rollout.mode and resolves through a partner even
// with network.trr.mode 0 above. DoHConfig reads this pref before the remote
// record, so DNS over HTTPS starts only from Settings (internal audit notes S7).
pref("doh-rollout.enabled", false);
// SShield's blocked count (the new tab's SShield card) is its own item in
// Clear browsing data and in the clear history when closed settings, ticked,
// so clearing history clears it; unticked keeps it; clearing only the cache
// never touches it (owner, 2026-12-17; patches/0168, docs/SHIELD.md 7.1).
pref("privacy.clearHistory.sadimShieldCount", true);
pref("privacy.clearOnShutdown_v2.sadimShieldCount", true);
// --- end of privacy ------------------------------------------------------------

// Sadim's features (features/, internal unique-features notes).
// Address bar actions: on, as in Firefox; ">" or F2 lists them. Translate this
// page and Firefox's about:translations action stay available.
pref("browser.urlbar.suggest.quickactions", true);
pref("browser.urlbar.shortcuts.actions", true);
pref("browser.translations.quickAction.enabled", true);
// Hijri dates (Umm al-Qura) in history, downloads, page details and the reader
// view: a regional feature, shown only while the region is in MENA
// (sadim.region.mena in the international block), and off there too (owner,
// 2026-12-19: the Gregorian date is the default, the Hijri one is one switch
// away, in Settings, Regional). It stays a switch and not a MENA default, so
// nobody in Cairo or Riyadh gets a date they did not choose; the reader view
// shows both lines once it is on. Sticky, so a choice is saved even when it
// equals the value here. Sadim's own preference, read by patches/0092 and
// features/SadimDates.sys.mjs.
pref("sadim.regional.hijri.enabled", false, sticky);

// SShield, the content blocker (docs/SHIELD.md). On by default; Standard
// blocks ads, trackers and harmful sites, Strict adds annoyance lists. The
// lists come as a signed bundle from the server below, checked every
// checkHours, with the emergency rules every emergencyMinutes; a bundle
// verifies only with the key pinned in SadimShieldRules.sys.mjs, the one
// that signs the lists on sadim-shield.sqr.workers.dev.
// lists.disabled is a comma-separated list of list ids turned off. testKey
// accepts bundles signed with the public TEST key, only in builds of the test
// update channel (pull request and hand builds); dev, beta and release ignore it.
// dangerous is Settings' "Warn me about dangerous sites": a page on the
// bundle's phishing lists gets the deceptive-site page (docs/SHIELD.md 12).
pref("sadim.shield.enabled", true);
pref("sadim.shield.level", "standard");
pref("sadim.shield.server", "https://sadim-shield.sqr.workers.dev/");
pref("sadim.shield.checkHours", 6);
pref("sadim.shield.emergencyMinutes", 30);
pref("sadim.shield.lists.disabled", "");
pref("sadim.shield.testKey", false);
pref("sadim.shield.dangerous", true);
// lookalike is Settings' "Warn me about look-alike sign-in pages": a bar over
// a page that asks for a password or a card number on an address imitating a
// known brand. It runs on this device and sends nothing (docs/SHIELD.md 12.7).
pref("sadim.shield.lookalike", true);
// fingerprinting is Settings' "Fingerprinting protection", on by default
// (the owner's word, 2026-12-20; it shipped off from 2026-12-18): on, it adds
// targets to Firefox's own fingerprinting
// protection, which Strict already turns on, so sites read made-up details
// about the graphics card, the window, the colour depth and, under Standard,
// the fonts and the processor; never phone or computer, language, time zone or
// the user agent. It writes the privacy.*fingerprintingProtection overrides
// and granularOverrides on the default branch at each start and each change,
// none of them here: in memory only, so a build without it starts with
// Firefox's own values. It makes no connection
// (SadimShieldFingerprinting.sys.mjs, docs/SHIELD.md 13).
pref("sadim.shield.fingerprinting", true);
// The warning page's "This site is safe: report a mistake" link gets the
// blocked host appended, nothing else (patches/0163); its "About the list"
// link is the list's source. The form is the crawler Worker's report page
// (shield/crawler-worker, SShield-Extended's docs/DETECTION.md section 10.4): Arabic and
// English, no account, a human check, and it keeps the host and nothing else.
pref("sadim.shield.dangerous.reportURL", "https://shield-report.saqrcorp.tech/report?site=");
pref("sadim.shield.dangerous.sourceURL", "https://github.com/Phishing-Database/Phishing.Database");

// Performance (components/sadimperformance, internal performance notes).
// Memory saver: unload a tab not selected for this many minutes; Settings,
// Performance offers 15, 30, 60, 120, 240, 360 and 720. Pinned tabs, tabs
// playing sound, using the camera, microphone or screen sharing, in picture in
// picture, in a private window, from a site allowed to notify or on the
// "Sites that stay active" list are never unloaded by time. [CONFIRM] on by
// default, after 2 hours (Edge's default; Chrome's shortest mode).
pref("sadim.memorysaver.enabled", true);
pref("sadim.memorysaver.timeoutMinutes", 120);
// Energy saver: on battery, 30 frames a second, background timers throttled
// sooner and harder, no window animations. "lowbattery" starts at the
// percentage below (Chrome's and Edge's 20%); "unplugged" whenever the
// computer runs on battery.
pref("sadim.energysaver.enabled", true);
pref("sadim.energysaver.mode", "lowbattery");
pref("sadim.energysaver.lowBatteryPercent", 20);
// Data saver (Settings, Performance, "Use less data"): while on, no autoplay
// and no video download before the user plays it, animated pictures play
// once, and no prefetch, DNS prefetch or speculative connection (components/sadimperformance/SadimPerformanceRules.sys.mjs,
// DATA_SAVER_PREFS). Off by default: it changes how pages behave.
pref("sadim.datasaver.enabled", false);
// Preloading that tells a server about a page the user has not chosen: no
// connection to the address bar's autofill guess while typing, and no DNS
// lookup of every link's host on an http page. The preloading a click or a
// page asks for (mousedown preconnect, rel=prefetch, early hints) is off in the
// network block above.
pref("browser.urlbar.speculativeConnect.enabled", false);
pref("dom.prefetch_dns_for_anchor_http_document", false);

// Sadim's sponsored shortcut (internal monetization notes, sponsored/). Built and
// off: with no list address nothing is downloaded and nothing shows, and
// Settings hides the switch. The owner turns it on by publishing a signed list
// and setting its address here, with its key in PINNED_KEYS
// (sponsored/SadimSponsoredRules.mjs). The switch is off by default (owner,
// 2026-12-19): a list that exists does not put an ad in front of someone who
// never asked for one. Turning it on is one switch in Settings, Home, or the
// ad's own menu once a campaign shows; the regional campaigns keep their own
// switch below. Mozilla's sponsored shortcuts stay off: Contile and
// Remote Settings are off above, and patches/0110 replaces their tiles with
// Sadim's. Test profiles set browser.sadim.sponsored.testFile to a list
// signed with the public TEST key (sponsored/test/campaigns.json).
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
pref("browser.sadim.sponsored.listURL", "");
// Regional sponsored shortcuts (a campaign marked "regional" in the list, such
// as a Ramadan one): off. Only in MENA can they turn on, from their switch in
// Settings, Regional, which shows only there (owner, 2026-12-18).
pref("sadim.regional.sponsored.enabled", false);
// Reserved for a child's profile: no ads when true.
pref("browser.sadim.kids.enabled", false);

// Home page blocks (homepage/, internal home-page notes, patches/0120 to
// 0122, internal identity notes "New tab"). The same defaults for everyone,
// everywhere, Arabic included (owner, 2026-12-11): the picture
// of the day, the Sadim mark and the search box in the middle, and a row of
// quiet cards at the bottom (owner, 2026-12-17): Today with the time, the date
// and the weather; SShield (sadim.home.shield), what SShield blocked this week,
// counted on the device and shown once it has blocked something; Where you
// left off (sadim.home.resume), Read later and closed tabs read on the device,
// shown once there is one; and Headlines from Nour, off, offering its own
// switch (sadim.home.news.offer; its hide button turns the offer off). The
// shortcuts and the news are off, each one switch in the customise panel
// behind the page's one gear button, and stay as the user leaves them. The
// regional blocks and their switches show only in MENA (owner, 2026-12-18).
// Wasl's docked panel (features/SadimWaslPanel.sys.mjs; owner, 2026-12-21). On by default: the pref exists so
// the panel can be turned off with a config change if a build shows something wrong, not so it ships invisible.
pref("sadim.wasl.panel", true);
// The width the person left it at, in px (320 at the narrowest, 75vw at the widest).
pref("sadim.wasl.panel.width", 360);
// The width it keeps while it floats over the page (features/SadimWaslPanel.sys.mjs, NARROW_AT): a floating panel
// has its own width, since it is not sharing the row with the page.
pref("sadim.wasl.panel.floatWidth", 360);

pref("sadim.home.background", "daily");
pref("sadim.home.background.picture", "");
pref("browser.newtabpage.activity-stream.hideLogo", false);
pref("browser.newtabpage.activity-stream.feeds.topsites", true);
pref("sadim.home.clock", true);
pref("sadim.home.shield", true);
// The SShield card counts this week ("week") or all time ("all"); the customise panel and Settings, Home choose.
pref("sadim.home.shield.period", "week");
pref("sadim.home.weather", true);
pref("sadim.home.weather.units", "c");
// The headlines are on out of the box, as they are in Brave: the card is the page's news, not an offer to turn it on
pref("sadim.home.news", true);
pref("sadim.home.news.offer", true);
pref("sadim.home.resume", true);
pref("sadim.home.city", "");
// The weather and the place come from Nour in one request, GET
// /api/v1/here (SaqrCorp/NourSearch #49): Nour reads where the connection
// comes from, as any site sees its address, and keeps nothing. No geolocation
// prompt, no other weather service, no IP lookup elsewhere. A city picked in
// the customise panel (sadim.home.city) wins over Nour's guess. Asked only
// while a new tab is visible, kept 30 minutes (sadim.home.here.cache), never
// in a private or Tor window; the switch stays on whatever the search engine.
// sadim.home.here.testFile, a local JSON answer, replaces the request in
// tests and captures until #49 is deployed.
//
// THIS ENDPOINT STAYS ON THE ORIGIN UNTIL THE CANONICAL HOST CAN GIVE IT THE
// READER'S PLACE. nour.saqrcorp.tech is a forwarder, so a request that reaches
// the Worker there arrives from the forwarder's address, and with no
// coordinates the Worker answers with that address's city: a datacenter in
// Washington state, shown to a reader in Cairo. Move this pref only when, for a
// request with no coordinates, the canonical host and this origin answer the
// same city and it is the reader's. Measured 2026-12-21 01:52: the origin
// answered Boardman (the reader's own edge), nour.saqrcorp.tech answered West
// Pasco (the forwarder's). Coordinates and a picked city already work on both
// hosts. docs/LAUNCH-RUNBOOK.md, "Status, 2026-12-20".
pref("sadim.home.here.endpoint", "https://search.nourengine.workers.dev/api/v1/here");
pref("sadim.home.here.cache", "");
pref("sadim.home.here.testFile", "");
// The sponsors strip (owner, dev2, 2026-12-20): a dashboard publishes a signed document and the page draws at most
// three live campaigns from it, labelled "Sponsored" / «إعلان» in plain muted text. Empty by default, so nothing is
// fetched and nothing is drawn until the owner publishes. The key is the PUBLIC half of the signing key, as a JWK;
// the private half is a secret on the Worker and never appears in any tree. A document that is missing, stale, badly
// shaped or badly signed draws nothing at all and leaves the page's static look in place.
// (docs/research/2026-12-20-home-sponsors-endpoint.md)
pref("sadim.home.sponsors.endpoint", "");
pref("sadim.home.sponsors.cache", "");
pref("sadim.home.sponsors.key", "");
// Regional blocks, in the sadim.regional. branch that Settings, Regional uses
// (international/.../regional.mjs): shown only in MENA, and off there until
// the user turns them on, but for the Hijri date. Digits follow the
// interface: Arabic-Indic in Arabic, Western in every other language, until
// the user picks (owner, 2026-12-15): the home page reads
// sadim.regional.arabicIndicDigits, set in the international block below, so
// one switch is one pref.
pref("sadim.regional.prayer.enabled", false);
pref("sadim.regional.prayer.method", "auto");
pref("sadim.regional.prayer.madhab", "shafi");
pref("sadim.regional.ramadan.enabled", false);
// The Hijri date block reads sadim.regional.hijri.enabled, set once above in
// the features block, so one switch turns it on wherever it shows.
// Where the news comes from when it is on (internal home-page notes,
// section 7): Nour's search API, until Nour has a news address [CONFIRM]. The
// contact goes in the User-Agent Wikimedia asks for [CONFIRM] a public address
// of Saqr Tech's.
// Nour's too, and it answers 401 without a key: it does not move for the
// weather endpoint's reason above, and not until Nour issues one.
pref("sadim.home.news.endpoint", "https://search.nourengine.workers.dev/api/v1/search");
pref("sadim.home.contact", "https://sadim.saqrcorp.tech");

// International (international/, internal international notes). The same
// defaults for everyone, except regional features: they turn on and show only
// in MENA (owner, 2026-12-18, replacing 2026-12-11's off everywhere). The
// region is the one the system's regional format names, or the country picked
// in Settings, Languages, Region (sadim.region.choice; "" is Automatic), never
// the connection, the interface language or a request.
// features/SadimRegion.sys.mjs sets sadim.region.mena on the default branch
// before the first window and when the choice changes; false until then.
pref("sadim.region.choice", "");
pref("sadim.region.mena", false);
//
// Languages beyond English and Arabic: Mozilla's signed language packs from
// addons.mozilla.org, offered in Settings, Languages. They install on
// demand because all 103 built in would add about 16.7 MB. Sadim's names
// replace Mozilla's in them (patches/0130-sadim-langpack-branding.patch).
pref("intl.multilingual.downloadEnabled", true);
// First run installs no language pack by itself. Firefox's about:welcome
// asks addons.mozilla.org for the system's language and installs that pack
// and switches to it with no screen and no click, because Sadim's first-run
// screens have no language mismatch screen. The offer bar
// (patches/0138) asks first instead.
pref("intl.multilingual.aboutWelcome.languageMismatchEnabled", false);
// The search region follows the system's locale (patches/0131), and the new
// tab falls back to it too, with no request to Mozilla's location service
// (location.services.mozilla.com).
pref("browser.region.network.url", "");
pref("browser.region.update.enabled", false);
// Arabic-Indic digits (١٢٣): the default in an Arabic interface, Western
// digits in every other (owner, 2026-12-15, replacing 2026-12-11's Western
// everywhere). false here is the default for other languages;
// SadimDates.beforeUIStartup (features/) sets true as the default when the
// interface is Arabic, so a fresh Arabic profile shows Arabic-Indic digits
// in dates and numbers (patches/0132) and the switch in Settings, Region
// shows it on. A choice, never a region default (owner, 2026-12-18). A
// user value wins in every language. Turning the switch on or off also sets
// bidi.numeral for digits in web pages; until then pages keep their own.
// Sticky, so a user value that matches another language's default is still
// saved and survives the next start in Arabic.
pref("sadim.regional.arabicIndicDigits", false, sticky);
// Franco-Arabic help in the address bar ("3arabi" offers a search for
// «عربي»): a regional feature, on only in MENA. false here; while the region
// is in MENA, features/SadimRegion.sys.mjs makes true the default at each
// start, never written into the profile. Sticky, as the Hijri date.
pref("sadim.regional.francoArabic.enabled", false, sticky);
// Retype in Arabic and Retype in English in a text field's context menu
// (features/SadimLayout.sys.mjs): text typed with the wrong keyboard layout,
// rewritten on this device. On (owner, 2026-12-13): the item shows only when
// a field holds such text, so it adds nothing elsewhere. A regional feature,
// so only in MENA (owner, 2026-12-18), where Settings, Regional turns it off.
pref("sadim.regional.layoutFix.enabled", true);
// Arabic pages use the bundled IBM Plex Sans Arabic first (patches/0136). In
// text boxes (monospace), Linux's usual DejaVu Sans Mono leaves Arabic
// letters unjoined, so IBM Plex Sans Arabic follows Windows' Courier New.
pref("font.name-list.sans-serif.ar", "IBM Plex Sans Arabic, Segoe UI, Tahoma, Arial, Geeza Pro, sans-serif");
pref("font.name-list.monospace.ar", "Courier New, IBM Plex Sans Arabic, monospace");

// --- Arc import (arcimport/, internal arc-import notes) -------------------
// List Arc in the import wizard when Arc's data is found (MigratorBase reads
// browser.migrate.<key>.enabled; Firefox ESR 153 has no Arc migrator, so the
// name is Sadim's).
pref("browser.migrate.arc.enabled", true);
// A folder that stands in for Arc's own (StorableSidebar.json and "User Data"),
// for tests and screenshots on Linux, where Arc does not exist. Empty: Arc's
// real folder on Windows and macOS.
pref("sadim.arcImport.dataDir", "");
// The most tabs one import opens as pinned tabs and tab groups; every pinned
// item is also a bookmark, so nothing is lost past it. [CONFIRM] the number.
pref("sadim.arcImport.maxTabs", 500);
// --- end of Arc import ------------------------------------------------------

// Tab layouts (tabs/, internal tab-layouts notes). Both layouts ship (owner,
// 2026-12-11: "Make sure Sadim has both the normal tab placement and the
// vertical one like in that browser that will shut down (Arc)"). Tabs start
// above the address bar, as the owner decided (2026-12-17: the sidebar default of 2026-12-16 is
// withdrawn);
// the Arc-style sidebar is one switch away (Settings, Tabs and browsing; the
// tab context menu; the toolbar context menu; first run). This is the only
// place the tab position and the toolbar layout are set (tests/defaults): a
// layout made for vertical tabs would start a horizontal profile with the tab
// list in the empty sidebar.
pref("sidebar.verticalTabs", false);
// The toolbar on a fresh profile: the tab list, new tab and all tabs above;
// below them sidebar, back, forward, reload, the address bar between Firefox's
// two springs, downloads (shown once there is one) and extensions, the main
// menu beside them. The address bar stays in this toolbar in both layouts
// (owner, 2026-12-16), and the springs keep it and its list over the page
// (internal usable-browser-checklist notes row 70). Firefox ESR 153 builds a
// broken toolbar when it has none to start from, so it is given here; a user's own layout replaces it.
// Turning on vertical tabs moves the tab list into the sidebar and the two
// buttons out of the strip, and turning them off puts them back (Firefox's
// CustomizableUI does both).
pref("browser.uiCustomization.state", "{\"placements\":{\"widget-overflow-fixed-list\":[],\"unified-extensions-area\":[],\"nav-bar\":[\"sidebar-button\",\"back-button\",\"forward-button\",\"stop-reload-button\",\"customizableui-special-spring1\",\"vertical-spacer\",\"urlbar-container\",\"customizableui-special-spring2\",\"downloads-button\",\"unified-extensions-button\"],\"toolbar-menubar\":[\"menubar-items\"],\"TabsToolbar\":[\"tabbrowser-tabs\",\"new-tab-button\",\"alltabs-button\"],\"vertical-tabs\":[],\"PersonalToolbar\":[\"personal-bookmarks\"]},\"seen\":[\"reset-pbm-toolbar-button\",\"developer-button\",\"screenshot-button\"],\"dirtyAreaCache\":[\"nav-bar\",\"TabsToolbar\",\"vertical-tabs\"],\"currentVersion\":24,\"newElementCount\":0}");
// A compact toolbar (internal identity notes row I12): the extensions button
// shows only when an extension needs it (a pinned button, a permission
// request), as Chrome's puzzle piece does; Extensions and themes stays in the
// main menu. Firefox's own pref, the one its "Remove from toolbar" item sets.
pref("extensions.unifiedExtensions.button.always_visible", false);
// Menus drawn by Sadim on Windows 11 too (row I11): Firefox's mica backdrop
// draws the system's menus instead, with Windows' colours and radius.
pref("widget.windows.mica.popups", 0);
// Stops an old toolbar migration from removing the sidebar button. With
// vertical tabs on from the first start, Firefox ESR 153 builds its own
// toolbar wrongly (start 1 saves the address bar, then forward and back after
// it, with no reload button; seen on stock ESR 153.9.0, 2026-12-10 and
// 2026-12-11; internal usable-browser-checklist notes row 68), so the layout
// above is always given.
pref("browser.proton.toolbar.version", 3);
// No bookmarks toolbar until there are bookmarks to show (owner, 2026-12-11):
// Firefox's "newtab" shows an empty bar on every new tab with "For quick
// access, place your bookmarks here", which Chrome and Zen do not. Importing
// bookmarks into the toolbar (Firefox's import wizard, the Arc importer)
// shows it, because MigrationUtils.insertManyBookmarksWrapper calls
// PlacesUIUtils.maybeToggleBookmarkToolbarVisibility(true); View, Toolbars or
// Ctrl+Shift+B shows it by hand.
pref("browser.toolbars.bookmarks.visibility", "never");
// The sidebar layout, Arc-style, when vertical tabs are on: tabs, pinned tabs
// and spaces in the sidebar. The address bar stays in the toolbar at the top
// in both layouts (owner, 2026-12-16).
// Focus mode (tabs/SadimFocus.sys.mjs; owner, 2026-12-16): off by default. The
// focus button at the toolbar's end or Ctrl+Shift+F turns it on, and both stay
// exactly as they are. The pointer at the top of the window brings the full
// toolbar (revealOnLine) and at the window's edge the sidebar (revealOnEdge),
// each after revealDelay ms (0 to 500); the frame goes hideDelay ms (150 to
// 1000) after the pointer moves off it. The edge on by default and the two
// delays are SadimBrowser #129's answer to the owner's ask of 2026-12-18,
// "make easy gestures like in zen on compact mode"
// (docs/research/2026-12-18-focus-mode-motion.md).
// Off by default is his answer, given on 2026-12-21. At 00:30:03 that day he wrote «متخليش وضع التشغيل شغال by default
// و في مشاكل في صور ساديم نفسها الي هي انت صممتها مش عايزة تظهر»: something running by default, and Sadim's own
// pictures not showing what he designed. It was read as focus mode and he was asked whether «وضع التشغيل» names it;
// he answered that he meant turn it off, do not have it on by default. The line follows that, and so does the
// assertion in tests/defaults: with focus mode on, a fresh profile draws the
// toolbar as one 24 px line and hides the tab strip (tabs/tabs.css, "Focus mode"), so a picture of Sadim does not show
// the browser's own chrome. It was on by default from 2026-12-20 for the opposite reason, and the two change together.
// hintShown records the one-time hint, which shows when focus mode first turns
// on (SadimFocus, on the switch to active). A fresh profile that never turns
// focus mode on never shows it and never sets this pref.
pref("sadim.focus.enabled", false);
pref("sadim.focus.revealDelay", 50);
pref("sadim.focus.hideDelay", 150);
pref("sadim.focus.revealOnLine", true);
pref("sadim.focus.revealOnEdge", true);
pref("sadim.focus.hintShown", false);
pref("sadim.spaces.enabled", true);
// Firefox's sidebar expands on hover over 400 ms (firefox.js:2206,
// browser-sidebar.js:1259-1263); the internal design-system notes cap an opening at
// 250 ms and gives the sidebar 200, the same as its open and close
// (sidebar.animation.duration-ms). Reduced motion still skips it.
pref("sidebar.animation.expand-on-hover.duration-ms", 200);
// The containers that are spaces, in order (tabs/SadimSpaces.sys.mjs).
pref("sadim.spaces.ids", "");
// A space switch moves the page: the tabs change at once and the page of the
// space just shown arrives from the side it came from, on the panels' micro
// spring (tabs/SadimSpaces.sys.mjs arrive; Karim, 2026-12-20, dev1: the switch
// was an instant hide and show, and the owner's review of dev1 removed the
// leaving half so a switch is applied when it returns). Reduced motion still
// makes it instant.
pref("sadim.spaces.motion", true);
// The error pages show Sadim's illustrations (docs/design/ILLUSTRATIONS.md):
// branding/firefox-art.tsv draws them over Firefox's fox, and
// theme/toolkit/themes/shared/sadim/content.css puts them above the words on
// the page's one card. Off, Firefox shows no picture at all.
pref("browser.netError.illustration.enabled", true);

// --- Form controls and DevTools (internal form-controls notes, internal devtools notes) ---
// The accent of an unstyled checkbox, radio, range, progress bar and focus
// ring, on web pages and Sadim's own pages: Sadim's violet (tokens.css), the
// lifted violet in a dark scheme, with the words or check mark on it in white
// or ink (6.54:1 and 6.46:1). Firefox reads these before the system's accent
// (nsXPLookAndFeel GetColorFromPref, ".dark" for a dark scheme). A page's own
// accent-color still wins, and resist fingerprinting keeps Firefox's blue.
pref("ui.accentcolor", "#6c4f98");
pref("ui.accentcolortext", "#ffffff");
pref("ui.accentcolor.dark", "#a795c1");
pref("ui.accentcolortext.dark", "#14151b");
// Windows draws web pages' controls in Firefox's fixed blue unless this is on;
// with it on, every platform takes the accent above. It is already on for
// Linux and macOS in Firefox.
pref("widget.non-native-theme.use-theme-accent", true);
// Scrollbars on pages that do not colour their own: the thumb 3:1 or more on
// its track, darker under the pointer, the accent while it is dragged. Only
// the paint: scrollbar sizes stay the platform's. A page's scrollbar-color
// still wins.
pref("ui.themedScrollbar", "#f4f3f8");
pref("ui.themedScrollbarThumb", "#858497");
pref("ui.themedScrollbarThumbHover", "#6f6e82");
pref("ui.themedScrollbarThumbActive", "#6c4f98");
pref("ui.themedScrollbar.dark", "#1e1e2a");
pref("ui.themedScrollbarThumb.dark", "#76758a");
pref("ui.themedScrollbarThumbHover.dark", "#8f8ea2");
pref("ui.themedScrollbarThumbActive.dark", "#a795c1");
// The chosen row of a list box or tree that does not have focus: Sadim's
// selected tint with ink text (15.3:1 light, 9.7:1 dark), where Firefox
// draws the system's grey, black in a dark scheme. A focused list box keeps
// the system's selection colour.
pref("ui.-moz-cellhighlight", "#edeaf3");
pref("ui.-moz_cellhighlighttext", "#14151b");
pref("ui.-moz-cellhighlight.dark", "#3a3843");
pref("ui.-moz_cellhighlighttext.dark", "#ececee");
// DevTools opens on the four panels people use most, in that order:
// Inspector, Console, Network, Debugger (Firefox puts the Debugger before
// Network). Dragging a tab still changes it.
pref("devtools.toolbox.tabsOrder", "inspector,webconsole,netmonitor,jsdebugger,styleeditor,performance,memory,storage,accessibility,application");
// --- end of form controls and DevTools ---

// --- Appearance (components/sadimaddons, patches/0187) ---------------------
// Settings, Appearance: the accent follows the theme, the tabs and toolbar
// take the theme's tint, the one UI size, no extra contrast, and with vertical
// tabs and spaces the strip takes a little of the chosen space's colour.
// theme/toolkit/themes/shared/sadim/appearance.css reads each with -moz-pref().
pref("sadim.appearance.accent", "theme");
pref("sadim.appearance.frame", "tinted");
pref("sadim.appearance.textSize", "standard");
pref("sadim.appearance.contrast", false);
pref("sadim.appearance.spaceTint", true);
// The glass option, off: the frame's panes go translucent over a soft sheen of the accent (glass.css). It is depth,
// not blur: no backdrop-filter, because Gecko cannot blur the page under the chrome on this base and where it can it
// costs a frame whenever the page moves (docs/research/2026-12-20-glass.md).
pref("sadim.appearance.glass", false);
// --- end of Appearance ---------------------------------------------------------
