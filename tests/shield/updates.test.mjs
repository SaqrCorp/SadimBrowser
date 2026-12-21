/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A build must not ship on a channel that carries no build for its platform:
// on 2026-12-21 the release channel was `"targets": {}` and nothing noticed,
// because beta worked (scripts/check-updates.mjs, docs/RELEASING-UPDATES.md).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { channelTarget } from "../../scripts/check-updates.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const channels = () => JSON.parse(read("updates/channels.json"));

test("a channel with no target for the platform is refused, and a real one is not", () => {
  const c = { channels: { beta: { targets: { P: { current: { appVersion: "1", buildID: "2", url: "https://x/y.mar" } } } }, release: { targets: {} } } };
  assert.deepEqual(channelTarget(c, "beta", "P"), { appVersion: "1", buildID: "2", url: "https://x/y.mar" });
  assert.equal(channelTarget(c, "release", "P"), null, "an empty channel carries nothing");
  assert.equal(channelTarget(c, "beta", "OTHER"), null, "and neither does a channel without this platform");
  // A target missing the fields the updater reads is not a target.
  assert.equal(channelTarget({ channels: { beta: { targets: { P: { current: { appVersion: "1" } } } } } }, "beta", "P"), null);
});

test("the release workflow asks before it builds", () => {
  const release = read(".github/workflows/release.yml");
  assert.match(release, /scripts\/check-updates\.mjs/);
  assert.match(release, /--channel/);
  // It runs in the Plan job, before either build job exists, so a refusal
  // costs nothing.
  assert.ok(release.indexOf("check-updates.mjs") < release.indexOf("\n  windows:"), "the check comes before the build jobs");
  assert.ok(release.indexOf("check-updates.mjs") < release.indexOf("\n  linux:"), "and before the Linux build too");
});

test("today's file: beta carries a build, release does not", () => {
  const c = channels();
  const platforms = Object.keys(c.channels?.beta?.targets ?? {});
  assert.ok(platforms.length, "beta carries at least one platform");
  for (const platform of platforms) {
    assert.ok(channelTarget(c, "beta", platform), `beta carries ${platform}`);
    // This is the row's open state, asserted rather than assumed: when the
    // release channel carries a build, this line is what changes.
    assert.equal(channelTarget(c, "release", platform), null, `release still carries no ${platform}`);
  }
});
