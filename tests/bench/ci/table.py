#!/usr/bin/env python3
"""Render the resource bench results as one markdown table.

Reads every results/*.json that bench.py wrote and every writes-*.json that ci/writes.py wrote.
bench.py's result shapes change as measures are added, so this walks whatever is there instead of
naming keys: each build becomes a column, each measure a row, a list of rounds becomes
"median (q1 to q3)", None becomes "not measured", and a measure this file does not recognise is
still shown rather than dropped.

A row that reads "not measured" on a run that asked for it means the --only key for that measure is
wrong, not that the measure failed.
"""
import argparse, json, statistics
from pathlib import Path

LABELS = {
    "start_ms": "Cold start, ms",
    "warm_start_ms": "Warm start, ms",
    "memory": "Memory, five sites, MB",
    "tabs": "Memory at 1, 10, 50 tabs, MB",
    "idle": "Idle, ten tabs",
    "newtab": "New tab",
    "speedometer": "Speedometer 3.1",
    "pageload": "Page load, round sum, ms",
    "smoke": "Smoke list",
    "console": "Startup console errors",
}


def cell(value):
    if value is None:
        return "not measured"
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, (int, float)):
        return f"{value:g}"
    if isinstance(value, list):
        nums = [v for v in value if isinstance(v, (int, float))]
        if not nums:
            return f"{len(value)} entries"
        nums.sort()
        med = statistics.median(nums)
        if len(nums) >= 5:
            q1 = statistics.quantiles(nums, n=4)[0]
            q3 = statistics.quantiles(nums, n=4)[2]
            return f"{med:g} ({q1:g} to {q3:g}), n={len(nums)}"
        return f"{med:g}, n={len(nums)}"
    if isinstance(value, dict):
        inner = ", ".join(f"{k} {cell(v)}" for k, v in list(value.items())[:6])
        return inner or "{}"
    return str(value)


def bench_table(path, data):
    builds = [k for k in data if not k.startswith("_")]
    if not builds:
        return []
    machine = data.get("_machine", {})
    lines = [f"### {path.stem}", ""]
    if machine:
        lines += [f"Machine: cores `{machine.get('cpus')}`, memory scope `{machine.get('memory_max')}`.", ""]
    versions = [f"{b} {data[b].get('version', '')}".strip() for b in builds]
    lines += ["Versions: " + ", ".join(f"`{v}`" for v in versions), ""]
    keys = []
    for b in builds:
        for k in data[b]:
            if k not in ("version", "prefs", "oom_kills") and k not in keys:
                keys.append(k)
    header = "| Measure | " + " | ".join(builds) + " |"
    lines += [header, "| --- |" + " --- |" * len(builds)]
    for k in keys:
        row = [LABELS.get(k, k)]
        for b in builds:
            row.append(cell(data[b].get(k)))
        lines.append("| " + " | ".join(row) + " |")
    for b in builds:
        if data[b].get("oom_kills"):
            lines += ["", f"`{b}` was killed inside the memory scope: "
                          + json.dumps(data[b]["oom_kills"])]
    lines.append("")
    return lines


def writes_table(path, data):
    lines = [f"### {path.stem}", "",
             f"Ten tabs, {data.get('minutes_per_window')} minutes per window, same profile both times.", ""]
    lines += ["| Window | Written, MB/h | Top process | Files that grew |",
              "| --- | --- | --- | --- |"]
    for name, key in (("Fresh profile", "fresh_profile"), ("Same profile again", "same_profile_again")):
        w = data.get(key, {})
        by = w.get("by_process", {})
        top = max(by.items(), key=lambda kv: kv[1]["mb_written_per_hour"])[0] if by else "none"
        files = ", ".join(f"`{f['file']}` {f['delta_mb']} MB" for f in w.get("files_grown", [])[:3])
        lines.append(f"| {name} | {w.get('mb_written_per_hour', 'not measured')} | {top} | {files} |")
    lines += ["", f"Second window against first: **{data.get('ratio_second_to_first')}**. "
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
             "without swap, medians with the interquartile range. Every number is a machine, not a promise.", ""]
    if not files:
        lines += ["No results. The bench did not write anything, so nothing here is a measurement."]
    for path in files:
        data = json.loads(path.read_text())
        if "fresh_profile" in data:
            lines += writes_table(path, data)
        else:
            lines += bench_table(path, data)
    lines += ["### What this does not show", "",
              "- Per-tab memory when tabs share a content process: it is apportioned, not measured.",
              "- Anything about a machine other than the runner: a laptop with a different core count, "
              "a different disk or a battery will differ.",
              "- Whether a change is worth shipping: that is the owner's call on these numbers, not the bench's.",
              ""]
    Path(a.out).write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
