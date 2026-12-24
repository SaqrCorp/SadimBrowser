# Contributing to SadimBrowser

Thank you for helping. This guide covers how to propose a change and get a
pull request merged.

By taking part you agree to follow the [Code of Conduct](.github/CODE_OF_CONDUCT.md).
How decisions are made is described in [GOVERNANCE.md](.github/GOVERNANCE.md).

## Before you start

- Read [README.md](README.md) and [docs/ENGINEERING.md](docs/ENGINEERING.md).
- **Bugs and small fixes:** open an issue first if there is not one - a
  single line is enough - and let the pull request close it.
- **Features and larger changes** (a new dependency, a new top-level
  directory, a change to the security model or the release process): open an
  issue first, so the design can be agreed before you write code.
- **Security problems:** do not open an issue. Follow
  [SECURITY.md](.github/SECURITY.md).

## Project rules

- English and Arabic are equal. Every user-facing string exists in both, and
  Arabic is written natively, never machine-translated. Layouts work
  right-to-left.
- Task first (owner, 2026-12-16). People open Sadim to get to a page, not to
  read about Sadim. The first screen is a usable new tab with the address bar
  focused. Every change removes steps: no account before a result unless the
  task needs one; limits shown before the person starts, never after; after a
  result, the next action is one click. Text inside the browser is
  instructions and results, never selling Sadim. The website keeps Download
  one click away. Judge a change by the steps and seconds from opening Sadim
  to being on the page. Details: `docs/DESIGN.md`, "Task first".
- Every public claim points to something that exists.
- Every dependency gets a one-line reason in `docs/DEPENDENCIES.md`.
- Report results honestly. Never claim something works that was not run.

## Every change has an issue

No work merges without an issue, however small. The issue is where his words,
what done looks like and the proof are written down **before** the code
exists; the pull request closes it. A pull request on its own loses the why,
and the why is the part that cannot be reconstructed from a diff.

- If the item comes from the owner's ledger (`docs/state/owner-requests.md`),
  open the **Work item** form: it asks for the row number, his words copied
  rather than paraphrased, what done looks like, and what will prove it.
- The proof is named in the issue, before the work. A pull request does not
  get to choose its own evidence after the fact.
- "Closes #123" in the pull request body, and the pull request does one issue.

## Commits and pull requests

- Keep each pull request to one change. Split unrelated work.
- Branches are named `<github-login>/<short-slug>`.
- Write commit messages and the pull request title in the
  [Conventional Commits](https://www.conventionalcommits.org/) style:

  ```text
  feat(tabs): keep a pinned tab's place after a restart
  fix(site): link the company's news page in the footer
  docs: document the release secrets
  ```

- Fill in the pull request template, including screenshots for visible
  changes (Arabic too when the layout differs).
