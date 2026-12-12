/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Shared by the Worker's tests. A real SQLite database stands in for D1 (the
// same SQL, run from the migration file), and nothing touches the network.

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { FREE } from "../src/limits.mjs";

export const NOW = Date.parse("2026-12-11T12:00:00Z");
export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

const MIGRATION = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8");

/**
 * A D1-shaped database over node:sqlite. `queries` counts what a Worker
 * invocation would spend of its 50 subrequests (a batch counts once);
 * `rowsWritten` adds what each statement changed.
 */
export function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(MIGRATION);
  const stats = { queries: 0, rowsWritten: 0 };
  const statement = (sql, args = []) => {
    const run = () => {
      const r = sqlite.prepare(sql).run(...args);
      stats.rowsWritten += Number(r.changes);
      return { meta: { changes: Number(r.changes) } };
    };
    return {
      sql,
      bind: (...more) => statement(sql, more),
      run: async () => {
        stats.queries++;
        return run();
      },
      first: async () => {
        stats.queries++;
        return sqlite.prepare(sql).get(...args) ?? null;
      },
      all: async () => {
        stats.queries++;
        return { results: sqlite.prepare(sql).all(...args) };
      },
      _run: run,
    };
  };
  return {
    stats,
    sqlite,
    prepare: sql => statement(sql),
    batch: async statements => {
      stats.queries++;
      sqlite.exec("BEGIN");
      try {
        const out = statements.map(s => s._run());
        sqlite.exec("COMMIT");
        return out;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
    one: (sql, ...args) => sqlite.prepare(sql).get(...args),
    list: (sql, ...args) => sqlite.prepare(sql).all(...args),
  };
}

/** A Browser Run binding whose script() answers with `answer(code, options)`. */
export function fakeBrowser(answer) {
  const binding = {
    calls: [],
    closed: [],
    async script(code, options) {
      binding.calls.push({ code, options });
      const r = await answer(code, options);
      return r instanceof Response ? r : new Response(JSON.stringify({ success: true, result: r.results }), { headers: { "cf-browser-session-id": "session-1", "x-browser-ms-used": String(r.usedMs ?? 40_000) } });
    },
    async closeSession(id) {
      binding.closed.push(id);
      return "closed";
    },
  };
  return binding;
}

/** A fetch that answers every address from a table; a host not in it is unreachable. */
export function fakeFetch(table = {}) {
  const fn = async (url, init) => {
    fn.calls.push({ url: String(url), init });
    const answer = table[new URL(url).hostname] ?? table["*"];
    if (!answer) {
      throw new TypeError("fetch failed");
    }
    return typeof answer == "function" ? answer(url, init) : new Response(answer.body ?? "", { status: answer.status ?? 200, headers: answer.headers ?? {} });
  };
  fn.calls = [];
  return fn;
}

/** A visit result the way runner.mjs returns it. */
export function result(host, verdict = "clean", { high = verdict == "malicious", score = verdict == "malicious" ? 95 : 0, signals = [] } = {}) {
  const evidence = verdict == "malicious" && !signals.length ? [{ id: "clipboard-lure", strength: "decisive", score: 90, blocking: true, evidence: ["a copied command"] }] : signals;
  return { host, url: `https://${host}/`, finalUrl: `https://${host}/`, ms: 4_000, result: { verdict, score, high, status: "ok", signals: evidence } };
}

export const within = (n, limit, what) => {
  if (n > limit) {
    throw new Error(`${what}: ${n} is over the free limit ${limit}`);
  }
};

export { FREE };

/** The targets a run sent to the browser, read back out of the script it sent. */
export function targetsOf(code) {
  return JSON.parse(/const __input = (.*);\n/.exec(code)[1]).targets;
}
