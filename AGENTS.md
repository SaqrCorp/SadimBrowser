# Sadim

A Firefox ESR fork with its own new tab, sidebar, shield, split view, VPN wiring, Tor window and reader. The marketing site is in `site/`.

## Rule zero: research it, or label it a guess

Nothing lands here because an agent thought it sounded right. That is how a codebase fills with plausible, unverifiable things that nobody can defend later — invented APIs, invented metrics, invented "best practice", copy that reads like every other landing page.

Before implementing anything, find the source and carry it into the commit or the pull request:

| What you are writing | Where the source comes from |
| --- | --- |
| Browser behaviour, a pref, an API | MDN, WHATWG, Bugzilla, the Firefox tree in this repo, `./mach` output |
| Web platform, HTML, accessibility | W3C / WHATWG specs, WCAG 2.2, the ARIA Authoring Practices |
| Design, layout, motion, type | the real product's live site and its actual markup — capture it, quote the rule you are copying, name the date |
| Security, headers, crypto | OWASP, RFCs, vendor advisories, Mozilla's own guidance |
| This repo's own rules | the dated comments in `site/assets/site.css`, `docs/`, and the owner's issues |

Write the citation where the next reader will see it: a comment beside the rule, a line in the PR body, a link in the commit. "Because it is conventional" is not a source. "Because a model generated it" is not a source.

If no source exists, say so out loud — "no source found; this is a guess" — and put the guess in the PR where a human can veto it. A labelled guess is allowed. An unlabelled guess presented as fact is the failure this rule exists to prevent.

Three concrete bans that follow from it:

- No invented numbers. A statistic, a benchmark or a "40% faster" needs a measurement in this repo or a link. Otherwise it does not ship.
- No invented product claims. A feature is described by what the code in this repo does, not by what a browser like it does.
- No placeholder copy. No lorem, no "seamless", no "empower", no tagline that could sit on any product. If the words cannot be defended, the page says less.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `SaqrCorp/SadimBrowser`; use the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, label strings equal to their names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` at the root and ADRs in `docs/adr/`, created lazily. See `docs/agents/domain.md`.

## Commands

| what | command |
| --- | --- |
| build the site | `node site/build.mjs <out-dir>` |
| unit tests | `node --test site/tests/*.test.mjs` |
| Arabic/line collision check | `node site/tests/overlap.mjs <out-dir>` |
| build the browser | `./mach build` (hours; `./mach run` to launch) |

## Conventions

- `site/assets/site.css` carries the whole stylesheet. Every rule that is not obvious carries a comment saying why it exists, with the date and the reason; a rule without one is a rule the next reader will delete.
- The owner's art direction is not negotiable and is documented in the comments: no gradients, no glow, no drawn mockery of the UI, no labels above headings. Read the surrounding comments before adding a section.
- Type is Sora for Latin, IBM Plex Sans Arabic for Arabic, IBM Plex Mono for labels and figures. Arabic headings need 1.26+ leading or the hamzas and dots collide; `site/tests/overlap.mjs` is the check.
- Captures in `site/assets/shots/` are evidence: they are stamped with the build and commit they came from (`scripts/stamp-shots.mjs`). Never stretch, crop or resample one; retake it from a build.
