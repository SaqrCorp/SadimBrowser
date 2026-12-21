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
4. **Firefox's own code, as it ships.** When the question is what Firefox does,
   read the build's jars and not a comment about them: `unzip -p omni.ja
   modules/<Name>.sys.mjs` for the modules, `unzip -l browser/omni.ja` for the
   chrome. That is the version this tree builds against, it cannot disagree
   with the build, and a comment can.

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
- **Research the fix before you write it** (owner, 2026-12-21). Read the
  upstream documentation, bug or MDN page for the exact API, or another
  browser's implementation of the same thing; for anything a person sees, read
  how a browser that carries a patch set like ours writes it (brave-core's
  `patches/`, Floorp, LibreWolf, Waterfox; Vivaldi and Arc for a surface). Put
  the URL beside each claim it supports. A source tells you what the right fix
  is; it never proves the fix works - that is still a run you watched.
- **English and Arabic are equal**, and Arabic is written natively, never
  machine-translated.
- **A declaration that is invalid does nothing and says nothing.** Prefer a
  test that reads the effect over one that reads the text: on 2026-12-20 a
  card shipped with `padding: var(--sadim-space-4) var(--sadim-space-5)`, the
  scale had no step 5, and the whole declaration was dropped with every test
  green, because the test asserted the declaration's text.
- **A change that a profile has already passed reaches it only if its gate
  moves.** `settings/prefs.js` defaults do reach an existing profile, so a
  change made there is safe. A change gated by a hand-bumped constant in code
  is the one that never arrives. `sadim.toolbar.tidyVersion` taught us: the
  sidebar button's order changed twice in `tidyNavbar` while `TIDY_VERSION`
  stayed at 2, so a profile that had tidied at 2 kept the old row, and the
  owner reported the same button again while the tree was right
  (`tabs/SadimTabs.sys.mjs`). No new one-time gate without a version that
  moves with the change, and a check that fails on a profile that has already
  run the old one.
- **A comment that names an API is a claim, and it expires.** Before building
  on a comment that names a command, pref, id or function, check that it still
  exists: in the tree, or in the shipped `omni.ja` when the API is Firefox's.
  On 2026-12-21 a Settings comment named an add-on's `_execute_sidebar_action`
  and the key id built from it after the panel had stopped being a sidebar
  action, and the id that replaced it would have been one Firefox never
  creates, because `buildKeyFromShortcut` sets an id for a sidebar-action key
  only (`modules/ExtensionShortcuts.sys.mjs`).

- **The rules a session keeps live in `docs/AGENT-MEMORY.md`, and a rule goes
  in with the change that taught it.** The page is the memory, not the history:
  each rule carries the case that taught it, what it cost and how it is
  checked, and nothing goes in it that does not change what the next session
  does. When a change teaches a rule, that change adds it in the same pull
  request, so the rule and the code that proves it arrive together - and a rule
  added later, from memory, is the failure the page exists to prevent.

## When two sources disagree

The owner's ledger beats a memory of what he said. The code beats a document
about the code. A live page beats a cached one, and the repository beats the
live page: a deploy can lag a merge, and a page that still shows the old thing
is not evidence that the change is missing.
