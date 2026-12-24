# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Compare Sadim with the Firefox ESR it is built from, and with other browsers, on one machine.

Setup (Linux, an X display such as Xvfb :77, sudo for dropping the page cache):
  python3 -m venv .venv && .venv/bin/pip install -r tests/bench/requirements.txt
  geckodriver (version in docs/DEPENDENCIES.md) next to this file or given with
  --geckodriver; for a Chromium browser such as Brave, the chromedriver of its
  Chromium version with --chromedriver; xdotool installed
Run:
  .venv/bin/python tests/bench/bench.py --display :77 --out results.json \\
      sadim=/path/to/sadim/sadim stock=/path/to/firefox/firefox \\
      brave=chromium:/opt/brave.com/brave/brave --chromedriver /path/to/chromedriver
A build is name=path for a Gecko browser and name=chromium:path for a Chromium one.
browserbench.org can stall a run (a 503 mid-run on 2026-12-10); serve Speedometer's release/3.1 branch
(github.com/WebKit/Speedometer) locally and pass --speedometer-url http://127.0.0.1:8765/?startAutomatically=true.
Results are written after every measure, so a failure keeps what was measured.
For a budget check: no other build or browser running (check uptime and ps), --cpus 0-3 so every browser runs on
the same cores, and at least --starts 10 --pageload 10 --speedometer 7. Every measure is reported as the median and
the interquartile range (q1, q3).
An old machine: run the script in a systemd scope with a memory cap and no swap, pinned to two cores; every driver
and browser it starts stays inside, and a browser the kernel kills there is recorded as an OOM kill, not a number:
  sudo systemd-run --scope -p MemoryMax=4G -p MemorySwapMax=0 -- runuser -u "$USER" -- \\
      .venv/bin/python tests/bench/bench.py --cpus 0-1 ...
(runuser keeps the user's groups, so the cold start's sudo still works inside the scope.)
Brave's /usr/bin/brave-browser is a shell script that starts the browser as a child; give the binary itself,
chromium:/opt/brave.com/brave/brave, so the window and the memory belong to the process the script watches.
A variant of a Gecko build is the same binary with preferences: --set fewer:dom.ipc.processCount.webIsolated=1 with
fewer=/path/to/sadim, so one change is measured at a time.
Measures, interleaving the builds: cold start to first window (page cache
dropped) and warm start (cache kept), memory (PSS) with five sites open, memory
at 1, 10 and 50 tabs of sites.json, idle CPU, wakeups and disk writes with ten
tabs and their memory after --idle-minutes, the new tab's elements, fonts and pictures,
Speedometer 3.1, page load time on five Arabic and English sites, the ten-site
smoke list, and startup console errors (Gecko only).
"""
import argparse, json, os, re, statistics, subprocess, tempfile, time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options as ChromeOptions
from selenium.webdriver.chrome.service import Service as ChromeService
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service

HERE = Path(__file__).parent
FIVE = ["https://www.wikipedia.org/", "https://github.com/mozilla-firefox/firefox",
        "https://www.bbc.com/news", "https://www.aljazeera.net/", "https://developer.mozilla.org/en-US/"]
SMOKE = ["https://www.wikipedia.org/", "https://ar.wikipedia.org/", "https://github.com/", "https://www.bbc.com/",
         "https://www.aljazeera.net/", "https://developer.mozilla.org/", "https://www.youtube.com/",
         "https://news.ycombinator.com/", "https://www.gov.uk/", "https://stackoverflow.com/"]
# Page load: Arabic and English news, reference and search pages, each loaded on a fresh profile.
PAGES = ["https://ar.wikipedia.org/wiki/%D8%B3%D8%AF%D9%8A%D9%85", "https://en.wikipedia.org/wiki/Nebula",
         "https://www.aljazeera.net/", "https://www.bbc.com/arabic", "https://www.bbc.com/news"]
SPEEDOMETER = "https://browserbench.org/Speedometer3.1/?startAutomatically=true"
# WebDriver's recommended preferences turn the new tab's feeds off, which leaves Sadim's home without its picture,
# weather and news; a real profile has them on.
PREFS = {"devtools.console.stdout.chrome": True, "browser.dom.window.dump.enabled": True,
         "browser.shell.checkDefaultBrowser": False,
         "browser.newtabpage.activity-stream.testing.shouldInitializeFeeds": True}
# Per build name: preferences set on top of PREFS (--set), for one-change variants of a Gecko build.
EXTRA = {}
SITES = json.loads((HERE / "sites.json").read_text())
# sites.json's international and Arabic pages, alternating, so every tab count holds both languages.
TAB_PAGES = [site["url"] for pair in zip(SITES["international"], SITES["arabic"]) for site in pair]
TAB_COUNTS = (1, 10, 50)


def env(display):
    e = dict(os.environ, DISPLAY=display, MOZ_DISABLE_CONTENT_SANDBOX="0")
    e.pop("WAYLAND_DISPLAY", None)
    return e


DRIVERS = {"gecko": HERE / "geckodriver", "chromium": HERE / "chromedriver"}
# Chromium's first-run, default-browser and keyring prompts would stall a run.
CHROMIUM_ARGS = ["--no-first-run", "--no-default-browser-check", "--password-store=basic"]


def kind(binary):
    """A build is a path (Gecko) or chromium:path."""
    return ("chromium", binary[len("chromium:"):]) if binary.startswith("chromium:") else ("gecko", binary)


def driver(binary, display, log, name=None):
    k, path = kind(binary)
    if k == "chromium":
        o = ChromeOptions()
        o.binary_location = path
        for arg in CHROMIUM_ARGS:
            o.add_argument(arg)
        svc = ChromeService(str(DRIVERS["chromium"]), log_output=open(log, "a"), env=env(display))
        return webdriver.Chrome(options=o, service=svc)
    o = Options()
    o.binary_location = path
    for k, v in {**PREFS, **EXTRA.get(name, {})}.items():
        o.set_preference(k, v)
    # Chrome-context scripts (the new tab measure) need --allow-system-access, geckodriver 0.36 and later.
    svc = Service(str(DRIVERS["gecko"]), service_args=["--allow-system-access"], log_output=open(log, "a"),
                  env=env(display))
    return webdriver.Firefox(options=o, service=svc)


def browser_pid(d):
    """The browser's main process: Gecko reports it; for Chromium, chromedriver's child."""
    if "moz:processID" in d.capabilities:
        return d.capabilities["moz:processID"]
    out = subprocess.run(["ps", "-e", "-o", "pid=,ppid="], capture_output=True, text=True).stdout
    kids = [int(p) for p, pp in (line.split() for line in out.split("\n") if line.strip())
            if int(pp) == d.service.process.pid]
    return kids[0]


def tree(pid):
    out = subprocess.run(["ps", "-e", "-o", "pid=,ppid="], capture_output=True, text=True).stdout
    kids = {}
    for line in out.split("\n"):
        if line.strip():
            p, pp = map(int, line.split())
            kids.setdefault(pp, []).append(p)
    todo, seen = [pid], []
    while todo:
        p = todo.pop()
        seen.append(p)
        todo += kids.get(p, [])
    return seen


def pss_mb(pid):
    total = 0
    for p in tree(pid):
        try:
            m = re.search(r"^Pss:\s+(\d+) kB", Path(f"/proc/{p}/smaps_rollup").read_text(), re.M)
            total += int(m.group(1)) if m else 0
        except OSError:
            pass
    return total / 1024


def window_seen(pid, display, only_visible=False):
    """Whether xdotool finds a window of this process. `only_visible` asks for a window the X server
    reports viewable; without it, any window the process owns counts."""
    args = ["xdotool", "search", "--pid", str(pid)]
    if only_visible:
        args.insert(2, "--onlyvisible")
    return subprocess.run(args, env=env(display), capture_output=True).returncode == 0


def start_time(binary, display, profile, cold=True, name=None):
    """Milliseconds to the first mapped window; cold drops the page cache first, warm keeps it.

    The poll asks for any window of the process, not only a viewable one: the bench runs under Xvfb
    with no window manager, where a window can exist and be drawn and still not be reported viewable,
    and on 2026-12-20 that cost a whole run 120 s and then reported "no window" (the capture agent hit
    the same family of problem and needed a window manager for its own windows). When the window is
    found, one `--onlyvisible` check says whether the strict test agrees, and the run prints which of
    the two saw it, so the weaker condition is visible rather than silent.

    The child's stdout and stderr go to a file beside its profile, and the tail is printed when no
    window appears in 120 s: whether the build never started, started and crashed, or started without
    a window is the one thing worth knowing, and discarding it is what made the first failure
    unreadable.
    """
    k, path = kind(binary)
    args = [path, f"--user-data-dir={profile}", *CHROMIUM_ARGS, "about:blank"] if k == "chromium" else \
        [path, "--profile", profile, "--no-remote", "about:blank"]
    if cold:
        subprocess.run(["sudo", "sh", "-c", "sync; echo 3 > /proc/sys/vm/drop_caches"], check=True)
    who = name or Path(path).name
    log_path = Path(str(profile) + ".launch.log")
    t0 = time.monotonic()
    with log_path.open("wb") as log:
        proc = subprocess.Popen(args, env=env(display), stdout=log, stderr=subprocess.STDOUT)
        # First window of the process, polled every 10 ms.
        while not window_seen(proc.pid, display):
            if time.monotonic() - t0 > 120:
                proc.kill()
                proc.wait(timeout=60)
                tail = log_path.read_text(errors="replace").strip().splitlines()[-40:]
                print(f"{who}: no window after 120 s. What the process printed:", flush=True)
                for line in tail:
                    print(f"  {line}", flush=True)
                if not tail:
                    print("  (nothing: it wrote no stdout or stderr at all)", flush=True)
                raise TimeoutError(f"no window ({who}, log: {log_path})")
            time.sleep(0.01)
        ms = (time.monotonic() - t0) * 1000
        strict = window_seen(proc.pid, display, only_visible=True)
    print(f"{who}: window after {ms:.0f} ms, by the plain --pid search; "
          f"--onlyvisible {'agrees' if strict else 'does not see it'}", flush=True)
    proc.terminate()
    proc.wait(timeout=60)
    return ms


def user_js(profile, name):
    """A Gecko profile's user.js with PREFS and the build's --set preferences."""
    prefs = {**PREFS, **EXTRA.get(name, {})}
    Path(profile, "user.js").write_text("".join(f'user_pref("{k}", {json.dumps(v)});\n' for k, v in prefs.items()))


def open_tabs(d, urls, timeout=30):
    """Opens each URL in a tab of its own; a page still loading after timeout seconds stays open and counts as failed."""
    d.set_page_load_timeout(timeout)
    failed = 0
    for i, url in enumerate(urls):
        if i:
            d.switch_to.new_window("tab")
        try:
            d.get(url)
        except Exception:  # noqa: BLE001
            failed += 1
    return failed


def tabs_memory(binary, display, log, name, count):
    """PSS of the whole browser with count tabs of TAB_PAGES open, 30 s after the last one loaded."""
    d = driver(binary, display, log, name)
    try:
        failed = open_tabs(d, TAB_PAGES[:count])
        time.sleep(30)
        pid = browser_pid(d)
        return {"mb": round(pss_mb(pid), 1), "processes": len(tree(pid)), "failed": failed}
    finally:
        d.quit()


def counters(pid):
    """CPU ticks, context switches and bytes written by the browser's process tree, read from /proc."""
    ticks = switches = written = 0
    for p in tree(pid):
        try:
            stat = Path(f"/proc/{p}/stat").read_text().rsplit(")", 1)[1].split()
            ticks += int(stat[11]) + int(stat[12])
            status = Path(f"/proc/{p}/status").read_text()
            switches += sum(int(n) for n in re.findall(r"^(?:non)?voluntary_ctxt_switches:\s+(\d+)", status, re.M))
            written += int(re.search(r"^write_bytes: (\d+)", Path(f"/proc/{p}/io").read_text(), re.M).group(1))
        except (OSError, AttributeError):
            pass
    return ticks, switches, written


def idle(binary, display, log, name, minutes):
    """Ten tabs open and left alone with the first one selected: CPU, wakeups and disk writes over the window, and
    memory at its start and end. A process that ends inside the window takes its counts with it, so they are a floor."""
    d = driver(binary, display, log, name)
    try:
        open_tabs(d, TAB_PAGES[:10])
        d.switch_to.window(d.window_handles[0])
        time.sleep(30)
        pid = browser_pid(d)
        mb_start = pss_mb(pid)
        t0, (ticks0, sw0, wr0) = time.monotonic(), counters(pid)
        time.sleep(minutes * 60)
        seconds = time.monotonic() - t0
        ticks1, sw1, wr1 = counters(pid)
        hz = os.sysconf("SC_CLK_TCK")
        return {"cpu_pct": round(100 * (ticks1 - ticks0) / hz / seconds, 2),
                "wakeups_per_s": round((sw1 - sw0) / seconds, 1),
                "mb_written_per_hour": round((wr1 - wr0) / 2**20 * 3600 / seconds, 1),
                "mb_start": round(mb_start, 1), "mb_end": round(pss_mb(pid), 1)}
    finally:
        d.quit()


# Resource timing reports nothing for privileged pages (about:newtab, chrome://newtab) in either engine, so the page
# is described by what it holds after 5 s: elements, web fonts in use, and every picture (an <img> or a CSS
# background) with its natural size, the width it is drawn at and its decoded size at 4 bytes a pixel.
NEWTAB_JS = r"""
const done = arguments[arguments.length - 1];
const natural = src => new Promise(ok => {
  const i = new Image();
  i.onload = () => ok([i.naturalWidth, i.naturalHeight]);
  i.onerror = () => ok([0, 0]);
  i.src = src;
});
setTimeout(async () => {
  const shown = [...document.querySelectorAll("*")].filter(e => e.getBoundingClientRect().width);
  const pictures = [];
  for (const e of shown) {
    const css = getComputedStyle(e).backgroundImage.match(/url\("?([^")]+)"?\)/);
    const src = e.tagName === "IMG" ? e.currentSrc : css && css[1];
    if (!src) continue;
    const [w, h] = await natural(src);
    if (w) pictures.push({w, h, drawn: Math.round(e.getBoundingClientRect().width),
                          decoded_kb: Math.round(w * h * 4 / 1024)});
  }
  const fcp = performance.getEntriesByType("paint").find(e => e.name === "first-contentful-paint");
  done({nodes: document.querySelectorAll("*").length,
        fonts: new Set([...document.fonts].filter(f => f.status === "loaded").map(f => f.family)).size,
        pictures, decoded_kb: pictures.reduce((t, p) => t + p.decoded_kb, 0),
        fcp_ms: fcp ? Math.round(fcp.startTime) : null});
}, 5000);
"""
# The numbers NEWTAB_JS returns that are reported as medians.
NEWTAB_KEYS = ("nodes", "fonts", "decoded_kb", "fcp_ms")


def newtab(binary, display, log, name):
    """The new tab page in a 1280x800 window, described by NEWTAB_JS."""
    d = driver(binary, display, log, name)
    try:
        d.set_window_size(1280, 800)
        d.set_script_timeout(30)
        if kind(binary)[0] == "chromium":
            d.get("chrome://newtab/")
        else:
            # Marionette refuses to navigate to about:newtab; open it as the new tab button does.
            with d.context(d.CONTEXT_CHROME):
                d.execute_script("gBrowser.selectedTab = gBrowser.addTrustedTab('about:newtab');")
            d.switch_to.window(d.window_handles[-1])
        return d.execute_async_script(NEWTAB_JS)
    finally:
        d.quit()


def own_group():
    """This process's cgroup v2 group, which every browser it starts shares."""
    return Path("/sys/fs/cgroup", Path("/proc/self/cgroup").read_text().strip().split("::", 1)[1].lstrip("/"))


def oom_kills(group):
    events = group / "memory.events"
    return int(re.search(r"^oom_kill (\d+)", events.read_text(), re.M).group(1)) if events.exists() else 0


def memory(binary, display, log, name=None):
    d = driver(binary, display, log, name)
    try:
        d.get(FIVE[0])
        for url in FIVE[1:]:
            d.switch_to.new_window("tab")
            d.get(url)
        time.sleep(30)
        return pss_mb(browser_pid(d))
    finally:
        d.quit()


def speedometer(binary, display, log, name=None):
    d = driver(binary, display, log, name)
    try:
        d.set_window_size(1280, 900)
        d.get(SPEEDOMETER)
        time.sleep(3)
        d.execute_script("const b = document.querySelector('.start-tests-button');"
                         "if (b && !location.hash.includes('running')) b.click();")
        deadline = time.time() + 1800
        while time.time() < deadline:
            text = d.execute_script("const e = document.querySelector('#result-number');"
                                    "return e ? e.textContent.trim() : '';")
            if text and re.match(r"^[\d.]+$", text):
                return float(text)
            time.sleep(10)
        raise TimeoutError("Speedometer did not finish")
    finally:
        d.quit()


def page_load(binary, display, log, name=None):
    """Median load time in ms (navigation start to the load event) of PAGES, each on a fresh profile."""
    times = {}
    for url in PAGES:
        d = driver(binary, display, log, name)
        try:
            d.set_page_load_timeout(90)
            d.get(url)
            nav = d.execute_script("const n = performance.getEntriesByType('navigation')[0];"
                                   "return n ? [n.loadEventEnd, n.domContentLoadedEventEnd] : null;")
            times[url] = round(nav[0]) if nav and nav[0] > 0 else None
        except Exception:  # noqa: BLE001
            times[url] = None
        finally:
            d.quit()
    return times


def smoke(binary, display, log, shots):
    d = driver(binary, display, log)
    rows = []
    try:
        d.set_page_load_timeout(60)
        for i, url in enumerate(SMOKE):
            t0 = time.monotonic()
            try:
                d.get(url)
                ok = d.execute_script("return document.readyState") == "complete" and \
                    not d.current_url.startswith("about:neterror") and bool(d.title)
                rows.append({"url": url, "ok": ok, "title": d.title[:60], "s": round(time.monotonic() - t0, 1)})
            except Exception as e:  # noqa: BLE001
                rows.append({"url": url, "ok": False, "error": str(e)[:120]})
    finally:
        d.quit()
    return rows


def console_errors(binary, display, workdir, name=None):
    """Start once on a fresh profile with chrome console output on stdout; keep error lines."""
    profile = tempfile.mkdtemp(dir=workdir)
    user_js(profile, name)
    proc = subprocess.Popen([binary, "--profile", profile, "--no-remote", "about:blank"], env=env(display),
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    time.sleep(25)
    proc.terminate()
    out, _ = proc.communicate(timeout=60)
    keep = [l for l in out.splitlines() if re.search(r"error|exception|warn|not found|failed", l, re.I)]
    return keep


def parse_sets(items):
    """--set NAME:PREF=VALUE items as {name: {pref: value}}; VALUE is read as JSON, else kept as a string."""
    prefs = {}
    for item in items:
        name, _, pref = item.partition(":")
        key, sep, value = pref.partition("=")
        if not (name and key and sep):
            raise ValueError(f"--set wants NAME:PREF=VALUE, got {item!r}")
        try:
            value = json.loads(value)
        except json.JSONDecodeError:
            pass
        prefs.setdefault(name, {})[key] = value
    return prefs


def spread(xs):
    """Median and interquartile range (inclusive quartiles)."""
    xs = sorted(xs)
    if len(xs) < 2:
        return {"median": xs[0] if xs else None, "q1": None, "q3": None, "n": len(xs)}
    q1, _, q3 = statistics.quantiles(xs, n=4, method="inclusive")
    return {"median": statistics.median(xs), "q1": round(q1, 2), "q3": round(q3, 2), "n": len(xs)}


def main():
    global SPEEDOMETER
    ap = argparse.ArgumentParser()
    ap.add_argument("--display", default=":77")
    ap.add_argument("--out", default="results.json")
    ap.add_argument("--starts", type=int, default=7)
    ap.add_argument("--memory", type=int, default=3)
    ap.add_argument("--speedometer", type=int, default=3)
    ap.add_argument("--pageload", type=int, default=3)
    ap.add_argument("--tabs", type=int, default=3, help="runs of memory at 1, 10 and 50 tabs")
    ap.add_argument("--idle", type=int, default=1, help="runs of the idle window")
    ap.add_argument("--idle-minutes", type=float, default=30)
    ap.add_argument("--newtab", type=int, default=5)
    ap.add_argument("--set", action="append", default=[], metavar="NAME:PREF=VALUE",
                    help="a preference for one Gecko build; VALUE is JSON, else a string")
    ap.add_argument("--only", default="start,memory,speedometer,pageload,smoke,console")
    ap.add_argument("--geckodriver", default=str(DRIVERS["gecko"]))
    ap.add_argument("--chromedriver", default=str(DRIVERS["chromium"]))
    ap.add_argument("--speedometer-url", default=SPEEDOMETER)
    ap.add_argument("--cpus", default="", help="pin the run, and so every browser, to these cores, e.g. 0-3")
    ap.add_argument("builds", nargs="+")
    a = ap.parse_args()
    SPEEDOMETER = a.speedometer_url
    if a.cpus:
        cores = set()
        for part in a.cpus.split(","):
            lo, _, hi = part.partition("-")
            cores.update(range(int(lo), int(hi or lo) + 1))
        os.sched_setaffinity(0, cores)  # inherited by the drivers and the browsers they start
    DRIVERS.update(gecko=Path(a.geckodriver), chromium=Path(a.chromedriver))
    builds = dict(b.split("=", 1) for b in a.builds)
    EXTRA.update(parse_sets(a.set))
    group = own_group()
    cap = group / "memory.max"
    only = a.only.split(",")
    work = tempfile.mkdtemp(prefix="bench-")
    res = {n: {"version": subprocess.run([kind(p)[1], "--version"], capture_output=True, text=True,
                                         env=env(a.display)).stdout.strip(), "prefs": EXTRA.get(n, {})}
           for n, p in builds.items()}
    res["_machine"] = {"cpus": a.cpus or "all", "memory_max": cap.read_text().strip() if cap.exists() else "unknown"}

    def save():
        Path(a.out).write_text(json.dumps(res, indent=1, ensure_ascii=False))

    def measured(n, key, fn):
        """One measurement. Processes the kernel killed inside the memory cap are recorded with it; when the kill
        ended the measurement, it has no number."""
        before = oom_kills(group)
        try:
            value = fn()
        except Exception:  # noqa: BLE001
            if oom_kills(group) == before:
                raise
            value = None
        if oom_kills(group) > before:
            res[n].setdefault("oom_kills", []).append({"measure": key, "kills": oom_kills(group) - before,
                                                       "finished": value is not None})
        return value

    if "start" in only or "warm" in only:
        profiles = {}
        for n, p in builds.items():
            profiles[n] = tempfile.mkdtemp(dir=work)
            if kind(p)[0] == "gecko":
                user_js(profiles[n], n)
            start_time(p, a.display, profiles[n], name=f"{n} (profile)")  # first run creates the profile; not counted
            res[n]["start_ms"], res[n]["warm_start_ms"] = [], []
        for _ in range(a.starts):
            for n, p in builds.items():
                if "start" in only:
                    res[n]["start_ms"].append(round(start_time(p, a.display, profiles[n], name=f"{n} cold")))
                if "warm" in only:
                    res[n]["warm_start_ms"].append(
                        round(start_time(p, a.display, profiles[n], cold=False, name=f"{n} warm")))
        save()
    if "tabs" in only:
        for count in TAB_COUNTS:
            for n in builds:
                res[n][f"tabs{count}_mb"], res[n][f"tabs{count}"] = [], []
            for _ in range(a.tabs):
                for n, p in builds.items():
                    v = measured(n, f"tabs{count}", lambda: tabs_memory(p, a.display, f"{work}/{n}.log", n, count))
                    if v:
                        res[n][f"tabs{count}"].append(v)
                        res[n][f"tabs{count}_mb"].append(v["mb"])
                    print(n, count, "tabs", v, flush=True)
                    save()
    if "idle" in only:
        for n in builds:
            res[n]["idle"] = []
        for _ in range(a.idle):
            for n, p in builds.items():
                v = measured(n, "idle", lambda: idle(p, a.display, f"{work}/{n}.log", n, a.idle_minutes))
                if v:
                    res[n]["idle"].append(v)
                    for k, x in v.items():
                        res[n].setdefault(f"idle_{k}", []).append(x)
                print(n, "idle", v, flush=True)
                save()
    if "newtab" in only:
        for n in builds:
            res[n]["newtab"] = []
        for _ in range(a.newtab):
            for n, p in builds.items():
                v = newtab(p, a.display, f"{work}/{n}.log", n)
                res[n]["newtab"].append(v)
                for k in NEWTAB_KEYS:
                    if v.get(k) is not None:
                        res[n].setdefault(f"newtab_{k}", []).append(v[k])
                save()
    for key, fn, runs in (("memory_mb", memory, a.memory), ("speedometer", speedometer, a.speedometer)):
        if key.split("_")[0] not in only:
            continue
        for n in builds:
            res[n][key] = []
        for _ in range(runs):
            for n, p in builds.items():
                v = fn(p, a.display, f"{work}/{n}-gecko.log", n)
                res[n][key].append(round(v, 2))
                print(n, key, v, flush=True)
                save()
    if "pageload" in only:
        for n in builds:
            res[n]["pageload_ms"] = {url: [] for url in PAGES}
        for _ in range(a.pageload):
            for n, p in builds.items():
                for url, ms in page_load(p, a.display, f"{work}/{n}-driver.log", n).items():
                    res[n]["pageload_ms"][url].append(ms)
                print(n, "pageload", flush=True)
                save()
        for n in builds:
            rounds = zip(*res[n]["pageload_ms"].values())
            # One sum of the five sites per round, kept only when every site loaded in that round.
            res[n]["pageload_ms_round_sums"] = [sum(r) for r in rounds if None not in r]
            per_site = {url: statistics.median(v) for url, v in
                        ((u, [x for x in xs if x is not None]) for u, xs in res[n]["pageload_ms"].items()) if v}
            res[n]["pageload_ms_site_medians"] = per_site
            # The sum of the per-site medians, comparable only when every build loaded every site.
            res[n]["pageload_ms_median"] = round(sum(per_site.values())) if len(per_site) == len(PAGES) else None
    if "smoke" in only:
        for n, p in builds.items():
            res[n]["smoke"] = smoke(p, a.display, f"{work}/{n}-gecko.log", None)
    if "console" in only:
        for n, p in builds.items():
            if kind(p)[0] == "gecko":
                res[n]["console"] = console_errors(p, a.display, work, n)
    for n in builds:
        for k in [k for k, v in res[n].items() if isinstance(v, list) and v and all(
                isinstance(x, (int, float)) for x in v)]:
                res[n][k + "_median"] = statistics.median(res[n][k])
                res[n][k + "_spread"] = spread(res[n][k])
    Path(a.out).write_text(json.dumps(res, indent=1, ensure_ascii=False))
    print(json.dumps({n: {k: v for k, v in r.items() if k.endswith("_spread")} for n, r in res.items()
                      if n != "_machine"}, indent=1))


if __name__ == "__main__":
    main()
