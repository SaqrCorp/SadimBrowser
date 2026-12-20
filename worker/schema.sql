-- This Source Code Form is subject to the terms of the Mozilla Public
-- License, v. 2.0. If a copy of the MPL was not distributed with this
-- file, You can obtain one at http://mozilla.org/MPL/2.0/.
--
-- Sadim's tables in D1. deploy-site.yml applies this file on every deploy,
-- before the Worker goes live (`npx wrangler d1 execute sadim-crashes --remote
-- --file schema.sql`), so it must stay safe to run again: every statement is
-- CREATE ... IF NOT EXISTS (test/waitlist.test.js checks). A column added to
-- an existing table needs a guarded step in deploy-site.yml, since SQLite has
-- no ALTER TABLE ... ADD COLUMN IF NOT EXISTS.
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

-- The day's tally for the crash intake's daily caps (src/crash.js
-- DAY_SUMMARIES, DAY_STACKS): summaries counted and stack rows added that
-- day. Counts only; no address or identifier.
CREATE TABLE IF NOT EXISTS crash_days (
  day TEXT PRIMARY KEY,
  summaries INTEGER NOT NULL,
  stacks INTEGER NOT NULL
);

-- The paid features waitlist (src/waitlist.js, docs/PRIVACY.md). One row per
-- address and feature: the address trimmed and lowercased, the feature
-- (waitlist/features.json), the page's language, the state (unconfirmed,
-- confirmed, notified), a random token for the row's confirm and leave links,
-- when it joined, when Wasl mailed the confirm email and when it mailed the
-- open email. Times are UTC ISO 8601. No IP address or user agent. The daily
-- Cron Trigger deletes a row unconfirmed after 7 days and a notified row 12
-- months after its email; the leave link deletes an address's rows at once.
CREATE TABLE IF NOT EXISTS waitlist_entries (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  feature TEXT NOT NULL,
  lang TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'unconfirmed' CHECK (state IN ('unconfirmed', 'confirmed', 'notified')),
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  confirm_mailed_at TEXT,
  notified_at TEXT,
  UNIQUE (email, feature)
);
CREATE INDEX IF NOT EXISTS waitlist_entries_state ON waitlist_entries (state, created_at);

-- The waitlist's daily cap (src/waitlist.js DAY_JOINS): sign-ups kept that
-- day, for everyone together. A count only; no address or identifier.
-- The channel a kept sign-up came from (src/waitlist.js COUNT_SOURCE): a
-- count a day, taken from the tag in the link the reader arrived on (?from= and
-- the allowlist there). The person's row never records the tag, so the list
-- holds a number a day, never which link one person used. No address, no
-- identifier.
CREATE TABLE IF NOT EXISTS waitlist_sources (
  day TEXT NOT NULL,
  source TEXT NOT NULL,
  joins INTEGER NOT NULL,
  PRIMARY KEY (day, source)
);

CREATE TABLE IF NOT EXISTS waitlist_days (
  day TEXT PRIMARY KEY,
  joins INTEGER NOT NULL
);

-- A row whose confirm email went out over ten minutes ago and is still
-- unconfirmed gets one more when the address joins again (src/waitlist.js
-- AGAIN). The row id and the time of that ask, so the job Wasl is handed
-- carries a due time that is not the one it already sent: Wasl remembers what
-- it sent by the job id and that time (packages/core waitlists.ts). No address
-- here; the daily Cron Trigger and the leave link delete an entry whose row is
-- gone.
CREATE TABLE IF NOT EXISTS waitlist_again (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL
);

-- Signatures of Wasl's requests to /waitlist/api/ seen in the last minutes,
-- so a request sent again is refused (src/waitlist.js verifySigned). seen_at
-- is the request's unix seconds; the daily Cron Trigger deletes old ones.
CREATE TABLE IF NOT EXISTS waitlist_seen (
  signature TEXT PRIMARY KEY,
  seen_at INTEGER NOT NULL
);
