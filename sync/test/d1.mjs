/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A D1 database, in process, over node:sqlite. It answers the same four
// methods the Worker uses (prepare/bind/first/all/run and batch), so the SQL
// in src/store.js is the SQL these tests run, not a stand-in for it.

import { DatabaseSync } from "node:sqlite";

export function d1(path = ":memory:") {
  const db = new DatabaseSync(path);

  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      let args = [];
      const api = {
        bind(...values) {
          args = values;
          return api;
        },
        async first() {
          const row = statement.get(...args);
          return row === undefined ? null : row;
        },
        async all() {
          return { results: statement.all(...args) };
        },
        async run() {
          const info = statement.run(...args);
          return { meta: { changes: Number(info.changes) } };
        },
      };
      return api;
    },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const out = [];
        for (const statement of statements) out.push(await statement.run());
        db.exec("COMMIT");
        return out;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    exec(sql) {
      db.exec(sql);
    },
    close() {
      db.close();
    },
  };
}
