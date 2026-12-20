# Resource bench in CI

`bench-resources.yml` runs `tests/bench/bench.py` on a GitHub-hosted runner, with the method
`docs/PERFORMANCE.md` already states: two cores (`--cpus 0-1`), a 4 GB memory scope without swap
(`systemd-run --scope -p MemoryMax=4G -p MemorySwapMax=0`), medians with the interquartile range,
ten rounds for the start medians, ten-minute idle windows. A shortened version of that method is a
different method, so the workflow does not shorten it.

## What runs

| Job | What it measures |
| --- | --- |
| `bench` | Baseline, Sadim against Brave: start, warm start, memory at five sites and at 1/10/50 tabs, idle CPU, wakeups, disk writes, the new tab, Speedometer, page load. Then lever 1 (preallocated content processes 3, 1 and 0) and lever 2 (newtab preload on and off), each as a separate `--set` variant of the same binary, so the levers are measured on one machine in one job. |
| `writes` | `ci/writes.py` per browser: ten tabs, twenty minutes on a fresh profile, then twenty minutes again on the same profile. Phase two has nothing left to download, so the difference between the phases is the cost of being a new profile. |

Results land as an artifact (`resource-bench`, `resource-writes`) and in the job summary. On a pull
request the table is also posted as one comment, edited in place on each run.

Nothing here publishes, tags, stages a release, or changes a default. The workflow reads the Sadim
prerelease asset and Brave's own `.deb`; it writes only its artifacts and the pull request comment.

## Running it

Actions, Resource bench, Run workflow. Inputs: `sadim_tag` (default `v153.9.0.1b3`), `brave_version`
(default `1.101.63`, the version `docs/PERFORMANCE.md` names, so the two tables are comparable),
`rounds`, `idle_minutes`.

## Two things to check on the first run

1. `--only` keys. The workflow passes measure names explicitly, and `bench.py` ignores a name it does
   not know. If a row in the table reads `not measured` for a measure that was asked for, that key is
   wrong; fix the workflow, not the bench.
2. Driver versions. `geckodriver` is pinned to v0.36.0 and should be bumped whenever
   `docs/DEPENDENCIES.md` moves. `chromedriver` is resolved from Chrome for Testing by the Chromium
   major of the Brave build being installed, so it follows `brave_version` automatically.

## Reading the numbers

The scenario list, not one headline number, is the claim: memory at one tab, memory at ten tabs,
cold start, warm start, idle CPU, disk writes per hour, and the first navigation after the prealloc
cut. On the figures in `docs/PERFORMANCE.md` Sadim loses most of those today. The defensible claim is
narrow: memory at ten or more tabs once a budget exists, and writes per hour once the fresh-profile
question is settled. Do not let it widen when a number looks good.
