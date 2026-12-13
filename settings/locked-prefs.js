/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Sadim's locked preferences (docs/SECURITY.md, "Locked defaults").
//
// scripts/apply.sh appends this file to browser/branding/sadim/pref/
// firefox-branding.js, after settings/prefs.js. A default pref file accepts
// `locked` (modules/libpref/parser/src/lib.rs): a locked value ignores the
// user's value, so neither about:config, a user.js in the profile nor a
// remote experiment can change it, and Settings shows the control greyed out.
// An enterprise policy set by the machine's administrator can still unlock
// one; that is the administrator's call, not a page's or an add-on's.
//
// Why locked prefs and not a policies.json in distribution/: any active
// enterprise policy makes Settings say the browser is managed by an
// organisation (browser/components/preferences/preferences.js, managed-notice)
// and fills about:policies. Every lock below is a pref, so no policy is
// needed and Settings stays honest.
//
// Lock only what protects the user. Everything else is a default in
// settings/prefs.js that the user may change. Every name here exists in the
// pinned ESR source; scripts/check-prefs.py fails the build if one does not,
// and tests/security/test_security.py checks the values.

// Add-ons: Mozilla's signature is required for every add-on and language
// pack. Sadim's ESR build does not compile MOZ_REQUIRE_SIGNING in, so these
// prefs decide (toolkit/mozapps/extensions/internal/AddonSettings.sys.mjs).
pref("xpinstall.signatures.required", true, locked);
pref("extensions.langpacks.signatures.required", true, locked);
// Without MOZ_REQUIRE_SIGNING this pref would let an add-on use privileged
// Experiment APIs, which run with the browser's full rights.
pref("extensions.experiments.enabled", false, locked);
// Mozilla's add-on blocklist stays on, and add-on updates must come over a
// secure connection.
pref("extensions.blocklist.enabled", true, locked);
pref("extensions.checkUpdateSecurity", true, locked);

// Updates: Sadim's code changes only through Sadim's own updates. System
// add-on updates would ask Mozilla's update service (aus5.mozilla.org,
// browser/app/profile/firefox.js) for add-ons signed by Mozilla. The app
// updater is built (mozconfigs/common) and needs no lock: patches/0030
// compiles Sadim's update host into application.ini, where no preference can
// change it, and patches/0031 makes it accept only MARs signed with Sadim's
// keys.
pref("extensions.systemAddon.update.enabled", false, locked);

// No data upload. Telemetry upload is also compiled out (MOZILLA_OFFICIAL and
// MOZ_TELEMETRY_REPORTING unset); the locks keep the switches off too.
pref("datareporting.policy.dataSubmissionEnabled", false, locked);
pref("datareporting.healthreport.uploadEnabled", false, locked);
pref("datareporting.usage.uploadEnabled", false, locked);
pref("toolkit.coverage.opt-out", true, locked);
pref("toolkit.telemetry.user_characteristics_ping.opt-out", true, locked);
// DAP measurements need no lock of their own: DAPTelemetrySender sends only with
// datareporting.healthreport.uploadEnabled, locked false above, and ESR 153
// reads no toolkit.telemetry.dap_enabled (docs/AUDIT-STABILITY-2026-12.md S-P1).
pref("dom.private-attribution.submission.enabled", false, locked);
pref("browser.newtabpage.activity-stream.telemetry", false, locked);

// Crash reports: never the page address, never a heap in the dump, and no
// report requests from Mozilla's Remote Settings (crash-reports-ondemand).
// Whether to send at all is the user's choice (settings/prefs.js).
pref("browser.tabs.crashReporting.includeURL", false, locked);
pref("toolkit.crashreporter.include_context_heap", false, locked);
pref("browser.crashReports.onDemand", false, locked);

// No studies, experiments or remote rollouts that could change these prefs.
pref("app.shield.optoutstudies.enabled", false, locked);
pref("app.normandy.enabled", false, locked);
pref("app.normandy.api_url", "", locked);
pref("nimbus.rollouts.enabled", false, locked);
pref("browser.discovery.enabled", false, locked);

// The assistant sees only what the user attaches (docs/SECURITY.md, R1).
// Firefox's chatbot sidebar must not offer to send the page or pop up a
// shortcut on every selection, and Firefox's own page assistants stay off.
pref("browser.ml.chat.page", false, locked);
pref("browser.ml.chat.menu", false, locked);
pref("browser.ml.chat.shortcuts", false, locked);
pref("browser.ml.chat.shortcuts.smartwindow", false, locked);
pref("browser.ml.pageAssist.enabled", false, locked);
pref("browser.smartwindow.enabled", false, locked);
pref("browser.ai.control.smartWindow", "blocked", locked);

// Mozilla's list of blocked addresses stays on while Safe Browsing is off
// (docs/SECURITY.md, finding H1).
pref("browser.safebrowsing.blockedURIs.enabled", true, locked);

// VPN handler kill switch (vpn/, internal vpn-handler notes): no request in
// a VPN scope may go direct. With retry_failed_proxies false the proxy service
// drops a failed proxy and connects directly
// (nsProtocolProxyService::PruneProxyInfo).
pref("network.proxy.retry_failed_proxies", true, locked);
// Stock builds compile direct failover in (MOZ_PROXY_DIRECT_FAILOVER is on
// unless --disable-proxy-direct-failover): when a proxy fails, Firefox's own
// requests ("be conservative", such as updates and Remote Settings) retry
// direct while this is true (nsHttpChannel::ProxyFailover).
pref("network.proxy.failover_direct", false, locked);
// Firefox code may ask for a request to skip the proxy (Remote Settings retries
// a failed download that way). Locked off, so nothing leaves a VPN scope.
pref("network.proxy.allow_bypass", false, locked);
