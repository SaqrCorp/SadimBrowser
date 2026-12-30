# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""What a fresh profile starts with, read from the final branding prefs file.

scripts/apply.sh writes browser/branding/sadim/pref/firefox-branding.js as
settings/prefs.js, then the first-run screens, then settings/locked-prefs.js;
Firefox reads it after firefox.js and a later default wins. These tests build
the same file and read it the same way, so a block that sets a pref again
further down cannot quietly undo a decision. Owner, 2026-12-11.
Run: python3 -m unittest discover -s tests/defaults
"""

import json
import re
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
PREF = re.compile(r'^\s*pref\(\s*"([^"]+)"\s*,\s*(.+?)\s*(?:,\s*(?:locked|sticky)\s*)?\)\s*;\s*$')


def final_prefs():
    lines = (REPO / "settings/prefs.js").read_text(encoding="utf-8").splitlines()
    lines += (REPO / "settings/locked-prefs.js").read_text(encoding="utf-8").splitlines()
    found = {}
    for line in lines:
        m = PREF.match(line)
        if m:
            found[m.group(1)] = json.loads(m.group(2))
    return found


class FreshProfile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.prefs = final_prefs()

    def test_horizontal_tabs(self):
        # Tabs above the address bar are the default, the Arc-style sidebar one switch away
        # (the internal two-tab-layouts decision, 2026-12-17).
        self.assertIs(self.prefs["sidebar.verticalTabs"], False)
        # The address bar stays in the toolbar at the top (owner, 2026-12-16): no setting moves it into the sidebar.
        self.assertNotIn("sadim.tabs.addressInSidebar", self.prefs)
        # Focus mode replaced compact mode (the internal focus-mode decision), off by default, with the spec's delays.
        # Off, because with it on a fresh profile draws the toolbar as one 24 px line and hides the tab strip
        # (tabs/tabs.css, "Focus mode"), so the browser does not open looking like itself. The default was true from
        # 2026-12-20; his 2026-12-21 00:30:03 message «متخليش وضع التشغيل شغال by default» is what moved it, and he
        # answered the question it raised: he meant turn it off, do not have it on by default. The comment on the pref in
        # settings/prefs.js says the same.
        self.assertNotIn("sadim.tabs.compact", self.prefs)
        self.assertIs(self.prefs["sadim.focus.enabled"], False)
        self.assertEqual(self.prefs["sadim.focus.revealDelay"], 50)
        self.assertEqual(self.prefs["sadim.focus.hideDelay"], 150)
        self.assertIs(self.prefs["sadim.focus.revealOnLine"], True)
        self.assertIs(self.prefs["sadim.focus.revealOnEdge"], True)
        self.assertIs(self.prefs["sadim.focus.hintShown"], False)
        placements = json.loads(self.prefs["browser.uiCustomization.state"])["placements"]
        self.assertIn("urlbar-container", placements["nav-bar"])
        self.assertIn("tabbrowser-tabs", placements["TabsToolbar"])
        self.assertEqual(placements["vertical-tabs"], [])

    def test_tab_layout_is_set_once(self):
        text = (REPO / "settings/prefs.js").read_text(encoding="utf-8")
        for name in ("sidebar.verticalTabs", "browser.uiCustomization.state"):
            self.assertEqual(text.count(f'pref("{name}"'), 1, name)

    def test_first_run_preselects_horizontal_tabs(self):
        for screen in json.loads((REPO / "settings/firstrun.json").read_text(encoding="utf-8")):
            for tile in screen.get("content", {}).get("tiles", []) or []:
                if not isinstance(tile, dict) or tile.get("type") != "single-select":
                    continue
                choices = {d["id"]: d for d in tile.get("data", [])}
                if "top" not in choices:
                    continue
                self.assertEqual(tile["selected"], "top", screen["id"])
                self.assertEqual(tile["data"][0]["id"], "top", screen["id"])
                self.assertIs(choices["top"]["action"]["data"]["pref"]["value"], False)
                self.assertIs(choices["side"]["action"]["data"]["pref"]["value"], True)

    def test_first_run_is_one_decision_per_screen(self):
        screens = json.loads((REPO / "settings/firstrun.json").read_text(encoding="utf-8"))
        for screen in screens:
            self.assertLessEqual(len(screen["content"].get("tiles", []) or []), 1, screen["id"])

    def test_one_wasl_the_panel_add_on(self):
        # Round 2 (internal redesign notes): the built-in Wasl panel is the one Wasl; Firefox's chatbot sidebar is
        # off and names no provider, so the sidebar has no second Wasl entry.
        self.assertIs(self.prefs["browser.ml.chat.enabled"], False)
        self.assertNotIn("browser.ml.chat.provider", self.prefs)
        self.assertNotIn("browser.ml.chat.providers", self.prefs)
        self.assertFalse((REPO / "patches/0003-wasl-provider.patch").exists())
        self.assertTrue((REPO / "patches/0041-wasl-builtin-addon.patch").exists())
        # The panel is docked in Sadim's own box (features/SadimWaslPanel.sys.mjs), and since 2026-12-30 both doors are
        # Sadim's: the toolbar button is our own widget (initButton) and Ctrl+Alt+W is our own key, so the add-on has
        # neither a toolbar action nor a command to carry one.
        manifest = json.loads((REPO / "extensions/wasl/extension/manifest.json").read_text(encoding="utf-8"))
        self.assertNotIn("sidebar_action", manifest)
        self.assertNotIn("browser_action", manifest)
        self.assertNotIn("commands", manifest)
        tabs = (REPO / "tabs/SadimTabs.sys.mjs").read_text(encoding="utf-8")
        self.assertIn('key.setAttribute("key", "W")', tabs)
        self.assertIn('"key_sadimWaslPanel"', tabs)

    def test_ask_once_and_no_mozilla_messages(self):
        # The first run asks for the default browser; nothing asks again, and Firefox's promos stay off.
        self.assertIs(self.prefs["browser.shell.checkDefaultBrowser"], False)
        self.assertIs(self.prefs["browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features"], False)
        self.assertIs(self.prefs["browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons"], False)
        for provider in ("onboarding", "cfr"):
            config = json.loads(self.prefs[f"browser.newtabpage.activity-stream.asrouter.providers.{provider}"])
            self.assertEqual(config["id"], provider)
            self.assertIs(config["enabled"], False, provider)

    def test_no_mozilla_service_promos(self):
        # Round 2, no Firefox branding (internal redesign notes): Mozilla's services stay out of sight.
        self.assertIs(self.prefs["browser.contentblocking.report.show_mobile_app"], False)
        self.assertIs(self.prefs["browser.urlbar.trustPanel.breachAlerts.featureGate"], False)
        self.assertIs(self.prefs["browser.urlbar.trustPanel.breachAlerts"], False)
        self.assertIs(self.prefs["identity.fxaccounts.toolbar.pxiToolbarEnabled"], False)
        self.assertIs(self.prefs["identity.fxaccounts.enabled"], False)
        self.assertIs(self.prefs["browser.preferences.moreFromMozilla"], False)
        # Empty, so Relay is not even "available" (LoginHelper OptInFeature): no Settings row.
        self.assertEqual(self.prefs["signon.firefoxRelay.feature"], "")
        for channel in ("release", "beta"):
            link = self.prefs[f"browser.backup.template.fallback-download.{channel}"]
            self.assertNotIn("firefox.com", link)
            self.assertTrue(link.startswith("https://sadim.saqrcorp.tech/"), link)

    def test_no_empty_bookmarks_toolbar(self):
        self.assertEqual(self.prefs["browser.toolbars.bookmarks.visibility"], "never")

    def test_no_static_default_or_pinned_tiles(self):
        # The default shortcuts are not a fixed list in this file: features/SadimDefaultSites.mjs writes them on the
        # default branch at each start, from the person's country (owner, 2026-12-21, row ص5), and its own test
        # (features/tests/defaultsites.test.mjs) holds the list. What this file must not do is ship a list of its own,
        # or a pinned tile, which would be ours in the person's list for good.
        self.assertEqual(self.prefs["browser.newtabpage.activity-stream.default.sites"], "")
        self.assertNotIn("browser.newtabpage.pinned", self.prefs)
        self.assertEqual(json.loads(self.prefs["sadim.newtab.siteLabels"]), {})
        self.assertFalse(self.prefs.get("browser.topsites.useRemoteSetting", True))
        self.assertFalse(self.prefs.get("browser.topsites.contile.enabled", True))
        sites = json.loads((REPO / "newtab/tippytop/sites.json").read_text(encoding="utf-8"))
        self.assertFalse([s for s in sites if "aljazeera.net" in s["domains"]])

    def test_new_tab_hero(self):
        # Sadim's own new tab (owner, 2026-12-17; Rooms, 2026-12-19): the picture of the day and one sheet at the bottom,
        # headed by the plain mark (hideLogo false), with Today (the time and the weather), Where you left off once
        # there is something to resume and SShield once it has blocked something this week; the address field is the
        # search; shortcuts on, news off behind its column's offer.
        self.assertEqual(self.prefs["sadim.home.background"], "daily")
        self.assertIs(self.prefs["browser.newtabpage.activity-stream.hideLogo"], False)
        self.assertIs(self.prefs["sadim.home.clock"], True)
        self.assertIs(self.prefs["sadim.home.weather"], True)
        # On by default (owner, 2026-12-21: "خلي ال shortcuts في ال new tab شغالة by default")
        self.assertIs(self.prefs["browser.newtabpage.activity-stream.feeds.topsites"], True)
        self.assertIs(self.prefs["sadim.home.news"], True)
        self.assertIs(self.prefs["sadim.home.news.offer"], True)
        self.assertIs(self.prefs["sadim.home.resume"], True)
        # SShield's card counts this week by default; clearing history clears the count unless unticked
        # (owner, 2026-12-17; patches/0168).
        self.assertEqual(self.prefs["sadim.home.shield.period"], "week")
        self.assertIs(self.prefs["privacy.clearHistory.sadimShieldCount"], True)
        self.assertIs(self.prefs["privacy.clearOnShutdown_v2.sadimShieldCount"], True)
        self.assertEqual(self.prefs["sadim.shield.server"], "https://sadim-shield.sqr.workers.dev/")
        self.assertIs(self.prefs["sadim.home.shield"], True)
        self.assertNotIn("sadim.home.stats", self.prefs)
        self.assertEqual(self.prefs["sadim.home.city"], "")

    def test_dns_over_https_only_from_settings(self):
        # Off, and Mozilla's regional rollout cannot turn it on (internal audit notes S7).
        self.assertEqual(self.prefs["network.trr.mode"], 0)
        self.assertIs(self.prefs["doh-rollout.enabled"], False)

    def test_no_network_geolocation(self):
        # No Wi-Fi networks posted to a location service Sadim has no key for (S8).
        self.assertEqual(self.prefs["geo.provider.network.url"], "")

    def test_first_run_installs_no_language_pack(self):
        # Firefox's welcome page would download the system's language pack and switch to it without asking;
        # Sadim offers it on its own bar, installed only on a press (docs/AUDIT-STABILITY-2026-12.md S-L2).
        self.assertIs(self.prefs["intl.multilingual.aboutWelcome.languageMismatchEnabled"], False)

    def test_no_region_lookup(self):
        self.assertEqual(self.prefs["browser.region.network.url"], "")
        self.assertIs(self.prefs["browser.region.update.enabled"], False)

    def test_space_switch_moves_the_page(self):
        # A space switch arrives on the panels' micro spring (tabs/SadimSpaces.sys.mjs arrive, dev1 2026-12-20; the
        # leaving half went in the owner's review the same day); off, it is the instant hide and show it was. The read
        # falls back to true, so the pref must exist or turning it off would stop working without anything failing.
        self.assertIs(self.prefs["sadim.spaces.motion"], True)

    def test_scrolling_feels_like_zen(self):
        # Zen's own set (zen-browser/desktop, prefs/fastfox/smoothscroll.yaml at 74e8945), applied in dev1 on
        # 2026-12-20. Zen sets them only off macOS; this file has no per-platform branch, so they are on everywhere.
        self.assertIs(self.prefs["general.smoothScroll.msdPhysics.enabled"], True)
        # The two weightings are strings in the file: Firefox's prefs parser has no float literal, so an unquoted
        # 0.15 is a parse error and the line is dropped (baf3281; Mozilla declares them the same way in all.js).
        for name, value in {
            "general.smoothScroll.currentVelocityWeighting": "0.15",
            "general.smoothScroll.stopDecelerationWeighting": "0.6",
            "general.smoothScroll.mouseWheel.durationMinMS": 80,
            "general.smoothScroll.msdPhysics.continuousMotionMaxDeltaMS": 12,
            "general.smoothScroll.msdPhysics.motionBeginSpringConstant": 600,
            "general.smoothScroll.msdPhysics.regularSpringConstant": 650,
            "general.smoothScroll.msdPhysics.slowdownMinDeltaMS": 25,
            "general.smoothScroll.msdPhysics.slowdownSpringConstant": 250,
            "mousewheel.min_line_scroll_amount": 10,
            "mousewheel.default.delta_multiplier_y": 200,
        }.items():
            self.assertEqual(self.prefs[name], value, name)

    def test_no_autoplay_and_no_serial_port(self):
        # The audit inventory applied in dev1 (2026-12-20): no page starts sound on its own, no page reaches a serial
        # device, and a referrer that leaves for another origin carries the origin only.
        self.assertEqual(self.prefs["media.autoplay.default"], 5)
        self.assertIs(self.prefs["dom.webserial.enabled"], False)
        self.assertIs(self.prefs["dom.webserial.gated"], True)
        self.assertEqual(self.prefs["network.http.referer.XOriginTrimmingPolicy"], 2)

    def test_unloaded_tabs_and_compact_density(self):
        # internal browser-ux-feedback notes, A4 and B1.
        self.assertIs(self.prefs["browser.tabs.fadeOutUnloadedTabs"], True)
        self.assertIs(self.prefs["browser.compactmode.show"], True)
    def test_no_connection_before_the_person_asks(self):
        # Nothing is fetched, resolved or connected ahead of the page the person opened: no speculative connect on
        # a hovered link or a typed address, no rel=prefetch/dns-prefetch, no preconnect from 103 Early Hints, no
        # 0-RTT flight that a server cannot tell from a repeat, and no root certificate trusted because the machine
        # has it. LibreWolf 162.0.1-1 turns the same ones off; docs/NETWORK.md records what a fresh profile contacts,
        # and these are the requests that then never leave it.
        for name, value in {
            "network.http.speculative-parallel-limit": 0,
            "network.prefetch-next": False,
            "network.dns.disablePrefetch": True,
            "network.dns.disablePrefetchFromHTTPS": True,
            "network.early-hints.preconnect.enabled": False,
            "network.early-hints.preconnect.max_connections": 0,
            "network.IDN_show_punycode": True,
            "network.ssl_tokens_cache_persistence": False,
            "security.tls.enable_0rtt_data": False,
            "network.http.http3.enable_0rtt": False,
            "security.tls.version.enable-deprecated": False,
            "security.enterprise_roots.enabled": False,
            "security.certerrors.mitm.auto_enable_enterprise_roots": False,
        }.items():
            self.assertEqual(self.prefs[name], value, name)

    def test_fingerprinting_protection_on_at_first_start(self):
        # Settings' "Fingerprinting protection" is on in a fresh profile (the owner's word, 2026-12-20; it shipped off from
        # 2026-12-18). It only adds targets to Firefox's own protection, never takes one away, and the module writes
        # them on the default branch so nothing lands in the profile's prefs.js
        # (components/sadimshield/SadimShieldFingerprinting.sys.mjs, docs/SHIELD.md 13).
        self.assertIs(self.prefs["sadim.shield.fingerprinting"], True)



def ftl_ids(locale):
    text = (REPO / f"l10n/{locale}/browser/browser/sadim/firstrun.ftl").read_text(encoding="utf-8")
    return set(re.findall(r"^([a-z][a-z0-9-]*)\s*=", text, re.M))


def string_ids(node):
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "string_id":
                yield value
            else:
                yield from string_ids(value)
    elif isinstance(node, list):
        for value in node:
            yield from string_ids(value)


class FirstRunWelcome(unittest.TestCase):
    # Round 3 (internal redesign notes, internal welcome notes): one decision per screen, every step
    # skippable, nothing ticked on the user's behalf, the default browser asked once.
    @classmethod
    def setUpClass(cls):
        cls.screens = json.loads((REPO / "settings/firstrun.json").read_text(encoding="utf-8"))
        cls.by_id = {s["id"]: s["content"] for s in cls.screens}

    def test_every_step_can_be_skipped(self):
        for screen in self.screens[:-1]:
            content = screen["content"]
            self.assertIs(content["secondary_button_top"]["action"].get("dismiss"), True, screen["id"])
            self.assertEqual(content["secondary_button_top"]["label"]["string_id"], "sadim-firstrun-skip-setup")

    def test_a_step_asks_to_skip_once(self):
        # 2026-12-20: every screen carried two skips, "Skip" under Continue and "Skip setup" inside the card, so one
        # screen asked the same question twice. The one under Continue is gone; this fails if a second one comes back,
        # whichever key it is put under.
        for screen in self.screens:
            labels = [
                control.get("label", {}).get("string_id")
                for key, control in screen["content"].items()
                if key.endswith("button") and isinstance(control, dict)
            ]
            skips = [label for label in labels if label in ("sadim-firstrun-skip", "sadim-firstrun-skip-setup")]
            self.assertEqual(len(skips), len(set(skips)), f"{screen['id']} asks to skip twice: {skips}")
            self.assertNotIn("sadim-firstrun-skip", skips, f"{screen['id']} still carries the removed second skip")

    def test_nothing_ticked_for_the_user(self):
        # Single choices start on the setting a fresh profile already has; no checkbox or multi-select tile.
        defaults = {"sidebar.verticalTabs": False, "sadim.shield.level": "standard"}
        for screen in self.screens:
            tiles = screen["content"].get("tiles") or []
            for tile in tiles if isinstance(tiles, list) else [tiles]:
                self.assertNotIn(tile["type"], ("multiselect", "checkbox"), screen["id"])
                if tile["type"] != "single-select" or screen["id"].startswith("SADIM_FIRSTRUN_LANGUAGE"):
                    continue
                chosen = {d["id"]: d for d in tile["data"]}[tile["selected"]]
                pref = chosen["action"]["data"]["pref"]
                self.assertEqual(defaults[pref["name"]], pref["value"], screen["id"])

    def test_the_language_step_sets_the_interface_and_the_page_language(self):
        # Owner's words were that the switch in Settings makes the first-run one a duplicate; it stays because a
        # first run has no readable interface yet, but half a switch is a defect (2026-12-21): choosing Arabic set
        # intl.locale.requested and left intl.accept_languages at the system's, so the interface was Arabic and pages
        # were asked for in English. Each tile sets both, in that order.
        languages = [s for s in self.screens if s["id"].startswith("SADIM_FIRSTRUN_LANGUAGE")]
        self.assertEqual(len(languages), 2)
        for screen in languages:
            for tile in screen["content"]["tiles"]:
                for item in tile["data"]:
                    action = item["action"]
                    self.assertEqual(action["type"], "MULTI_ACTION", screen["id"])
                    self.assertIs(action["data"]["orderedExecution"], True, screen["id"])
                    prefs = [a["data"]["pref"] for a in action["data"]["actions"] if a["type"] == "SET_PREF"]
                    self.assertEqual([p["name"] for p in prefs], ["intl.locale.requested", "intl.accept_languages"], item["id"])
                    self.assertEqual(prefs[0]["value"], item["id"] if item["id"] == "ar" else "en-US", item["id"])
                    self.assertTrue(prefs[1]["value"].startswith(prefs[0]["value"]), item["id"])

    def test_default_browser_asked_once(self):
        asking = [s for s in self.screens if "SET_DEFAULT_BROWSER" in json.dumps(s)]
        self.assertEqual([s["id"] for s in asking], ["SADIM_FIRSTRUN_DEFAULT"])
        self.assertEqual(asking[0]["targeting"], "!isDefaultBrowser")

    def test_import_and_tab_layout_offered(self):
        self.assertEqual(self.by_id["SADIM_FIRSTRUN_IMPORT"]["tiles"]["type"], "migration-wizard")
        self.assertIs(self.by_id["SADIM_FIRSTRUN_IMPORT"]["migrate_close"]["action"]["navigate"], True)
        side = {d["id"]: d for d in self.by_id["SADIM_FIRSTRUN_TABS"]["tiles"][0]["data"]}["side"]
        self.assertIs(side["action"]["data"]["pref"]["value"], True)

    def test_last_screen_lands_on_new_tab_or_opens_wasl(self):
        last = self.screens[-1]["content"]
        self.assertIs(last["primary_button"]["action"]["dismiss"], True)
        self.assertNotIn("type", last["primary_button"]["action"])
        wasl = last["secondary_button"]["action"]
        self.assertEqual((wasl["type"], wasl["data"]), ("OPEN_SIDEBAR", "wasl_sadim-sidebar-action"))

    def test_saqr_id_sign_in_is_offered_and_can_be_skipped(self):
        # Sadim signs in to Saqr ID once for the whole browser. The screen only sets the trigger that
        # features/SadimSaqrId.sys.mjs watches (about:welcome writes any pref off its list under
        # "messaging-system-action."); the Wasl add-on then opens Saqr ID in the top window, unless it is private.
        content = self.by_id["SADIM_FIRSTRUN_SAQR_ID"]
        action = content["primary_button"]["action"]
        self.assertEqual(action["type"], "SET_PREF")
        self.assertIs(action["navigate"], True)
        pref = action["data"]["pref"]
        self.assertEqual(pref, {"name": "messaging-system-action.sadim.saqrid.signIn", "value": True})
        module = (REPO / "features/SadimSaqrId.sys.mjs").read_text(encoding="utf-8")
        self.assertIn(f'export const FIRST_RUN_PREF = "{pref["name"]}";', module)
        self.assertEqual(content["secondary_button_top"]["label"]["string_id"], "sadim-firstrun-skip-setup")
        self.assertNotIn("secondary_button", content, "the sign-in screen offers one skip, not two")
        ids = [s["id"] for s in self.screens]
        self.assertEqual(ids.index("SADIM_FIRSTRUN_SAQR_ID"), len(ids) - 2, "just before the last screen")

    def test_strings_in_both_languages(self):
        used = set(string_ids(self.screens))
        for locale in ("en-US", "ar"):
            self.assertFalse(used - ftl_ids(locale), locale)
        self.assertEqual(ftl_ids("en-US"), ftl_ids("ar"))

    def test_tor_shortcut_matches_its_key(self):
        # patches/0061: Alt+Shift+N on Linux and Windows, Cmd+Option+N on macOS.
        patch = (REPO / "patches/0061-sadim-tor-menu.patch").read_text(encoding="utf-8")
        self.assertIn('key="N" modifiers="alt,shift"', patch)
        for locale in ("en-US", "ar"):
            text = (REPO / f"l10n/{locale}/browser/browser/sadim/firstrun.ftl").read_text(encoding="utf-8")
            self.assertIn("Alt+Shift+N", text, locale)
            self.assertIn("Cmd+Option+N", text, locale)
            self.assertNotIn("Ctrl+Alt+N", text, locale)

    def test_art_and_shield_pref_allowed(self):
        for name in re.findall(r"sadim-art:([\w-]+\.svg)", json.dumps(self.screens)):
            self.assertTrue((REPO / "settings/firstrun-art" / name).is_file(), name)
        patch = (REPO / "patches/0024-firstrun-locale-pref.patch").read_text(encoding="utf-8")
        self.assertRegex(patch, r'(?m)^\+\s+"sadim.shield.level",')


if __name__ == "__main__":
    unittest.main()

    def test_device_and_document_apis_are_off(self):
        # Rows 34 and 36 of docs/improvements-inventory-2026-12-20.md, both buildable now: a new device API with its
        # own fingerprinting surface, and script inside a PDF.
        self.assertIs(self.prefs["dom.webgpu.enabled"], False)
        self.assertIs(self.prefs["pdfjs.enableScripting"], False)
