// What a picture of the browser is evidence of, tested through the module's
// own interface: site/lib/shots.mjs. No manifest is read here and no git is
// run: `isAncestor` is the seam to the repository, and it is injected.
import assert from "node:assert/strict";
import test from "node:test";

const { captureStatus } = await import("../lib/shots.mjs");

const HEAD = "1111111111111111111111111111111111111111";
const OLD = "2222222222222222222222222222222222222222";
const ELSEWHERE = "3333333333333333333333333333333333333333";

const capture = (file, commit) => ({ file, name: file.split("-")[0], lang: "en", scheme: "light", width: 1229, build: "153.9.0.1a0", commit, capturedAt: "2026-12-21" });

// A predicate that knows about one branch: HEAD, and OLD before it.
const branch = (commit) => {
  const asked = [];
  const isAncestor = (a, b) => {
    asked.push([a, b]);
    return a === OLD && b === HEAD;
  };
  return { isAncestor, asked };
};

test("a capture of this commit is current", () => {
  const { isAncestor } = branch();
  const status = captureStatus([capture("home-en-light-1229.webp", HEAD)], { head: HEAD, isAncestor });

  assert.deepEqual(status.summary, { total: 1, current: 1, behind: 0, orphan: 0, unstamped: 0 });
  assert.deepEqual(status.current.map((c) => c.file), ["home-en-light-1229.webp"]);
});

test("a capture of an earlier commit on this branch is behind, and says which", () => {
  const { isAncestor } = branch();
  const status = captureStatus([capture("split-en-light-1800.webp", OLD)], { head: HEAD, isAncestor });

  assert.equal(status.summary.behind, 1);
  assert.deepEqual(
    status.behind.map((c) => ({ file: c.file, commit: c.commit.slice(0, 7) })),
    [{ file: "split-en-light-1800.webp", commit: "2222222" }],
  );
});

test("a capture of a commit this branch does not contain is an orphan, not behind", () => {
  const { isAncestor } = branch();
  const status = captureStatus([capture("count-en-light-920.webp", ELSEWHERE)], { head: HEAD, isAncestor });

  assert.equal(status.summary.orphan, 1);
  assert.deepEqual(status.orphan.map((c) => c.file), ["count-en-light-920.webp"]);
});

test("a capture with no commit is unstamped, and git is never asked about it", () => {
  const { isAncestor, asked } = branch();
  const status = captureStatus([capture("actions-en-light-1180.webp", null)], { head: HEAD, isAncestor });

  assert.equal(status.summary.unstamped, 1);
  assert.deepEqual(asked, []);
});

test("every capture lands in exactly one bucket, and the counts add up", () => {
  const { isAncestor } = branch();
  const status = captureStatus(
    [
      capture("home-en-light-1229.webp", HEAD),
      capture("split-en-light-1800.webp", OLD),
      capture("count-en-light-920.webp", ELSEWHERE),
      capture("actions-en-light-1180.webp", null),
      capture("actions-ar-dark-1180.webp", null),
    ],
    { head: HEAD, isAncestor },
  );

  assert.deepEqual(status.summary, { total: 5, current: 1, behind: 1, orphan: 1, unstamped: 2 });
  const placed = [...status.current, ...status.behind, ...status.orphan, ...status.unstamped].map((c) => c.file);
  assert.equal(new Set(placed).size, placed.length, "a capture is in two buckets");
});

test("the status is a report, not a copy: it does not mutate the manifest", () => {
  const { isAncestor } = branch();
  const captures = [capture("home-en-light-1229.webp", OLD)];
  const before = JSON.stringify(captures);
  captureStatus(captures, { head: HEAD, isAncestor });

  assert.equal(JSON.stringify(captures), before);
});
