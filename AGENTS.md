# Sadim's map lives one repository over

The engineering documents, the change log and the agent instructions for this
code are in **SaqrCorp/SadimBrowser-internal**, the organisation's private
knowledge hub:

| What | Where |
| --- | --- |
| The map, the invariants and the gotchas | [AGENTS.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/AGENTS.md) |
| Build, patches, prefs, strings, icons | [docs/ENGINEERING.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/ENGINEERING.md) |
| Release and update engineering | [docs/RELEASING.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/RELEASING.md), [docs/RELEASING-UPDATES.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/RELEASING-UPDATES.md) |
| Security model and audit | [docs/SECURITY.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/SECURITY.md) |
| Every change, one row each | [CHANGELOG.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/CHANGELOG.md) |

The documents moved there on 30 December 2026 and this pointer was added on
1 January 2027: the README had been linking to twelve files that no longer
existed here, so a contributor arriving from the public side found 404s for
every "how do I build this" link. `tests/docs_links` now fails if a relative
`docs/` link points at nothing.
