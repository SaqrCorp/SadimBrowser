// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

/**
 * Writes the fixture folders in arcimport/tests/fixtures/, each standing in
 * for Arc's own folder (StorableSidebar.json and "User Data"):
 *
 *   windows/Packages/TheBrowserCompany.Arc_ttt1ap7aakyb4/LocalCache/Local/Arc/
 *              the sample sidebar at the path Arc uses on Windows
 *   corrupt/   a sidebar cut off half way
 *   not-arc/   valid JSON that is not an Arc sidebar
 *   no-sidebar/ a Chromium profile with no StorableSidebar.json
 *
 * Run: node arcimport/tests/make-fixtures.mjs. The tests check that the
 * committed files match this script.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sampleSidebar } from "./sidebar-builder.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES = path.join(here, "fixtures");
export const WINDOWS_ARC = path.join(
  FIXTURES,
  "windows",
  "Packages",
  "TheBrowserCompany.Arc_ttt1ap7aakyb4",
  "LocalCache",
  "Local",
  "Arc"
);

const json = value => JSON.stringify(value, null, 2) + "\n";

const localState = json({
  profile: {
    info_cache: {
      Default: { name: "Personal" },
      "Profile 1": { name: "Side" },
    },
  },
});

/** Every fixture file, relative to FIXTURES, with its contents. */
export function fixtureFiles() {
  const sidebar = json(sampleSidebar());
  const userData = dir => ({
    [path.join(dir, "User Data", "Local State")]: localState,
    [path.join(dir, "User Data", "Default", "Preferences")]: json({ profile: { name: "Personal" } }),
    [path.join(dir, "User Data", "Profile 1", "Preferences")]: json({ profile: { name: "Side" } }),
  });
  const windows = path.relative(FIXTURES, WINDOWS_ARC);
  return {
    [path.join(windows, "StorableSidebar.json")]: sidebar,
    ...userData(windows),
    [path.join("corrupt", "StorableSidebar.json")]: sidebar.slice(0, Math.floor(sidebar.length / 2)),
    ...userData("corrupt"),
    [path.join("not-arc", "StorableSidebar.json")]: json({ version: 1 }),
    ...userData("not-arc"),
    ...userData("no-sidebar"),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await fs.rm(FIXTURES, { recursive: true, force: true });
  for (const [file, contents] of Object.entries(fixtureFiles())) {
    const target = path.join(FIXTURES, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents);
    console.log(path.relative(process.cwd(), target));
  }
}
