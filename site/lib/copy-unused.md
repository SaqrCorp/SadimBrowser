# Strings in `copy.mjs` that no page renders

Measured 2026-12-21, on `main` at `57a8050`. 35 of the file's 244 keys are defined in both languages and
appear in nothing the build writes: no page, feed, sitemap, manifest or `llms.txt`.

## How this was measured, and what the measurement cannot see

The keys are in `copy.mjs`; the question is whether the build reads them. Reading the source for the key name is
not enough, because some keys are read as `t[key]` from a list (`HELP`, `FAMILY`, `COMPANY_PAGES`, `LEGAL`,
`KINDS`, `DONE_KEYS`, `SINGLE`), and a key reached that way is named nowhere near the code that renders it.

So the test was run on the output instead of the source: every candidate's value was replaced with a unique token
(`ZZ<key>ZZ`, and each element of an array), the site was built, and the output was searched for the token. A key
whose token appears is rendered, through whatever path. Two of the 37 candidates appeared that way, `windowsName`
and `linuxName`, in the browser's structured data; the other 35 appeared nowhere.

The method has one blind spot, and it is the reason nothing was deleted on the strength of it: **a key whose
rendering path this build does not exercise reads as unused.** The download page's file, install and check
sections are the obvious example. `downloadButtons()`, `fileRow()` and `nextStep()` still exist and still read
their own keys, so those keys are live in the sense that the code that renders them is present; the strings below
are not among them, but a future gate could reintroduce a path this measurement cannot see. Deleting a string is
therefore a copy decision, made by reading each one, not a cleanup the measurement can make on its own.

## The 35

**The download page before it became the closed-gate page (22).** `downloadPageTitle`, `downloadPageLead`,
`downloadDescription`, `filesTitle`, `installTitle`, `installSteps`, `linuxSteps`, `checkTitle`, `checkBody`,
`checkRun`, `checkWhy`, `checkOpen`, `checkLinux`, `checkWindows`, `needsTitle`, `windowsNeeds`, `linuxNeeds`,
`notesTitle`, `notesBody`, `techTitle`, `windowsWarnLink`, `detectedOther`. The page is `dlSoonTitle` and
`dlSoonLead` now; these describe sections that page no longer has.

**The still hero the recording replaced (5).** `heroAlt`, `heroVideoAlt`, `heroVideoLine`, `playRecording`,
`heroPlatforms`. `playRecording` named a play control the hero does not have (owner, 2026-12-20: no pause control
on the clip).

**The privacy page's old links (5).** `proofLink`, `privacyMore`, `privacyPageLink`, `privacySecurity`,
`privacyIssues`.

**Leftovers (3).** `footLicence`, `waitlistPick`, `waitlistButton`. The footer's licence line and the waitlist
button are written from other keys.

## The decision

Not taken tonight (owner via main, 2026-12-21): 35 strings is a copy decision, and one false negative in the test
above would take a sentence off a page. The list stays here so the decision is one line: say the word and they go,
and the test that would notice is `site/tests/build.test.mjs`, which fails on a key a page names and the file does
not define, not on a key nothing names.
