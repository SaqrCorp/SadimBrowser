# Screenshots of Sadim for the website

Every picture of the browser on the website is a screenshot of a built Sadim, except the home page's three feature
scenes, which are drawn in the page on purpose (owner, 2026-12-20): a drawing that animates shows how a feature
works, where a still only shows what the product looks like (`site/scenes/`, `docs/design/MOTION-GRAPHICS.md`).

The tabs row left the home page on the same day (owner, 2026-12-20), and that is a separate decision from the
drawing: vertical tabs, spaces and folders are what Brave, Vivaldi, Zen, Firefox and Dia already ship, so it is not
a reason to switch. It then left `everything` too, and with it `/features/`, until its picture can be retaken
without a repository's name in the tab strip (owner, 2026-12-20). The capability is still in the browser; only the
row is out, and its words wait in a comment in `site/lib/copy.mjs`.

The screenshots were taken on 2026-12-17 from the beta `153.9.0.1b2` (Linux x64) under Xvfb at twice the pixel
density, with a fresh profile per language and scheme, then cropped to the one thing the page's words describe and
saved as WebP. The pages opened in them are a local test site (`news.example`, served over HTTPS on the capture
machine) and Wikipedia's article Nebula (Arabic: «سديم»), so no real person's data is pictured.

`homephone` was retaken the same day from a test build of `153.9.0.1` with the new tab and sidebar
look that is in review for the next beta (the cards on the browser's own card colour, no lines), at 2732x1536, with
Arabic-Indic digits on the Arabic pages (`sadim.regional.arabicIndicDigits`). `tabs` was retaken with them and has
since been deleted from this directory (owner, 2026-12-20): the capture pictures a repository's name in the tab
strip, and a repository name in a served asset is still a repository name, so the files are gone rather than merely
unlinked. It comes back as four new files with the 2.5 capture.

| Name | What it shows |
| --- | --- |
| `homephone` | The same new tab cut to its cards, for the hero on a phone |
| `shield` | The site panel on `news.example`, cut to the panel: blocked on this page, ads and trackers, the servers, the switch for this site |
| `tor` | A Private window with Tor on `about:sadim-tor` once connected, the whole window at 712 px with its tab strip and toolbar, cut under the connected card (English is padded with the page's own colour to the Arabic height; captured on the beta, 2026-12-17) |
| `count` | The site panel on `news.example/live/` once all 12 test trackers and ads are blocked |
| `wasl` | The page's context menu on a news story with Wasl's submenu open |
| `nour` | The address bar with a search typed: "Search with Nour", then a page from history |
| `actions` | The actions list (F2) over a page, with the shortcuts |
| `split` | Two pages of `news.example` in split view |
| `reader` | Reader view of a story, with the Hijri date turned on in Settings, Languages, Regional. English pages never name the Hijri date (owner, 2026-12-18), so retake the four `reader-en-*` files with it off from the next build |
| `vpn` | Settings, VPN, with no connection added yet |
| `savers` | Settings, Performance: unload tabs, save energy on battery, use less data |
| `arc` | The import window with Arc picked, reading the Arc test profile in `arcimport/tests/fixtures/` |
| `updates` | The About Sadim window saying Sadim is up to date |

Each name exists as `<name>-<lang>-<scheme>-<width>.webp` for `ar` and `en`, `light` and `dark`, at two widths: the
size the page draws it at and twice that. The home page uses `homephone` on its stage, beside the hero recording;
the features page (`/<lang>/features/`) uses the rest.

`home` is gone as of 2026-12-21 (owner via main): the hero recording replaced the whole-window still on the home
page, so nothing served the eight files. The two the repository's own `README.md` shows as its banner moved to
`docs/images/`, outside the site, and are not captures of the site: the site ships none of them.
`site/lib/pages.mjs` (`SHOTS`) lists the widths and heights, and `site/tests/build.test.mjs` caps each file's size
and each page's total.

Retake them when a pictured screen changes: the same window size, a fresh profile, no other add-ons, and only
pages that are public or local. Commit all four of a name's variants together.

## Which build each picture came from

**In one look: the set on disk is older than the build, on purpose.** All 104 files were captured 2026-12-17 —
96 from `153.9.0.1b2`, the 8 `homephone-*` from `153.9.0.1` — while `version.txt` already reads `153.9.0.1` and the
build that ships is dev2.5. They are retaken once, in a single pass, from the release build (owner via main,
2026-12-21), because a set retaken from the build before the release would be stale again within hours. To check
whether the set matches what the site ships, compare the two:

    jq -r '.captures[].build' site/assets/shots/manifest.json | sort -u   # what the pictures are
    cat version.txt                                                      # what the build is

The hero recording is scheme-independent on purpose (owner via main, 2026-12-21): one clip per language, none per
theme, so in the dark theme it shows a dark window reading a light page. That is what the browser looks like in use,
because most of the web is light, and a dark clip would be a picture of a product nobody is using. Do not "fix" it
by recording a dark one; the fault it is not the same as the English page in the Arabic clip was, which was a lie
about the product's own language.

The `shield-*` files are the first stamped ones: retaken 2026-12-21 from `153.9.0.1b3` (commit `f358a20`) on the
fixture's front page, so the panel reads **Blocked on this page: 2**, the number the hero recording shows in its own
frame, and the crop is 452 CSS tall in both languages so no row is cut in either. It is the only name the home page
shows as a capture; the other two claims keep their drawings until their captures are retaken on that build, and
the rule is the manifest: a chapter shows its picture only when the picture says which build and commit it came from.

`manifest.json` in this directory is the record: one row per file with the build it was captured from, the commit that
built it, and the day. `scripts/stamp-shots.mjs` is its only writer, and it refuses a capture with no build or no
commit. `site/lib/shots.mjs` reads it: `shotCaption()` writes the sentence under a figure from the stamp and throws
when the stamp is missing, so a page cannot say "captured from the running build" while nothing records which build
(owner, 2026-12-20).

`actions`, `savers` and `vpn` were cropped again on 2026-12-24, without a new capture: the pixels are the same ones
from `153.9.0.1b2`, and only the frame moved. `actions` was cut to the panel itself, so the page behind it no longer
shows down its left edge and across its foot (1238x1051 becomes 1180x990); `savers` and `vpn` lost the sliver of the
row above their first card (941 becomes 921, 1213 becomes 1173). Their stamps did not move, because what they are of
did not change. The eight `actions-*` rows in the manifest were renamed in place by hand, since a row that already
exists cannot be moved through the script, and they keep the build, the null commit and the day it recorded.

The bottoms were left as they are: the four variants of a name share one height in `SHOTS` (`site/lib/pages.mjs`), and
the Arabic cards are taller than the English ones, so one common cut that cleared the English fragment would slice
the Arabic card.

The rows that exist today were backfilled from the paragraph above and are marked `"legacy": true` with
`"commit": null`, because the commit was never recorded at capture time. They are honest about what is known and they
cannot be captioned: retake a name with a build from a known commit, stamp it, and the caption opens.

**Why the set was not retaken on 2026-12-24, though the build was in hand.** The newest draft (`main` at `efcbb0e`,
`153.9.0.1a0`, BuildID `20261224172436`) was downloaded and run, and `scripts/shots/capture.py --verify` fails
against the committed `shield-en-light-814` at 44.4 mean difference, above the 24 the rule allows. Two reasons, both
in the product rather than the crop: that build opens in focus mode, where `#sadim-shield-button` measures 0x0 until
the toolbar is revealed, and the button now opens SShield's own panel (`#sadim-shield-popup`) rather than the site
panel this directory's `shield-*` files show. The panel's element also reports a 2x2 arrow box, so the frame rule
has nothing to measure. The first of the two is settled: focus mode is off by default from 2026-12-24, so a build from
the current tree opens with the toolbar drawn and the harness runs as written. The retake waits on which panel the
pictures should be of; the detail is in `docs/research/2026-12-24-latest-draft-audit.md`.
