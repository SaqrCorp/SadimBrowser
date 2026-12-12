// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The download list, read from updates/channels.json, where release.yml
// records every installer with its size and SHA-256 (scripts/make-update-xml.py
// write --download, into channels.<channel>.targets.<BUILD_TARGET>.current:
// displayVersion and downloads[] of { name, url, size, sha256 }). The owner
// merges the release draft's release/channels.json into that file
// (docs/RELEASING-UPDATES.md). New installs get the current build at once; the
// staged rollout only paces updates.
//
// A beta build is recorded in the beta channel only; a release build in both
// beta and release, so beta users move on to it. Each platform offers its
// release build when there is one, else its beta build, labelled as a beta.

const PLATFORMS = [
  { key: "windows", target: "WINNT_x86_64-msvc-x64" },
  { key: "linux", target: "Linux_x86_64-gcc3" },
];

// File name to the copy key of its label, in the order the page lists them.
const KINDS = [
  [/\.ar\.win64\.installer\.exe$/, "installerAr"],
  [/\.en-US\.win64\.installer\.exe$/, "installerEn"],
  [/\.win64\.zip$/, "portable"],
  [/\.linux-x86_64\.tar\.xz$/, "linuxPackage"],
];

function kindOf(name) {
  const kind = KINDS.find(([pattern]) => pattern.test(name));
  if (!kind) throw new Error(`channels.json: no label for the download ${name}`);
  return kind[1];
}

const order = (label) => KINDS.findIndex(([, key]) => key === label);

// The channels the site offers, in order of preference.
export const CHANNELS = ["release", "beta"];

// [{ key, channel, version, files: [{ label, name, url, size, sha256 }] }],
// one entry per platform that has files in the release or the beta channel;
// empty before the first build is published. Each platform names its own
// channel and version: a respin may reach one platform first.
export function releaseDownloads(channels) {
  return PLATFORMS.flatMap(({ key, target }) => {
    for (const channel of CHANNELS) {
      const current = channels.channels?.[channel]?.targets?.[target]?.current;
      if (!current?.downloads?.length) continue;
      const files = current.downloads
        .map((file) => ({ ...file, label: kindOf(file.name) }))
        .sort((a, b) => order(a.label) - order(b.label));
      return [{ key, channel, version: current.displayVersion, files }];
    }
    return [];
  });
}
