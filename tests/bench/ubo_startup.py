# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Measure the first page after start with and without uBlock Origin.

uBlock Origin holds every request at start until its filters are in memory. It
loads them fast from its saved engine (the "selfie"), which it writes
selfieDelayInSeconds (53 by default) after the last filter list change. This
script gives each setup a fresh profile, one first session of a set length (the
session after install, when uBO downloads its lists), then short launches that
open a local page as soon as the browser is up. Setups run interleaved.

Setup (Linux, an X display such as Xvfb :84):
  python3 tests/bench/ubo_startup.py --firefox /path/to/firefox \\
      --xpi ublock_origin-1.77.4.xpi --user-js prefs.js --rounds 10 \\
      --out ubo-startup.json none ubo-45 ubo-selfie5-45
Reports, per setup, process start to the page's load event and the page's own
navigation start to load event (which leaves out the browser's start), in ms,
and whether the profile holds a selfie at the end.
"""
import argparse, glob, json, os, shutil, signal, sqlite3, statistics, subprocess, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

UBO_ID = "uBlock0@raymondhill.net"
SELFIE5 = {"advancedSettings": [["selfieDelayInSeconds", "5"]]}

# warm: length of the first session in seconds. managed: uBO's managed storage.
SETUPS = {
    "none": dict(ubo=False),
    "ubo-20": dict(ubo=True, warm=20),
    "ubo-selfie5-20": dict(ubo=True, warm=20, managed=SELFIE5),
    "ubo-45": dict(ubo=True, warm=45),
    "ubo-selfie5-45": dict(ubo=True, warm=45, managed=SELFIE5),
    "ubo-80": dict(ubo=True, warm=80),
    "ubo-nosuspend": dict(ubo=True, warm=20, managed={"userSettings": [["suspendUntilListsAreLoaded", "false"]]}),
}

PAGE = b"""<!doctype html><meta charset=utf-8><title>t</title><p>start test
<script>addEventListener('load',()=>{setTimeout(()=>{const t=performance.timing;
fetch('/done?nav='+(t.loadEventStart-t.navigationStart));},0);});</script>"""

hits = {}
loaded = threading.Event()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/p.html":
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(PAGE)
        elif u.path == "/done":
            hits["t"] = time.monotonic()
            hits["nav"] = int(parse_qs(u.query)["nav"][0])
            loaded.set()
            self.send_response(204)
            self.end_headers()
        else:
            self.send_response(404)
            self.end_headers()


def prepare(root, name, setup, args):
    base = os.path.join(root, name)
    prof, home = os.path.join(base, "profile"), os.path.join(base, "home")
    os.makedirs(prof)
    os.makedirs(home)
    js = open(args.user_js).read() if args.user_js else ""
    js += "\n".join([
        'user_pref("extensions.autoDisableScopes", 0);',
        'user_pref("extensions.enabledScopes", 15);',
        'user_pref("browser.startup.homepage_override.mstone", "ignore");',
        'user_pref("browser.aboutwelcome.enabled", false);',
        'user_pref("datareporting.policy.firstRunURL", "");',
        'user_pref("browser.shell.checkDefaultBrowser", false);',
    ]) + "\n"
    open(os.path.join(prof, "user.js"), "w").write(js)
    if setup.get("ubo"):
        os.makedirs(os.path.join(prof, "extensions"))
        shutil.copy(args.xpi, os.path.join(prof, "extensions", UBO_ID + ".xpi"))
    if setup.get("managed"):
        # Firefox reads managed storage from ~/.mozilla/managed-storage/<id>.json on Linux.
        d = os.path.join(home, ".mozilla", "managed-storage")
        os.makedirs(d)
        json.dump({"name": UBO_ID, "description": "ubo_startup.py", "type": "storage", "data": setup["managed"]},
                  open(os.path.join(d, UBO_ID + ".json"), "w"))
    return prof, home


def launch(args, prof, home, stay):
    loaded.clear()
    hits.clear()
    env = dict(os.environ, DISPLAY=args.display, HOME=home, MOZ_CRASHREPORTER_DISABLE="1")
    t0 = time.monotonic()
    p = subprocess.Popen([args.firefox, "--profile", prof, "--no-remote", f"http://127.0.0.1:{args.port}/p.html"],
                         env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = loaded.wait(60)
    result = (round((hits["t"] - t0) * 1000), hits["nav"]) if ok else (None, None)
    try:
        p.wait(timeout=stay)
    except subprocess.TimeoutExpired:
        p.send_signal(signal.SIGTERM)
        try:
            p.wait(30)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
    return result


def has_selfie(prof):
    # uBO keeps its cache in the extension's IndexedDB; key "selfie/staticMain" is stored with every
    # character shifted by one.
    for f in glob.glob(os.path.join(prof, "storage/default/moz-extension*/idb/*.sqlite")):
        keys = [bytes(k) for (k,) in sqlite3.connect(f).execute("select key from object_data")]
        if any(b"tfmgjf0tubujdNbjo" in k for k in keys):
            return True
    return False


def summarize(values):
    v = [x for x in values if x is not None]
    return dict(values=values, median=statistics.median(v) if v else None,
                min=min(v) if v else None, max=max(v) if v else None)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--firefox", required=True)
    ap.add_argument("--xpi", required=True, help="uBlock Origin's signed .xpi from addons.mozilla.org")
    ap.add_argument("--user-js", help="preferences to start every profile with")
    ap.add_argument("--display", default=os.environ.get("DISPLAY", ":84"))
    ap.add_argument("--rounds", type=int, default=10)
    ap.add_argument("--stay", type=float, default=4, help="seconds each measured launch stays open")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--out", default="ubo-startup.json")
    ap.add_argument("setups", nargs="*", default=["none", "ubo-45", "ubo-selfie5-45"], choices=list(SETUPS))
    args = ap.parse_args()

    srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    root = tempfile.mkdtemp(prefix="ubo-startup-")
    profiles = {n: prepare(root, n, SETUPS[n], args) for n in args.setups}
    for n in args.setups:
        print("first session", n, launch(args, *profiles[n], stay=SETUPS[n].get("warm", 8)), flush=True)
    runs = {n: [] for n in args.setups}
    for i in range(args.rounds):
        for n in args.setups:
            r = launch(args, *profiles[n], stay=args.stay)
            runs[n].append(r)
            print(i, n, r, flush=True)
    results = {}
    for n, rs in runs.items():
        results[n] = dict(start_to_load_ms=summarize([a for a, _ in rs]),
                          nav_to_load_ms=summarize([b for _, b in rs]),
                          selfie_at_end=has_selfie(profiles[n][0]) if SETUPS[n].get("ubo") else None)
    json.dump(dict(firefox=args.firefox, xpi=os.path.basename(args.xpi), rounds=args.rounds, stay=args.stay,
                   date=time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime()), results=results),
              open(args.out, "w"), indent=1)
    print(json.dumps({n: (r["start_to_load_ms"]["median"], r["nav_to_load_ms"]["median"], r["selfie_at_end"])
                      for n, r in results.items()}))
    shutil.rmtree(root, ignore_errors=True)


if __name__ == "__main__":
    main()
