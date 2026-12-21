#!/usr/bin/env python3
"""Render the resource bench as one markdown table: Sadim beside Brave, per scenario.

Reads every results/*.json bench.py wrote and every writes-*.json ci/writes.py wrote. The scenarios
are named in the order a reader checks them, and a measure this file does not know is still printed
under its own key rather than dropped, so a new measure shows up instead of vanishing.

A row that reads "not measured" on a run that asked for the measure means the --only key in the
workflow is wrong, not that the measure failed.

Standard library only, so the table can never fail because a virtualenv did.
"""
import argparse, json, statistics
from pathlib import Path

# (label, key, how) in reading order. `how` is "num" for a list of numbers, "mb" for a list of
# numbers reported in MB, "processes" for tabs_memory's list of dicts.
SCENARIOS = [
    ("Cold start, ms", "start_ms", "num"),
    ("Warm start, ms", "warm_start_ms", "num"),
    ("Memory, five sites, MB", "memory_mb", "num"),
    ("Memory, 1 tab, MB", "tabs1_mb", "num"),
    ("Memory, 10 tabs, MB", "tabs10_mb", "num"),
    ("Memory, 50 tabs, MB", "tabs50_mb", "num"),
    ("Processes, 10 tabs", "tabs10", "processes"),
    ("Idle CPU, % of one core", "idle_cpu_pct", "num"),
    ("Idle wakeups, /s", "idle_wakeups_per_s", "num"),
    ("Idle disk writes, MB/h", "idle_mb_written_per_hour", "num"),
    ("Idle memory at start, MB", "idle_mb_start", "num"),
    ("Idle memory at end, MB", "idle_mb_end", "num"),
    ("New tab, first paint, ms", "newtab_fcp_ms", "num"),
    ("Speedometer 3.1", "speedometer", "num"),
    ("Page load, round sum, ms", "pageload_ms_round_sums", "num"),
]

SKIP = {"version", "prefs", "oom_kills"}


def median(values):
    nums = [v for v in values if isinstance(v, (int, float))]
    if not nums:
        return None, None, None
    nums.sort()
    med = statistics.median(nums)
    if len(nums) >= 5:
        q = statistics.quantiles(nums, n=4)
        return med, q[0], q[2]
    return med, None, None


def value_of(build, key, how):
    raw = build.get(key)
    if raw is None:
        return (None, None, None)
    if how == "processes":
        return median([v.get("processes") for v in raw if isinstance(v, dict)])
    return median(raw if isinstance(raw, list) else [raw])


def cell(v):
    med, q1, q3 = v
    if med is None:
        return "not measured"
    if q1 is None:
        return f"{med:g}"
    return f"{med:g} ({q1:g} to {q3:g})"


def delta(a, b):
    if a[0] is None or b[0] is None or b[0] == 0:
        return ""
    pct = (a[0] - b[0]) / b[0] * 100
    return f"{pct:+.0f}%"


def bench_table(path, data):
    builds = [k for k in data if not k.startswith("_")]
    if not builds:
        return []
    machine = data.get("_machine", {})
    lines = [f"### {path.stem}", ""]
    if machine:
        lines += [f"Machine: cores `{machine.get('cpus')}`, memory scope `{machine.get('memory_max')}`.", ""]
    lines += ["Versions: " + ", ".join(f"`{b} {data[b].get('version', '')}`".strip() for b in builds), ""]

    header = "| Scenario | " + " | ".join(builds)
    if "sadim" in builds and "brave" in builds:
        header += " | Sadim against Brave"
    header += " |"
    lines += [header, "| --- |" + " --- |" * (len(builds) + (1 if "sadim" in builds and "brave" in builds else 0))]

    seen = set()
    for label, key, how in SCENARIOS:
        seen.add(key)
        cells = [value_of(data[b], key, how) for b in builds]
        if all(c[0] is None for c in cells):
            continue
        row = [label] + [cell(c) for c in cells]
        if "sadim" in builds and "brave" in builds:
            row.append(delta(cells[builds.index("sadim")], cells[builds.index("brave")]))
        lines.append("| " + " | ".join(row) + " |")

    extra = sorted({k for b in builds for k in data[b]} - seen - SKIP)
    for key in extra:
        cells = []
        for b in builds:
            raw = data[b].get(key)
            if isinstance(raw, list):
                cells.append(cell(median(raw)))
            elif isinstance(raw, dict):
                inner = ", ".join(f"{k} {v}" for k, v in list(raw.items())[:4])
                cells.append(inner or "{}")
            else:
                cells.append("not measured" if raw is None else str(raw))
        lines.append("| " + " | ".join([key] + cells) + " |")

    for b in builds:
        if data[b].get("oom_kills"):
            lines += ["", f"`{b}` was killed inside the memory scope: " + json.dumps(data[b]["oom_kills"])]
    lines.append("")
    return lines


def writes_table(path, data):
    lines = [f"### {path.stem}", "",
             f"Ten tabs, {data.get('minutes_per_window')} minutes per window, same profile both times.", "",
             "| Window | Written, MB/h | Top process | Files that grew |", "| --- | --- | --- | --- |"]
    for name, key in (("Fresh profile", "fresh_profile"), ("Same profile again", "same_profile_again")):
        w = data.get(key, {})
        by = w.get("by_process", {})
        top = max(by.items(), key=lambda kv: kv[1]["mb_written_per_hour"])[0] if by else "none"
        files = ", ".join(f"`{f['file']}` {f['delta_mb']} MB" for f in w.get("files_grown", [])[:3])
        lines.append(f"| {name} | {w.get('mb_written_per_hour', 'not measured')} | {top} | {files} |")
    lines += ["", f"Second window against the first: **{data.get('ratio_second_to_first')}**. "
                  f"{data.get('verdict', '')}", ""]
    touched = data.get("same_profile_again", {}).get("files_touched") or []
    if touched:
        lines += ["Most rewritten files in the second window (inotify events): "
                  + ", ".join(f"`{t['file']}` {t['events']}" for t in touched[:5]), ""]
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", default="results")
    ap.add_argument("--out", default="table.md")
    a = ap.parse_args()

    files = sorted(Path(a.results).glob("*.json"))
    lines = ["## Sadim resource bench", "",
             "Measured by `tests/bench/bench.py` on a GitHub-hosted runner: two cores, a 4 GB memory scope "
             "without swap, medians with the interquartile range. Every number here is a machine, not a promise.", ""]
    if not files:
        lines += ["No results. The bench wrote nothing, so nothing here is a measurement."]
    for path in files:
        data = json.loads(path.read_text())
        lines += writes_table(path, data) if "fresh_profile" in data else bench_table(path, data)
    lines += ["### What this does not show", "",
              "- Per-tab memory when tabs share a content process: it is apportioned, not measured.",
              "- Any machine other than the runner: a laptop with a different core count, disk or battery will differ.",
              "- Whether a change is worth shipping. That is the owner's call on these numbers, not the bench's.", ""]
    Path(a.out).write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
