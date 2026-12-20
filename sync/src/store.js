/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The store: two tables, one row per record. Everything Sync needs to answer
// a client lives here, and nothing else does. `db` is a D1 database (or the
// SQLite shim in test/d1.mjs, which answers the same four methods), so the
// SQL below is the SQL that runs in production.

/** Round a timestamp the way the protocol does: float seconds, two decimals. */
export function stamp(seconds) {
  return Math.round(seconds * 100) / 100;
}

export class Store {
  constructor(db) {
    this.db = db;
  }

  async collections(userId) {
    const { results } = await this.db
      .prepare("SELECT collection, modified FROM collections WHERE user_id = ? ORDER BY collection")
      .bind(userId)
      .all();
    return results ?? [];
  }

  /** The collection's last modified time, or null when it does not exist yet. */
  async collectionModified(userId, collection) {
    const row = await this.db
      .prepare("SELECT modified FROM collections WHERE user_id = ? AND collection = ?")
      .bind(userId, collection)
      .first();
    return row ? row.modified : null;
  }

  async getRecord(userId, collection, id) {
    return this.db
      .prepare(
        "SELECT id, modified, sortindex, payload, ttl FROM records WHERE user_id = ? AND collection = ? AND id = ?",
      )
      .bind(userId, collection, id)
      .first();
  }

  /**
   * The ids (or the full records) of a collection. `newer` and `older` are the
   * protocol's incremental-sync filters; `ids` is the client's batch fetch.
   */
  async list(userId, collection, { ids, newer, older, full, limit, offset, sort }) {
    const where = ["user_id = ?", "collection = ?"];
    const args = [userId, collection];
    if (Array.isArray(ids) && ids.length) {
      where.push(`id IN (${ids.map(() => "?").join(",")})`);
      args.push(...ids);
    }
    if (typeof newer === "number") {
      where.push("modified > ?");
      args.push(newer);
    }
    if (typeof older === "number") {
      where.push("modified < ?");
      args.push(older);
    }
    const order = {
      index: "sortindex DESC, modified DESC, id ASC",
      newest: "modified DESC, id ASC",
      oldest: "modified ASC, id ASC",
    }[sort] ?? "id ASC";
    const columns = full ? "id, modified, sortindex, payload, ttl" : "id, modified";
    const clause = where.join(" AND ");

    const total = await this.db
      .prepare(`SELECT COUNT(*) AS n FROM records WHERE ${clause}`)
      .bind(...args)
      .first();

    const { results } = await this.db
      .prepare(`SELECT ${columns} FROM records WHERE ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(...args, limit, offset)
      .all();

    return { rows: results ?? [], total: total?.n ?? 0 };
  }

  /**
   * Compare-and-swap the collection's timestamp. Returns true only for the
   * caller that moved it: the insert creates the row, and the update is
   * conditional on the value this caller read. Two devices that read the same
   * timestamp cannot both win.
   */
  async claim(userId, collection, expected, next) {
    const result = await this.db
      .prepare(
        `INSERT INTO collections (user_id, collection, modified) VALUES (?, ?, ?)
         ON CONFLICT (user_id, collection) DO UPDATE SET modified = excluded.modified
         WHERE collections.modified = ?`,
      )
      .bind(userId, collection, next, expected)
      .run();
    return (result?.meta?.changes ?? 0) > 0;
  }

  /**
   * Write one record, but only while its collection is still at `at`. The
   * guard is the second half of the swap: a writer that claimed `at` and then
   * lost the collection to someone else writes nothing rather than writing
   * out of order.
   */
  async put(userId, collection, record, at) {
    const result = await this.db
      .prepare(
        `INSERT INTO records (user_id, collection, id, modified, sortindex, payload, ttl)
         SELECT ?, ?, ?, ?, ?, ?, ?
         WHERE (SELECT modified FROM collections WHERE user_id = ? AND collection = ?) = ?
         ON CONFLICT (user_id, collection, id) DO UPDATE SET
           modified = excluded.modified,
           sortindex = excluded.sortindex,
           payload = excluded.payload,
           ttl = excluded.ttl`,
      )
      .bind(
        userId,
        collection,
        record.id,
        at,
        record.sortindex ?? null,
        record.payload,
        record.ttl ?? null,
        userId,
        collection,
        at,
      )
      .run();
    return (result?.meta?.changes ?? 0) > 0;
  }

  /** The same write, for a batch: one transaction, one guard, all or nothing. */
  async putMany(userId, collection, records, at) {
    const statements = records.map((record) =>
      this.db
        .prepare(
          `INSERT INTO records (user_id, collection, id, modified, sortindex, payload, ttl)
           SELECT ?, ?, ?, ?, ?, ?, ?
           WHERE (SELECT modified FROM collections WHERE user_id = ? AND collection = ?) = ?
           ON CONFLICT (user_id, collection, id) DO UPDATE SET
             modified = excluded.modified,
             sortindex = excluded.sortindex,
             payload = excluded.payload,
             ttl = excluded.ttl`,
        )
        .bind(
          userId,
          collection,
          record.id,
          at,
          record.sortindex ?? null,
          record.payload,
          record.ttl ?? null,
          userId,
          collection,
          at,
        ),
    );
    const results = await this.db.batch(statements);
    return results.every((result) => (result?.meta?.changes ?? 0) > 0);
  }

  async remove(userId, collection, id, at) {
    const result = await this.db
      .prepare(
        `DELETE FROM records WHERE user_id = ? AND collection = ? AND id = ?
         AND (SELECT modified FROM collections WHERE user_id = ? AND collection = ?) = ?`,
      )
      .bind(userId, collection, id, userId, collection, at)
      .run();
    return (result?.meta?.changes ?? 0) > 0;
  }

  async removeCollection(userId, collection, at) {
    await this.db
      .prepare(
        `DELETE FROM records WHERE user_id = ? AND collection = ?
         AND (SELECT modified FROM collections WHERE user_id = ? AND collection = ?) = ?`,
      )
      .bind(userId, collection, userId, collection, at)
      .run();
    // An empty collection deletes no rows, and that is still a success: what
    // matters is that the collection is still at the timestamp we claimed.
    return (await this.collectionModified(userId, collection)) === at;
  }

  async counts(userId) {
    const { results } = await this.db
      .prepare("SELECT collection, COUNT(*) AS n FROM records WHERE user_id = ? GROUP BY collection")
      .bind(userId)
      .all();
    const out = {};
    for (const row of results ?? []) out[row.collection] = row.n;
    return out;
  }

  async usage(userId) {
    const { results } = await this.db
      .prepare("SELECT collection, SUM(LENGTH(payload)) AS n FROM records WHERE user_id = ? GROUP BY collection")
      .bind(userId)
      .all();
    const out = {};
    for (const row of results ?? []) out[row.collection] = (row.n ?? 0) / 1024;
    return out;
  }

  async totals(userId) {
    const row = await this.db
      .prepare("SELECT COUNT(*) AS records, COALESCE(SUM(LENGTH(payload)), 0) AS bytes FROM records WHERE user_id = ?")
      .bind(userId)
      .first();
    return { records: row?.records ?? 0, bytes: row?.bytes ?? 0 };
  }

  /** Is this account revoked? One indexed lookup, on every request. */
  async isRevoked(userId) {
    const row = await this.db
      .prepare("SELECT 1 AS revoked FROM revoked_accounts WHERE uid = ?")
      .bind(userId)
      .first();
    return Boolean(row);
  }

  async collectionCount(userId, collection) {
    const row = await this.db
      .prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = ? AND collection = ?")
      .bind(userId, collection)
      .first();
    return row?.n ?? 0;
  }
}
