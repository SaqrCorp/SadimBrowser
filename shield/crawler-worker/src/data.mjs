/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The crawler's own data files, shared with the command line: the brands, the
// allowlist and the miners (crawler/data). The guard is built when the
// Worker starts, not on a request: building it parses every allowlisted
// domain, which would take much of a request's 10 ms of CPU.

import allowlist from "../../crawler/data/allowlist.json" with { type: "json" };
import brands from "../../crawler/data/brands.json" with { type: "json" };
import miners from "../../crawler/data/miners.json" with { type: "json" };
import { makeGuard } from "../../crawler/src/guard.mjs";

export { allowlist, brands, miners };

/** The same "never list" check the command line uses (SaqrCorp/SShield-Extended's docs/DETECTION.md section 8.1). */
export const guard = makeGuard(allowlist, brands);
