# Updates

Sadim's update channels and update-signing certificates. How to make keys, release, stop, roll back and rotate:
`docs/RELEASING-UPDATES.md`.

| Path | What it is |
| --- | --- |
| `certs/release_primary.der`, `certs/release_secondary.der` | The certificates Sadim's updater trusts, copied into the build by `scripts/apply.sh`. Since 2026-12-12 they are Sadim's own (subjects "Sadim MAR primary" and "Sadim MAR secondary", valid to 2036), made by `scripts/setup-release.sh`; rotating them is `docs/RELEASING-UPDATES.md` section 3 |
| `channels.json` | For `dev`, `beta` and `release`: the `halt` stop switch and, per build target, the current and previous release with its installers, and the current release's partial from the previous one (`current.partial`, written by `scripts/make-update-xml.py add-partial`). `dev` is declared for its stop switch only, with `"written_by": "release.yml"`: its files come from the build itself and `publish-updates.yml` writes none for it, so a merge that touches this file cannot empty the dev channel by accident. `publish-updates.yml` writes the other channels' files from here on every merge to `main` (`docs/RELEASING-UPDATES.md` section 6). Changed only by a reviewed pull request, usually `release.yml`'s `release/channels.json` |

The private keys are never in this repository. The "Update tools" check (`.github/workflows/updates.yml`) fails if
any file holds one.
