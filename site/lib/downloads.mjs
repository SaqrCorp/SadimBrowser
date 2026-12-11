// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The download list, read from the release channel in updates/channels.json,
// where release.yml records every installer with its size and SHA-256
// (scripts/make-update-xml.py --download). New installs get the current
// release at once; the staged rollout only paces updates.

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

// [{ key, version, files: [{ label, name, url, size, sha256 }] }], one entry
// per platform the release channel has files for; empty before a release.
// Each platform names its own version: a respin may reach one platform first.
export function releaseDownloads(channels) {
  const targets = channels.channels.release?.targets ?? {};
  return PLATFORMS.flatMap(({ key, target }) => {
    const current = targets[target]?.current;
    if (!current?.downloads?.length) return [];
    const files = current.downloads
      .map((file) => ({ ...file, label: kindOf(file.name) }))
      .sort((a, b) => order(a.label) - order(b.label));
    return [{ key, version: current.displayVersion, files }];
  });
}
