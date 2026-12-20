-- This Source Code Form is subject to the terms of the Mozilla Public
-- License, v. 2.0. If a copy of the MPL was not distributed with this
-- file, You can obtain one at http://mozilla.org/MPL/2.0/.
--
-- The crawler Worker's state in D1 (SaqrCorp/SShield-Extended's docs/DETECTION.md section 10.4).
-- Apply with `npx wrangler d1 migrations apply sadim-shield-crawler --remote`
-- (the deploy workflow does it). Times are milliseconds since the epoch.
-- Rows written a day stay in the low thousands: the free plan allows 100,000.

-- Single values: the lease on the run, the failure count, the back-off.
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

-- The daily browser-minute counter, one row per UTC day (src/budget.mjs).
CREATE TABLE IF NOT EXISTS budget (
  day TEXT PRIMARY KEY,
  reserved_ms INTEGER NOT NULL DEFAULT 0,
  used_ms INTEGER NOT NULL DEFAULT 0,
  runs INTEGER NOT NULL DEFAULT 0,
  visits INTEGER NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- Hosts waiting for a visit. One row per host; the highest priority wins.
CREATE TABLE IF NOT EXISTS queue (
  host TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  source TEXT NOT NULL,
  priority INTEGER NOT NULL,
  not_before INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  claimed_at INTEGER NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}'
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS queue_order ON queue (priority DESC, added_at);

-- Every visit and what it found: the evidence behind a verdict, kept 14 days.
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  host TEXT NOT NULL,
  at INTEGER NOT NULL,
  run_id TEXT NOT NULL,
  source TEXT NOT NULL,
  verdict TEXT NOT NULL,
  score INTEGER NOT NULL,
  high INTEGER NOT NULL,
  status TEXT NOT NULL,
  action TEXT NOT NULL,
  ms INTEGER NOT NULL DEFAULT 0,
  signals TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS visits_host ON visits (host, at);
CREATE INDEX IF NOT EXISTS visits_at ON visits (at);

-- The list's life (crawler/src/lifecycle.mjs): pending, confirmed,
-- released, cleared, review. `data` is the entry as the lifecycle keeps it:
-- its checks, evidence and sources. Only `confirmed` and unexpired rows are exported.
CREATE TABLE IF NOT EXISTS entries (
  host TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  expires INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  data TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS entries_status ON entries (status, expires);

-- Suspicious hosts: never listed, only noted.
CREATE TABLE IF NOT EXISTS notices (
  host TEXT PRIMARY KEY,
  expires INTEGER NOT NULL,
  data TEXT NOT NULL
) WITHOUT ROWID;

-- "This site is safe" reports: a list for a person to read. Nothing reads it
-- to unblock a site.
CREATE TABLE IF NOT EXISTS reviews (
  host TEXT PRIMARY KEY,
  reports INTEGER NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL
) WITHOUT ROWID;

-- Reports a day per address: a salted hash of the address and the day, never
-- the address. Rows older than two days are deleted.
CREATE TABLE IF NOT EXISTS report_limits (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, who)
) WITHOUT ROWID;

-- Reports a day in all, so the form cannot use up the free write limit.
CREATE TABLE IF NOT EXISTS report_days (
  day TEXT PRIMARY KEY,
  n INTEGER NOT NULL
) WITHOUT ROWID;
