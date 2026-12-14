// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The download list, from two places that both name every installer with its
// size and SHA-256:
//
// - updates/channels.json, where release.yml records each build
//   (scripts/make-update-xml.py write --download, into
//   channels.<channel>.targets.<BUILD_TARGET>.current: displayVersion and
//   downloads[] of { name, url, size, sha256 }) and the owner merges it
//   (docs/RELEASING-UPDATES.md);
// - the published GitHub releases (github.mjs), read at build time, so a
//   release is offered from the moment the owner publishes it, before
//   channels.json is merged.
//
// For each platform and channel the newer of the two wins. A channel halted in
// channels.json ("halt": true) offers nothing from either place. A beta build
// is recorded in the beta channel only, a release build in both; each platform
// offers its release build when there is one, else its beta build, labelled
// as a beta. New installs get the current build at once; the staged rollout
// only paces updates.

import { compareVersions } from "./releases.mjs";

// Every platform Sadim knows, in the order the site lists them. One with no
// target is not shown (owner, 2026-12-14: the site says what exists) until a
// build target is added here and a release carries its files.
export const PLATFORMS = [
  { key: "windows", target: "WINNT_x86_64-msvc-x64", match: /\.win64\./ },
  { key: "linux", target: "Linux_x86_64-gcc3", match: /\.linux-x86_64\./ },
  { key: "macos", target: null, match: null },
  { key: "android", target: null, match: null },
];

// File name to the copy key of its label, in the order the page lists them.
const KINDS = [
  [/\.ar\.win64\.installer\.exe$/, "installerAr"],
  [/\.en-US\.win64\.installer\.exe$/, "installerEn"],
  [/\.win64\.zip$/, "portable"],
  [/\.linux-x86_64\.tar\.xz$/, "linuxPackage"],
];

const kindOf = (name) => KINDS.find(([pattern]) => pattern.test(name))?.[1] ?? null;

function labelled(files, { strict }) {
  return files
    .map((file) => {
      const label = kindOf(file.name);
      if (!label && strict) throw new Error(`channels.json: no label for the download ${file.name}`);
      return label ? { ...file, label } : null;
    })
    .filter(Boolean)
    .sort((a, b) => KINDS.findIndex(([, k]) => k === a.label) - KINDS.findIndex(([, k]) => k === b.label));
}

// The channels the site offers, in order of preference.
export const CHANNELS = ["release", "beta"];

// channels.json's build of one channel and target, or null. When the build
// has read GitHub's releases (`checked`), a build counts only once its release
// is published: its files are on that release, so before then every link
// would answer 404.
function fromChannels(channels, channel, target, published, checked) {
  const current = channels.channels?.[channel]?.targets?.[target]?.current;
  if (!current?.downloads?.length) return null;
  if (checked && !published.some((r) => r.channel === channel && r.version === current.displayVersion)) return null;
  return { version: current.displayVersion, date: null, files: labelled(current.downloads, { strict: true }) };
}

// The newest published GitHub release of one channel with files for a
// platform, or null. A GitHub asset the page has no label for (update files,
// symbols, checksums) is not a download.
function fromGithub(published, channel, platform) {
  for (const release of published) {
    if (release.channel !== channel) continue;
    const files = labelled(release.assets.filter((a) => platform.match.test(a.name)), { strict: false });
    if (files.length) return { version: release.version, date: release.date, files };
  }
  return null;
}

// [{ key, channel, version, date, files: [{ label, name, url, size, sha256 }] }],
// one entry per platform that has files in the release or the beta channel;
// empty before the first build is published. Each platform names its own
// channel and version: a respin may reach one platform first.
export function releaseDownloads(channels, published = [], { checked = false } = {}) {
  return PLATFORMS.filter((p) => p.target).flatMap((platform) => {
    for (const channel of CHANNELS) {
      if (channels.channels?.[channel]?.halt === true) continue;
      const found = [fromChannels(channels, channel, platform.target, published, checked), fromGithub(published, channel, platform)]
        .filter(Boolean)
        .sort((a, b) => compareVersions(b.version, a.version) || Boolean(b.date) - Boolean(a.date))[0];
      if (found) return [{ key: platform.key, channel, ...found }];
    }
    return [];
  });
}
