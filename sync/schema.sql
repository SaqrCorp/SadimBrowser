/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

-- The whole storage server's state. One row per record, one row per
-- collection that has ever been written, and nothing about a person beyond
-- the uid the token carried.

CREATE TABLE IF NOT EXISTS collections (
  user_id    TEXT NOT NULL,
  collection TEXT NOT NULL,
  modified   REAL NOT NULL,
  PRIMARY KEY (user_id, collection)
);

CREATE TABLE IF NOT EXISTS records (
  user_id    TEXT NOT NULL,
  collection TEXT NOT NULL,
  id         TEXT NOT NULL,
  modified   REAL NOT NULL,
  sortindex  INTEGER,
  payload    TEXT NOT NULL,
  ttl        INTEGER,
  PRIMARY KEY (user_id, collection, id)
);

CREATE INDEX IF NOT EXISTS records_modified ON records (user_id, collection, modified);

-- Accounts that must not sync any more. One row per account, written when the
-- account is deleted or when it should stop everywhere. The storage server
-- reads it on every request, so revocation does not wait for a token to expire.
CREATE TABLE IF NOT EXISTS revoked_accounts (
  uid        TEXT PRIMARY KEY,
  revoked_at REAL NOT NULL
);
