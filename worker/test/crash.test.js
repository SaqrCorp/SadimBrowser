// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test (from worker/). Node 24, no packages. D1 is a small fake
// that keeps rows in a Map with the same key as schema.sql.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  crash,
  crashFrames,
  DAILY_CAP,
  DAY_STACKS,
  DAY_SUMMARIES,
  forgetSenders,
  MAX_BODY,
  MAX_FRAMES,
  PER_HOUR,
  PER_MINUTE,
  summary,
} from "../src/crash.js";
import { bucket, limiterKey, readCapped } from "../src/limit.js";
import worker from "../src/index.js";

const HOST = "https://sadimbrowser.sqr.workers.dev";
const NOW = new Date("2026-12-11T10:00:00Z");
const TOKEN = "t".repeat(40);
const LIBXUL = "0123456789ABCDEF0123456789ABCDEF0";

function fakeD1() {
  const rows = new Map();
  const days = new Map();
  const keyOf = (args) => args.join("\u0000");
  return {
    rows,
    days,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              let changes = 0;
              if (/^INSERT INTO crash_days[\s\S]*VALUES \(\?1, 1, 0\)/.test(sql)) {
                // The day's tally, claimed after its stack was written.
                const day = days.get(args[0]);
                if (!day) days.set(args[0], { summaries: 1, stacks: 0 }), (changes = 1);
                else if (day.summaries < DAY_SUMMARIES) day.summaries += 1, (changes = 1);
              } else if (/^INSERT INTO crash_days[\s\S]*VALUES \(\?1, 0, 1\)/.test(sql)) {
                // A new stack counted on the day's row, created if the day has none.
                const day = days.get(args[0]);
                if (!day) days.set(args[0], { summaries: 0, stacks: 1 }), (changes = 1);
                else day.stacks += 1, (changes = 1);
              } else if (/^UPDATE crash_counts/.test(sql)) {
                const row = rows.get(keyOf(args));
                if (row && row.count < DAILY_CAP && (days.get(args[0])?.summaries ?? 0) < DAY_SUMMARIES) row.count += 1, (changes = 1);
              } else if (/^INSERT INTO crash_counts/.test(sql)) {
                assert.match(sql, /WHERE COALESCE\(\(SELECT stacks FROM crash_days WHERE day = \?1\), 0\) < /);
                assert.match(sql, /AND COALESCE\(\(SELECT summaries FROM crash_days WHERE day = \?1\), 0\) < /);
                assert.match(sql, /DO NOTHING$/);
                const [day, version, build_id, channel, os, arch, process, crash_type, frames_key, frames] = args;
                const key = keyOf([day, build_id, channel, os, arch, process, crash_type, frames_key]);
                if (!rows.has(key) && (days.get(day)?.stacks ?? 0) < DAY_STACKS && (days.get(day)?.summaries ?? 0) < DAY_SUMMARIES) {
                  rows.set(key, { day, version, build_id, channel, os, arch, process, crash_type, frames, count: 1 });
                  changes = 1;
                }
              } else {
                assert.fail(`unexpected statement ${sql}`);
              }
              return { success: true, meta: { changes } };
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

function stackTraces({ frames = 3, crashThread = 0, offset = 0 } = {}) {
  return JSON.stringify({
    crash_type: "EXCEPTION_ACCESS_VIOLATION_READ",
    crash_address: "0x0",
    crash_thread: crashThread,
    modules: [
      { base_address: "0x7ff000000000", end_address: "0x7ff010000000", filename: "xul.dll", debug_file: "xul.pdb", debug_id: LIBXUL, code_id: "x" },
      { base_address: "0x10000", end_address: "0x20000", filename: "C:\\Users\\name\\evil.dll", debug_file: "evil.pdb", debug_id: "FEDCBA9876543210FEDCBA98765432101" },
    ],
    threads: [
      { frames: Array.from({ length: frames }, (_, i) => ({ ip: `0x${(0x7ff000001000 + (i + offset) * 16).toString(16)}`, module_index: 0, trust: "cfi" })) },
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

const post = (body, env, ip = "203.0.113.7") =>
  crash(
    new Request(`${HOST}/crash/submit?id=x&version=153.9.0.1&buildid=1`, { method: "POST", body, headers: { "cf-connecting-ip": ip } }),
    env,
    NOW,
  );

beforeEach(() => forgetSenders());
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

// A body sent in chunks with no Content-Length, endless unless the reader stops.
function endlessBody(chunk = 64 * 1024) {
  const sent = { bytes: 0 };
  const stream = new ReadableStream({
    pull(controller) {
      sent.bytes += chunk;
      controller.enqueue(new Uint8Array(chunk));
    },
  });
  return { stream, sent };
}

test("a chunked body with no Content-Length is read only up to MAX_BODY, then refused with 413", async () => {
  const env = { CRASHES: fakeD1() };
  const { stream, sent } = endlessBody();
  const request = new Request(`${HOST}/crash/submit`, {
    method: "POST",
    body: stream,
    duplex: "half",
    headers: { "cf-connecting-ip": "203.0.113.7", "content-type": "multipart/form-data; boundary=x" },
  });
  assert.equal(request.headers.get("content-length"), null);
  const res = await crash(request, env, NOW);
  assert.equal(res.status, 413);
  assert.ok(sent.bytes <= MAX_BODY + 3 * 64 * 1024, `read ${sent.bytes} bytes`);
  assert.equal(env.CRASHES.rows.size, 0);
});

test("readCapped returns the bytes up to the cap, and null past it or past a declared length", async () => {
  const body = (text) => new Request(`${HOST}/x`, { method: "POST", body: text });
  assert.equal(new TextDecoder().decode(await readCapped(body("abcd"), 4)), "abcd");
  assert.equal(await readCapped(body("abcde"), 4), null);
  // A declared length over the cap is refused before anything is read.
  const declared = { headers: new Headers({ "content-length": "5" }), body: { getReader: () => assert.fail("read") } };
  assert.equal(await readCapped(declared, 4), null);
  assert.equal((await readCapped(new Request(`${HOST}/x`), 4)).byteLength, 0);
});

test("a stack counts at most DAILY_CAP times a day; past it the report waits for the next day", async () => {
  const env = { CRASHES: fakeD1() };
  for (let i = 0; i < DAILY_CAP; i++) {
    const res = await post(form({ extra: extraPart(extra()) }), env, `198.51.${i >> 8}.${i & 255}`);
    assert.equal(res.status, 200);
  }
  const res = await post(form({ extra: extraPart(extra()) }), env, "192.0.2.200");
  assert.equal(res.status, 429);
  assert.equal([...env.CRASHES.rows.values()][0].count, DAILY_CAP);
});

test("one sender gets PER_HOUR posts an hour; its whole IPv6 /64 counts as one", async () => {
  const env = { CRASHES: fakeD1() };
  for (let i = 0; i < PER_HOUR; i++) {
    const ip = `2001:db8:1:2:${i.toString(16)}::1`;
    assert.equal((await post(form({ extra: extraPart(extra()) }), env, ip)).status, 200, ip);
  }
  const res = await post(form({ extra: extraPart(extra()) }), env, "2001:db8:1:2:ffff:ffff:ffff:ffff");
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "60");
  assert.equal(await res.text(), "Discarded=rate_limited\n");
  // Another sender is not affected.
  assert.equal((await post(form({ extra: extraPart(extra()) }), env, "2001:db8:1:3::1")).status, 200);
});

test("the minute's limit goes through the Rate Limiting binding with a hashed key", async () => {
  const keys = [];
  const env = {
    CRASHES: fakeD1(),
    CRASH_LIMIT: {
      async limit({ key }) {
        keys.push(key);
        return { success: keys.filter((k) => k === key).length <= PER_MINUTE };
      },
    },
  };
  for (let i = 0; i < PER_MINUTE; i++) assert.equal((await post(form({ extra: extraPart(extra()) }), env)).status, 200);
  assert.equal((await post(form({ extra: extraPart(extra()) }), env)).status, 429);
  assert.match(keys[0], /^[0-9a-f]{32}$/);
  assert.equal(keys[0], await limiterKey("crash", "203.0.113.7"));
  assert.ok(!keys.some((k) => k.includes("203.0.113")), "the binding never sees an address");
});

test("a sender varying the stack stops at DAY_STACKS rows a day; known stacks still count", async () => {
  const env = { CRASHES: fakeD1() };
  await post(form({ extra: extraPart(extra()) }), env, "192.0.2.1");
  env.CRASHES.days.get("2026-12-11").stacks = DAY_STACKS;
  const other = extra({ StackTraces: stackTraces({ frames: 7 }) });
  const res = await post(form({ extra: extraPart(other) }), env, "192.0.2.2");
  assert.equal(res.status, 429);
  assert.equal(await res.text(), "Discarded=daily_limit\n");
  assert.ok(Number(res.headers.get("retry-after")) > 0);
  assert.equal(env.CRASHES.rows.size, 1);
  assert.equal((await post(form({ extra: extraPart(extra()) }), env, "192.0.2.3")).status, 200);
  assert.equal([...env.CRASHES.rows.values()][0].count, 2);
});

test("a flood of unique stacks stops at DAY_STACKS rows and spends nothing on what it cannot store", async () => {
  const env = { CRASHES: fakeD1() };
  const day = () => env.CRASHES.days.get("2026-12-11");
  // The day fills up with distinct stacks, one summary each.
  for (let i = 0; i < DAY_STACKS; i++) {
    const res = await post(form({ extra: extraPart(extra({ StackTraces: stackTraces({ offset: i * 8 }) })) }), env, `192.0.${i >> 8}.${i & 255}`);
    assert.equal(res.status, 200, `post ${i}`);
  }
  assert.equal(env.CRASHES.rows.size, DAY_STACKS);
  assert.equal(day().stacks, DAY_STACKS);
  const counted = day().summaries;
  assert.equal(counted, DAY_STACKS, "one summary a stack, not one a post");

  // Every further unique stack is answered 429, stores nothing, and costs the
  // day nothing: with the tally claimed before the write, each of these posts
  // would have spent one of DAY_SUMMARIES and the day would have closed for
  // every sender at 10,000 posts.
  for (let i = 0; i < 5; i++) {
    const res = await post(form({ extra: extraPart(extra({ StackTraces: stackTraces({ offset: (DAY_STACKS + i) * 8 }) })) }), env, `198.51.100.${i + 1}`);
    assert.equal(res.status, 429);
    assert.equal(await res.text(), "Discarded=daily_limit\n");
    assert.equal(day().summaries, counted, `post ${i} spent no summary`);
  }
  assert.equal(env.CRASHES.rows.size, DAY_STACKS, "nothing new was stored");
  assert.ok(counted < DAY_SUMMARIES, "the day is not exhausted");

  // A stack the day already knows still counts, and still costs one summary.
  assert.equal((await post(form({ extra: extraPart(extra()) }), env, "203.0.113.9")).status, 200);
  assert.equal(day().summaries, counted + 1);
  assert.equal([...env.CRASHES.rows.values()][0].count, 2);
});

test("at most DAY_SUMMARIES summaries are counted a day", async () => {
  const env = { CRASHES: fakeD1() };
  env.CRASHES.days.set("2026-12-11", { summaries: DAY_SUMMARIES, stacks: 0 });
  const res = await post(form({ extra: extraPart(extra()) }), env);
  assert.equal(res.status, 429);
  assert.equal(env.CRASHES.rows.size, 0);
});

test("nothing that identifies a sender is stored", async () => {
  const env = { CRASHES: fakeD1() };
  await post(form({ extra: extraPart(extra()) }), env, "2001:db8:aa:bb::7");
  const stored = JSON.stringify([...env.CRASHES.rows.values(), ...env.CRASHES.days.entries()]);
  for (const leak of ["2001", "db8", "/64"]) assert.ok(!stored.includes(leak), leak);
});

test("addresses are cut to a bucket: IPv4 whole, IPv6 to its /64", () => {
  assert.equal(bucket("203.0.113.7"), "203.0.113.7");
  assert.equal(bucket("2001:DB8:0001:0002:aaaa::1"), "2001:db8:1:2::/64");
  assert.equal(bucket("2001:db8:1:2::"), "2001:db8:1:2::/64");
  assert.equal(bucket("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(bucket("::ffff:192.0.2.1"), "192.0.2.1");
  assert.equal(bucket("fe80:1:2:3:4:5:6:7"), "fe80:1:2:3::/64");
  assert.equal(bucket(""), "");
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
