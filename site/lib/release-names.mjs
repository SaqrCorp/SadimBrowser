// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The name a release shows on the site, from release-names.json at the root of
// the repository: the same file scripts/sadim-version.py reads for the About
// dialog's version, so the page and About cannot disagree. A build version with
// no name shows its number, so a beta and every earlier release are unchanged.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const NAMES = JSON.parse(readFileSync(join(REPO, "release-names.json"), "utf8"));

// A notes file writes 153.9.0-1 and a tag writes 153.9.0.1: the same build.
const core = (version) => String(version).replace(/-(\d+)$/, ".$1");

export const releaseName = (version) => NAMES[core(version)] ?? version;
