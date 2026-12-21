# The address bar and the loading band, as built-browser checks

`test_urlbar_built.py` is the built half of the 20 December Zen comparison: the two surfaces in it that are
measured to a number and invisible in a diff. A panel with the right radius and the wrong contrast reads as
fine to everyone but the person who cannot read it, and a loading band that blinks looks perfect in whichever
frame you happened to capture. Everything else in that comparison regresses visibly, in a screenshot, where
someone will see it.

## Run it

```sh
# once, on a build: same setup as tests/performance/test_performance.py
.venv/bin/python tests/appearance/test_urlbar_built.py \
    --binary /path/to/sadim/sadim --geckodriver /path/to/geckodriver --display :77

# the pure half: thresholds, verdicts, the gate, the contrast maths. No browser, no network.
python3 tests/appearance/test_urlbar_built.py --selfcheck

# after the shadow and the blur land, so 1.11 and 1.12 stop reporting pending
... --landed N3,N4,N5
```

Options: `--group focus|band|all`, `--theme light|dark|both`, `--width`, `--narrow-width`, `--delay-ms`,
`--out results.json`, `--fixtures PATH`.

Exit codes: `0` every check PASS or PENDING and at least one ran; `1` any FAIL; `2` nothing could be measured
(no binary, no selenium, the browser would not open). A PENDING never counts as a pass in the summary line, and
a build it cannot measure is a FAIL with the reason, never a skip.

## The checks

| Id | What it decides | Threshold |
| --- | --- | --- |
| 1.1 | Field height at 1440 | 90-110 CSS |
| 1.2 | Field width at 1440 | >= 600 CSS |
| 1.3 | The surface covers the results | four points inside the panel land in `#urlbar`, background alpha >= 0.85 |
| 1.4 | Radius | 15 +/- 0.5 CSS, both themes |
| 1.5 | Outline | >= 1 CSS, not none |
| 1.6 | Field text contrast | >= 7.0:1 |
| 1.7 | Selected row text contrast | >= 4.5:1 |
| 1.8 | Secondary URL / group label contrast | >= 4.5:1 |
| 1.9 | The theme is live | light and dark resolve to different colours, each matching its token |
| 1.10 | Narrow pass | panel <= the window width |
| 1.11 | Shadow - **gated on N3** | blur >= 24 CSS, alpha >= 0.3 |
| 1.12 | Blur and the reduced-transparency gate - **gated on N4 and N5 together** | blur(>= 40px), and none under `prefers-reduced-transparency: reduce` |
| 2.1 | Band present through the whole load | every sample from first in-progress to the end |
| 2.2 | Height stable | spread <= 1 CSS |
| 2.3 | Band names the destination | the host appears in the band's text |
| 2.4 | Info glyph visible | >= 90% of the window |
| 2.5 | Progress advances | 3 consecutive non-decreasing samples, peak >= 25% of the band |
| 2.6 | Reload becomes a stop | >= 90% of the window, and not after it |
| 2.7 | Band gone on landing | within 0.5 s |
| 2.8 | Band text legible | >= 4.5:1, both themes |
| 2.9 | No band on an instant page | <= 1 sample, reload never a stop |

## Two decisions in this file worth keeping

**1.11 and 1.12 are gated; 2.1 to 2.9 are not.** The shadow and the blur are finish on a surface that exists,
so a red build every day until someone gets to them is noise, and noise is how a suite gets switched off. The
band is different: it does not exist yet (ledger ف10 and the amended أ7 owe it), and a check that says "the band
is absent in 45 of 45 samples" is the correct, loud answer. When the element lands, change the three selectors
in `fixtures/urlbar-baselines.json` and nothing else.

**Contrast is computed in Python from what the engine reports.** Not from a screenshot, and not from a
stylesheet. A stylesheet says what we wrote; the resolved value says what shipped; and a screenshot says what
the person next to you sees.

## The fixtures

`fixtures/urlbar-baselines.json` holds the numbers both sides measured on 20 December: ours from injected
declarations in a real window (audit row 60), Zen's measured live. The thresholds are ours, because a check
must fail when we regress, not when someone else's design differs. Zen's numbers are there so a failure can say
"expected 10.43, got 6.1" with something to compare against, and so nobody re-derives them.

## What this does not cover

The other 59 rows of that comparison. They are visual, and a person looking at a capture is a better check than
a script for all of them. This file is only the two where a person looking at a capture is the worse check.
