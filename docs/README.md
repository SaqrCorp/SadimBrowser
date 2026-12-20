# Sadim's documentation

The documents at the top of this folder, plus the `research/` and `design/` records. Three audiences. This page is
the index: find your question, open one file.

If you are new to the repository, read [`MAP.md`](MAP.md) and then [`LAYERS.md`](LAYERS.md). That is twenty minutes
and it makes the rest of the tree readable.

خريطة المستودع كاملة في صفحة واحدة بالعربية: [`MAP.ar.md`](MAP.ar.md).

## I want to…

| I want to | Read |
| --- | --- |
| Find out where a file in this repository ends up in the browser | [`MAP.md`](MAP.md) |
| Know which layer my change belongs to | [`LAYERS.md`](LAYERS.md), "Where a change belongs" |
| Add a feature, start to finish | [`ADDING-A-FEATURE.md`](ADDING-A-FEATURE.md) |
| Write, refresh or review a patch | [`PATCHES.md`](PATCHES.md) |
| Add a string in English and Arabic | [`ADDING-A-FEATURE.md`](ADDING-A-FEATURE.md), "Add a string" |
| Build it on my machine | [`ENGINEERING.md`](ENGINEERING.md), "How a build works" |
| Know which test to run after a change | [`TESTING.md`](TESTING.md) |
| Understand a word in a comment or a commit | [`GLOSSARY.md`](GLOSSARY.md) |
| Cut a release, or fix one | [`RELEASING.md`](RELEASING.md), [`RELEASING-UPDATES.md`](RELEASING-UPDATES.md) |
| Move a host, a domain or the whole project | [`LAUNCH-RUNBOOK.md`](LAUNCH-RUNBOOK.md), [`HANDOVER.md`](HANDOVER.md) |
| Know what the blocker actually blocks | [`SHIELD.md`](SHIELD.md) |
| Know every connection a fresh profile makes | [`NETWORK.md`](NETWORK.md) |
| Read the security model | [`SECURITY.md`](SECURITY.md) |
| Know what a screen should look like, and say | [`DESIGN.md`](DESIGN.md) |
| Take the project over from someone | [`HANDOVER.md`](HANDOVER.md) |

## Understand the code

| Document | What it answers |
| --- | --- |
| [`MAP.md`](MAP.md) | Every directory: what it is, where it lands, what registers it. Plus the four files most patches touch, with the shape of a correct edit to each |
| [`MAP.ar.md`](MAP.ar.md) | الخريطة نفسها في صفحة واحدة بالعربية |
| [`LAYERS.md`](LAYERS.md) | The overlay, the patches and the engine; the order `apply.sh` works in; what each layer may not do |
| [`PATCHES.md`](PATCHES.md) | What a patch is here, the number ranges by area, how to write and refresh one |
| [`ADDING-A-FEATURE.md`](ADDING-A-FEATURE.md) | Seven questions in order, one real feature traced through all six places, recipes |
| [`GLOSSARY.md`](GLOSSARY.md) | Sadim's names, and Gecko's |
| [`ENGINEERING.md`](ENGINEERING.md) | How a build works, the toolchain, sccache, the benchmark |
| [`SECURITY.md`](SECURITY.md) | The security model, the requirements, what is locked and why |
| [`SHIELD.md`](SHIELD.md) | SShield: the rules, the lists, the crawler, the keys |
| [`NETWORK.md`](NETWORK.md) | Every address a fresh profile contacts, and the switch that stops it |
| [`DEPENDENCIES.md`](DEPENDENCIES.md) | Every dependency Sadim adds, with one line on why |
| [`PERFORMANCE.md`](PERFORMANCE.md) | What the browser costs, measured |
| [`DESIGN.md`](DESIGN.md) | The interface rules every Sadim screen follows |

## Build, test and ship

| Document | What it answers |
| --- | --- |
| [`ENGINEERING.md`](ENGINEERING.md) | Building, the CI jobs, debugging a failed build |
| [`TESTING.md`](TESTING.md) | Which check covers what, and what to run after which change |
| [`RELEASING.md`](RELEASING.md) | How an ESR point release becomes a Sadim release, and the budgets |
| [`RELEASING-UPDATES.md`](RELEASING-UPDATES.md) | How Sadim updates itself, the signing keys, rollback |
| [`RELEASE_ENGINEERING.md`](RELEASE_ENGINEERING.md) | The whole path from `main` to a running browser, in detail |
| [`CODE_SIGNING_POLICY.md`](CODE_SIGNING_POLICY.md) | How builds are signed, and what is not signed yet |
| [`DEPLOYMENT.md`](DEPLOYMENT.md) | The website, the Worker, the database, rollback |
| [`LAUNCH-RUNBOOK.md`](LAUNCH-RUNBOOK.md) | Moving hosts, domains and accounts without breaking installed builds |
| [`HANDOVER.md`](HANDOVER.md) | Where everything lives, the secrets by name, the open risks |

## For the people who use it

| Document | What it answers |
| --- | --- |
| [`INSTALL.md`](INSTALL.md) | Installing, silent options, uninstalling. English and Arabic |
| [`PRIVACY.md`](PRIVACY.md) | The privacy policy. English and Arabic |

## Audits, research and design work

These are dated records, not instructions. They say what was measured on a day, against a commit, and what was
concluded; a finding is fixed only when a later document or the code says so.

| Document | Date | What it covers |
| --- | --- | --- |
| [`AUDIT-STABILITY-2026-12.md`](AUDIT-STABILITY-2026-12.md) | 2026-12-18 | Fifteen areas of the browser: every finding with an ID, a priority and its state |
| [`AUDIT-RELEASE-2026-12.md`](AUDIT-RELEASE-2026-12.md) | 2026-12-19 | What stands between `main` and the first stable release |
| [`research/2026-12-20-source-audit.md`](research/2026-12-20-source-audit.md) | 2026-12-20 | Fifteen areas of the source measured against Brave, Zen and Tor Browser: what each does, what ours costs, where ours is better. With Tor's column and the corrections recorded in place |
| [`research/`](research/) | 2026-12-15 to 20 | The website, the first run, the competitors, the settings, the motion, fingerprinting |
| [`design/`](design/) | 2026-12 | The interface, the illustrations, the motion samples, the 2026-12 redesign sheets |

## How these documents are written

- English, with the Arabic word where the product uses one. The browser's own text is bilingual; these are for
  whoever is working on it.
- A claim about the code names the file. A claim about behaviour names the test or the measurement.
- Numbers are measured and dated, never estimated. If something was not checked, the document says so.
- One document owns one question. When a document grows a second subject, it becomes a directory with an
  `_index.md`, or a new file next to it.

## Known gaps

- `scripts/check-map.py` does not exist yet: the map is kept true by hand until it does
  ([`MIGRATION.md`](MIGRATION.md), step 2).
- 118 files cite "internal … notes" (architecture, redesign, identity, monetization, tor-window and others) that are
  not in this repository, counted 2026-12-20 and including `.github/`. Each is a dead reference for a reader here; the
  migration replaces them with the public document that now holds the same decision.
