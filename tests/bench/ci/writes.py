#!/usr/bin/env python3
"""Disk writes of one browser build, in two windows over the same profile.

The question this answers: docs/PERFORMANCE.md reports about 450 MB/h written by Sadim while idle,
measured by bench.py, which gives every run a brand-new profile. A new Gecko profile downloads a
certificate-revocation filter, the OpenH264 plugin and its first cache fills, so part of that figure
may be the cost of being new rather than the cost of being idle.

Phase 1 launches on an empty profile. Phase 2 relaunches the same profile with nothing left to
download. If phase 2 is far below phase 1, the document has been reporting a bench cost as a
product cost.

Bytes come from /proc/<pid>/io write_bytes over the browser's process tree, so they include bytes
rewritten in place (a session-store rewrite shows up here and not in a file's size). Per-file
attribution comes from sampling file sizes in the profile, plus inotify events when
inotify-tools is installed, so the writer is named rather than inferred.

Linux only. Same 30 s settle as bench.py, tabs passed as arguments so no driver is needed.
"""
import argparse, json, os, re, subprocess, time
from pathlib import Path

BENCH_PREFS = {
    "devtools.console.stdout.chrome": True,
    "browser.dom.window.dump.enabled": True,
    "browser.shell.checkDefaultBrowser": False,
    "browser.newtabpage.activity-stream.testing.shouldInitializeFeeds": True,
    "browser.startup.homepage_override.mstone": "ignore",
    "browser.aboutwelcome.enabled": False,
}

TABS = [
    "https://www.wikipedia.org/", "https://ar.wikipedia.org/", "https://github.com/",
    "https://www.bbc.com/", "https://www.aljazeera.net/", "https://developer.mozilla.org/",
    "https://www.youtube.com/", "https://news.ycombinator.com/", "https://www.gov.uk/",
    "https://stackoverflow.com/",
]


def tree(pid):
    kids = {}
    for d in os.listdir("/proc"):
        if not d.isdigit():
            continue
        try:
            st = Path(f"/proc/{d}/stat").read_text().rsplit(")", 1)[1].split()
            kids.setdefault(int(st[1]), []).append(int(d))
        except (OSError, IndexError):
            pass
    out, todo = [], [pid]
    while todo:
        p = todo.pop()
        out.append(p)
        todo += kids.get(p, [])
    return out


def root_pid(marker, timeout=60):
    """The browser's own process: names the profile on its command line, is not a child type."""
    t0 = time.monotonic()
    while time.monotonic() - t0 < timeout:
        for d in os.listdir("/proc"):
            if not d.isdigit():
                continue
            try:
                cmd = Path(f"/proc/{d}/cmdline").read_bytes().replace(b"\0", b" ").decode("utf8", "replace")
            except OSError:
                continue
            if marker in cmd and "--type=" not in cmd and "-contentproc" not in cmd:
                return int(d)
        time.sleep(0.05)
    return None


def label(kind, cmd):
    if kind == "gecko":
        if "-contentproc" not in cmd:
            return "parent"
        for t in ("prealloc", "webIsolated", "web", "privilegedabout", "socket", "rdd",
                  "gpu", "forkserver", "utility", "extension"):
            if re.search(r"(^|\s)" + t + r"(\s|$)", cmd):
                return "content:" + t
        return "content:other"
    m = re.search(r"--type=([a-z-]+)", cmd)
    return m.group(1) if m else "browser"


def counters(pid, kind):
    out = {}
    for p in tree(pid):
        try:
            cmd = Path(f"/proc/{p}/cmdline").read_bytes().replace(b"\0", b" ").decode("utf8", "replace")
            write = int(re.search(r"^write_bytes: (\d+)",
                                  Path(f"/proc/{p}/io").read_text(), re.M).group(1))
            pss = re.search(r"^Pss:\s+(\d+) kB",
                            Path(f"/proc/{p}/smaps_rollup").read_text(), re.M)
            out[p] = {"label": label(kind, cmd), "write": write,
                      "pss_kb": int(pss.group(1)) if pss else 0}
        except (OSError, AttributeError):
            pass
    return out


def sizes(profile):
    out = {}
    for r, _, files in os.walk(profile):
        for f in files:
            p = Path(r, f)
            try:
                out[str(p)] = p.stat().st_size
            except OSError:
                pass
    return out


def launch(a, urls):
    env = dict(os.environ, DISPLAY=a.display, MOZ_CRASHREPORTER_DISABLE="1")
    if a.kind == "gecko":
        Path(a.profile).mkdir(parents=True, exist_ok=True)
        Path(a.profile, "user.js").write_text(
            "".join(f"user_pref({json.dumps(k)}, {json.dumps(v)});\n" for k, v in BENCH_PREFS.items()))
        args = [a.binary, "-no-remote", "-profile", a.profile,
                "-width", "1280", "-height", "720", *urls]
    else:
        args = [a.binary, f"--user-data-dir={a.profile}", "--no-first-run", "--no-default-browser-check",
                "--disable-sync", "--window-size=1280,720", *urls]
        if a.no_sandbox:
            args.append("--no-sandbox")
    return subprocess.Popen(args, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def window(a, minutes, inotify_log):
    """One idle window: write_bytes and file growth for `minutes` after a 30 s settle."""
    proc = launch(a, TABS[:a.tabs])
    root = root_pid(a.profile) or proc.pid
    time.sleep(a.settle)
    before_sizes = sizes(a.profile)
    ino = None
    if inotify_log:
        ino = subprocess.Popen(["inotifywait", "-m", "-r", "-q", "--format", "%w%f",
                                "-e", "close_write,modify", a.profile],
                               stdout=open(inotify_log, "w"), stderr=subprocess.DEVNULL)
    t0, c0 = time.monotonic(), counters(root, a.kind)
    time.sleep(minutes * 60)
    seconds = time.monotonic() - t0
    c1 = counters(root, a.kind)
    after_sizes = sizes(a.profile)
    proc.terminate()
    try:
        proc.wait(timeout=60)
    except subprocess.TimeoutExpired:
        proc.kill()
    if ino:
        ino.terminate()

    by = {}
    for p, v in c1.items():
        if p not in c0:
            continue
        b = by.setdefault(v["label"], {"write": 0, "pss": 0})
        b["write"] += max(0, v["write"] - c0[p]["write"])
        b["pss"] = max(b["pss"], v["pss_kb"])
    total = sum(b["write"] for b in by.values())

    grew = []
    for f, size in after_sizes.items():
        delta = size - before_sizes.get(f, 0)
        if delta:
            grew.append({"file": f.replace(a.profile, ""), "delta_mb": round(delta / 2**20, 2)})
    grew.sort(key=lambda x: abs(x["delta_mb"]), reverse=True)

    touched = []
    if inotify_log and Path(inotify_log).exists():
        counts = {}
        for line in Path(inotify_log).read_text(errors="replace").splitlines():
            counts[line.replace(a.profile, "")] = counts.get(line.replace(a.profile, ""), 0) + 1
        touched = [{"file": k, "events": v}
                   for k, v in sorted(counts.items(), key=lambda kv: -kv[1])[:10]]

    return {
        "minutes": round(seconds / 60, 1),
        "mb_written_per_hour": round(total / 2**20 * 3600 / seconds, 1),
        "by_process": {k: {"mb_written_per_hour": round(v["write"] / 2**20 * 3600 / seconds, 1),
                           "pss_mb": round(v["pss"] / 1024, 1)} for k, v in by.items()},
        "files_grown": grew[:10],
        "files_touched": touched,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kind", choices=["gecko", "chromium"], required=True)
    ap.add_argument("--binary", required=True)
    ap.add_argument("--profile", required=True)
    ap.add_argument("--display", default=":77")
    ap.add_argument("--minutes", type=float, default=20)
    ap.add_argument("--settle", type=float, default=30)
    ap.add_argument("--tabs", type=int, default=10)
    ap.add_argument("--no-sandbox", dest="no_sandbox", action="store_true")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    subprocess.run(["rm", "-rf", a.profile])
    has_inotify = subprocess.run(["sh", "-c", "command -v inotifywait"],
                                 capture_output=True).returncode == 0
    logs = "/tmp/writes-inotify-1.log" if has_inotify else None
    first = window(a, a.minutes, logs)
    second = window(a, a.minutes, "/tmp/writes-inotify-2.log" if has_inotify else None)

    ratio = None
    if first["mb_written_per_hour"]:
        ratio = round(second["mb_written_per_hour"] / first["mb_written_per_hour"], 2)
    verdict = "not enough data"
    if ratio is not None:
        if ratio < 0.5:
            verdict = ("first-run downloads dominate: the same profile writes far less the second time, "
                       "so a fresh-profile measurement reports a bench cost as a product cost")
        elif ratio < 0.9:
            verdict = "partly first-run: the second window is lower but the same order"
        else:
            verdict = "steady: the same profile writes as much as a new one, so the figure is the product"

    res = {"binary": a.binary, "kind": a.kind, "tabs": a.tabs, "minutes_per_window": a.minutes,
           "fresh_profile": first, "same_profile_again": second,
           "ratio_second_to_first": ratio, "verdict": verdict}
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(res, indent=2))
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
