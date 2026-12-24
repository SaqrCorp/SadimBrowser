# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check a Sadim build's privacy defaults and the site panel's "This site" controls.

Starts the build in a fresh profile, serves a page with a script on two local
origins, and checks: the defaults in settings/prefs.js and Strict tracking
protection are in effect; the panel shows the section and one protection
area led by SShield, with tracking protection inside it and no Firefox
headline;
turning scripts off stops the page's script after the reload and leaves the
other origin alone; "forget this site" saves the session cookie rule; reset
removes every rule. Then the same panel in Arabic. Prints one line per check
and exits 1 if any fails.

Setup: as tests/privacy/blocking.py. A display is needed for the panel (Xvfb),
       and xdotool to park the pointer: on Xvfb without a window manager, a
       panel that opens under the pointer closes at once, stock Firefox's too.
Run:   DISPLAY=:73 .venv/bin/python tests/privacy/site_panel.py --binary /path/to/sadim/sadim
"""
import argparse, http.server, shutil, subprocess, sys, threading
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait
from selenium.common.exceptions import TimeoutException

PAGE = b"""<!doctype html><meta charset="utf-8"><title>no script ran</title>
<p id="out">static</p><script>document.title = "script ran";</script>"""
FAILED = []


def check(name, ok, detail=""):
    print(f"{'ok  ' if ok else 'FAIL'} {name}{': ' + str(detail) if detail != '' else ''}")
    if not ok:
        FAILED.append(name)


class Page(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(PAGE)

    def log_message(self, *args):
        pass


def chrome(d, script, *args):
    with d.context(d.CONTEXT_CHROME):
        return d.execute_script(script, *args)


def wait(d, cond, cap=15):
    try:
        WebDriverWait(d, cap, poll_frequency=0.2).until(lambda d: chrome(d, cond))
        return True
    except TimeoutException:
        return False


def open_shield(d):
    chrome(d, "gSadimShieldPanel.open(document.getElementById('sadim-shield-button'), null);")
    return wait(d, "return document.getElementById('sadim-shield-popup')?.state == 'open';")


def open_panel(d):
    if shutil.which("xdotool"):
        subprocess.run(["xdotool", "mousemove", "0", "0"], check=False)
    chrome(d, "gTrustPanelHandler.showPopup({});")
    return wait(d, "return document.getElementById('trustpanel-popup')?.state == 'open' && "
                   "!!document.getElementById('sadim-site-section');")


def click_toggle(d, id):
    chrome(d, f"document.getElementById('{id}').shadowRoot.querySelector('button').click();")


def start(args, locale):
    o = Options()
    o.binary_location = args.binary
    o.set_preference("intl.locale.requested", locale)
    return webdriver.Firefox(options=o, service=Service(args.geckodriver, service_args=["--allow-system-access"]))


def english(args, base, other):
    d = start(args, "en-US")
    try:
        prefs = chrome(d, """const p = Services.prefs; return {
            category: p.getStringPref('browser.contentblocking.category'),
            tracking: p.getBoolPref('privacy.trackingprotection.enabled'),
            cookies: p.getIntPref('network.cookie.cookieBehavior'),
            https: p.getBoolPref('dom.security.https_only_mode'),
            banners: p.getIntPref('cookiebanners.service.mode'),
            gpc: p.getBoolPref('privacy.globalprivacycontrol.enabled'),
            trr: [p.getIntPref('network.trr.mode'), p.getStringPref('network.trr.uri')]};""")
        check("Strict tracking protection", prefs["category"] == "strict" and prefs["tracking"], prefs["category"])
        check("Total Cookie Protection", prefs["cookies"] == 5, prefs["cookies"])
        check("HTTPS-Only, cookie banners rejected, GPC",
              prefs["https"] and prefs["banners"] == 1 and prefs["gpc"])
        check("DNS over HTTPS off, Quad9 offered", prefs["trr"] == [0, "https://dns.quad9.net/dns-query"], prefs["trr"])

        d.get(base)
        check("scripts run by default", d.title == "script ran", d.title)
        check("panel opens with the section", open_panel(d))
        # Firefox's own tracker count is hidden on the site panel while SShield is the counter there; the attribute
        # that hides it used to be written only when the shield's own panel opened, so opening the site chip first
        # left "0 Trackers blocked on this site" beside SShield's figure (measured, build 153.9.0.1a0, 2026-12-22).
        check("the site panel knows whether SShield is counting",
              chrome(d, """const p = document.getElementById('trustpanel-popup');
                  return p.hasAttribute('sadim-shield-on') == gSadimShieldPanel._blocking(gBrowser.selectedBrowser);"""))
        # One count on the page, and it is SShield's: its row stands where Firefox's tracker count was, and Firefox's
        # own count is not painted beside it (measured, build 153.9.0.1a0, 2026-12-22: 0 there, 2 on the button).
        count = chrome(d, """const section = document.getElementById('trustpanel-blocker-section');
            const own = document.getElementById('sadim-shield-blocker-count');
            const theirs = section.querySelector('label:not(#sadim-shield-blocker-count)');
            const painted = el => !!el && !el.hidden && getComputedStyle(el).display != 'none';
            return {blocking: gSadimShieldPanel._blocking(gBrowser.selectedBrowser),
                    own: painted(own), theirs: painted(theirs), text: own ? own.textContent : ''};""")
        check("one count in the site panel, and it is SShield's",
              count["own"] == count["blocking"] and not count["theirs"], count)
        state = chrome(d, """const q = id => document.getElementById(id);
            return {header: q('sadim-site-header').textContent, scripts: q('sadim-site-scripts').pressed,
                    https: q('sadim-site-https').pressed, forget: q('sadim-site-forget').pressed,
                    image: getComputedStyle(q('trustpanel-popup')).getPropertyValue('--trustpanel-image-legacy'),
                    headline: getComputedStyle(q('trustpanel-header').parentNode.parentNode).display,
                    area: q('sadim-shield-section') && !q('sadim-shield-section').hidden,
                    etp: q('trustpanel-toggle-section').parentNode.id,
                    etpLabel: q('trustpanel-etp-label').textContent,
                    etpHint: q('trustpanel-etp-description').textContent};""")
        check("section header", state["header"] == "This site", state["header"])
        check("toggles start on, on, off", [state["scripts"], state["https"], state["forget"]] == [True, True, False])
        # A row takes the height of its wrapped description: the Scripts description wraps to two lines and ran into
        # the "Secure connection only" row below it (measured, build 153.9.0.1a0, 2026-12-22). The number is how far
        # the description's bottom edge runs past its row's bottom edge; 0 or less means it is inside.
        rows = chrome(d, """return ['sadim-site-scripts', 'sadim-site-https', 'sadim-site-forget'].map(id => {
            const row = document.getElementById(id);
            const desc = row.shadowRoot.querySelector('.description');
            const box = row.getBoundingClientRect();
            return {id, overflow: Math.round(desc.getBoundingClientRect().bottom - box.bottom),
                    row: Math.round(box.height), desc: desc.scrollHeight};
        });""")
        # The detail carries the numbers, because a failure here is usually read by someone without the build: how far
        # the description runs past its row, the row's height, and the description's scrollHeight.
        check("each site row takes its description's height", all(row["overflow"] <= 0 for row in rows),
              "; ".join(f'{row["id"]}: description runs {row["overflow"]}px past the row '
                        f'(row {row["row"]}px, description scrollHeight {row["desc"]}px)' for row in rows))
        check("Saqr shield instead of the mascot", "sadim/privacy/shield" in state["image"], state["image"])
        check("no \"Sadim is protecting you\" headline", state["headline"] == "none", state["headline"])
        # The split (owner, 2026-12-21, his item 6): the shield has its own panel, so the site panel no longer carries
        # SShield's area, and Firefox's tracking protection stays where Firefox put it and refreshes it there.
        check("the site panel has no shield area",
              not chrome(d, "return document.getElementById('trustpanel-popup')"
                            ".contains(document.getElementById('sadim-shield-section'));"))
        check("tracking protection stays in the site panel",
              state["etp"] == "trustpanel-popup-mainView", state["etp"])
        check("tracking protection is a quiet row with the hint once",
              state["etpLabel"] == "Tracking protection"
              and state["etpHint"] == "If something looks broken on this site, try turning off protections.",
              [state["etpLabel"], state["etpHint"]])

        # The shield's own panel, opened by the S-pill: the site's name, the switch, one status line, the rest one
        # disclosure down, and the line about a broken site.
        check("the shield panel opens from its button", open_shield(d))
        # A panel whose content is a panelview has no box until PanelMultiView shows its main view; opened directly it
        # reached state=open at 2x2 px with its content built and painted nothing (measured, build 153.9.0.1a0,
        # 2026-12-22).
        box = chrome(d, """const p = document.getElementById('sadim-shield-popup');
            const r = p.getBoundingClientRect();
            return [r.width, r.height, p.scrollHeight,
                    getComputedStyle(document.getElementById('sadim-shield-popup-mainView')).visibility];""")
        check("the shield panel has a box", box[0] > 300 and box[1] > 100 and box[2] > 100, box)
        check("its main view is visible, not collapsed", box[3] == "visible", box[3])
        shield = chrome(d, """const q = id => document.getElementById(id);
            return {host: q('sadim-shield-popup-host').textContent,
                    site: !!q('sadim-shield-site') && !q('sadim-shield-site').hidden,
                    advancedClosed: q('sadim-shield-advanced-box').hidden,
                    hint: q('sadim-shield-popup-hint').textContent,
                    inSitePanel: q('trustpanel-popup').contains(q('sadim-shield-section'))};""")
        check("it names the site", shield["host"] == "example.test", shield["host"])
        check("the switch for this site is there", shield["site"])
        check("advanced options start closed", shield["advancedClosed"])
        check("the shield area is not in the site panel", not shield["inSitePanel"])
        check("the broken-site line is there", "turn" in shield["hint"], shield["hint"])
        chrome(d, "document.getElementById('sadim-shield-advanced').click();")
        check("advanced options open", not chrome(d, "return document.getElementById('sadim-shield-advanced-box').hidden;"))
        chrome(d, "document.getElementById('sadim-shield-popup-close').click();")

        click_toggle(d, "sadim-site-scripts")
        check("scripts off after reload", wait(d, "return gBrowser.selectedBrowser.contentTitle == 'no script ran';"))
        d.get(other)
        check("other origin keeps scripts", d.title == "script ran", d.title)

        d.get(base)
        open_panel(d)
        click_toggle(d, "sadim-site-forget")
        cookie = chrome(d, "return Services.perms.testExactPermissionFromPrincipal(gBrowser.contentPrincipal, 'cookie');")
        check("forget this site saves the session rule", cookie == 8, cookie)
        check("status is announced", wait(d, "return document.getElementById('sadim-site-status').textContent != '';"))

        chrome(d, "document.getElementById('sadim-site-reset').doCommand();")
        check("reset reloads with scripts", wait(d, "return gBrowser.selectedBrowser.contentTitle == 'script ran';"))
        left = chrome(d, """const p = gBrowser.contentPrincipal;
            return ['sadim-javascript', 'cookie'].map(t => Services.perms.testExactPermissionFromPrincipal(p, t));""")
        check("reset removes the rules", left == [0, 0], left)
    finally:
        d.quit()


def arabic(args, base):
    d = start(args, "ar")
    try:
        d.get(base)
        check("Arabic panel opens", open_panel(d))
        wait(d, "return document.getElementById('sadim-site-header').textContent != '' && "
                "document.getElementById('trustpanel-etp-label').textContent != '';")
        text = chrome(d, """return [document.getElementById('sadim-site-header').textContent,
                                    document.getElementById('trustpanel-etp-label').textContent,
                                    getComputedStyle(document.getElementById('trustpanel-popup')).direction,
                                    getComputedStyle(document.getElementById('trustpanel-header').parentNode.parentNode).display];""")
        check("Arabic section header", text[0] == "هذا الموقع", text[0])
        check("Arabic tracking protection row", text[1] == "الحماية من التتبع", text[1])
        check("panel is right to left", text[2] == "rtl", text[2])
        check("no Arabic headline either", text[3] == "none", text[3])
    finally:
        d.quit()


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--binary", required=True)
    ap.add_argument("--geckodriver", default="geckodriver")
    args = ap.parse_args()
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Page)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_address[1]
    # Two origins on one server: 127.0.0.1 and localhost. Local addresses are not upgraded to HTTPS.
    base, other = f"http://127.0.0.1:{port}/", f"http://localhost:{port}/"
    try:
        english(args, base, other)
        arabic(args, base)
    finally:
        server.shutdown()
    sys.exit(1 if FAILED else 0)


if __name__ == "__main__":
    main()
