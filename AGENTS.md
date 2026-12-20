# Working in this repository

For every session that touches this code, human or agent. Read it before the
first change.

## Read first, in this order

1. `README.md` and `docs/MAP.md`: what Sadim is and where each part lives.
2. `CONTRIBUTING.md`: what a change has to meet before it can merge.
3. **The owner's ledger**, `docs/state/owner-requests.md` in
   `SaqrCorp/SadimBrowser-internal`. Every item there is his words, what done
   looks like, and where it stands. If you cannot reach that repository, say so
   in your first message instead of guessing what he asked for.

## The rules that are not negotiable

- **His words are the source.** Quote the row you are working from. Do not
  paraphrase it into something easier to finish, and do not finish a different
  item because it was next to it in the file.
- **No work merges without an issue.** The issue carries his words, what done
  looks like and the proof; the pull request closes it (`CONTRIBUTING.md`,
  "Every change has an issue").
- **Never claim a thing works that you did not run.** Name the command and its
  result, or the file and line, in the pull request. A merged commit is not
  evidence; a passing test is.
- **English and Arabic are equal**, and Arabic is written natively, never
  machine-translated.
- **A declaration that is invalid does nothing and says nothing.** Prefer a
  test that reads the effect over one that reads the text: on 2026-12-20 a
  card shipped with `padding: var(--sadim-space-4) var(--sadim-space-5)`, the
  scale had no step 5, and the whole declaration was dropped with every test
  green, because the test asserted the declaration's text.

## When two sources disagree

The owner's ledger beats a memory of what he said. The code beats a document
about the code. A live page beats a cached one, and the repository beats the
live page: a deploy can lag a merge, and a page that still shows the old thing
is not evidence that the change is missing.
