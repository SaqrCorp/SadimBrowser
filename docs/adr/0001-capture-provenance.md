# 1. A capture records the commit it was built from, and the build reports what it finds

Date: 2026-12-25
Status: accepted

## Context

Every picture of the browser on the site carries a caption saying it was captured from a running build. That sentence is worth something only if the build is recorded, so `scripts/stamp-shots.mjs` writes `site/assets/shots/manifest.json` and `site/lib/shots.mjs` refuses to caption a capture that has no build and commit.

Recording was not enough. Nothing compared the recorded commit with the one being deployed, so the home page showed a capture of a build nine days and six commits old — including a clipped label that had been fixed — while the caption kept its promise in the present tense.

## Decision

`captureStatus(captures, { head, isAncestor })` classifies every capture as current, behind, orphan or unstamped. The build calls it, prints one line, and names the first few drifted files. It is a warning, not a failure: a stale picture must not stop a copy fix from shipping. `SITE_SHOTS_STRICT=1` makes it a failure for the day the pictures should be enforced.

The classification takes `isAncestor` as an argument. The module reads no git, no clock and no manifest of its own, which is why its tests need none of them.

## Consequences

- A capture is evidence of a commit, not of "the build". Provenance is now a value the build can inspect, and the log of every deploy says how many pictures are older than the code.
- Squash-merging orphans stamps: the manifest records the commit a capture was built from, and squashing removes that commit from the branch's history, so a picture taken on a feature branch reports as "orphan" once merged. The fix is to retake after a merge, not to widen the classification.
- 96 of the 108 captures predate the manifest and carry no commit at all. They are reported as unstamped on every build until they are retaken. That number is the honest measure of how much of the site's evidence is unverified.
