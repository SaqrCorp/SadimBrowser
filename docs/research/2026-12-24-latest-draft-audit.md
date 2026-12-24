# The newest draft, run: what it does, and why the site's pictures cannot be retaken from it yet

Read and run 2026-12-24, after the owner said the b3 build the earlier review treated as newest is old, that the
drafts are the previews of the recent changes, and that the latest one can be audited. This is that audit. It is
narrow on purpose: one build, the checks that need a browser, and what the result means for the captures on the
site. Nothing here is a verdict on the design.

## 1. Which build, and how it was run

The newest draft on the releases page by creation time is `untagged-8273cfd134d3d154ee36`, created
2026-12-24T17:31:21Z and titled "Test build: efcbb0e (main)": `main` at `efcbb0ed5a8a893d14760c4475681e6ac5ff0728`,
from workflow run 51631277147. Its `en-US` Linux tar.xz was downloaded, extracted, and run on Debian 13 under Xvfb
2732x1536 with xfwm4, with a fresh profile per language and scheme, as `scripts/shots/capture.py` sets them up.

The build names itself in `application.ini`:

```
Version=153.9.0.1a0
BuildID=20261224172436
SourceStamp=f358a201fbf6d2eac0fbb60c7b3cc5a44a864fc2
```

Two things follow from those three lines, and they matter for every stamp in `site/assets/shots/manifest.json`:

- **A test build's version string does not say which test build it is.** Every draft on the page ships
  `sadim-153.9.0.1a0.…`, because a test build does not move `version.txt`. The manifest can tell two of them apart
  only through `buildId`, and only where the row was written with `--from-binary`: the four `home-*` rows carry
  `20261221081953`, the 21 December build, which is not this one. The eight `homephone-*` rows carry neither a
  commit nor a build id (`"legacy": true`, `"commit": null`).
- **`SourceStamp` does not reliably name Sadim's commit.** Today's build says `f358a201…`, and that hash is in
  neither repository: not in `SaqrCorp/SadimBrowser` (the 1,655 commits reachable in this clone) and not in
  `SaqrCorp/SShield-Extended`. It names something outside both, so it is the stamp of the Gecko tree the build was
  made on. The 21 December a0 build's `home-*` rows say `527fffac…`, which *is* a Sadim commit — 2026-12-21,
  "shield/publish: the root page and the headers the live deploy was missing". Same field, two meanings. A row's
  `commit` is evidence only once someone has resolved it. `--from-binary` used to write the stamp straight into
  that column; from the same evening it resolves the stamp first, refuses when it is not a commit in this
  repository, and keeps it in a `sourceStamp` field of its own (section 7).

## 2. The built-browser checks: first run, and what the one open row is

`tests/browser-checks/rows.py` says in its own header that it was written 2026-12-24 and never executed. This is its
first run against a built browser:

```sh
python3 -m venv /tmp/venv
/tmp/venv/bin/pip install --require-hashes --no-deps --only-binary=:all: -r scripts/requirements-updates.txt
sudo xvfb-run --auto-servernum /tmp/venv/bin/python -B tests/browser-checks/rows.py \
  --install <build> --headed
```

The pinned requirements are needed because the script borrows `tests/update`'s Marionette client, which imports
`mardor`; without them it stops at import. I did not pass `--commit`, so both of the run's "TESTED commit" lines
read `unknown`; the flag is there for exactly that and CI should pass it.

```
ROW ص4: OPEN — tiles drawn=0 (no selector matched), feeds.topsites=False, page about:home
ROW و3: PASS — button wasl-button drawn 26px wide
ROW و4: PASS — direct show: open=True id=wasl_sadim-sidebar-action width=360px; button wasl-button via doCommand: open=True …; its own handler called
ROW ف1: PASS — items seen: context-back=, … contentAreaContextMenu-sadimFocus disabled=false
ROW ف11: PASS — items: contentAreaContextMenu-sadimFocus disabled=false
TESTED commit unknown · 5 checks, 4 passed, 1 open, 0 could not run
```

Four pass. The open row is not a broken build: **`settings/prefs.js` line 631 ships
`browser.newtabpage.activity-stream.feeds.topsites` as `false`, and has since the first Sadim commit (6f8f0b1,
2026-12-12).** The row asserts the opposite, which is Firefox's default, not Sadim's. So the build is doing what the
repository tells it to; the row is asking for a product change (shortcuts on the new tab) and has been reading that
wish as a check. Someone has to decide which of the two is wrong; I did not change either.

Two smaller things in the same run, both about the report rather than the build:

- The new-tab observation looked for `.sadim-background`'s `background-image`, found none, and printed "the new tab
  drew no background **in a headless window**". The window was headed — `--headed` was passed and Xvfb was running —
  and the screenshot the same run saved (`browser-checks-out/newtab.png`) shows the photograph drawn, with its
  credit line. The photo is simply not that element's `background-image` any more. The line's excuse is wrong in
  both halves: the mode and the conclusion.
- The run prints "TESTED commit …" first and last, and prints `unknown` when `--commit` is not passed — which is
  what the block above shows. Worth passing it in CI, where the commit is known and the tree under test is the point.

## 3. Three things the build does that the site's pictures do not show

### 3.1 Focus mode is on by default, and it hides the address bar

`sadim.focus.enabled` is `true` in `settings/prefs.js` (line 825). On a fresh profile the window opens with a single
24 px strip: tab, the site pill, three buttons on the right. There is no address bar until the pointer reaches the
top edge, and **`#sadim-shield-button` measures 0x0 while it is hidden**, so the capture path that clicks it cannot
run at all:

| `sadim.focus.enabled` | `#sadim-shield-button` rect (CSS px) |
| --- | --- |
| `true` (the default) | `0, 0, 0, 0` |
| `false` | `797, 56, 48, 34` |

Every committed capture of a toolbar — the hero plate, `shield-*`, `noref`, `actions`, `split`, `vpn`, `savers`,
`updates` — pictures the window with its chrome drawn. Whether the site should keep doing that, or picture the
default look instead, is a design decision, not a capture detail. I did not make it: the harness can be told either
way with one pref, and the frames on disk were taken the first way.

### 3.2 The shield button opens SShield's own panel, not the panel the picture shows

Since 0256fbd (2026-12-21) the button opens `gSadimShieldPanel`, with the site panel as a fallback only. On this
build, clicking `#sadim-shield-button` opens `#sadim-shield-popup`, whose text is:

```
SShield  news.example  Blocked on this page: 2  Ads 1  Trackers 1  Harmful sites 0  Annoyances 0
Site fixes 0  Dangerous sites 0  pagead2.googlesyndication.com  www.google-analytics.com
If this site seems broken, turn SShield off for it. Ads and trackers on it will load.
```

The committed `shield-en-light-814.webp` is the **site** panel: `news.example` and `Connection secure` on the top
row, the SShield area inside it, the two toggles, then the divider and `This site`. Different panel, different
words, different height. `scripts/shots/README.md` says the panel is opened "from the shield button in the address
bar, not from the identity box"; that rule now selects the wrong panel, and the picture's own surface is behind the
identity box.

### 3.3 The panel's element no longer reports its size

`#sadim-shield-popup` is a `<panel type="arrow">` and reports the arrow's box: 2x2 CSS px. The union of everything
inside it measures 29x37, and a screenshot taken 1.5 s after a pointer click on the button shows no panel drawn at
all. So the frame rule in `scripts/shots/README.md` — "the panel's own rect, 40 CSS px of chrome above its top
edge, 407 wide" — has nothing to measure on this build, before the question of which panel it is even comes up.

## 4. What the harness's own gate says

`capture.py --verify` reruns the three-blocked page and compares the crop with the committed `shield-en-light-814`:

```
"mean_difference": 44.35, "max": 24.0
```

It fails, and by the harness's own rule that means no new frame may be committed. The number is not a small drift:
the crop is 814 px wide and 904 tall whatever the panel measures, so because of 3.3 it compared a rectangle of
window around a panel that was not drawn, and because of 3.2 what it would have framed is a different panel with
different words.

## 5. What a retake needs, and the two decisions it waits on

In order, and none of it is guesswork:

1. **Decide the chrome.** Focus mode on (the default look, no address bar at rest) or off (the chrome drawn, as
   every picture on the site is now). One pref in `capture.py`'s `PREFS`, but it changes what every picture is of.
2. **Decide the panel.** The SShield panel the button opens today, the site panel the site pictures today, or both
   as two names. The frame rule then names the element that carries the size (3.3), and `--verify` is re-pointed at
   a frame taken the same way.
3. **Add openers for the four content captures.** `STATES` has one entry (`about`). `actions`, `split`, `vpn` and
   `savers` are content-area states — the F2 palette over a page, two tabs in split view, and two Settings panes —
   and none of them has an opener in the harness. Their frames are also 1424 px wide, which is a 1440 px window at
   dppx 1, while the harness runs a maximised window at dppx 2 (1229 CSS wide, 2458 device px). Retaking them means
   a second geometry in the harness, not just a new crop.
4. **Stamp with the binary, and name the commit.** `scripts/stamp-shots.mjs --from-binary <build> --commit <sha>`
   records `build`, `commit`, `buildId` and `sourceStamp`; `--build 153.9.0.1a0` alone cannot tell two test builds
   apart, and the stamp in `application.ini` is not a commit in this repository (1), so the commit has to be named.
   Since the same evening the script refuses to guess: it exits 2 rather than write an unresolvable hash as the
   commit.

Until 1 and 2 are answered, the set on disk stays as it is. It is not stale in the sense of being wrong about the
build it names; it is a picture of a chrome and a panel that today's default profile does not put on screen.

## 6. What I did not run

- No installer, no Windows build, no macOS: the draft's Linux tar.xz only.
- `scripts/check-prefs.py` (needs a Firefox source tree) and every suite that needs a source tree or network.
- The site's own gates: `node --test site/tests/*.test.mjs` passes at this commit and is not affected by anything
  above.
- No capture was written into `site/assets/shots/`, and `capture.py` is unchanged in this pass: the three edits the
  build needs (the panel's id, its content box, the focus pref) only make sense once 1 and 2 are decided, and a
  harness that half-works is worse than one that fails loudly.

## 7. What changed after this was written

The owner read sections 3 and 5 the same evening and answered the first question: "the focus mode must turn off not on
by default". That is done, and so are the two check defects in section 2:

- **Focus mode is off by default.** `settings/prefs.js` line 825 now ships `sadim.focus.enabled` as `false`, with the
  comment carrying both dates (on from 2026-12-20, off from 2026-12-24) and the reason: off, a fresh profile opens
  with the toolbar drawn, which is the window every capture on the site is of, and the shield button is reachable at
  rest. `tests/defaults/test_defaults.py` asserts the new value. Focus mode itself is unchanged: the button, the key,
  the reveal lines and the delays are all still there, and turning it on is one switch.
- **ص4 now compares the build with the tree it came from.** The row asserted Firefox's default for
  `feeds.topsites`; it now reads the value `settings/prefs.js` ships and compares. On the same `efcbb0e` build the
  run is **5 of 5 passing, 0 open** — which is the honest result, because the build was right and the row was not.
  A build made from the wrong tree still fails it, which is the failure worth catching.
- **The new-tab observation reads the page from the content context.** It used `contentDocument` from chrome, which
  is null for an out-of-process new tab, so every field came back empty and the run blamed a headless window that was
  headed. Read from the content context it says what the page draws: `background
  url("moz-newtab-wallpaper://sadim-daily-20261224/") sheet [1060, 120] page about:home`. The picture was there all
  along; the check could not see it. A headed run that draws none now says so without blaming the mode.

- **The stamper no longer writes a hash nobody can look up.** `scripts/stamp-shots.mjs --from-binary` used to copy
  `SourceStamp` into the row's `commit`, and on this build that is a Gecko commit. It resolves the stamp against this
  repository first: a stamp that resolves here is the commit, one that does not is kept in `sourceStamp` and
  `--commit` has to name the Sadim tree, with exit 2 and a sentence saying why if it does not. Checked both ways on
  today's build: refused without `--commit`, and with it the row reads `commit efcbb0e`, `buildId 20261224172436`,
  `sourceStamp f358a201…`. `site/tests` stays at 75 of 75.

Still open, and both are questions rather than work: **which panel** the `shield` capture is of (section 3.2), and the
four content captures, which need openers in `STATES` and a 1440 px window at dppx 1 (section 5). The chrome question
in 3.1 is answered: the pictures are of the toolbar, and the browser now opens that way.
