<!--
Thanks for contributing. Read CONTRIBUTING.md first; every change closes an
issue (CONTRIBUTING.md, "Every change has an issue").
Title: use a Conventional Commits prefix, e.g. "fix(site): link the company's news page in the footer".
Security fixes: do not open a public pull request. Follow .github/SECURITY.md.
-->

Closes #

## Why

<!-- The problem this solves, in the words of whoever reported it. Link the
     issue above; do not restate it in a way that makes it easier. -->

## Size

<!--
  S - one file, one behaviour, under 50 lines.
  M - one area, under 400 lines, or it touches two files that must agree.
  L - more than that, or it crosses a layer: a patch under patches/, the build,
      the release pipeline, or the security model.
  If it is L, say why it cannot be split. A pull request that claims L and
  cannot say why is the one that gets stuck in review for a week.
-->
Size: S / M / L -

## Risk

<!--
  What breaks if this is wrong, who notices, and how it is undone. Name the
  blast radius: the chrome, the new tab, the address bar, sync, the shield
  lists, the site, the release pipeline. If the honest answer is "nothing, it
  is a comment", say that - it is a useful answer and it makes review faster.
-->
Risk: low / medium / high -
Breaks if wrong:
Who notices:
Undone by:

## What changed

<!-- The approach, and anything a reviewer would not see from the diff. -->

## How I tested it

<!-- The checks you ran and their results, and any manual testing. Name the
     command or the test, not "it works". If something is unverified, say which
     part and why. -->

## Screenshots

<!-- Required for visible UI changes. Include Arabic (RTL) when the layout differs. Delete this section otherwise. -->

## Checklist

- [ ] The checks CI runs pass locally, or I explained above why not.
- [ ] New user-facing strings exist in English and Arabic.
- [ ] New dependencies have a one-line reason in `docs/DEPENDENCIES.md`.
- [ ] I described results honestly and only claimed what I ran.
