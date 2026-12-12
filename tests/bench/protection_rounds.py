# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Round agreement for the lab cost per blocked request.

For each pair (without, with) and measure, computes the per-site cost in each round alone (that round's value of
`without` minus `with`, divided by the requests `with` blocked in that round), then the median and 25th to 75th
percentile over sites per round. The pooled figure is summary.md's: per site, the median over rounds of `without`
minus that of `with`, divided by the median blocked count of `with`; then quartiles over sites. A figure counts as verified only if every round's median lies inside the pooled 25th to 75th percentile.
Usage: python3 protection_rounds.py out/results.json
"""
import json, statistics, sys

PAIRS = [("sadim", "sadim-ubo"), ("sadim", "sadim-privacy")]
MEASURES = [("load_ms", 1, "load time, ms per blocked"), ("quiet_ms", 1, "quiet time, ms per blocked"),
            ("mb", 1e6 / 1024, "data, KiB per blocked")]


def usable(m):
    return "error" not in m and not m.get("breakage") and m.get("load_ms") is not None and m["site"] != "youtube"


def q(xs):
    xs = sorted(xs)
    a, b, c = statistics.quantiles(xs, n=4, method="inclusive")
    return {"n": len(xs), "median": round(b, 1), "p25": round(a, 1), "p75": round(c, 1)}


def main(path):
    res = json.load(open(path))
    ms = [m for m in res["measurements"] if usable(m)]
    rounds = sorted({m["round"] for m in ms})
    get = {(m["round"], m["browser"], m["site"]): m for m in ms}
    sites = sorted({m["site"] for m in ms})
    out = {}
    for a, b in PAIRS:
        for k, unit, label in MEASURES:
            per_round = {}
            for r in rounds:
                xs = []
                for s in sites:
                    x, y = get.get((r, a, s)), get.get((r, b, s))
                    if x and y and y.get("blocked"):
                        v = (x[k] - y[k]) * unit / y["blocked"]
                        xs.append(v)
                per_round[r] = q(xs)
            pooled_xs = []
            for s in sites:
                xa = [get[(r, a, s)][k] for r in rounds if (r, a, s) in get]
                yb = [get[(r, b, s)] for r in rounds if (r, b, s) in get]
                if not xa or not yb:
                    continue
                blocked = statistics.median(m["blocked"] for m in yb)
                if blocked:
                    pooled_xs.append((statistics.median(xa) - statistics.median(m[k] for m in yb)) * unit / blocked)
            pooled = q(pooled_xs)
            agree = all(pooled["p25"] <= per_round[r]["median"] <= pooled["p75"] for r in rounds)
            out[f"{a} vs {b}: {label}"] = {"pooled": pooled, "rounds": per_round, "rounds_agree": agree,
                                           "iqr_spans_zero": pooled["p25"] < 0 < pooled["p75"]}
    json.dump(out, sys.stdout, indent=1)


if __name__ == "__main__":
    main(sys.argv[1])
