# One pass over Sadim's own code, and the website against other browsers

Read and run 2026-12-24. Scope is the code Sadim adds to Firefox, about 120,000 lines in twenty folders, and the
website. Firefox itself is out of scope: Sadim takes it as it is and patches it in `patches/`, and the audits of
December already cover the release and its stability (`docs/AUDIT-RELEASE-2026-12.md`,
`docs/AUDIT-STABILITY-2026-12.md`).

Method: run every check the repository documents, then sweep for the classes of defect a fork breaks and no check
watches, then read where the sweeps pointed. Every number below is from this machine today, and everything I did not
run is named as not run.

## 1. The gates, run

| Check | Result |
| --- | --- |
| `tests/security` | 63 tests, OK |
| `tests/defaults` | 30 tests, OK |
| `tests/search` | 6 tests, OK |
| `tests/identity` | 199 tests, OK |
| `tests/launch` | 8 tests, OK |
| `site/tests` | 75 tests, pass |
| `worker/` | 76 tests, pass |
| `extensions/wasl/tests` | 85 tests, pass |
| `homepage/tests` | 72 tests, pass |
| `sponsored/tests` | 24 tests, pass |
| `tests/shield` | 155 tests, pass |
| `tests/vpn` | 18 tests, pass |
| `scripts/check-patches.py` | 104 patches, each with its reason |
| `scripts/check-names.sh` | clean |
| `scripts/launch-hosts.py check` | clean |
| `scripts/sync-icons.mjs --check` | clean |
| `node scripts/sync-sshield.mjs --check` | matches SShield at `6c271cd`, one delta kept |

`scripts/check-prefs.py` needs a Firefox source tree and was not run here. No built-browser check was run: there is no
build in this environment, and `build-linux.yml` takes hours.

That changed later the same day, by accident of the merge: a push to `main` starts `build-linux.yml` on its own, so
the merge of #215 built `efcbb0e`. The `en-US` Linux tar.xz came from that build's draft release and ran under Xvfb
with a fresh profile, and Settings, SShield read "Lists from Dec 24, 2026" over "13 lists in use. Not in this update:
phishing-links." That is section 3's row, drawn by the code in this pass, on the live bundle, in a built Sadim. It is
one row and not a pass: the panel, the captures and the rest of what section 3 defers still wait.

So the gates are green, and what follows is about the ground they do not cover.

## 2. What the sweeps found, which is mostly nothing

These are the failure modes that usually sit in a fork's own code. Each was searched for by pattern, and the search
came back empty or explainable:

- **Markup built from strings.** No `innerHTML` or `outerHTML` assignment in `components/`, `tabs/`, `extensions/`,
  `homepage/` or `newtab/`. The panel, the sidebar and the home feed build with DOM calls. Wasl's own test already
  bans `innerHTML`, `insertAdjacentHTML` and `eval` inside its rules file (`extensions/wasl/tests/rules.test.mjs`).
- **Code from text.** No `eval(` and no `new Function(` in the same trees.
- **Plain HTTP.** No `http://` endpoint in Sadim's own code. The four matches are two `matches: ["http://*/*"]`
  patterns (SShield's and Wasl's, which must match plain HTTP to act on it) and two Tor tests that assert about
  onion addresses.
- **Right to left.** Two physical `left`/`right` in every stylesheet Sadim owns, both the Windows installer's checkbox,
  and it flips under `.rtl` two lines later. The rest is logical properties. Arabic mirrors in the screenshots below.
- **Preferences.** Telemetry, the health report, Studies, Normandy, the crash auto-submit and every Safe Browsing
  remote fetch are off; DoH's rollout is off in every region; the telemetry client id is the fixed one Tor uses
  (`settings/prefs.js`, lines 289 to 322 and 416 to 497).

## 3. One thing it found that matters: a bundle can be missing a list, and the browser now says so

`node scripts/check-protection.mjs` against the live server today:

```
SShield bundle 1798120614 from 2026-12-24T13:56:54.194Z: phishing-domains 378406
(degraded: phishing-links missing)
```

The publisher's guard worked as designed: `phishing-links`' source shrank from 557,634 rules to 20,978, below the 30%
floor a list already in service gets, so `phishing-links` was left out of the bundle rather than published smaller, and
the manifest carries `omitted: [{ id, reason, kept }]` (SShield's `tools/build.mjs`, line 312, in
`SaqrCorp/SShield-Extended`).

In the browser, nothing reported it: `SadimShield.status()` returned `lists` and not `omitted`
(`components/sadimshield/SadimShield.sys.mjs`), and the panel's one note line has no state for it
(`components/sadimshield/content/panel.js`, the `_note` method). A reader running today has no link-level phishing
list and could not see it.

Brave shows this state as "Shields are down" on the shield button, and Firefox turns its shield grey with a line under
it. Closed in this pass, in the place the lists' own state already lives:

1. `components/sadimshield/SadimShieldStatus.sys.mjs` is the status line, pure, so a test reads what Settings draws:
   `missingLists(manifest)` keeps the entries the publisher left out and did not keep from the saved copy (`kept !==
   true`), and `statusLine(state, busy, locale)` puts "Not in this update: phishing-links" in front of a failed check
   and behind an expired date.
2. `SadimShield.status()` now returns `omitted`, and Settings' status row shows the line, with `$names` joined the
   reader's way by `Intl.ListFormat`, so Arabic reads «ليست في هذا التحديث: ⁨…⁩».
3. `tests/shield/status.test.mjs` holds the five states and the precedence, and `repo.test.mjs` holds the strings in
   both languages as it holds every other.

Not done: the site panel's own line. It has one note and the block count already owns it, and a change there needs a
built browser to look at, so it waits for a session with a `build` label. The Settings row is no longer in that queue:
section 1 has it read from the build of `efcbb0e`.

## 4. Where Sadim stands against the other browsers, practice by practice

The comparison is with what those browsers do publicly and with what their own sites say today (section 5) - not with
their code, which I did not read this pass.

| Practice | Firefox, Brave, Chromium, Zen, Dia | Sadim | Verdict |
| --- | --- | --- | --- |
| A protection surface per site | Brave's shields button per site with the count; Firefox's shield panel | SShield's panel: count, on or off here, pause, the lists' state | Present |
| A protection state a reader can see when it is degraded | Brave "Shields are down", Firefox's grey shield | Settings' lists row names a list a bundle is without, as of this pass (section 3) | **Was a gap, closed in this pass** |
| Lists fetched and verified | Brave's component updater, Firefox Remote Settings | Signed bundle, a pinned key set, a floor on shrinkage, verified at start | Present, and the floor is stricter than the others' |
| Telemetry off by default | Brave off, Firefox on with an opt-out, Chromium on | Off, with the fixed client id | Stronger than all of them |
| Fingerprinting | Brave farbling, Firefox FPP and RFP behind a switch | Firefox's FPP as it ships, with the canvas answer keystoned per site (docs/research/2026-12-18-fingerprinting-protection.md) | Present, no worse than Firefox |
| A walled-off tab | Chromium site isolation, Firefox Fission, Brave same | Firefox's Fission plus the Tor window as its own process | Present |
| Sidebar and spaces | Zen and Dia invented theirs | `tabs/`, spaces and folders, focus mode | Present |
| Website: one capture at readable scale | All five show the product big, no drawn interface | Was a 2x2 grid that drew a 712 px window at 476 px; now full-width rows (section 5) | **Fixed in this pass** |

## 5. The website, read against Zen, Brave, Firefox, Chrome and Dia

Screenshots of each at 1440x900 on 2026-12-24, compared with Sadim's home in English, Arabic, light, dark and at
390 px. What those five share, and Sadim now does:

- **The product is the picture, and it is large.** Zen and Dia run one capture the width of the page under one
  sentence; Brave puts three cards above the fold. Sadim's capture is now the width of the page for each of the four
  features, where before the 2x2 grid drew a 712 px window at 476 px, so a 13 px label inside a settings panel reached
  the reader at about 9 px. Drawn at 1168 px it is about 21 px, and the setting's own words read.
- **One line under the headline, one action.** Firefox: "Get the browsing experience you expect, with protection,
  control and choice built in", one button, a privacy-notice link. Brave: "Block ads. Save data. And get way faster
  webpages." Sadim keeps its single sentence, one action and the line about the two emails, and the line's size goes
  from 14 px to 15 px so it reads as a line rather than a caption.
- **Calm type, no decoration.** Zen's page is a cream ground, a serif headline with one accent word, and nothing else.
  Sadim's is the same discipline: serif display, one violet accent word, weight 400, flat surfaces, hairlines instead
  of cards in the showcase now.

What Sadim does that none of them do, and should keep: its captures say which build they came from. The four in the
showcase name `153.9.0.1b2` in their captions, the build their manifest rows record, and the shield's caption names
the commit that built it as well. None of the five can say either about their pictures.

Three defects in the captures, visible now that each is drawn 1168 px wide. The second reading, at 2x, corrects the
first about what two of them are:

1. `actions-*-light-*` carries a strip of the page behind it down its left edge and across its foot: the crop starts
   28 px left of the panel and ends 29 px below it, so the news page's words sit beside the palette. They are the
   page's words, not ghosted duplicates of the panel's own labels, as the first reading said.
2. `savers-*-light-*` is cut mid-row at the top, so a sliver of the row above floats over its first setting. `vpn-*`
   has the same sliver above its first card.
3. The hero capture is stamped `153.9.0.1a0` in `site/assets/shots/manifest.json` while the newest build is
   `153.9.0.1b3`, and its own frame holds a shortcut tooltip cut to "Add Shor…": the first picture on the page is of
   a build two versions behind, and it shows a truncated label.

The first two are crops rather than captures, and section 7 fixes them by cropping the same pixels tighter, with no
new capture and no change to the stamp. The third needs a capture from a b3 Linux build; `scripts/stamp-shots.mjs`
and a capture pass close it.

## 6. What this pass did not do

No build at the time, so no built-browser checks (`tests/*/*.py` with geckodriver), no new captures, and no change to
the panel; the one check that came later, on the build of `efcbb0e`, is the row in section 1 and nothing else. No
reading of Firefox's source beyond what the patches quote. A line-by-line reading of 120,000 lines is not a pass, it
is a project; what is above is what fifteen suites, sixteen checks and six sweeps can say, with the one real gap they
found named in section 3.

## 7. The second pass over the home page, on the owner's word

The owner read the page on 2026-12-24 and said it was still horrible, and asked for both: the two items section 5 left
and a visual comparison against other browsers. So the five first screens were taken again at 1440x900 the same day,
and the page was read in the browser at 1440, 1280 and 390, in English and Arabic, light and dark, rather than from
its source.

What the five do with the first screen, read from those captures:

- **Zen**: cream ground, one centered serif sentence with one word in italic serif, a sub-line and a dark pill, then
  the window with rounded corners on the same cream, running nearly the width of the page. Nothing else above the
  fold.
- **Brave**: white ground, one large left-aligned sans sentence, one line under it, one small button, and a row of
  three cards (search, VPN, what is new) that carries the fold. The cards are the only colour in the first screen.
- **Dia**: one saturated yellow ground from the top of the page down, the sentence centered in it, the wordmark large
  behind, and the window on a lighter panel of the same yellow with one black pill. One colour family for the page.
- **Chrome**: white, a huge centered sentence with one word in a chip, one blue button, one small line, then the
  window on a pastel panel, and a cookie bar over the bottom of it.
- **Vivaldi**: a soft pastel gradient, centered sentence, two buttons, then the window in a soft frame with a phone
  beside it.

The pattern all five keep, and which the page broke: the window stands on a ground of its own, and the ground ends
before the next thing begins. On Sadim's page the window straddled the line between the hero's night and the cream
page, so its tab strip and toolbar sat on the night and its page content on the cream, with a hard edge across it.

Four defects, all of them visible in a browser and none of them in the source:

1. **The seam under the window.** The dark ground belonged to the hero section, and the window's plate overlapped the
   hero's bottom padding, so the cream page started across the window's toolbar.
2. **The bar turned cream too early.** `prefs.js` measured the hero section alone, so the bar left its dark state a
   window's height before the dark ground actually ended.
3. **Four identical rows.** From 1120 px up, the showcase was four full-width rows of words then capture, one column,
   which reads as one row written four times; and a capture with no frame of its own floated on the page.
4. **One flat colour from the hero to the footer,** with the ask on the same cream as everything else, so the page had
   no second act and no ending.

What changed, and what holds it:

- `.a-stage`, the wrapper that already held the hero and the window's plate, carries the ground, so the night runs
  from the top of the page to a clean line below the window and the page goes on in cream. `.a-hero` keeps its
  padding and loses its own background.
- `prefs.js` measures the stage, and turns the bar cream when the bar's own bottom clears it.
- Each showcase row is two columns from 1120 px up, the words on one side and the capture on the other, the side
  taking turns; the capture sits on a matte one shade off the page (`.a-bento-stage`), and each row is numbered
  (`01` to `04`). The row copy is set larger than the old grid's.
- The drawings band (`.a-moves`) is plum and the ask (`.a-close`) is the end of it, so the page opens in the night,
  works in cream, and closes in the night. The drawings keep their light stage and read as screens in it.
- `docs/DESIGN.md` records the three grounds as the owner's, and `site/tests/build.test.mjs` names the three new
  gradient selectors one at a time in the test that keeps decoration off the site, the same way it names the hero's
  ground and the nebula.

Checked after the change: `node --test site/tests/*.test.mjs` passes 75 of 75, `site/tests/overlap.mjs` reports 192
page views and 0 colliding line pairs, and the page was photographed at 1440, 1280 and 390 in English and Arabic,
light and dark.

The captures were cropped again in the same pass, because two of the three defects in section 5 are the crop rather
than the picture. The pixels are the same capture from the same build, so the stamp does not move:

- `actions` is cut to the panel itself: 30 px off its left, 28 px off its right, 30 px off its top and 31 px off its
  bottom, so 1238x1051 becomes 1180x990 and its eight files are renamed with it. The manifest rows are renamed in
  place by hand, because `scripts/stamp-shots.mjs` has no way to move a row it has already written, and they keep the
  build, the null commit and the day they had.
- `savers` loses the 20 px of the row above its first setting: 941 becomes 921.
- `vpn` loses the 40 px above its first card: 1213 becomes 1173.

The bottoms are left alone on purpose: the four variants of a name share one height in `SHOTS`, and the Arabic card
is taller than the English one, so a common cut that cleared the English fragment would slice the Arabic card.

Still open: the hero capture. It is stamped `153.9.0.1a0` while the newest build is `153.9.0.1b3`, and its own frame
holds a tooltip cut to "Add Shor…". Nothing in the page can fix that; it needs a capture from a current Linux build,
stamped with that binary's own source stamp.

**Corrected the same evening:** b3 is not the newest build. The drafts on the releases page are the previews of the
recent changes, and the newest of them (`untagged-8273cfd134d3d154ee36`, `main` at `efcbb0e`) was downloaded and run.
The hero is not blocked on a build any more, and it is not open in the way this paragraph says. The build opened in
focus mode with no address bar, and its shield button opens a different panel from the one `shield-*` shows; the owner
answered the first the same evening ("the focus mode must turn off not on by default"), and it is off by default from
2026-12-24. What the retake still waits on is the panel. See `docs/research/2026-12-24-latest-draft-audit.md`,
sections 3, 5 and 7.
