# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Bar chart of a protection_bench.py summary: page load, data, CPU and memory per browser.

Bars are the median over sites (each site's median over rounds); whiskers run from the lowest to the highest
per-round median, so they show run-to-run spread, not the spread between sites.
--group split (the default) draws international and Arabic sites side by side for each browser, with the median
over all sites as a black tick; all, international or arabic draw one bar per browser.
Run: .venv/bin/python protection_chart.py out/results.json [out/chart.png] [--group split|all|international|arabic]
"""
import argparse, json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import Patch  # noqa: E402

# One neutral colour per browser, in run order.
COLOURS = ["#6b7280", "#1f4e79", "#2e7d6b", "#8a5a2b", "#7a3b5e", "#4b5563", "#5f6f52"]
PANELS = [("load_ms", "Page load (s)", 1000), ("mb", "Data (MB)", 1), ("cpu_ms", "CPU time (s)", 1000),
          ("pss_mb", "Memory, PSS (MB)", 1)]
TITLES = {"all": "all sites", "international": "international sites", "arabic": "Arabic sites"}


def bar_values(e, key, scale):
    """Median and the whisker lengths below and above it (min and max over rounds)."""
    v = e[key]
    m = (v["median"] or 0) / scale
    r = v["rounds"] or {"min": v["median"] or 0, "max": v["median"] or 0}
    return m, max(0, m - r["min"] / scale), max(0, r["max"] / scale - m)


def style(ax, label, names, ticks):
    ax.set_title(label, fontsize=10)
    ax.set_xticks(ticks, names, rotation=30, ha="right", fontsize=8)
    ax.tick_params(axis="y", labelsize=8)
    ax.set_facecolor("white")
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    ax.grid(axis="y", color="#e5e7eb", linewidth=0.6)
    ax.set_axisbelow(True)


def render(results, png, group="split"):
    res = json.loads(Path(results).read_text())
    s = res["summary"]
    groups = ("international", "arabic") if group == "split" else (group,)
    names = [n for n in res["browsers"] if all(g in s.get(n, {}) for g in groups)]
    if not names:
        print("chart: nothing to draw")
        return
    rounds = len([r for r in res["rounds"] if r["round"] not in res.get("excluded_rounds", [])])
    fig, axes = plt.subplots(1, 4, figsize=(14, 4.0), dpi=90, facecolor="white")
    err = {"elinewidth": 1, "ecolor": "#111111"}
    for ax, (key, label, scale) in zip(axes, PANELS):
        x = list(range(len(names)))
        if group == "split":
            w = 0.38
            for j, (g, hatch) in enumerate((("international", ""), ("arabic", "////"))):
                vals = [bar_values(s[n][g], key, scale) for n in names]
                ax.bar([i + (j - 0.5) * w for i in x], [v[0] for v in vals], width=w, color=COLOURS[:len(names)],
                       hatch=hatch, edgecolor="white", linewidth=0, yerr=[[v[1] for v in vals], [v[2] for v in vals]],
                       capsize=2, error_kw=err)
            if all("all" in s[n] for n in names):
                ax.scatter(x, [(s[n]["all"][key]["median"] or 0) / scale for n in names], marker="_", s=260,
                           color="#111111", linewidths=1.5, zorder=3)
        else:
            vals = [bar_values(s[n][group], key, scale) for n in names]
            ax.bar(x, [v[0] for v in vals], width=0.65, color=COLOURS[:len(names)],
                   yerr=[[v[1] for v in vals], [v[2] for v in vals]], capsize=3, error_kw=err)
        style(ax, label, names, x)
    plural = "s" if rounds != 1 else ""
    if group == "split":
        n_int = s[names[0]]["international"]["sites"]
        n_ar = s[names[0]]["arabic"]["sites"]
        fig.suptitle(f"SShield benchmark: {n_int} international (plain) and {n_ar} Arabic (hatched) sites, "
                     f"{rounds} round{plural}. Median per site; black tick: all sites; whiskers: min to max over rounds",
                     fontsize=10)
        fig.legend(handles=[Patch(facecolor="#9ca3af", label="international"),
                            Patch(facecolor="#9ca3af", hatch="////", edgecolor="white", label="Arabic")],
                   loc="lower center", ncol=2, frameon=False, fontsize=8)
        fig.tight_layout(rect=(0, 0.05, 1, 1))
    else:
        sites = s[names[0]][group]["sites"]
        fig.suptitle(f"SShield benchmark, {TITLES[group]} ({sites} sites, {rounds} round{plural}): "
                     "median per site, whiskers min to max over rounds", fontsize=10)
        fig.tight_layout()
    fig.savefig(png, facecolor="white")
    plt.close(fig)
    print(f"chart: {png} ({Path(png).stat().st_size // 1024} KB)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("results")
    ap.add_argument("png", nargs="?")
    ap.add_argument("--group", default="split", choices=["split", "all", "international", "arabic"])
    a = ap.parse_args()
    render(a.results, a.png or str(Path(a.results).with_name(f"chart-{a.group}.png")), a.group)
