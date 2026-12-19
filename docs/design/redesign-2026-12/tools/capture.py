#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Captures Sadim's screens as a built browser draws them today, for the redesign round's "Today" column.

  python3 capture.py --binary <sadim build>/sadim --out <dir> [--lang en,ar] [--theme light,dark]
                     [--only frame-h,frame-v,newtab,wasl,menus,settings,firstrun] [--display :99]

Needs an X display of 1366 by 768 with a window manager (Xvfb and openbox), xdotool and ImageMagick's `import`.
Each language and theme gets fresh profiles, so every capture is what a new user sees. Pages are live: the same
five tabs in every window (Wikipedia's article on nebulae selected), the weather for London. Writes
<state>-<lang>-<theme>.png per screen, tabs-<lang>.json (each tab's title and icon, read by the mockups) and
picture.json with the picture of the day the new tab saved. Captures of other sites stay out of git.

The build pull request that follows a pick reruns this on its build for the "after" column, with the same states.
"""

import argparse
import json
import os
import shutil
import socket
import subprocess
import tempfile
import time

WIDTH, HEIGHT = 1366, 768

TABS = {
    "en": [
        "https://en.wikipedia.org/wiki/Nebula",
        "https://search.nourengine.workers.dev/search?q=nebula",
        "https://sadim.saqrcorp.tech/",
        "https://github.com/SaqrCorp/SadimBrowser",
        "https://www.bbc.com/news",
    ],
    "ar": [
        "https://ar.wikipedia.org/wiki/%D8%B3%D8%AF%D9%8A%D9%85",
        "https://search.nourengine.workers.dev/search?q=%D8%B3%D8%AF%D9%8A%D9%85",
        "https://sadim.saqrcorp.tech/ar/",
        "https://github.com/SaqrCorp/SadimBrowser",
        "https://www.bbc.com/arabic",
    ],
}

LONDON = {"id": "2643743", "en": "London", "ar": "لندن", "cc": "GB", "lat": 51.5085, "lon": -0.1257,
          "tz": "Europe/London"}

# Wasl's panel signed in, after "Summarise this page" with the page sent. Signing in needs a Saqr ID, so the
# capture draws the conversation into the panel's own markup (extensions/wasl/extension/panel/panel.js).
WASL = {
    "en": {
        "letter": "K",
        "kind": "Page sent",
        "title": "Nebula - Wikipedia",
        "question": "Summarise this page",
        "answer": [
            "A nebula is a cloud of gas and dust in space, mostly hydrogen and helium.",
            ("Some glow because hot young stars inside them light the gas. Dark ones only show against the light "
             "behind them."),
            "Many are places where new stars form, such as the Orion Nebula. Others are what a dying star threw off.",
        ],
    },
    "ar": {
        "letter": "ك",
        "kind": "أُرسلت الصفحة",
        "title": "سديم - ويكيبيديا",
        "question": "لخّص هذه الصفحة",
        "answer": [
            "السديم سحابة من الغاز والغبار في الفضاء، أغلبها هيدروجين وهيليوم.",
            "بعض السُّدم يضيء لأن نجومًا فتية حارّة داخلها تنير الغاز، والمظلم منها لا يظهر إلا أمام ضوء خلفه.",
            "كثير منها أماكن تولد فيها النجوم، مثل سديم الجبار، وبعضها بقايا نجم يحتضر.",
        ],
    },
}


class Marionette:
    """The few Marionette commands a capture needs, over Marionette's own socket protocol."""

    def __init__(self, port, deadline=90):
        end = time.time() + deadline
        while True:
            try:
                self.sock = socket.create_connection(("127.0.0.1", port), timeout=5)
                break
            except OSError:
                if time.time() > end:
                    raise
                time.sleep(0.5)
        self.sock.settimeout(180)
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
        """Runs `script` as a function body; when it uses `resolve(...)` it runs asynchronously."""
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
            # Quitting closes the socket before Marionette replies; the browser is gone either way.
            pass
        self.sock.close()


# Clears Marionette's remote-control stripes in every window, then waits `n` of the window's frames so the capture
# shows the window as painted without them.
SETTLE = """
let n = arguments[0] || 20;
const clear = () => {
  for (const win of Services.wm.getEnumerator("navigator:browser")) {
    win.document.documentElement.removeAttribute("remotecontrol");
  }
};
const tick = () => {
  clear();
  if (--n <= 0) {
    resolve(true);
  } else {
    window.requestAnimationFrame(tick);
  }
};
tick();
"""

# Hides Wikipedia's fundraising banner, which shows at random and would make no two captures alike.
QUIET_PAGES = """
const sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
const css = "@-moz-document domain(wikipedia.org) { #siteNotice, #centralNotice, .cn-fundraising { display: none !important; } }";
const uri = Services.io.newURI("data:text/css," + encodeURIComponent(css));
if (!sss.sheetRegistered(uri, sss.USER_SHEET)) sss.loadAndRegisterSheet(uri, sss.USER_SHEET);
return true;
"""

# Opens the given pages as the window's only tabs, selects one and resolves once every tab has stopped loading.
OPEN_TABS = """
const [urls, selected] = arguments;
const principal = Services.scriptSecurityManager.getSystemPrincipal();
const old = [...gBrowser.tabs];
const tabs = urls.map(url => gBrowser.addTab(url, { triggeringPrincipal: principal, skipAnimation: true }));
gBrowser.selectedTab = tabs[selected];
for (const tab of old) gBrowser.removeTab(tab, { animate: false });
const started = Date.now();
const check = () => {
  const busy = gBrowser.browsers.some(b => b.webProgress?.isLoadingDocument);
  if ((!busy && Date.now() - started > 4000) || Date.now() - started > 60000) {
    resolve(gBrowser.tabs.map(t => t.label));
  } else {
    setTimeout(check, 250);
  }
};
setTimeout(check, 500);
"""

# Each tab's title and icon as a data: URL, for the mockups' tab strips.
TAB_FACTS = """
(async () => {
  const out = [];
  for (const tab of gBrowser.tabs) {
    let icon = tab.getAttribute("image") || "";
    if (icon && !icon.startsWith("data:")) {
      try {
        const blob = await (await fetch(icon)).blob();
        icon = await new Promise(done => {
          const reader = new FileReader();
          reader.onload = () => done(reader.result);
          reader.readAsDataURL(blob);
        });
      } catch (e) {
        icon = "";
      }
    }
    out.push({ title: tab.label, url: tab.linkedBrowser.currentURI.spec, icon });
  }
  resolve(out);
})();
"""

MAXIMIZE = """
if (window.windowState !== window.STATE_MAXIMIZED) {
  window.addEventListener("resize", () => resolve([window.outerWidth, window.outerHeight]), { once: true });
  window.maximize();
  setTimeout(() => resolve([window.outerWidth, window.outerHeight]), 3000);
} else {
  resolve([window.outerWidth, window.outerHeight]);
}
"""

WASL_SHOW = """
SidebarController.show("wasl_sadim-sidebar-action").then(() => {
  const started = Date.now();
  const check = () => {
    const outer = document.getElementById("sidebar")?.contentDocument;
    const inner = outer?.getElementById("webext-panels-browser")?.contentDocument;
    if (inner?.readyState === "complete" && inner.getElementById("chat")) {
      resolve(true);
    } else if (Date.now() - started > 20000) {
      resolve(false);
    } else {
      setTimeout(check, 200);
    }
  };
  check();
});
"""

# Draws the signed-in conversation into the panel's markup, as panel.js's messageElement() builds it.
WASL_STAGE = """
const words = arguments[0];
const doc = document.getElementById("sidebar").contentDocument
  .getElementById("webext-panels-browser").contentDocument;
const $ = id => doc.getElementById(id);
$("signed-out").hidden = true;
$("chat").hidden = false;
$("composer").hidden = false;
$("new-chat").hidden = false;
$("account").hidden = false;
$("avatar-letter").textContent = words.letter;
$("empty").hidden = true;
$("chip").hidden = true;
$("status").hidden = true;
$("notice").hidden = true;
const list = $("messages");
list.replaceChildren();
const user = doc.createElement("li");
user.className = "message user";
const attached = doc.createElement("div");
attached.className = "attached";
const icon = doc.createElement("span");
icon.className = "icon";
icon.dataset.icon = "file-text";
const kind = doc.createElement("span");
kind.textContent = words.kind;
const title = doc.createElement("span");
title.className = "attached-title";
title.dir = "auto";
title.textContent = words.title;
attached.append(icon, kind, title);
const ask = doc.createElement("div");
ask.className = "body";
ask.dir = "auto";
const askText = doc.createElement("p");
askText.textContent = words.question;
ask.append(askText);
user.append(attached, ask);
const reply = doc.createElement("li");
reply.className = "message assistant";
const steps = doc.createElement("div");
steps.className = "steps";
const answer = doc.createElement("div");
answer.className = "body";
answer.dir = "auto";
for (const text of words.answer) {
  const p = doc.createElement("p");
  p.textContent = text;
  answer.append(p);
}
reply.append(steps, answer);
list.append(user, reply);
$("send").hidden = false;
$("stop").hidden = true;
return [doc.documentElement.dir, list.children.length];
"""

APP_MENU = """
const panel = PanelUI.panel;
panel.addEventListener("popupshown", () => resolve(true), { once: true });
PanelUI.show();
setTimeout(() => resolve(panel.state), 5000);
"""

# Resolves with the open context menu's box on the screen, so the composite takes only its pixels.
CONTEXT_OPEN = """
const menu = document.getElementById("contentAreaContextMenu");
const started = Date.now();
const check = () => {
  if (menu.state === "open") {
    const r = menu.getOuterScreenRect();
    resolve([r.x, r.y, r.width, r.height].map(Math.round));
  } else if (Date.now() - started > 8000) {
    resolve(null);
  } else {
    setTimeout(check, 100);
  }
};
check();
"""

NEW_TAB = """
const old = [...gBrowser.tabs];
BrowserCommands.openTab();
const tab = gBrowser.selectedTab;
for (const t of old) gBrowser.removeTab(t, { animate: false });
const started = Date.now();
const check = () => {
  const saved = Services.prefs.getStringPref("sadim.home.daily.image", "");
  if ((saved && Date.now() - started > 6000) || Date.now() - started > 45000) {
    gURLBar.focus();
    resolve(saved);
  } else {
    setTimeout(check, 500);
  }
};
check();
"""

FIRSTRUN_WAIT = """
const started = Date.now();
const check = () => {
  const spec = gBrowser.selectedBrowser.currentURI.spec;
  if ((spec.startsWith("about:welcome") && Date.now() - started > 5000) || Date.now() - started > 30000) {
    resolve(spec);
  } else {
    setTimeout(check, 250);
  }
};
check();
"""


def user_js(profile, port, lang, theme, vertical, firstrun=False):
    prefs = {
        "marionette.port": port,
        "remote.prefs.recommended": False,
        "browser.shell.checkDefaultBrowser": False,
        "browser.tabs.inTitlebar": 1,
        "browser.tabs.warnOnClose": False,
        "browser.tabs.warnOnCloseOtherTabs": False,
        "app.update.disabledForTesting": True,
        "datareporting.policy.dataSubmissionPolicyBypassNotification": True,
        "toolkit.telemetry.reportingpolicy.firstRun": False,
        "layout.css.devPixelsPerPx": "1.0",
        "ui.systemUsesDarkTheme": 1 if theme == "dark" else 0,
        "sidebar.verticalTabs": vertical,
        "sidebar.revamp": True,
        "sadim.home.city": json.dumps(LONDON, ensure_ascii=False),
        # Keeps the Wasl panel's page in the parent process, where the capture can draw into it.
        "extensions.webextensions.remote": False,
    }
    if firstrun:
        prefs["browser.aboutwelcome.enabled"] = True
    else:
        prefs["browser.startup.homepage_override.mstone"] = "ignore"
        prefs["browser.aboutwelcome.enabled"] = False
        prefs["trailhead.firstrun.didSeeAboutWelcome"] = True
        prefs["intl.locale.requested"] = "ar" if lang == "ar" else "en-US"
    os.makedirs(profile, exist_ok=True)
    with open(os.path.join(profile, "user.js"), "w", encoding="utf-8") as f:
        for name, value in prefs.items():
            f.write(f"user_pref({json.dumps(name)}, {json.dumps(value, ensure_ascii=False)});\n")


class Session:
    def __init__(self, args, lang, theme, vertical, firstrun=False):
        self.args = args
        self.profile = tempfile.mkdtemp(prefix=f"sadim-{lang}-{theme}-")
        self.port = 2828 + (os.getpid() % 500)
        user_js(self.profile, self.port, lang, theme, vertical, firstrun)
        env = dict(os.environ, DISPLAY=args.display, MOZ_CRASHREPORTER_DISABLE="1")
        locale = "ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8"
        env.update(LANG=locale, LC_ALL=locale, LANGUAGE="ar" if lang == "ar" else "en_US")
        self.proc = subprocess.Popen([args.binary, "--profile", self.profile, "--marionette",
                                      "-remote-allow-system-access", "--no-remote"],
                                     env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.mn = Marionette(self.port)
        self.mn.run(MAXIMIZE)
        self.mn.run(QUIET_PAGES)
        xdotool(args.display, "mousemove", str(WIDTH - 1), str(HEIGHT - 1))

    def settle(self, frames=30):
        self.mn.run(SETTLE, frames)

    def close(self):
        self.mn.close()
        try:
            self.proc.wait(timeout=20)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        shutil.rmtree(self.profile, ignore_errors=True)


def xdotool(display, *args):
    subprocess.run(["xdotool", *args], env=dict(os.environ, DISPLAY=display), check=True)


def grab(display, path):
    subprocess.run(["import", "-window", "root", path], env=dict(os.environ, DISPLAY=display), check=True)


def composite(base, menu_a, menu_b, box, out):
    """The app menu's capture with the context menu laid over it: Firefox shows one popup at a time. Takes the
    pixels that differ from the plain page inside the menu's box only, so nothing else that moved on the page
    comes along."""
    from PIL import Image, ImageChops

    a = Image.open(menu_a).convert("RGB")
    b = Image.open(menu_b).convert("RGB")
    plain = Image.open(base).convert("RGB")
    mask = ImageChops.difference(b, plain).convert("L").point(lambda v: 255 if v > 0 else 0)
    if box:
        x, y, w, h = box
        keep = Image.new("L", a.size, 0)
        keep.paste(255, (max(0, x - 12), max(0, y - 12), min(a.width, x + w + 12), min(a.height, y + h + 12)))
        mask = ImageChops.multiply(mask, keep)
    a.paste(b, (0, 0), mask)
    a.save(out)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--binary", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--display", default=":99")
    parser.add_argument("--lang", default="en,ar")
    parser.add_argument("--theme", default="light,dark")
    parser.add_argument("--only", default="frame-h,frame-v,newtab,wasl,menus,settings,firstrun")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    only = set(args.only.split(","))
    for lang in args.lang.split(","):
        for theme in args.theme.split(","):
            name = lambda state: os.path.join(args.out, f"{state}-{lang}-{theme}.png")
            if only & {"frame-h", "menus", "wasl", "settings", "newtab"}:
                s = Session(args, lang, theme, vertical=False)
                try:
                    s.mn.run(OPEN_TABS, TABS[lang], 0)
                    s.settle()
                    grab(args.display, name("frame-h"))
                    if theme == "light":
                        facts = s.mn.run(TAB_FACTS)
                        with open(os.path.join(args.out, f"tabs-{lang}.json"), "w", encoding="utf-8") as f:
                            json.dump(facts, f, ensure_ascii=False, indent=1)
                    if "menus" in only:
                        s.mn.run(APP_MENU)
                        s.settle()
                        grab(args.display, name("menus-app"))
                        s.mn.run("PanelUI.hide(); return true")
                        s.settle()
                        # Plain text in the English article; the blank band under the search box in the Arabic
                        # one, where the mirrored point is a link.
                        x, y = (500, 330) if lang == "en" else (WIDTH - 500, 162)
                        xdotool(args.display, "mousemove", str(x), str(y), "click", "3")
                        box = s.mn.run(CONTEXT_OPEN)
                        s.settle()
                        grab(args.display, name("menus-context"))
                        s.mn.run("document.getElementById('contentAreaContextMenu').hidePopup(); return true")
                        xdotool(args.display, "mousemove", str(WIDTH - 1), str(HEIGHT - 1))
                        s.settle()
                        composite(name("frame-h"), name("menus-app"), name("menus-context"), box, name("menus"))
                    if "wasl" in only:
                        if not s.mn.run(WASL_SHOW):
                            raise RuntimeError(f"Wasl panel did not load for {lang} {theme}")
                        s.mn.run(WASL_STAGE, WASL[lang])
                        s.settle(40)
                        grab(args.display, name("wasl"))
                        s.mn.run("SidebarController.hide(); return true")
                    if "settings" in only:
                        s.mn.run("openPreferences('paneGeneral'); setTimeout(() => resolve(true), 3000);")
                        s.settle()
                        grab(args.display, name("settings"))
                    if "newtab" in only:
                        saved = s.mn.run(NEW_TAB)
                        s.settle(40)
                        grab(args.display, name("newtab"))
                        if saved and theme == "light" and lang == "en":
                            picture = json.loads(saved)
                            file = os.path.join(s.profile, "wallpaper", picture["url"].split("://", 1)[1])
                            if os.path.exists(file):
                                shutil.copy(file, os.path.join(args.out, "picture" + os.path.splitext(file)[1]))
                                picture["file"] = "picture" + os.path.splitext(file)[1]
                            with open(os.path.join(args.out, "picture.json"), "w", encoding="utf-8") as f:
                                json.dump(picture, f, ensure_ascii=False, indent=1)
                finally:
                    s.close()
            if "frame-v" in only:
                s = Session(args, lang, theme, vertical=True)
                try:
                    s.mn.run(OPEN_TABS, TABS[lang], 0)
                    s.settle()
                    grab(args.display, name("frame-v"))
                finally:
                    s.close()
            if "firstrun" in only:
                s = Session(args, lang, theme, vertical=False, firstrun=True)
                try:
                    s.mn.run(FIRSTRUN_WAIT)
                    s.settle(40)
                    grab(args.display, name("firstrun"))
                finally:
                    s.close()
            print(lang, theme, "done", flush=True)


if __name__ == "__main__":
    main()
