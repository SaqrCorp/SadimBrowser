-- This Source Code Form is subject to the terms of the Mozilla Public
-- License, v. 2.0. If a copy of the MPL was not distributed with this
-- file, You can obtain one at http://mozilla.org/MPL/2.0/.
--
-- Sadim's tables in D1. Apply with
-- `npx wrangler d1 execute sadim-crashes --remote --file schema.sql`; every
-- statement is IF NOT EXISTS, so running it again is safe.
--
-- The crash summary counts (src/crash.js). One row per day and stack:
-- no address, no identifier, no time finer than the day (docs/DEPLOYMENT.md,
-- Crash summaries).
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

-- The paid features waitlist (src/waitlist.js, docs/PRIVACY.md). One row per
-- address and feature: the address trimmed and lowercased, the feature
-- (waitlist.js FEATURES), the page's language, the day it joined, and the day
-- Saqr Tech wrote to say the feature opened. Joining again changes nothing
-- (INSERT OR IGNORE keeps the first day). No IP address or user agent. Rows
-- are deleted 12 months after their feature opens.
CREATE TABLE IF NOT EXISTS waitlist (
  email TEXT NOT NULL,
  feature TEXT NOT NULL,
  locale TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  invited_at TEXT,
  UNIQUE (email, feature)
);
