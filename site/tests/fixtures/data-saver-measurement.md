<!-- The measurement the site's data saver row was built on, moved out of docs/PERFORMANCE.md on 30 December 2026
     when that document left the public repository. site/tests/build.test.mjs reads it: no page may carry a proof
     line without a measurement here. -->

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
