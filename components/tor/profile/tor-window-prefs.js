/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Preferences for the Tor window's own profile. TorWindow.sys.mjs writes this
// file to <profile>/user.js before every launch, then appends the security
// level and page language the user chose (TorConfig.settingsUserJS) and the
// main window's interface language. user.js wins over every default and over
// anything the user changed in the Tor window, so each launch starts from
// this list. internal tor-window notes section 4 gives the reason for each
// group. Every name exists in Firefox ESR 153.9.0
// (components/tor/tests/prefs-exist.sh).

// Marks this profile as the Tor window, so TorStartup.sys.mjs starts tor.
user_pref("sadim.tor.window.instance", true);

// Every request goes through tor's SOCKS port. The port is set at run time
// from tor's control port; until then it is 9, which nothing answers, so a
// load fails instead of going direct.
user_pref("network.proxy.type", 1);
user_pref("network.proxy.socks", "127.0.0.1");
user_pref("network.proxy.socks_port", 9);
user_pref("network.proxy.socks_version", 5);
user_pref("network.proxy.socks_remote_dns", true);
user_pref("network.proxy.socks5_remote_dns", true);
user_pref("network.proxy.no_proxies_on", "");
user_pref("network.proxy.allow_hijacking_localhost", true);
user_pref("network.proxy.allow_bypass", false);
user_pref("network.proxy.failover_direct", false);
user_pref("network.proxy.share_proxy_settings", false);

// No name lookups outside tor, no UDP.
user_pref("network.dns.disabled", true);
user_pref("network.trr.mode", 5);
user_pref("network.http.http3.enable", false);
user_pref("network.http.altsvc.enabled", false);
user_pref("media.peerconnection.enabled", false);
user_pref("media.navigator.enabled", false);
user_pref("network.file.disable_unc_paths", true);

// No connection the user did not ask for.
user_pref("network.prefetch-next", false);
user_pref("network.dns.disablePrefetch", true);
user_pref("network.http.speculative-parallel-limit", 0);
user_pref("browser.urlbar.speculativeConnect.enabled", false);
user_pref("browser.places.speculativeConnect.enabled", false);
user_pref("browser.send_pings", false);
user_pref("network.captive-portal-service.enabled", false);
user_pref("network.connectivity-service.enabled", false);
user_pref("browser.region.update.enabled", false);
user_pref("browser.search.suggest.enabled", false);
user_pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
user_pref("extensions.update.enabled", false);
user_pref("extensions.getAddons.cache.enabled", false);
user_pref("media.gmp-provider.enabled", false);
user_pref("media.eme.enabled", false);
user_pref("geo.enabled", false);
user_pref("app.normandy.enabled", false);
user_pref("datareporting.healthreport.uploadEnabled", false);
user_pref("browser.safebrowsing.malware.enabled", false);
user_pref("browser.safebrowsing.phishing.enabled", false);
user_pref("browser.safebrowsing.downloads.enabled", false);

// Nothing kept after the window closes.
user_pref("browser.privatebrowsing.autostart", true);
user_pref("browser.cache.disk.enable", false);
user_pref("places.history.enabled", false);

// One look for every Tor window user.
user_pref("privacy.resistFingerprinting", true);
user_pref("privacy.resistFingerprinting.letterboxing", true);
user_pref("webgl.disabled", true);

// Onion sites are secure contexts; their address never leaks in a referrer.
user_pref("dom.securecontext.allowlist_onions", true);
user_pref("network.http.referer.hideOnionSource", true);
user_pref("dom.security.https_only_mode", true);
// HTTPS-Only leaves onion addresses alone (Firefox's default, set here so it
// stays): the onion service already encrypts the whole way, and most onion
// sites have no certificate.
user_pref("dom.security.https_only_mode.upgrade_onion", false);

// No assistant, no first-run pages, no default-browser prompt.
user_pref("browser.ml.chat.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("startup.homepage_welcome_url", "");
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("browser.startup.homepage", "about:sadim-tor");
user_pref("browser.startup.page", 1);
user_pref("browser.newtabpage.enabled", false);

// The Tor window's new tab is blank, and its home is about:sadim-tor; Sadim's
// new tab blocks never fetch here (homepage/lib/SadimHomeFeed.sys.mjs checks
// sadim.tor.window.instance). These are off as well, so nothing on a page
// that ever shows the new tab asks for the weather, the picture or the news.
user_pref("sadim.home.weather", false);
user_pref("sadim.home.background", "plain");
user_pref("sadim.home.news", false);
user_pref("sadim.home.news.offer", false);
user_pref("sadim.home.resume", false);
user_pref("sadim.home.shield", false);
