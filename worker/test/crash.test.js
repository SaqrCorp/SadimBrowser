// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test (from worker/). Node 24, no packages. D1 is a small fake
// that keeps rows in a Map with the same key as schema.sql.
import assert from "node:assert/strict";
import { test } from "node:test";
import { crash, crashFrames, DAILY_CAP, MAX_BODY, MAX_FRAMES, summary } from "../src/crash.js";
import worker from "../src/index.js";

const HOST = "https://sadimbrowser.sqr.workers.dev";
const NOW = new Date("2026-12-11T10:00:00Z");
const TOKEN = "t".repeat(40);
const LIBXUL = "0123456789ABCDEF0123456789ABCDEF0";

function fakeD1() {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              assert.match(sql, /^INSERT INTO crash_counts/);
              const [day, version, build_id, channel, os, arch, process, crash_type, frames_key, frames] = args;
              const key = [day, build_id, channel, os, arch, process, crash_type, frames_key].join("\u0000");
              const row = rows.get(key);
              if (!row) rows.set(key, { day, version, build_id, channel, os, arch, process, crash_type, frames, count: 1 });
              else if (row.count < DAILY_CAP) row.count += 1;
            },
            async all() {
              assert.match(sql, /^SELECT/);
              const results = [...rows.values()].filter((r) => r.day === args[0]).sort((a, b) => b.count - a.count);
              return { results: results.map(({ day, ...r }) => r) };
            },
          };
        },
      };
    },
  };
}

function stackTraces({ frames = 3, crashThread = 0 } = {}) {
  return JSON.stringify({
    crash_type: "EXCEPTION_ACCESS_VIOLATION_READ",
    crash_address: "0x0",
    crash_thread: crashThread,
    modules: [
      { base_address: "0x7ff000000000", end_address: "0x7ff010000000", filename: "xul.dll", debug_file: "xul.pdb", debug_id: LIBXUL, code_id: "x" },
      { base_address: "0x10000", end_address: "0x20000", filename: "C:\\Users\\name\\evil.dll", debug_file: "evil.pdb", debug_id: "FEDCBA9876543210FEDCBA98765432101" },
    ],
    threads: [
      { frames: Array.from({ length: frames }, (_, i) => ({ ip: `0x${(0x7ff000001000 + i * 16).toString(16)}`, module_index: 0, trust: "cfi" })) },
      { frames: [{ ip: "0x10010", module_index: 1 }] },
    ],
  });
}

function extra(overrides = {}) {
  return {
    ProductName: "Sadim",
    Vendor: "SaqrTech",
    Version: "153.9.0.1",
    BuildID: "20261211101010",
    ReleaseChannel: "release",
    OS: "Windows NT",
    CPUArchitecture: "amd64",
    StackTraces: stackTraces(),
    SubmittedFrom: "Client",
    Throttleable: "1",
    ...overrides,
  };
}

function form(parts) {
  const f = new FormData();
  for (const [name, value] of Object.entries(parts)) f.append(name, value);
  return f;
}

const post = (body, env) => crash(new Request(`${HOST}/crash/submit?id=x&version=153.9.0.1&buildid=1`, { method: "POST", body }), env, NOW);
const extraPart = (e) => new Blob([JSON.stringify(e)], { type: "application/json" });

test("a summary is counted per day and stack and answered with a CrashID", async () => {
  const env = { CRASHES: fakeD1() };
  const res = await post(form({ extra: extraPart(extra()) }), env);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /^CrashID=bp-[0-9a-f-]{36}\n$/);
  await post(form({ extra: extraPart(extra()) }), env);
  const rows = [...env.CRASHES.rows.values()];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].count, 2);
  assert.equal(rows[0].day, "2026-12-11");
  assert.equal(rows[0].process, "main");
  assert.equal(rows[0].crash_type, "EXCEPTION_ACCESS_VIOLATION_READ");
  assert.deepEqual(JSON.parse(rows[0].frames), [`xul.pdb|${LIBXUL}|0x1000`, `xul.pdb|${LIBXUL}|0x1010`, `xul.pdb|${LIBXUL}|0x1020`]);
});

test("only the crashing thread's frames are kept, never addresses, paths or other threads", async () => {
  const env = { CRASHES: fakeD1() };
  await post(form({ extra: extraPart(extra({ URL: "https://example.com/secret", Comments: "hi" })) }), env);
  const stored = JSON.stringify([...env.CRASHES.rows.values()]);
  for (const leak of ["0x7ff0", "evil", "Users", "example.com", "hi\"", "SaqrTech", "Client"]) {
    assert.ok(!stored.includes(leak), `stored ${leak}`);
  }
});

test("at most MAX_FRAMES frames; a frame outside a module is ?", () => {
  const long = crashFrames(stackTraces({ frames: 100 }));
  assert.equal(long.frames.length, MAX_FRAMES);
  const st = JSON.parse(stackTraces());
  st.threads[0].frames.push({ ip: "0x5" }, { ip: "nonsense", module_index: 0 });
  assert.deepEqual(crashFrames(JSON.stringify(st)).frames.slice(3), ["?", "?"]);
  assert.equal(crashFrames("not json"), null);
  assert.equal(crashFrames(JSON.stringify({ threads: [], modules: [], crash_thread: 0 })), null);
});

test("summaries from other products, test builds or bad versions are discarded", () => {
  assert.equal(summary(extra({ ProductName: "Firefox" })).error, "product");
  assert.equal(summary(extra({ ReleaseChannel: "test" })).error, "channel");
  assert.equal(summary(extra({ Version: "153.9.0esr" })).error, "version");
  assert.equal(summary(extra({ BuildID: "1" })).error, "buildid");
  assert.equal(summary(extra({ StackTraces: undefined })).error, "stack");
  assert.equal(summary(extra({ Version: "153.9.0.2b3", ReleaseChannel: "beta" })).version, "153.9.0.2b3");
});

test("discards answer 400 with Discarded= and store nothing", async () => {
  const env = { CRASHES: fakeD1() };
  const res = await post(form({ extra: extraPart(extra({ ReleaseChannel: "test" })) }), env);
  assert.equal(res.status, 400);
  assert.equal(await res.text(), "Discarded=channel\n");
  assert.equal(env.CRASHES.rows.size, 0);
});

test("a minidump or any other part is refused", async () => {
  const env = { CRASHES: fakeD1() };
  const res = await post(form({ extra: extraPart(extra()), upload_file_minidump: new Blob(["MDMP"]) }), env);
  assert.equal(res.status, 400);
  assert.equal(await res.text(), "Discarded=part\n");
  assert.equal(env.CRASHES.rows.size, 0);
});

test("bodies over MAX_BODY are refused with 413", async () => {
  const env = { CRASHES: fakeD1() };
  const res = await post(form({ extra: extraPart(extra({ StackTraces: "x".repeat(MAX_BODY) })) }), env);
  assert.equal(res.status, 413);
  assert.equal(env.CRASHES.rows.size, 0);
});

test("a stack counts at most DAILY_CAP times a day", async () => {
  const env = { CRASHES: fakeD1() };
  for (let i = 0; i < DAILY_CAP + 5; i++) await env.CRASHES.prepare("INSERT INTO crash_counts").bind("d", "v", "b", "c", "o", "a", "p", "t", "k", "[]").run();
  assert.equal([...env.CRASHES.rows.values()][0].count, DAILY_CAP);
});

test("submit takes POST only; unknown crash paths are 404", async () => {
  const env = { CRASHES: fakeD1() };
  assert.equal((await crash(new Request(`${HOST}/crash/submit`), env)).status, 405);
  assert.equal((await crash(new Request(`${HOST}/crash/other`), env)).status, 404);
});

test("the aggregate needs the token and a day, and returns the frames", async () => {
  const env = { CRASHES: fakeD1(), CRASH_READ_TOKEN: TOKEN };
  await post(form({ extra: extraPart(extra()) }), env);
  const get = (q, auth) => worker.fetch(new Request(`${HOST}/crash/aggregate${q}`, { headers: auth ? { authorization: auth } : {} }), env);
  assert.equal((await get("?day=2026-12-11")).status, 401);
  assert.equal((await get("?day=2026-12-11", "Bearer wrong")).status, 401);
  assert.equal((await get("?day=2026-12-11", `Bearer ${TOKEN}`.slice(0, -1) + "u")).status, 401);
  assert.equal((await get("?day=yesterday", `Bearer ${TOKEN}`)).status, 400);
  const res = await get("?day=2026-12-11", `Bearer ${TOKEN}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.rows.length, 1);
  assert.equal(body.rows[0].count, 1);
  assert.equal(body.rows[0].frames[0], `xul.pdb|${LIBXUL}|0x1000`);
});

test("with no token set the aggregate is closed", async () => {
  const env = { CRASHES: fakeD1() };
  const res = await worker.fetch(new Request(`${HOST}/crash/aggregate?day=2026-12-11`, { headers: { authorization: "Bearer " } }), env);
  assert.equal(res.status, 401);
});
