# The release gate

Nine questions. A release is cut only when all nine answer yes. Each one is
something a person can check, and each one has a command that answers it, so
"the gate passed" means the nine were run rather than remembered.

```sh
node scripts/release-gate.mjs          # check this tree
node scripts/release-gate.mjs --list   # the nine questions
node scripts/release-gate.mjs --json   # for a script that needs the result
```

Exit status is 0 only when every condition holds. **A condition that cannot
run is a failure.** "The check did not run" and "the check passed" are the two
things this file exists to keep apart: on 2026-12-20 a card shipped with a
padding declaration that named a scale step which does not exist, the
declaration was silently dropped, and every test was green because the test
read the declaration's text instead of its effect.

## The nine

| # | The question | What answers it |
| --- | --- | --- |
| 1 | Is the version a release, with no `a` or `b` suffix, and does the release plan agree? | `version.txt` is four numbers, and `python3 scripts/sadim-version.py plan --channel release` prints the same number |
| 2 | Does the release update channel carry a build for at least one target? | `updates/channels.json` has `channels.release` with a `current` build URL |
| 3 | Does the site's copy stop calling it a beta? | the `channel` line in `site/lib/copy.mjs` carries no beta wording, in either language |
| 4 | Does every patch still carry its reason? | `python3 scripts/check-patches.py` |
| 5 | Do the security checks pass? | `python3 -m unittest discover -s tests/security` |
| 6 | Do the browser's own suites pass? | `node --test features/tests/*.test.mjs tabs/tests/*.test.mjs homepage/tests/*.test.mjs` |
| 7 | Does the published SShield bundle verify? | `node scripts/check-protection.mjs` |
| 8 | Are Mozilla's and Firefox's names gone from Sadim's own files? | `bash scripts/check-names.sh` |
| 9 | Does the release have a page of its own that is not a draft? | `site/releases/<version>.json` exists and is not marked draft or planned |

## Why these nine

They are the conditions that have actually blocked a release, or would have
shipped something wrong if nobody had looked:

- **1 and 2** are the difference between a build and a release. A build named
  `153.9.0.1b4` installs and never updates to the release; a channel with no
  release entry leaves every install on beta for ever.
- **3** is the one that survived the longest: the pages learned to switch from
  beta to release on their own, and the `channel` line and the share cards did
  not, so a stable release's own link preview called it a beta
  (`docs/AUDIT-RELEASE-2026-12.md`, section 3).
- **4** is the reason this fork stays maintainable: 103 patches, each with a
  written reason, and the drift report that checks them.
- **5, 6 and 8** are the checks that would catch a change that breaks the
  product rather than the page.
- **7** is the one that reaches the network: a bundle older than seven days
  fails, so a release cannot ship with stale blocking lists.
- **9** is the release's own page: without it the download page offers a
  version that has no notes.

## What it says tonight

Run against `main` on 2026-12-20, seven of the nine were checked (2 and 7 need
a release build and the live server) and two do not hold:

- **3** fails: `site/lib/copy.mjs` still has `channel: "Beta for Windows and
  Linux"` at line 592 and its Arabic at line 132, so a release page would print
  the beta line under its own title.
- **9** fails: `site/releases/153.9.0-1.json` is still a draft, so its page
  says the version is planned.

Both are content, not code: they are what is left between 2.5 and a stable
release, and neither needs a build to fix.

## Adding a condition

A tenth condition has to pass three tests: a person can answer it without
reading the source, a command answers it without a human deciding, and failing
it would stop a release that should have been stopped. A condition that only
restates another is noise, and noise is how a gate gets skipped.
