# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check SShield in a real Sadim build, end to end.

Serves a small web (news.test, ads.test, track.test and the rest, all on this
machine through network.dns.localDomains) and an SShield server over https with
bundles signed by the TEST key. Then, in a fresh profile:

  1. SShield downloads, verifies and installs bundle 1 with no restart.
  2. On news.test: an ad script and a tracking pixel never reach the server; a
     script with a stand-in runs the stand-in; a tracking parameter is removed
     from a request; plain and procedural hiding rules hide their elements;
     a scriptlet runs in the page's own world.
  3. A page named by an ad rule still opens; a page named by a harmful-sites
     rule is stopped with a warning page.
  4. The site panel shows the SShield section and what it stopped by category.
  5. The switch pauses SShield on the site for an hour and asks whether the site
     works now; "No" turns SShield back on. "Keep SShield off" keeps it off.
  6. Bundle 2 is installed while the browser runs and its new rule applies.
  7. An emergency rule applies within one check; an empty emergency file
     withdraws it.
  8. A bundle signed by another key, one whose list is longer than it says
     and one whose list does not match its hash are refused, each is
     recorded with its reason, and the lists in use stay.
  9. Settings, Privacy and Security shows the SShield group.
 10. A page on a dangerous list (phish.test, the fixture domain) gets the
     deceptive-site page with SShield's words; a script from it on another
     page loads with no warning page; "Continue anyway" opens it and keeps it
     open for the session; Settings' "Warn me about dangerous sites" off lets
     another listed site open.

Prints one line per check and exits 1 if any fails.

Setup: python3 -m venv .venv && .venv/bin/pip install -r tests/bench/requirements.txt,
       geckodriver 0.37.1 (docs/DEPENDENCIES.md), Node 24, openssl, Xvfb and xdotool.
Run:   DISPLAY=:73 .venv/bin/python tests/shield/smoke.py --binary engine/obj-dev/dist/bin/sadim
"""
import argparse, http.server, json, shutil, socketserver, ssl, subprocess, sys, tempfile, threading, time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait
from selenium.common.exceptions import TimeoutException

REPO = Path(__file__).resolve().parents[2]
HOSTS = ["news.test", "ads.test", "ads2.test", "track.test", "stand.test", "adpage.test", "bad.test",
         "urgent.test", "shield.test", "phish.test", "phish2.test"]
FAILED = []
SEEN = []  # (host, path) of every request the web server answered

ADS = """! Title: Test ads
||ads.test^$third-party
||adpage.test^
||stand.test^$script,redirect=noop.js
$removeparam=utm_source
news.test##.ad-box
news.test##div:has-text(Sponsored)
news.test##+js(set-constant, shieldTest, 42)
news.test##+js(fn-mark, shieldFn, 7)
"""
TRACKERS = "! Title: Test trackers\n||track.test^\n"
HARMFUL = "! Title: Test harmful\n||bad.test^\n"
# A dangerous list: hosts, as shield/tools/dangerous.mjs writes them.
DANGEROUS = "# Test dangerous sites\nphish.test\nphish2.test\n"
# The stand-ins and scriptlets the lists name, in adblock-rust's format.
RESOURCES = json.dumps([
    {"name": "noop.js", "aliases": ["noopjs"], "kind": {"mime": "application/javascript"},
     "content": "d2luZG93LnN0YW5kSW4gPSAxOw=="},  # window.standIn = 1;
    {"name": "set-constant.js", "aliases": ["set.js"], "kind": "template",
     # window['{{1}}'] = '{{2}}';
     "content": "d2luZG93Wyd7ezF9fSddID0gJ3t7Mn19Jzs="},
    # A uAssets-style scriptlet: a function with a helper class, sharing scriptletGlobals.
    {"name": "glob-helper.fn", "kind": {"mime": "fn/javascript"}, "content": "Y2xhc3MgR2xvYkhlbHBlciB7IHN0YXRpYyBtYXJrKCkgeyBzY3JpcHRsZXRHbG9iYWxzLm1hcmtlZCA9IHRydWU7IHJldHVybiBzY3JpcHRsZXRHbG9iYWxzOyB9IH0="},
    {"name": "fn-mark.js", "kind": {"mime": "application/javascript"}, "dependencies": ["glob-helper.fn"],
     "content": "ZnVuY3Rpb24gZm5NYXJrKG5hbWUsIHZhbHVlKSB7IHdpbmRvd1tuYW1lXSA9IEdsb2JIZWxwZXIubWFyaygpLm1hcmtlZCA/IHZhbHVlIDogJ25vJzsgfQ=="},
])
CANARIES = {"block": [{"url": "http://ads.test/ad.js", "source": "http://news.test/", "type": "script"}],
            "allow": [{"url": "http://news.test/", "source": "http://news.test/", "type": "document"}]}

PAGES = {
    "news.test/": """<!doctype html><meta charset="utf-8"><title>news</title>
<div class="ad-box" id="adbox">ad</div>
<div id="sponsored"><span>Sponsored</span></div>
<div id="story">Story</div>
<script src="http://ads.test/ad.js"></script>
<img src="http://track.test/p.gif">
<script src="http://stand.test/lib.js"></script>
<script>window.done = 1;</script>""",
    "news.test/two": """<!doctype html><title>two</title>
<script src="http://ads2.test/x.js"></script><script src="http://urgent.test/u.js"></script>
<script>window.done = 1;</script>""",
    "ads.test/ad.js": "window.adRan = 1;",
    "ads2.test/x.js": "window.ads2Ran = 1;",
    "urgent.test/u.js": "window.urgentRan = 1;",
    "stand.test/lib.js": "window.libReal = 1;",
    "adpage.test/": "<!doctype html><title>ad page</title>",
    "bad.test/": "<!doctype html><title>bad page</title>",
    "phish.test/": "<!doctype html><title>phish page</title>",
    "phish2.test/": "<!doctype html><title>phish2 page</title>",
    "phish.test/p.js": "window.phishRan = 1;",
    "news.test/three": """<!doctype html><title>three</title>
<script src="http://phish.test/p.js"></script><script>window.done = 1;</script>""",
}


def check(name, ok, detail=""):
    print(f"{'ok  ' if ok else 'FAIL'} {name}{': ' + str(detail) if detail != '' else ''}", flush=True)
    if not ok:
        FAILED.append(name)


class Web(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        host = self.headers.get("Host", "").split(":")[0]
        SEEN.append((host, self.path))
        path = self.path.split("?")[0]
        body = PAGES.get(host + path)
        if body is None and path.endswith(".gif"):
            body, kind = "", "image/gif"
        else:
            kind = "text/javascript" if path.endswith(".js") else "text/html; charset=utf-8"
        if body is None:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, *args):
        pass


class Threading(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def serve_files(root, cert, key):
    class Files(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=root, **kw)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def log_message(self, *args):
            pass

    server = Threading(("127.0.0.1", 0), Files)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    server.socket = ctx.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server.server_address[1]


def node(script):
    """Run a module script with the repository's tools; returns its stdout."""
    return subprocess.run(["node", "--input-type=module", "-e", script], cwd=REPO, check=True,
                          capture_output=True, text=True).stdout


def publish_bundle(site, lists, serial, key="test", corrupt=None):
    """Build, sign and publish a bundle into site/shield/. corrupt="longer" adds
    a line to every file; corrupt="same" changes one byte and keeps the size."""
    sources = [{"id": i, "title": f"Test {i}", "category": c, "trusted": False, "source": "https://lists.example/",
                "licence": "CC0-1.0", "licenceUrl": "https://lists.example/licence",
                **({"entries": "hosts"} if c == "dangerous" else {})} for i, c, _ in lists]
    texts = {i: t for i, _, t in lists}
    node(f"""
import {{ buildManifest }} from "./shield/tools/build.mjs";
import {{ signPayload, testPrivateKey }} from "./shield/tools/sign.mjs";
import {{ generateKeyPairSync }} from "node:crypto";
import {{ mkdirSync, writeFileSync }} from "node:fs";
const out = {json.dumps(str(site / "shield"))};
const {{ manifest, files }} = buildManifest({{
  sources: {json.dumps(sources)}, texts: new Map(Object.entries({json.dumps(texts)})),
  resources: {json.dumps(RESOURCES)}, canaries: {json.dumps(CANARIES)}, serial: {serial} }});
mkdirSync(out + "/files", {{ recursive: true }});
for (const e of [...manifest.lists, manifest.resources]) {{
  writeFileSync(out + "/" + e.path, {CORRUPT[corrupt]});
}}
const key = {json.dumps(key)} == "test" ? testPrivateKey() : generateKeyPairSync("ed25519").privateKey;
writeFileSync(out + "/manifest.json", signPayload(key, manifest));
""")


CORRUPT = {
    None: "files.get(e.sha256)",
    "longer": "files.get(e.sha256) + '\\n! changed'",
    "same": "files.get(e.sha256).replace('a', 'b')",
}


def publish_emergency(site, serial, rules):
    entries = [{"rule": r, "reason": {"en": "Test", "ar": "اختبار"}} for r in rules]
    node(f"""
import {{ buildEmergency }} from "./shield/tools/emergency.mjs";
import {{ signPayload, testPrivateKey }} from "./shield/tools/sign.mjs";
import {{ writeFileSync }} from "node:fs";
writeFileSync({json.dumps(str(site / "shield" / "emergency.json"))},
  signPayload(testPrivateKey(), buildEmergency({json.dumps(entries)}, {{ serial: {serial} }})));
""")


def chrome(d, script, *args):
    with d.context(d.CONTEXT_CHROME):
        return d.execute_script(script, *args)


def chrome_async(d, script, *args):
    with d.context(d.CONTEXT_CHROME):
        return d.execute_async_script(script, *args)


def wait(d, cond, cap=15):
    try:
        WebDriverWait(d, cap, poll_frequency=0.2).until(lambda d: chrome(d, cond))
        return True
    except TimeoutException:
        return False


SHIELD = "const { SadimShield } = ChromeUtils.importESModule('moz-src:///browser/components/sadimshield/SadimShield.sys.mjs');"


def check_now(d):
    """Settings' Check now; returns the status after it, with the error if any."""
    return chrome_async(d, SHIELD + """const done = arguments[arguments.length - 1];
        SadimShield.checkNow().then(r => ({ok: true}), e => ({ok: false, error: String(e.message || e)}))
          .then(r => SadimShield.status().then(s => done({...r, ...s})));""")


def load(d, url):
    d.get(url)
    WebDriverWait(d, 15).until(lambda d: d.execute_script("return window.done === 1"))


def seen(host, path=None):
    return [p for h, p in SEEN if h == host and (path is None or p.startswith(path))]


def open_panel(d):
    if shutil.which("xdotool"):
        subprocess.run(["xdotool", "mousemove", "0", "0"], check=False)
    # Anchored to the SShield button, as its click does; the site information button shows the same area.
    chrome(d, "gTrustPanelHandler.showPopup({ anchor: document.getElementById('sadim-shield-button') });")
    return wait(d, "return document.getElementById('trustpanel-popup')?.state == 'open' && "
                   "!document.getElementById('sadim-shield-section')?.hidden;")


def close_panel(d):
    chrome(d, "PanelMultiView.hidePopup(document.getElementById('trustpanel-popup'));")
    wait(d, "return document.getElementById('trustpanel-popup')?.state == 'closed';")


def run(args):
    tmp = Path(tempfile.mkdtemp(prefix="shield-smoke-"))
    site = tmp / "site"
    (site / "shield").mkdir(parents=True)
    subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
                    "-keyout", tmp / "key.pem", "-out", tmp / "cert.pem", "-days", "1", "-subj", "/CN=shield.test"],
                   check=True, capture_output=True)
    web = Threading(("127.0.0.1", 0), Web)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    port = web.server_address[1]
    tls_port = serve_files(str(site), str(tmp / "cert.pem"), str(tmp / "key.pem"))
    base = f"http://news.test:{port}"
    for k in list(PAGES):
        PAGES[k] = PAGES[k].replace(".test/", f".test:{port}/")

    lists1 = [("ads", "ads", ADS), ("trackers", "trackers", TRACKERS), ("harmful", "harmful", HARMFUL),
              ("phish", "dangerous", DANGEROUS)]
    publish_bundle(site, lists1, 1)
    publish_emergency(site, 1, [])

    o = Options()
    o.binary_location = args.binary
    o.accept_insecure_certs = True  # the SShield server's certificate is self-signed
    o.set_preference("intl.locale.requested", "en-US")
    o.set_preference("network.dns.localDomains", ",".join(HOSTS))
    o.set_preference("dom.security.https_only_mode", False)
    o.set_preference("sadim.shield.server", "")  # set below, once certificates are accepted
    d = webdriver.Firefox(options=o, service=Service(args.geckodriver, service_args=["--allow-system-access"]))
    try:
        chrome(d, f"""Services.prefs.setBoolPref('sadim.shield.testKey', true);
                      Services.prefs.setStringPref('sadim.shield.server', 'https://shield.test:{tls_port}/shield/');""")
        s = check_now(d)
        check("bundle 1 installs without a restart", s["ok"] and s["serial"] == 1 and len(s["lists"]) == 4, s)

        # 2. A page with every kind of rule.
        load(d, base + "/")
        check("an ad script never reaches its server", not seen("ads.test"), seen("ads.test"))
        check("a tracking pixel never reaches its server", not seen("track.test"), seen("track.test"))
        check("the ad script did not run", d.execute_script("return window.adRan") is None)
        check("a stand-in answers a script without a request",
              not seen("stand.test") and d.execute_script("return [window.libReal, window.standIn]") == [None, 1],
              [seen("stand.test"), d.execute_script("return [window.libReal, window.standIn]")])
        WebDriverWait(d, 5).until(lambda d: not d.execute_script(
            "return getComputedStyle(document.getElementById('sponsored')).display != 'none'"))
        hidden = d.execute_script("""const shown = id => getComputedStyle(document.getElementById(id)).display != 'none';
            return {adbox: shown('adbox'), sponsored: shown('sponsored'), story: shown('story')};""")
        check("plain and procedural hiding rules hide only their elements",
              hidden == {"adbox": False, "sponsored": False, "story": True}, hidden)
        check("a scriptlet runs in the page's world", d.execute_script("return window.shieldTest") == "42",
              d.execute_script("return window.shieldTest"))
        check("a function scriptlet runs with its helper and scriptletGlobals",
              d.execute_script("return window.shieldFn") == "7", d.execute_script("return window.shieldFn"))

        # A rule with no type removes the parameter from pages, frames and XHR
        # (as in uBlock Origin), so a link with it opens without it.
        d.get(base + "/two?utm_source=mail&id=1")
        check("a tracking parameter is removed from a page address",
              seen("news.test", "/two") == ["/two?id=1"] and d.current_url.endswith("/two?id=1"),
              [seen("news.test", "/two"), d.current_url])
        load(d, base + "/")

        # 4. The site panel.
        check("the site panel shows SShield", open_panel(d))
        panel = chrome(d, """const q = id => document.getElementById(id);
            const count = c => q('sadim-shield-counts').querySelector(`[data-category=${c}]`);
            return {pressed: q('sadim-shield-site').pressed, ads: !count('ads').hidden,
                    trackers: !count('trackers').hidden, adsText: count('ads').lastElementChild.textContent,
                    hosts: [...q('sadim-shield-hosts').children].map(li => li.textContent),
                    status: q('sadim-shield-note').getAttribute('data-l10n-id'),
                    headline: getComputedStyle(q('trustpanel-graphic-section-text').parentNode).display,
                    etp: q('trustpanel-toggle-section').parentNode.id};""")
        check("the panel counts ads and trackers on this page",
              panel["pressed"] and panel["ads"] and panel["trackers"] and "ads.test" in panel["hosts"]
              and "track.test" in panel["hosts"], panel)
        check("one protection area: SShield's status line, no Firefox headline, tracking protection inside",
              panel["status"] == "sadim-shield-blocked" and panel["headline"] == "none"
              and panel["etp"] == "sadim-shield-section", panel)

        # 5. Pause, "working now?", keep off.
        before = len(seen("ads.test"))
        chrome(d, "document.getElementById('sadim-shield-site').shadowRoot.querySelector('button').click();")
        ok = wait(d, "return !!gBrowser.getNotificationBox(gBrowser.selectedBrowser)"
                     ".getNotificationWithValue('sadim-shield-working');")
        try:
            WebDriverWait(d, 15).until(lambda d: len(seen("ads.test")) > before)
            reloaded = True
        except TimeoutException:
            reloaded = False
        check("turning SShield off reloads the site without SShield", reloaded)
        check("a bar asks whether the site works now", ok)
        state = chrome(d, SHIELD + "return SadimShield.siteState(gBrowser.selectedBrowser.contentPrincipal);")
        check("the pause lasts about an hour", state["off"] and 3500e3 < state["until"] - time.time() * 1000 < 3601e3,
              state)
        after_pause = len(seen("ads.test"))
        chrome(d, """const n = gBrowser.getNotificationBox(gBrowser.selectedBrowser).getNotificationWithValue('sadim-shield-working');
                     n._buttons[1].disabled = false; n._buttons[1].click();""")
        ok = wait(d, SHIELD + "return !SadimShield.siteState(gBrowser.selectedBrowser.contentPrincipal).off;")
        WebDriverWait(d, 15).until(lambda d: d.execute_script("return window.done === 1"))
        time.sleep(0.5)
        check("\"No\" turns SShield back on and reloads", ok and len(seen("ads.test")) == after_pause,
              len(seen("ads.test")) - after_pause)

        chrome(d, SHIELD + "SadimShield.pauseSite(gBrowser.selectedBrowser.contentPrincipal);")
        open_panel(d)
        shown = chrome(d, "return !document.getElementById('sadim-shield-keep-off').hidden;")
        chrome(d, "document.getElementById('sadim-shield-keep-off').doCommand();")
        state = chrome(d, SHIELD + "return SadimShield.siteState(gBrowser.selectedBrowser.contentPrincipal);")
        note = chrome(d, "return document.getElementById('sadim-shield-note').getAttribute('data-l10n-id');")
        check("\"Keep SShield off\" keeps it off with no end", shown and state == {"off": True, "until": 0}
              and note == "sadim-shield-off-here", [shown, state, note])
        close_panel(d)
        chrome(d, SHIELD + "SadimShield.resumeSite(gBrowser.selectedBrowser.contentPrincipal);")

        # 3. Pages.
        d.get(f"http://adpage.test:{port}/")
        check("a page named by an ad rule still opens", d.title == "ad page", d.title)
        d.get(f"http://bad.test:{port}/")
        uri = chrome(d, "return gBrowser.selectedBrowser.documentURI.spec;")
        check("a harmful page is stopped with a warning page", not seen("bad.test") and uri.startswith("about:"),
              [uri, seen("bad.test")])

        # 6. A new bundle while the browser runs.
        load(d, base + "/two")
        check("before bundle 2, ads2.test loads", len(seen("ads2.test")) == 2, seen("ads2.test"))
        publish_bundle(site, [("ads", "ads", ADS + "||ads2.test^\n"), *lists1[1:]], 2)
        s = check_now(d)
        load(d, base + "/two")
        check("bundle 2 replaces bundle 1 in a running browser", s["serial"] == 2 and len(seen("ads2.test")) == 2,
              [s["serial"], seen("ads2.test")])

        # 7. Emergency rules.
        publish_emergency(site, 2, ["||urgent.test^"])
        s = check_now(d)
        load(d, base + "/two")
        urgent = len(seen("urgent.test"))
        check("an emergency rule applies within one check", s["emergencySerial"] == 2 and urgent == 3, [s, urgent])
        publish_emergency(site, 3, [])
        s = check_now(d)
        load(d, base + "/two")
        check("an empty emergency file withdraws it", s["emergencySerial"] == 3 and len(seen("urgent.test")) == 4,
              len(seen("urgent.test")))

        # 8. Refused bundles.
        publish_bundle(site, lists1, 3, key="other")
        s = check_now(d)
        check("a bundle signed by another key is refused", s["serial"] == 2 and s["lastError"], s["lastError"])
        publish_bundle(site, lists1, 3, corrupt="longer")
        s = check_now(d)
        check("a list longer than the manifest says is refused", s["serial"] == 2 and s["lastError"] == "too-large",
              s["lastError"])
        publish_bundle(site, lists1, 3, corrupt="same")
        s = check_now(d)
        load(d, base + "/two")
        check("a list that does not match its hash is refused, and bundle 2 stays",
              s["serial"] == 2 and s["lastError"] == "hash" and len(seen("ads2.test")) == 2,
              s["lastError"])
        history = chrome_async(d, SHIELD + "SadimShield.history().then(arguments[arguments.length - 1]);")
        kinds = [(h["kind"], h.get("serial") or h.get("reason")) for h in history]
        check("the update history keeps installs and refusals, newest first",
              kinds[:3] == [("refused", "hash"), ("refused", "too-large"), ("refused", "signature")]
              and ("bundle", 2) in kinds and ("emergency", 3) in kinds, kinds)

        # 9. Settings: the link the panel uses opens the group, drawn in full.
        chrome(d, "openPreferences('sadimShield');")
        labels = "return (() => {const doc = gBrowser.selectedBrowser.contentDocument;" \
                 "const g = doc?.querySelector('setting-group[groupid=sadimShield]');" \
                 "if (!g || g.hidden) return null;" \
                 "const l = [...g.querySelectorAll('moz-fieldset, moz-checkbox, moz-radio, moz-box-item, moz-box-button')]" \
                 ".map(e => e.label || e.getAttribute('label') || '');" \
                 "return l.length == 9 && l.every(Boolean) ? l : null;})()"
        ok = wait(d, labels.replace("return (", "return !!("))
        check("Settings shows the SShield group with every control labelled", ok, ok and chrome(d, labels))
        # Settings opened in a tab of its own; close it so the selected tab is the one WebDriver drives again.
        chrome(d, "if (gBrowser.selectedBrowser.currentURI.spec.startsWith('about:preferences'))"
                  " gBrowser.removeTab(gBrowser.selectedTab);")

        # 10. Dangerous sites.
        load(d, base + "/three")
        check("a script from a dangerous site loads with no warning page",
              d.execute_script("return window.phishRan") == 1 and d.title == "three",
              [d.execute_script("return window.phishRan"), d.title])
        def phish_pages():
            return [p for p in seen("phish.test") if p == "/"]
        d.get(f"http://phish.test:{port}/")
        uri = chrome(d, "return gBrowser.selectedBrowser.documentURI.spec;")
        try:
            WebDriverWait(d, 10).until(lambda d: d.execute_script(
                "return document.getElementById('errorTitleText')?.textContent") == "Dangerous site ahead")
            words = True
        except TimeoutException:
            words = False
        check("a dangerous page gets the deceptive-site page with SShield's words",
              not phish_pages() and "e=deceptiveBlocked" in uri and words,
              [uri, d.execute_script("return document.getElementById('errorTitleText')?.textContent")])
        report = d.execute_script("return document.getElementById('report_detection')?.href")
        check("the report link names the host only",
              report and report.endswith("site=phish.test") and "phish.test/" not in report, report)
        d.find_element("id", "seeDetailsButton").click()
        d.find_element("id", "ignore_warning_link").click()
        try:
            WebDriverWait(d, 15).until(lambda d: d.title == "phish page")
            opened = True
        except TimeoutException:
            opened = False
        check("\"Continue anyway\" opens the page", opened and len(phish_pages()) == 1, d.title)
        d.get(base + "/")
        d.get(f"http://phish.test:{port}/")
        check("the site stays open for the session", d.title == "phish page", d.title)
        chrome(d, "Services.prefs.setBoolPref('sadim.shield.dangerous', false);")
        def opens(d):
            d.get(f"http://phish2.test:{port}/")
            return d.title == "phish2 page"
        try:
            WebDriverWait(d, 15, poll_frequency=1).until(opens)
            off = True
        except TimeoutException:
            off = False
        check("with the warning off, a listed site opens", off, d.title)
    finally:
        d.quit()
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--binary", required=True)
    ap.add_argument("--geckodriver", default="geckodriver")
    run(ap.parse_args())
    print(f"{len(FAILED)} failed" if FAILED else "all checks passed")
    sys.exit(1 if FAILED else 0)


if __name__ == "__main__":
    main()
