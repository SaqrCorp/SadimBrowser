# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""What a privacy setup blocks, what it costs, and what it breaks, on real sites.

Runs one setup in a fresh profile over a list of sites (sites.json: Arabic and
English news and shopping) and records, per site:
  - every HTTP request the tab makes (the parent's http-on-opening-request),
    and how it ended: blocked by Firefox's tracking lists (a URL classifier
    error), cancelled by an add-on (NS_ERROR_ABORT), or loaded;
  - bytes transferred, requests to other sites, the panel's blocked count;
  - breakage signs: a load error, a page with almost no text, or a challenge
    or "access denied" page; and a screenshot to check by eye;
then the memory (PSS) of the whole browser with the first five sites open.

The setups that matter are Firefox's standard and strict levels on stock
Firefox ESR, Sadim's defaults, and Sadim's defaults with a content blocker
add-on. Run each setup 3 times and compare medians: sites change every load.
SadimBrowser-internal/docs/research/privacy-security.md has the method and the results.

Setup: python3 -m venv .venv && .venv/bin/pip install -r tests/bench/requirements.txt,
       geckodriver (docs/DEPENDENCIES.md) on PATH or --geckodriver.
Run:   .venv/bin/python tests/privacy/blocking.py --binary /path/to/firefox \\
           --setup strict --out out/strict [--addon ublock.xpi]
       Setups: standard, strict, sadim (Sadim's preferences on stock Firefox),
       defaults (the binary's own preferences, for a Sadim build).
"""
import argparse, json, os, re, subprocess
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait
from selenium.common.exceptions import TimeoutException, WebDriverException

HERE = Path(__file__).parent
COMMON = {
    "browser.aboutwelcome.enabled": False,
    "termsofuse.bypassNotification": True,
    "browser.startup.homepage_override.mstone": "ignore",
    "datareporting.policy.dataSubmissionEnabled": False,
    "media.autoplay.default": 5,
    "intl.accept_languages": "ar,en-US,en",
}
STRICT = {"browser.contentblocking.category": "strict"}
# Sadim's privacy block in settings/prefs.js, for stock Firefox.
SADIM = dict(STRICT, **{
    "dom.security.https_only_mode": True,
    "cookiebanners.service.mode": 1,
    "cookiebanners.service.mode.privateBrowsing": 1,
    "privacy.globalprivacycontrol.enabled": True,
    # DNS over HTTPS is off by default (settings/prefs.js); the 2026-12-11
    # benchmark ran #21's mode 2 with Quad9.
    "network.trr.mode": 0,
})
SETUPS = {"standard": {}, "strict": STRICT, "sadim": SADIM, "defaults": {}}
# Titles of pages that stand between the user and the site.
BLOCKED_TITLE = re.compile(r"just a moment|لحظة|access denied|robot or human|attention required|error page", re.I)

MONITOR = r"""
if (!window.__m) {
  const m = { chans: [], last: Date.now() };
  Services.obs.addObserver({ observe(s) {
    try {
      const ch = s.QueryInterface(Ci.nsIHttpChannel), li = ch.loadInfo, bc = li.browsingContext;
      m.chans.push({ ch, top: bc ? bc.top.id : 0, ext: li.triggeringPrincipal?.addonId || "" });
      m.last = Date.now();
    } catch (e) {}
  } }, "http-on-opening-request");
  window.__m = m;
}
return window.__m.chans.length;
"""

TALLY = r"""
const [mark, topId] = arguments;
const cls = new Set([Cr.NS_ERROR_TRACKING_URI, Cr.NS_ERROR_FINGERPRINTING_URI, Cr.NS_ERROR_CRYPTOMINING_URI,
  Cr.NS_ERROR_SOCIALTRACKING_URI, Cr.NS_ERROR_EMAILTRACKING_URI].filter(x => x !== undefined));
const r = { total: 0, list: 0, addon: 0, failed: 0, bytes: 0, third: 0 };
let base = "";
try { base = Services.eTLD.getBaseDomainFromHost(gBrowser.selectedBrowser.currentURI.host); } catch (e) {}
for (const c of window.__m.chans.slice(mark)) {
  if (c.top != topId || c.ext) continue;
  r.total++;
  let st = 0;
  try { st = c.ch.status; r.bytes += c.ch.transferSize; } catch (e) {}
  try { if (Services.eTLD.getBaseDomain(c.ch.URI) != base) r.third++; } catch (e) {}
  if (cls.has(st)) r.list++;
  else if (st == Cr.NS_ERROR_ABORT) r.addon++;
  else if (st && st != Cr.NS_BINDING_REDIRECTED && st != Cr.NS_BINDING_RETARGETED) r.failed++;
}
let log = {};
try { log = JSON.parse(gBrowser.selectedBrowser.browsingContext.currentWindowGlobal.contentBlockingLog); } catch (e) {}
r.panel_count = 0;
for (const o in log) for (const [, blocked, count] of log[o]) if (blocked) r.panel_count += count;
return r;
"""


def chrome(d, script, *args):
    with d.context(d.CONTEXT_CHROME):
        return d.execute_script(script, *args)


def wait_quiet(d, quiet_ms, cap_s):
    try:
        WebDriverWait(d, cap_s, poll_frequency=0.5).until(
            lambda d: chrome(d, f"return Date.now() - window.__m.last > {quiet_ms};"))
    except TimeoutException:
        pass


def pss_mb(pid):
    """PSS of a process and its children, from /proc (Linux)."""
    pids, total = [pid], 0
    while pids:
        p = pids.pop()
        try:
            for line in open(f"/proc/{p}/smaps_rollup"):
                if line.startswith("Pss:"):
                    total += int(line.split()[1])
            for t in os.listdir(f"/proc/{p}/task"):
                pids += [int(c) for c in open(f"/proc/{p}/task/{t}/children").read().split()]
        except OSError:
            pass
    return round(total / 1024)


def browser_pid(d):
    out = subprocess.run(["pgrep", "-P", str(d.service.process.pid)], capture_output=True, text=True).stdout
    return int(out.split()[0]) if out.strip() else None


def run(args):
    o = Options()
    o.binary_location = args.binary
    o.add_argument("-headless")
    for k, v in {**COMMON, **SETUPS[args.setup]}.items():
        o.set_preference(k, v)
    d = webdriver.Firefox(options=o, service=Service(args.geckodriver, service_args=["--allow-system-access"]))
    d.set_page_load_timeout(45)
    d.set_window_size(1366, 900)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    res = {"setup": args.setup, "addon": bool(args.addon), "sites": []}
    try:
        chrome(d, MONITOR)
        # Fetch the tracking lists now, so the first sites are not loaded without them.
        chrome(d, """Cc["@mozilla.org/url-classifier/listmanager;1"].getService(Ci.nsIUrlListManager)
                       .forceUpdates(Services.prefs.getCharPref("urlclassifier.trackingTable"));""")
        WebDriverWait(d, 180, poll_frequency=1).until(lambda d: chrome(
            d, 'return Services.prefs.getCharPref("browser.safebrowsing.provider.mozilla.lastupdatetime", "") != "";'))
        if args.addon:
            d.install_addon(args.addon)
            d.get("https://example.com/")
            wait_quiet(d, 3000, 40)
        for i, url in enumerate(json.loads(Path(args.sites).read_text())):
            mark = chrome(d, MONITOR)
            err = ""
            try:
                d.get(url)
            except TimeoutException:
                err = "load timeout"
            except WebDriverException as e:
                err = str(e).splitlines()[0][:200]
            try:
                for frac in (0.33, 0.66, 1.0):
                    d.execute_script(f"window.scrollTo(0, document.body.scrollHeight * {frac});")
                    wait_quiet(d, 1500, 6)
                d.execute_script("window.scrollTo(0, 0);")
            except WebDriverException:
                pass
            wait_quiet(d, 3000, 20)
            r = chrome(d, TALLY, mark, chrome(d, "return gBrowser.selectedBrowser.browsingContext.id;"))
            try:
                page = d.execute_script("return {title: document.title, text: (document.body?.innerText || '').length};")
            except WebDriverException:
                page = {"title": "", "text": 0}
            d.save_screenshot(str(out / f"{i:02d}.png"))
            broken = [why for why, bad in (("load error", err), ("almost no text", page["text"] < 500),
                                           ("challenge or denied page", BLOCKED_TITLE.search(page["title"]))) if bad]
            r.update(site=url, err=err, title=page["title"], text=page["text"], breakage=broken)
            res["sites"].append(r)
            print(args.setup, url, r["total"], r["list"], r["addon"], round(r["bytes"] / 1e6, 2), broken, flush=True)
        chrome(d, """for (const u of arguments[0]) gBrowser.addTab(u, {triggeringPrincipal:
                       Services.scriptSecurityManager.getSystemPrincipal()});
                     gBrowser.removeTab(gBrowser.tabs[0]);""", json.loads(Path(args.sites).read_text())[:5])
        wait_quiet(d, 5000, 60)
        pid = browser_pid(d)
        res["pss_5tabs_mb"] = pss_mb(pid) if pid else None
    finally:
        d.quit()
    (out / "result.json").write_text(json.dumps(res, indent=1, ensure_ascii=False))
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--binary", required=True)
    ap.add_argument("--setup", choices=sorted(SETUPS), required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--addon", help="a signed .xpi to install first")
    ap.add_argument("--sites", default=str(HERE / "sites.json"))
    ap.add_argument("--geckodriver", default="geckodriver")
    run(ap.parse_args())
