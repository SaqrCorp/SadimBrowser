# Sadim

A Firefox ESR fork with its own new tab, sidebar, shield, split view, VPN wiring, Tor window and reader. The marketing site is in `site/`.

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
