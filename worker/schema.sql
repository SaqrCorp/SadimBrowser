-- This Source Code Form is subject to the terms of the Mozilla Public
-- License, v. 2.0. If a copy of the MPL was not distributed with this
-- file, You can obtain one at http://mozilla.org/MPL/2.0/.
--
-- The crash summary counts in D1 (src/crash.js). One row per day and stack:
-- no address, no identifier, no time finer than the day. Apply once with
-- `npx wrangler d1 execute sadim-crashes --remote --file schema.sql`
-- (docs/DEPLOYMENT.md, Crash summaries).
CREATE TABLE IF NOT EXISTS crash_counts (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  build_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  os TEXT NOT NULL,
  arch TEXT NOT NULL,
  process TEXT NOT NULL,
  crash_type TEXT NOT NULL,
  frames_key TEXT NOT NULL,
  frames TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, build_id, channel, os, arch, process, crash_type, frames_key)
);
