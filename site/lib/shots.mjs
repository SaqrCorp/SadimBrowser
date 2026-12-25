// What a picture of the browser is evidence of.
//
// Every screenshot on the site is a capture of a built Sadim, and the page's
// caption says so. That sentence is only worth reading if the build it came
// from is recorded, so the caption is not written by hand: it is read from
// site/assets/shots/manifest.json, which only scripts/stamp-shots.mjs writes,
// and a capture with no build or no commit gets no caption at all. A page
// that wants to say where a picture came from fails the build instead of
// saying something plausible (owner, 2026-12-20).
import { readFileSync } from "node:fs";

const MANIFEST = new URL("../assets/shots/manifest.json", import.meta.url);
const CAPTURES = JSON.parse(readFileSync(MANIFEST, "utf8")).captures;

export function allStamps() {
  return CAPTURES;
}

// The stamp for one file: the build it came from and the commit that built it.
export function shotStamp(name, lang, scheme, width) {
  const hit = CAPTURES.find((c) => c.name === name && c.lang === lang && c.scheme === scheme && c.width === width);
  if (!hit) throw new Error(`no capture of ${name} for ${lang}/${scheme} at ${width} px in site/assets/shots/manifest.json`);
  return hit;
}

// Whether the pictures are of the code being deployed. A capture proves itself
// with a build and a commit, and the reader can still be looking at a picture of
// a tree that no longer ships: the commit is recorded at capture time and never
// compared with the one being built, so the caption keeps its promise while the
// picture ages (the hero showed a clipped label for two weeks, 2026-12-25).
// `isAncestor(commit, head)` is the caller's seam to the repository: this module
// reads no git and no clock.
export function captureStatus(captures, { head, isAncestor }) {
  const status = { head, current: [], behind: [], orphan: [], unstamped: [] };
  for (const capture of captures) {
    if (!capture.commit) status.unstamped.push(capture);
    else if (capture.commit === head) status.current.push(capture);
    else if (isAncestor(capture.commit, head)) status.behind.push(capture);
    else status.orphan.push(capture);
  }
  status.summary = {
    total: captures.length,
    current: status.current.length,
    behind: status.behind.length,
    orphan: status.orphan.length,
    unstamped: status.unstamped.length,
  };
  return status;
}

// The sentence a figure carries. Throws when the capture cannot prove itself.
export function shotCaption(name, lang, scheme, width, wording) {
  const stamp = shotStamp(name, lang, scheme, width);
  if (!stamp.build || !stamp.commit) {
    throw new Error(
      `the capture of ${name} (${lang}/${scheme}/${width}) has no build and commit stamped; ` +
        `re-capture it and run scripts/stamp-shots.mjs before the page claims where it came from`,
    );
  }
  return wording({ build: stamp.build, commit: stamp.commit.slice(0, 7), capturedAt: stamp.capturedAt });
}
