# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Start-up cost of a content blocker add-on: process start to the first page's load event.

One persistent profile per run. The first launch installs the add-on and opens
a real site so it compiles its lists; one warm-up launch fills the disk cache;
then five measured launches each open a local page at once. Prints medians and
writes them to --out. SadimBrowser-internal/docs/research/privacy-security.md section 2 has the result.

Setup: as blocking.py.
Run:   .venv/bin/python tests/privacy/startup.py --binary /path/to/firefox \\
           --setup sadim [--addon ublock.xpi] --out out/startup-ubo.json
"""
import argparse, json, shutil, statistics, subprocess, sys, tempfile
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from blocking import COMMON, SETUPS

PORT = 8731
PAGE = "<!doctype html><title>start</title><p>start</p>"


def launch(args, profile, prefs):
    o = Options()
    o.binary_location = args.binary
    o.add_argument("-headless")
    o.add_argument("-profile")
    o.add_argument(profile)
    for k, v in {**COMMON, **prefs}.items():
        o.set_preference(k, v)
    return webdriver.Firefox(options=o, service=Service(
        args.geckodriver, service_args=["--allow-system-access", "--marionette-port", "0"]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--binary", required=True)
    ap.add_argument("--setup", choices=sorted(SETUPS), required=True)
    ap.add_argument("--addon", help="a signed .xpi to install first")
    ap.add_argument("--out", required=True)
    ap.add_argument("--geckodriver", default="geckodriver")
    args = ap.parse_args()
    # The page is local, so DNS over HTTPS would only add noise to the first launch.
    prefs = {k: v for k, v in SETUPS[args.setup].items() if not k.startswith("network.trr.")}
    work = Path(tempfile.mkdtemp())
    (work / "www").mkdir()
    (work / "www" / "index.html").write_text(PAGE)
    url = f"http://127.0.0.1:{PORT}/index.html"
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"],
                           cwd=work / "www", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    rows = []
    try:
        profile = str(work / "profile")
        Path(profile).mkdir()
        d = launch(args, profile, prefs)
        if args.addon:
            d.install_addon(args.addon)
            d.get("https://www.aljazeera.net/")
        d.get(url)
        d.quit()
        for i in range(6):
            d = launch(args, profile, prefs)
            d.get(url)
            d.set_context("chrome")
            start = d.execute_script("return Services.startup.getStartupInfo().process.getTime();")
            d.set_context("content")
            t = d.execute_script("const n = performance.timing; return [n.navigationStart, n.loadEventEnd];")
            d.quit()
            if i:
                rows.append({"page_loaded_ms": t[1] - start, "nav_to_load_ms": t[1] - t[0]})
    finally:
        srv.terminate()
        shutil.rmtree(work, ignore_errors=True)
    res = {"setup": args.setup, "addon": bool(args.addon), "runs": rows,
           "median": {k: statistics.median(r[k] for r in rows) for k in rows[0]}}
    Path(args.out).write_text(json.dumps(res, indent=1))
    print(res["median"])


if __name__ == "__main__":
    main()
