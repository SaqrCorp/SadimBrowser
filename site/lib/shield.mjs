// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// SShield's numbers on the home page come from the bundle every Sadim
// downloads: <sadim.shield.server>manifest.json (settings/prefs.js), checked
// with the browser's own code and pinned keys (SadimShieldRules.sys.mjs), so
// the site states only what a signed, current bundle says. When the bundle
// cannot be read or verified, the build leaves the numbers out and says why;
// the rest of the site does not depend on them.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LIMITS, PINNED_KEYS, parseManifest, verifyEnvelope } from "../../components/sadimshield/SadimShieldRules.sys.mjs";

// The server the browser uses, from its default preferences.
export function shieldServer(repo) {
  const prefs = readFileSync(join(repo, "settings/prefs.js"), "utf8");
  const match = /^pref\("sadim\.shield\.server", "(https:\/\/[^"]+\/)"\);$/m.exec(prefs);
  if (!match) throw new Error("settings/prefs.js names no sadim.shield.server");
  return match[1];
}

const BLOCKING = new Set(["ads", "trackers"]);

// The figures the page shows, from a verified manifest payload.
export function shieldStats(manifest) {
  const sum = (pick) => manifest.lists.filter(pick).reduce((n, l) => n + l.rules, 0);
  return {
    issued: manifest.issued.slice(0, 10),
    lists: manifest.lists.length,
    blockRules: sum((l) => BLOCKING.has(l.category)),
    dangerous: sum((l) => l.category === "dangerous"),
  };
}

// Verified figures, or null with a warning on stderr.
export async function fetchShieldStats({ repo, fetchImpl = fetch, keys = PINNED_KEYS, now = Date.now() }) {
  try {
    const res = await fetchImpl(`${shieldServer(repo)}manifest.json`, { headers: { "user-agent": "sadim-site-build" } });
    if (!res.ok) throw new Error(`the server answered ${res.status}`);
    const verified = await verifyEnvelope((await res.text()).trim(), keys, LIMITS.manifestBytes);
    if (!verified) throw new Error("no pinned key verifies the manifest");
    parseManifest(verified.payload, { now });
    return shieldStats(verified.payload);
  } catch (error) {
    console.warn(`warning: SShield figures left out: ${error.message}`);
    return null;
  }
}
