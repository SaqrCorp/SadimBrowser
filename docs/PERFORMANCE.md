# Sadim: performance measurements

What Sadim costs on a machine, measured with `tests/bench/bench.py` against Brave on the same machine. The sources
and the reasoning behind each candidate change are in internal performance-sources notes; Sadim's memory and
energy savers are in internal performance notes. Nothing here is a claim about a machine it was not run on.

## 1. Method

- **Machine:** the [code]smith sandbox, Ubuntu 24.04, Xvfb at 1280 by 720, no GPU. Each browser is pinned to two
  cores (`taskset -c 0-1`) and run in a 4 GB memory scope without swap
  (`systemd-run --scope -p MemoryMax=4G -p MemorySwapMax=0`), to stand in for the owner's 8 GB, four-core laptop with
  other programs open. One browser runs at a time.
- **Builds:** Sadim from pull request #31 at d2236a1 (`sadim-153.9.0esr`, Linux x64, PGO and LTO, from the branch's
  draft release); Brave 1.101.63 (Chromium 159) from Brave's apt repository.
- **Statistics:** the median, with the interquartile range (IQR) where a run has five rounds or more. A difference
  smaller than the spread settles nothing.
- **Limit:** Gecko on Linux reads `/proc/meminfo`, not the cgroup limit, so it never sees the 4 GB as low memory and a
  capped scope cannot test tab unloading. The 4 GB scope measures cost, not behaviour under pressure.

## 2. Sadim against Brave (d2236a1, 2026-12-11)

| Measure | Sadim | Brave | Rounds |
| --- | --- | --- | --- |
| Cold start | 636 ms | 302 ms | 10 |
| Warm start | about 500 ms | about 128 ms | 10 |
| Memory, 1 tab (three runs) | 723.5, 712.6, 585.1 MB in 11 processes | 528.9, 309.8, 298.5 MB in 9 processes | 3 |
| Memory, 10 tabs (five runs) | 1,733.6 to 1,888.8 MB in 22 to 25 processes | 1,663.3 to 1,700.9 MB in 31 processes | 5 |
| Memory, 50 tabs | not measured: the 4 GB scope was killed twice | not measured | |
| Speedometer 3.1 | 22.5 (IQR 22.2 to 23.6) | 27.4 (IQR 26.9 to 29.55) | 3 |
| Page load, sum of a round of `sites.json` | 4,807 ms (IQR 4,723 to 4,844) | 3,468 ms (IQR 3,388 to 3,473) | 5 |
| New tab: first contentful paint | 229 ms (IQR 227 to 258) | 120 ms | 5 |
| New tab: elements | 110 | 133 | 5 |
| New tab: web fonts loaded | 1 | 0 | 5 |
| New tab: pictures decoded | 9,600 KB | 14,400 KB | 5 |

Speedometer with three rounds and two cores is a rough figure; on four cores (pull request #22, e00dc01) it was 32.7
for Sadim and 43.4 for Brave.

Idle, one tab, 10 minutes:

| Measure | Sadim, run 1 | Sadim, run 2 | Brave |
| --- | --- | --- | --- |
| CPU | 12.19% | 12.34% | 7.73% |
| Wakeups a second | 367 | 367 | 496 |
| Disk writes an hour | 446.5 MB | withdrawn, see below | 404 MB |

**Disk writes (2026-12-20).** The idle table above gave the second run on the same profile the same cost as the first (446.5 MB an hour, then 451.8, one tab for ten minutes). That row assumed a second run costs what the first costs; a different measurement, ten tabs left alone for 20 minutes on a GitHub-hosted `ubuntu-24.04` runner inside a `MemoryMax=4G` scope, medians with the interquartile range, puts a fresh profile at **317.5 MB an hour** and a second run of that same profile at **37.2 MB an hour** — a factor of eight apart. The second figure is therefore withdrawn as unreproduced and not replaced. The fresh window is first-run cost: cache2 entries and `crlite.filter`, 6.8 MB, and its largest single writer is the browser's own chrome-process IndexedDB at 9,430 inotify events, not a page. `tests/bench/ci/writes.py` measures this, `.github/workflows/bench-resources.yml` runs it, and the `resource-writes` artifact carries the table.

### Before and after the combined pull request, 4 GB and 2 GB (2026-12-11)

The same method, one bench run each: "before" is d2236a1, "after" is a5237f7 (the Linux tar.xz from pull request
#31, built on GitHub's `ubuntu-24.04` with PGO and LTO), Brave as above. The 2 GB rows use `MemoryMax=2G`. Memory is
the sum over processes with the `sites.json` pages open. Medians, IQR in brackets; n is the rounds per browser.

| Measure | Sadim before, 4 GB | Sadim after, 4 GB | Brave, 4 GB | Sadim before, 2 GB | Brave, 2 GB |
| --- | --- | --- | --- | --- | --- |
| Cold start (n 10) | 636 ms | 679 ms (640 to 717) | 364 ms (344 to 378) | 880 ms (824 to 965) | 407 ms (369 to 452) |
| Memory (n 3) | not taken | 1,107.6 MB (1,064.6 to 1,115.6) | 945.1 MB (929.7 to 947.0) | 1,099.0 MB (1,091.8 to 1,146.5) | 932.4 MB (927.2 to 951.7) |
| Speedometer 3.1 (n 3) | 22.5 (22.2 to 23.6) | 22.7 (21.2 to 23.6) | 26.4 (26.3 to 26.7) | 22.8 (22.8 to 23.2) | 30.8 (30.4 to 31.3) |
| Page load, round sum (n 5) | 4,807 ms | 5,835 ms (5,037 to 6,045) | 4,561 ms (3,540 to 5,155) | 3,753 ms (3,737 to 4,166) | 3,364 ms (3,288 to 3,385) |
| New tab: first contentful paint (n 5) | 229 ms | 207 ms (182 to 237) | 132 ms (120 to 156) | 236 ms (233 to 245) | 124 ms (116 to 136) |
| New tab: elements | 110 | 119 | 133 | 119 | 133 |
| New tab: web fonts | 1 | 1 | 0 | 1 | 0 |
| New tab: pictures decoded | 9,600 KB | 9,600 KB | 14,400 KB | 9,600 KB | 14,400 KB |

- Before and after are within each other's spread on start, Speedometer and the new tab's first paint: the combined
  pull request neither won nor lost measurable speed. Page load goes over the network, and Brave's own sums moved
  from 3,468 to 4,561 ms between runs, so those rows compare browsers within one run only.
- Sadim is behind Brave on start, memory, Speedometer and the new tab's first paint at both sizes. It is ahead only on
  the new tab's element count and decoded picture size.
- The 2 GB run of a5237f7 is not in this table: it had not finished when this was written.
- **What the memory figures include.** Every figure above was taken with SShield on, and SShield keeps every rule's
  text: about 4.8 MB of engine and 16 MB of process memory (`docs/SHIELD.md` section 9.1). It is not a diagnostic
  that could be turned off to lower the number. The core names the list a matched rule came from by hashing the
  rule's text, and a page load is stopped only when that list is a harmful one, so without the texts a harmful-sites
  page loads instead of being stopped, with nothing red to say so. A memory figure quoted without this sentence is a
  figure for a browser that no longer does that job, and stopping the job to win the comparison would be a different
  product measured against the same name.

## 3. Pictures and packages

- **Picture of the day:** the new tab now asks Wikimedia Commons for 1280 px on a screen up to 1280 px wide and 1920 px
  above it. Over the pictures sampled, 1280 px files are about 367 KB (4.2 MB decoded) and 1920 px about 764 KB
  (9.4 MB decoded), medians.
- **Packages** on the branch's draft release at d2236a1: the Linux tar.xz is 94,425,752 bytes; the Windows installers
  are 98,008,211 (English) and 98,000,930 (Arabic) bytes; the Windows zip 147,654,770 bytes.

## 4. Measured, not changed

Two one-preference variants of the idle test were prepared with `bench.py --set`: background timers, and the session
store. Neither run produced numbers, so no preference was
changed for performance in this round. The idle disk writes (about 450 MB an hour) are the first thing to measure
again: the session store is a likely writer, UNVERIFIED.

Shipped in this round, each a look or a choice, not a measured saving: unloaded tabs fade
(`browser.tabs.fadeOutUnloadedTabs`) and compact density is listed in Customize (`browser.compactmode.show`), rows I27
and I28 of internal identity notes.

## 5. Data saver (2026-12-15)

"Use less data" (Settings, Performance; `components/sadimperformance/SadimDataSaver.sys.mjs`, off by default) on one
test page served from the sandbox: a 7,725,846-byte WebM video with `autoplay muted`, a 113,421-byte animated GIF, a
1,080,704-byte `rel=prefetch` file and a `rel=preconnect` to a second local server. Sadim 153.9.0.1b1 for Linux with
the data saver's files put in its `omni.ja`, a new profile each run, 10 seconds on the page, bytes counted by the
server. Three runs each, the same every run.

| | Off | On |
| --- | --- | --- |
| Bytes served | 8,920,391 | 113,841 |
| Video | 7,725,846 bytes, playing | 0 bytes, waits for the user |
| Prefetched file | 1,080,704 bytes | 0 bytes |
| Preconnect to the second server | 1 connection | none |
| Animated picture | 113,421 bytes, loops | 113,421 bytes, plays once |

The saving depends on the page: a page without video, prefetch or preconnect saves nothing, and the page itself and
its pictures load as before. DNS prefetching was not measured: the test had no DNS.

## 6. Data saver, re-measured (2026-12-21)

The website carried two different starting points for this figure - 8.3 MB on one page, 8.9 MB on another - and
neither had been measured on a current build. Section 5 stands as the record of 2026-12-15. This is a second run, on
its own page: the two rows are not comparable line for line, because the prefetch fired here in neither state.

Page: a 7,561,815-byte H.264 video with `autoplay muted loop`, a 157,045-byte animated GIF, a `rel=prefetch` file and
a `rel=preconnect` to a closed port, served from this machine. Sadim 153.9.0.1a0 for Linux, SourceStamp
`527fffac2857484bb195e021131fa23fe275f6e5`, BuildID 20261221081953, a new profile each run, six seconds on the page,
bytes counted by the server that served it. Four runs in each state, identical to the byte in all four.

| | Off | On |
| --- | --- | --- |
| Bytes served | 7,719,320 | 157,505 |
| Requests | 3 | 2 |
| Video | 7,561,815 bytes, requested | never requested |
| Prefetched file | not requested in either state | not requested |
| Animated picture | 157,045 bytes | 157,045 bytes |

The gate is `sadim.datasaver.enabled` and it is real in this build: with the pref on the video request never happens,
so the saving is the whole video rather than a deferred start. What this run does not show is the prefetch saving
that section 5 measured, because the prefetch never fired on this page in this harness.

Pending: the website's figure waits for a run of this same harness on a build at head, so the number the page carries
is the number of the build it ships with. Until then the page carries no figure at all.
