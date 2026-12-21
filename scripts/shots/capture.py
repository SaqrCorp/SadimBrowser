#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Captures the site panel from a built Sadim, for site/assets/shots/shield-*.

  python3 scripts/shots/capture.py --binary <build>/sadim --out /tmp/shield [--lang en,ar] [--theme light,dark]
  python3 scripts/shots/capture.py --binary <build>/sadim --verify

Each run serves the fixture (scripts/shots/serve.py), starts Xvfb at 2732x1536 with xfwm4, opens a fresh profile
per language and scheme with layout.css.devPixelsPerPx=2 and no add-ons, loads https://news.example/ through the
fixture's proxy with its CA trusted, opens the site panel from the shield button, and crops the window to the panel:
the panel's own rect, 40 CSS px of chrome above it, 407x408 CSS. Saved as <name>-814.webp (814x816 device pixels)
and <name>-407.webp (one LANCZOS downscale). The rule and the check are in scripts/shots/README.md.

--verify reruns the three-blocked page (fixture/three/) and compares the crop with the committed
site/assets/shots/shield-en-light-814.webp, so the method is proven against a frame that already exists before a
new one is trusted. It prints the mean difference and exits 1 above MAX_DIFF.

Needs Xvfb, xfwm4, xdotool, scrot, openssl and Pillow.
"""

import argparse
import json
import os
import socket
import subprocess
import sys
import tempfile
import time

from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SHOTS = os.path.join(ROOT, "site", "assets", "shots")
WIDTH, HEIGHT = 2732, 1536
FRAME_W, FRAME_H = 407, 408
CHROME_ABOVE = 40  # CSS px of the window above the panel's top edge: the address bar the panel hangs from
MAX_DIFF = 24.0  # mean absolute difference against the 17 December frame, per channel

class Marionette:
    """The few Marionette commands a capture needs, over Marionette's own socket protocol."""

    def __init__(self, port, deadline=120):
        end = time.time() + deadline
        while True:
            try:
                self.sock = socket.create_connection(("127.0.0.1", port), timeout=5)
                break
            except OSError:
                if time.time() > end:
                    raise
                time.sleep(0.5)
        self.sock.settimeout(60)
        self.next_id = 0
        self._recv()
        self.command("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"moz:windowless": False}}})
        self.command("WebDriver:SetTimeouts", {"script": 150000})
        self.context = None

    def _recv(self):
        head = b""
        while not head.endswith(b":"):
            chunk = self.sock.recv(1)
            if not chunk:
                raise ConnectionError("Marionette closed the connection")
            head += chunk
        length = int(head[:-1])
        body = b""
        while len(body) < length:
            chunk = self.sock.recv(length - len(body))
            if not chunk:
                raise ConnectionError("Marionette closed the connection")
            body += chunk
        return json.loads(body)

    def command(self, name, params):
        self.next_id += 1
        data = json.dumps([0, self.next_id, name, params]).encode()
        self.sock.sendall(str(len(data)).encode() + b":" + data)
        reply = self._recv()
        if reply[2]:
            raise RuntimeError(f"{name}: {json.dumps(reply[2])[:1500]}")
        return reply[3]

    def run(self, script, *args, context="chrome"):
        if context != self.context:
            self.command("Marionette:SetContext", {"value": context})
            self.context = context
        if "resolve(" in script:
            script = "const resolve = arguments[arguments.length - 1];\n" + script
            result = self.command("WebDriver:ExecuteAsyncScript", {"script": script, "args": list(args)})
        else:
            result = self.command("WebDriver:ExecuteScript", {"script": script, "args": list(args)})
        return result.get("value") if isinstance(result, dict) else result

    def close(self):
        try:
            self.command("Marionette:Quit", {"flags": ["eForceQuit"]})
        except Exception:
            pass  # quitting closes the socket before Marionette replies
        self.sock.close()


SHIELD_ACTIVE = """
const { SadimShield } = ChromeUtils.importESModule("moz-src:///browser/components/sadimshield/SadimShield.sys.mjs");
return SadimShield.active;
"""

# Clears Marionette's remote-control stripes, then waits `n` frames so the capture is the window as painted.
# Timers, not requestAnimationFrame: an open panel can leave the window unpainted and rAF never fires.
SETTLE = """
let n = arguments[0] || 20;
const clear = () => {
  for (const win of Services.wm.getEnumerator("navigator:browser")) {
    win.document.documentElement.removeAttribute("remotecontrol");
  }
};
const tick = () => { clear(); if (--n <= 0) resolve(true); else setTimeout(tick, 40); };
tick();
// A window that is not painting never fires requestAnimationFrame; this timer is the way out.
setTimeout(() => resolve(true), 5000);
"""

# What SShield stopped on the page, and where the panel sits, for the record beside the frames.
PANEL = """
const { SadimShield } = ChromeUtils.importESModule("moz-src:///browser/components/sadimshield/SadimShield.sys.mjs");
const browser = gBrowser.selectedBrowser;
const record = SadimShield.record(browser);
const popup = document.getElementById("trustpanel-popup");
if (!popup || popup.state != "open") return null;
const rect = popup.getBoundingClientRect();
const button = document.getElementById("sadim-shield-button").getBoundingClientRect();
return {
  url: browser.currentURI.spec,
  counts: record ? record.counts : null,
  other: record ? record.other : null,
  hosts: record ? [...record.hosts.keys()] : null,
  note: document.getElementById("sadim-shield-note")?.textContent,
  rows: [...document.querySelectorAll(".sadim-shield-count")].filter(e => !e.hidden)
          .map(e => [e.dataset.category, e.lastElementChild.textContent]),
  panel: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
  button: { x: button.x + button.width / 2, y: button.y + button.height / 2 },
  dpr: window.devicePixelRatio,
};
"""

PREFS = {
    "remote.prefs.recommended": False,
    "browser.shell.checkDefaultBrowser": False,
    "browser.tabs.inTitlebar": 1,
    "browser.tabs.warnOnClose": False,
    "app.update.disabledForTesting": True,
    "datareporting.policy.dataSubmissionPolicyBypassNotification": True,
    "toolkit.telemetry.reportingpolicy.firstRun": False,
    "browser.startup.page": 0,
    "browser.startup.homepage_override.mstone": "ignore",
    "browser.aboutwelcome.enabled": False,
    "trailhead.firstrun.didSeeAboutWelcome": True,
    "browser.sessionstore.resume_from_crash": False,
    "layout.css.devPixelsPerPx": "2.0",
    "security.OCSP.enabled": 0,
    "sadim.regional.arabicIndicDigits": True,
    "network.proxy.type": 2,
}

def user_js(profile, port, lang, theme, pac):
    prefs = dict(PREFS)
    prefs.update({
        "marionette.port": port,
        "ui.systemUsesDarkTheme": 1 if theme == "dark" else 0,
        "intl.locale.requested": "ar" if lang == "ar" else "en-US",
        "network.proxy.autoconfig_url": "file://" + pac,
    })
    os.makedirs(profile, exist_ok=True)
    with open(os.path.join(profile, "user.js"), "w", encoding="utf-8") as f:
        for name, value in prefs.items():
            f.write(f"user_pref({json.dumps(name)}, {json.dumps(value, ensure_ascii=False)});\n")


def free_port(start):
    """The first port at or after `start` nothing is listening on, so a stale fixture cannot answer for this one."""
    for port in range(start, start + 50):
        with socket.socket() as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
            return port
    raise RuntimeError(f"no free port from {start}")


class Fixture:
    """The fixture server, its CA, and the PAC that sends news.example to it."""

    def __init__(self, display, port=8443):
        self.port = free_port(port)
        self.dir = tempfile.mkdtemp(prefix="shots-fixture-")
        self.server = subprocess.Popen([sys.executable, os.path.join(HERE, "serve.py"), "--port", str(self.port),
                                        "--ca-dir", os.path.join(self.dir, "ca")],
                                       stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        self.ca_b64_path = self.server.stdout.readline().strip()
        if not self.ca_b64_path:
            raise RuntimeError("the fixture server did not start")
        time.sleep(0.5)
        self.pac = os.path.join(self.dir, "proxy.pac")
        with open(self.pac, "w", encoding="utf-8") as f:
            f.write("function FindProxyForURL(url, host) {\n"
                    f'  if (host == "news.example") return "PROXY 127.0.0.1:{self.port}";\n'
                    '  return "DIRECT";\n}\n')
        self.ca_b64 = open(self.ca_b64_path, encoding="utf-8").read().strip()

    def close(self):
        self.server.terminate()


class Display:
    def __init__(self, name=":99"):
        self.name = name
        subprocess.run(["pkill", "-f", f"Xvfb {name}"], check=False)
        time.sleep(0.5)
        for path in (f"/tmp/.X{name[1:]}-lock", f"/tmp/.X11-unix/X{name[1:]}"):
            try:
                os.remove(path)
            except OSError:
                pass
        self.xvfb = subprocess.Popen(["Xvfb", name, "-screen", "0", f"{WIDTH}x{HEIGHT}x24", "-nolisten", "tcp"],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(40):
            if os.path.exists(f"/tmp/.X11-unix/X{name[1:]}"):
                break
            time.sleep(0.25)
        self.wm = subprocess.Popen(["xfwm4", "--display", name],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1)

    def env(self, **extra):
        return dict(os.environ, DISPLAY=self.name, **extra)

    def xdotool(self, *args):
        subprocess.run(["xdotool", *args], env=self.env(), check=True)

    def grab(self, path):
        subprocess.run(["scrot", "-o", path], env=self.env(), check=True)

    def close(self):
        self.wm.kill()
        self.xvfb.kill()


def trust(fixture, mn):
    """Adds the fixture's CA to the profile as trusted for sites, so the panel reads "Connection secure"."""
    return mn.run("""
const db = Cc["@mozilla.org/security/x509certdb;1"].getService(Ci.nsIX509CertDB);
db.addCertFromBase64(arguments[0], "CTu,u,u", "Sadim screenshot fixture CA");
const found = db.getCerts().filter(c => c.commonName == "Sadim screenshot fixture CA");
return found.length && db.isCertTrusted(found[0], Ci.nsIX509Cert.CA_CERT, Ci.nsIX509CertDB.TRUSTED_SSL);
""", fixture.ca_b64)


def capture(args, display, fixture, lang, theme, url, frame_h=None):
    profile = tempfile.mkdtemp(prefix=f"sadim-{lang}-{theme}-")
    port = args.port + hash((lang, theme)) % 40
    user_js(profile, port, lang, theme, fixture.pac)
    env = display.env(MOZ_CRASHREPORTER_DISABLE="1", LANG="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LC_ALL="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LANGUAGE="ar" if lang == "ar" else "en_US")
    proc = subprocess.Popen([args.binary, "--profile", profile, "--marionette", "-remote-allow-system-access",
                             "--no-remote"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    mn = Marionette(port)
    try:
        if not trust(fixture, mn):
            raise RuntimeError("the fixture's CA was not trusted")
        for _ in range(45):
            if mn.run(SHIELD_ACTIVE):
                break
            print(f"{lang} {theme}: waiting for SShield's lists", flush=True)
            time.sleep(2)
        else:
            raise RuntimeError("SShield never became active: the profile could not fetch its lists")
        mn.command("Marionette:SetContext", {"value": "content"})
        mn.context = "content"
        print(f"{lang} {theme}: {url}", flush=True)
        mn.command("WebDriver:Navigate", {"url": url})
        time.sleep(4)
        # Maximise, then read the shield button's place on the screen, in one call: the panel hangs from that
        # button, and a second round trip after the layout settles is where this used to stall.
        where = mn.run("""
if (window.windowState !== window.STATE_MAXIMIZED) {
  window.maximize();
}
setTimeout(() => {
  const r = document.getElementById("sadim-shield-button").getBoundingClientRect();
  resolve([window.mozInnerScreenX + r.x + r.width / 2, window.mozInnerScreenY + r.y + r.height / 2,
           window.devicePixelRatio]);
}, 2000);
""")
        display.xdotool("mousemove", str(int(where[0] * where[2])), str(int(where[1] * where[2])), "click", "1")
        panel = None
        for _ in range(30):
            panel = mn.run(PANEL)
            if panel:
                break
            time.sleep(0.5)
        if not panel:
            raise RuntimeError("the site panel did not open from the shield button")
        time.sleep(1.5)
        mn.run(SETTLE)
        raw = os.path.join(args.out, f"{lang}-{theme}.window.png")
        display.grab(raw)
        image = Image.open(raw)
        dpr = panel["dpr"]
        left = round(panel["panel"]["x"] * dpr)
        top = round((panel["panel"]["y"] - CHROME_ABOVE) * dpr)
        h = frame_h or FRAME_H
        big = image.crop((left, top, left + FRAME_W * 2, top + h * 2))
        if big.size != (FRAME_W * 2, h * 2):
            raise RuntimeError(f"the frame fell outside the screen: {big.size}")
        return big, panel
    finally:
        try:
            mn.close()
        except Exception:
            pass
        time.sleep(1)
        proc.kill()


# The whole window, for the page's first screen: a person judging a browser wants to see the browser, and a crop
# of one panel is not that. Same machine, same build, same fixture as the panel capture; the window is maximised
# and the frame runs from the top of the window's chrome to the bottom of the page.
def capture_whole(args, display, fixture, lang, theme, url):
    profile = tempfile.mkdtemp(prefix=f"sadim-home-{lang}-{theme}-")
    port = args.port + hash((lang, theme, "whole")) % 40
    user_js(profile, port, lang, theme, fixture.pac)
    env = display.env(MOZ_CRASHREPORTER_DISABLE="1", LANG="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LC_ALL="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LANGUAGE="ar" if lang == "ar" else "en_US")
    proc = subprocess.Popen([args.binary, "--profile", profile, "--marionette", "-remote-allow-system-access",
                             "--no-remote"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    mn = Marionette(port)
    try:
        if not trust(fixture, mn):
            raise RuntimeError("the fixture's CA was not trusted")
        for _ in range(45):
            if mn.run(SHIELD_ACTIVE):
                break
            print(f"{lang} {theme}: waiting for SShield's lists", flush=True)
            time.sleep(2)
        else:
            raise RuntimeError("SShield never became active: the profile could not fetch its lists")
        mn.command("Marionette:SetContext", {"value": "content"})
        mn.context = "content"
        print(f"{lang} {theme}: {url}", flush=True)
        mn.command("WebDriver:Navigate", {"url": url})
        time.sleep(5)
        where = mn.run("""
if (window.windowState !== window.STATE_MAXIMIZED) {
  window.maximize();
}
setTimeout(() => resolve([window.mozInnerScreenX, window.mozInnerScreenY,
                          window.innerWidth, window.innerHeight, window.devicePixelRatio]), 2500);
""")
        time.sleep(1.5)
        mn.run(SETTLE)
        raw = os.path.join(args.out, f"home-{lang}-{theme}.window.png")
        display.grab(raw)
        image = Image.open(raw)
        dpr = where[4]
        left, top = round(where[0] * dpr), 0
        right = min(image.width, round((where[0] + where[2]) * dpr))
        bottom = min(image.height, round((where[1] + where[3]) * dpr))
        big = image.crop((left, top, right, bottom))
        if big.width < 1000:
            raise RuntimeError(f"the window frame is too small: {big.size}")
        return big, {"url": url, "rect": {"x": where[0], "y": where[1], "width": where[2], "height": where[3], "dpr": dpr}}
    finally:
        try:
            mn.close()
        except Exception:
            pass
        time.sleep(1)
        proc.kill()


# States other than the site panel: a chrome window or dialog opened by the product's own command, cropped to its
# own rect. Each entry is (open the state, read its rect in CSS px). The rect is the picture's frame, so a state
# cannot be cropped to something the product does not draw.
STATES = {
    "about": (
        "openAboutDialog(); setTimeout(() => resolve(true), 2500);",
        """
const { Services } = ChromeUtils.importESModule("resource://gre/modules/Services.sys.mjs");
const wins = [...Services.wm.getEnumerator(null)];
const w = wins.reverse().find(x => /about/i.test((x.document && x.document.documentURI) || ""));
if (!w) return null;
return {x: w.mozInnerScreenX, y: w.mozInnerScreenY, width: w.innerWidth, height: w.innerHeight, uri: w.document.documentURI};
""",
    ),
}


def capture_state(args, display, fixture, lang, theme, state, url):
    """Opens one state in a fresh profile and returns the cropped image at 2x."""
    profile = tempfile.mkdtemp(prefix=f"sadim-{lang}-{theme}-")
    port = args.port + hash((lang, theme, state)) % 40
    user_js(profile, port, lang, theme, fixture.pac)
    env = display.env(MOZ_CRASHREPORTER_DISABLE="1", LANG="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LC_ALL="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LANGUAGE="ar" if lang == "ar" else "en_US")
    proc = subprocess.Popen([args.binary, "--profile", profile, "--marionette", "-remote-allow-system-access",
                             "--no-remote"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    mn = Marionette(port)
    try:
        trust(fixture, mn)
        mn.command("Marionette:SetContext", {"value": "content"})
        mn.context = "content"
        mn.command("WebDriver:Navigate", {"url": url})
        time.sleep(3)
        mn.run("window.maximize(); setTimeout(() => resolve(true), 1500);")
        opener, rect_js = STATES[state]
        mn.run(opener)
        time.sleep(1.5)
        mn.run(SETTLE)
        rect = mn.run(rect_js)
        if not rect:
            raise RuntimeError(f"{state}: the state did not open")
        raw = os.path.join(args.out, f"{state}-{lang}-{theme}.window.png")
        display.grab(raw)
        image = Image.open(raw)
        dpr = 2
        left = round(rect["x"] * dpr)
        top = round(rect["y"] * dpr)
        big = image.crop((left, top, left + round(rect["width"] * dpr), top + round(rect["height"] * dpr)))
        return big, rect
    finally:
        try:
            mn.close()
        except Exception:
            pass
        time.sleep(1)
        proc.kill()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--binary", required=True, help="the built sadim executable")
    parser.add_argument("--out", default="/tmp/shield")
    parser.add_argument("--lang", default="en,ar")
    parser.add_argument("--theme", default="light,dark")
    parser.add_argument("--url", default="https://news.example/")
    parser.add_argument("--port", type=int, default=2828)
    parser.add_argument("--display", default=":99")
    parser.add_argument("--state", default=None, help="capture a state other than the site panel: " + ", ".join(STATES))
    parser.add_argument("--frame-h", type=int, default=FRAME_H,
                        help="crop height in CSS px (452 from 153.9.0.1b3: the Arabic panel lays out 38.8 px taller)")
    parser.add_argument("--whole", action="store_true",
                        help="the whole maximised window, chrome and page, at 2x: the page's first-screen still")
    parser.add_argument("--verify", action="store_true",
                        help="rerun the three-blocked page and compare with the committed en-light frame")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    display = Display(args.display)
    fixture = Fixture(display)
    try:
        if args.state:
            for lang in args.lang.split(","):
                for theme in args.theme.split(","):
                    big, rect = capture_state(args, display, fixture, lang, theme, args.state, args.url)
                    name = f"{args.state}-{lang}-{theme}"
                    big.save(os.path.join(args.out, f"{name}-{big.width}.webp"), "WEBP", quality=82, method=6)
                    big.resize((round(big.width / 2), round(big.height / 2)), Image.LANCZOS).save(
                        os.path.join(args.out, f"{name}-{round(big.width / 2)}.webp"), "WEBP", quality=82, method=6)
                    print(name, json.dumps(rect, ensure_ascii=False), flush=True)
            return 0
        if args.whole:
            for lang in args.lang.split(","):
                for theme in args.theme.split(","):
                    big, rect = capture_whole(args, display, fixture, lang, theme, args.url)
                    name = f"home-{lang}-{theme}"
                    big.save(os.path.join(args.out, f"{name}-{big.width}.webp"), "WEBP", quality=86, method=6)
                    small = round(big.width / 2)
                    big.resize((small, round(big.height / 2)), Image.LANCZOS).save(
                        os.path.join(args.out, f"{name}-{small}.webp"), "WEBP", quality=86, method=6)
                    with open(os.path.join(args.out, f"{name}.json"), "w", encoding="utf-8") as f:
                        json.dump(rect, f, ensure_ascii=False, indent=1)
                    print(name, json.dumps(rect, ensure_ascii=False), flush=True)
            return 0
        if args.verify:
            big, panel = capture(args, display, fixture, "en", "light", "https://news.example/three/")
            big.save(os.path.join(args.out, "verify.png"))
            old = Image.open(os.path.join(SHOTS, "shield-en-light-814.webp")).convert("RGB")
            diff = ImageChops.difference(old, big.convert("RGB")).convert("L")
            mean = sum(diff.get_flattened_data()) / (old.width * old.height)
            print(json.dumps({"panel": panel, "mean_difference": round(mean, 2), "max": MAX_DIFF}, indent=1))
            return 0 if mean <= MAX_DIFF else 1
        for lang in args.lang.split(","):
            for theme in args.theme.split(","):
                big, panel = capture(args, display, fixture, lang, theme, args.url, args.frame_h)
                name = f"shield-{lang}-{theme}"
                big.save(os.path.join(args.out, f"{name}-814.webp"), "WEBP", quality=82, method=6)
                big.resize((FRAME_W, args.frame_h), Image.LANCZOS).save(
                    os.path.join(args.out, f"{name}-407.webp"), "WEBP", quality=82, method=6)
                with open(os.path.join(args.out, f"{name}.json"), "w", encoding="utf-8") as f:
                    json.dump(panel, f, ensure_ascii=False, indent=1)
                print(name, json.dumps(panel, ensure_ascii=False), flush=True)
    finally:
        fixture.close()
        display.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
