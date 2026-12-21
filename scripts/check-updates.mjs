/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Does the channel this build ships on carry a build at all?
//
// updates/channels.json is what the browser's updater reads. On 2026-12-21 the
// release channel was `"targets": {}` - it had never carried a build - so a
// build published to release would have shipped an update nobody could ever
// receive, and the gap was invisible because beta worked. A release build now
// stops before it is built unless its own channel names a target for its own
// platform (release.yml, docs/RELEASING-UPDATES.md).
//
// Usage: node scripts/check-updates.mjs --channel release --platform WINNT_x86_64-msvc-x64 [--file updates/channels.json]

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The target a channel carries for a platform, or null when it carries none.
 *
 * @param {object} channels the parsed updates/channels.json
 * @param {string} channel "beta" or "release"
 * @param {string} platform the target name, e.g. WINNT_x86_64-msvc-x64
 * @returns {{appVersion: string, buildID: string, url: string} | null}
 */
export function channelTarget(channels, channel, platform) {
  const target = channels?.channels?.[channel]?.targets?.[platform]?.current;
  if (!target) {
    return null;
  }
  if (typeof target.appVersion != "string" || typeof target.buildID != "string" || typeof target.url != "string") {
    return null;
  }
  return { appVersion: target.appVersion, buildID: target.buildID, url: target.url };
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    out[argv[i].replace(/^--/, "")] = argv[i + 1];
  }
  return out;
}

function main(argv) {
  const a = args(argv);
  if (!a.channel || !a.platform) {
    console.error("usage: node scripts/check-updates.mjs --channel <name> --platform <target> [--file <path>]");
    process.exit(2);
  }
  const file = a.file ?? "updates/channels.json";
  const channels = JSON.parse(readFileSync(file, "utf8"));
  const target = channelTarget(channels, a.channel, a.platform);
  if (!target) {
    console.error(
      `error: the ${a.channel} channel carries no build for ${a.platform} in ${file}. ` +
        `A build published here would ship an update no browser can receive. Publish one to that channel first, ` +
        `or ship this build on a channel that carries one (docs/RELEASING-UPDATES.md).`
    );
    process.exit(1);
  }
  console.log(`${a.channel} carries ${target.appVersion} (build ${target.buildID}) for ${a.platform}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
