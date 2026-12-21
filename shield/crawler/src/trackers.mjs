/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's own tracker lists as a set of hosts, to count how many a page
// talks to (SaqrCorp/SShield-Extended's docs/DETECTION.md section 5.10). The lists are the ones
// sources.json names in the "trackers" category, fetched by
// tools/fetch.mjs into a folder as <id>.txt.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeHost } from "./domain.mjs";

/** Hosts named by plain `||host^` network rules: no path, no exception, no domain= restriction. */
export function parseTrackerList(text) {
  const hosts = new Set();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\|\|([a-z0-9][a-z0-9.-]*\.[a-z]{2,})\^(\$[^\s]*)?$/i);
    if (!m || (m[2] && /domain=|~/.test(m[2]))) {
      continue;
    }
    const host = normalizeHost(m[1]);
    if (host) {
      hosts.add(host);
    }
  }
  return hosts;
}

/** Read every tracker-category list of a sources file that exists in `dir`. */
export function loadTrackerHosts(dir, sources) {
  const hosts = new Set();
  const used = [];
  for (const list of sources.lists.filter(l => l.category == "trackers")) {
    const file = join(dir, `${list.id}.txt`);
    if (existsSync(file)) {
      for (const h of parseTrackerList(readFileSync(file, "utf8"))) {
        hosts.add(h);
      }
      used.push(list.id);
    }
  }
  return { hosts, used };
}

/** A host matches when it, or any parent of it, is in the set. */
export function makeTrackerMatcher(hosts) {
  return host => {
    for (let h = host; h && h.includes("."); h = h.slice(h.indexOf(".") + 1)) {
      if (hosts.has(h)) {
        return true;
      }
    }
    return false;
  };
}
