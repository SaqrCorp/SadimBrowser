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

What Sadim does that none of them do, and should keep: every capture carries the build and commit it came from, which
none of the five can say about theirs.

Three defects in the captures themselves, which a CSS change cannot fix and which need new captures from a build:

1. `actions-*-light-*` has ghosted duplicates of its own menu labels to the left of the panel, visible once the
   capture is drawn large.
2. `savers-*-light-*` is cut mid-row at the top, so its first setting has half a label.
3. The hero capture is stamped `153.9.0.1a0` in `site/assets/shots/manifest.json`, while the newest build is
   `153.9.0.1b3`: the first picture on the page is of a build two versions behind. `scripts/stamp-shots.mjs` and a
   capture pass from a b3 Linux build close all three.

## 6. What this pass did not do

No build at the time, so no built-browser checks (`tests/*/*.py` with geckodriver), no new captures, and no change to
the panel; the one check that came later, on the build of `efcbb0e`, is the row in section 1 and nothing else. No
reading of Firefox's source beyond what the patches quote. A line-by-line reading of 120,000 lines is not a pass, it
is a project; what is above is what fifteen suites, sixteen checks and six sweeps can say, with the one real gap they
found named in section 3.
