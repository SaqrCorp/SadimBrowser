// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Sadim's crash summary intake (owner, 2026-12-11). A user who ticks "send"
// in the crash window or on the tab crash page posts a summary here:
// Firefox's crash report form with one part, `extra`, already reduced on the
// device to Sadim's list of annotations (patches/0035 to 0037). The Worker
// checks it, keeps the crashing thread's first frames as module, debug ID and
// offset, and adds one to a count per day in D1. It stores no address, no
// identifier and no request detail; the CrashID it answers with is random and
// not kept. crash-summary.yml reads the day's counts with a token, names the
// functions from the release's symbols and commits the public record
// (internal crash-reports notes, Design).

import { MemoryWindow, limiterKey, readCapped, senderBucket } from "./limit.js";

// Larger bodies are not a summary: the client sends no dump.
export const MAX_BODY = 256 * 1024;
// Frames kept from the crashing thread, enough for a signature.
export const MAX_FRAMES = 40;
// One stack counts at most this often a day, so a loop posting the same
// stack stops writing; past it, that stack's reports wait for the next day.
export const DAILY_CAP = 1000;
// D1's free plan allows 100,000 row writes a day for the whole database,
// which the waitlist shares. A summary costs two writes (the day's tally and
// its stack's count) and a new stack three, so at most DAY_SUMMARIES a day
// are counted, at most DAY_STACKS of them as new rows; past either, a summary
// is answered 429 and stays pending on the device until the next day. A sender
// who varies the stack on every post therefore stops at DAY_STACKS rows. The
// tally is claimed after the stack is written, never before: a post that
// stores nothing (the day full of stacks, or its stack at DAILY_CAP) spends
// nothing of the day, so such a flood cannot close the day for everyone else.
export const DAY_SUMMARIES = 10_000;
export const DAY_STACKS = 2_000;
// Per sender (limit.js: the address's bucket, in memory or hashed, never
// stored): a crash reporter sends its pending reports one after another, so a
// few a minute and a few dozen an hour is far more than one install makes.
export const PER_MINUTE = 5;
export const PER_HOUR = 30;
const hourly = new MemoryWindow(PER_HOUR, 60 * 60 * 1000);
export function forgetSenders() {
  hourly.clear();
}
export const CHANNELS = ["dev", "beta", "release"];

const VERSION = /^\d+\.\d+\.\d+\.\d+(?:a\d+|b\d+)?$/;
const BUILD_ID = /^\d{14}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^0x[0-9a-f]{1,16}$/i;
const NAME = /^[A-Za-z0-9_.+-]{1,128}$/;
const SHORT = /^[A-Za-z0-9_. ()/-]{1,64}$/;

const TEXT = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };

// Firefox's collector protocol: 200 with CrashID=bp-<uuid> means received;
// anything else, and the report stays pending on the device.
function discarded(reason, status = 400) {
  return new Response(`Discarded=${reason}\n`, { status, headers: TEXT });
}

// Not now: the report stays pending and the client tries again later.
function later(reason, seconds) {
  return new Response(`Discarded=${reason}\n`, {
    status: 429,
    headers: { ...TEXT, "retry-after": String(Math.max(1, Math.ceil(seconds))) },
  });
}

function secondsToNextDay(now) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return (next - now.getTime()) / 1000;
}

// True when this sender may post now: the hour's count in this isolate's
// memory, and the minute's count in Workers' Rate Limiting binding when the
// deploy has one (wrangler.toml CRASH_LIMIT).
async function senderAllowed(request, env, now) {
  const sender = senderBucket(request);
  if (!hourly.allow(sender, now.getTime())) return false;
  if (env.CRASH_LIMIT?.limit) {
    const { success } = await env.CRASH_LIMIT.limit({ key: await limiterKey("crash", sender) });
    return success;
  }
  return true;
}

function short(value) {
  return typeof value === "string" && SHORT.test(value) ? value : "";
}

// The crashing thread's frames as "debug_file|debug_id|0xoffset", or "?" for
// a frame outside any module. Base addresses, the crash address, other
// threads and unloaded modules are dropped here.
export function crashFrames(stackTraces) {
  let st;
  try {
    st = JSON.parse(stackTraces);
  } catch {
    return null;
  }
  if (!st || typeof st !== "object" || !Array.isArray(st.threads) || !Array.isArray(st.modules)) return null;
  const thread = st.threads[st.crash_thread];
  if (!thread || !Array.isArray(thread.frames)) return null;
  const frames = [];
  for (const frame of thread.frames.slice(0, MAX_FRAMES)) {
    const module = Number.isInteger(frame?.module_index) ? st.modules[frame.module_index] : undefined;
    if (!module || !HEX.test(frame.ip ?? "") || !HEX.test(module.base_address ?? "")) {
      frames.push("?");
      continue;
    }
    const file = NAME.test(module.debug_file ?? "") ? module.debug_file : "";
    const id = /^[0-9A-F]{33,40}$/.test(module.debug_id ?? "") ? module.debug_id : "";
    const offset = BigInt(frame.ip) - BigInt(module.base_address);
    if (!file || !id || offset < 0n) {
      frames.push("?");
      continue;
    }
    frames.push(`${file}|${id}|0x${offset.toString(16)}`);
  }
  if (!frames.length) return null;
  return { frames, crashType: short(st.crash_type) };
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The summary as it will be counted, or a reason to discard it.
export function summary(extra) {
  if (!extra || typeof extra !== "object") return { error: "extra" };
  if (extra.ProductName !== "Sadim") return { error: "product" };
  if (!CHANNELS.includes(extra.ReleaseChannel)) return { error: "channel" };
  if (!VERSION.test(extra.Version ?? "")) return { error: "version" };
  if (!BUILD_ID.test(extra.BuildID ?? "")) return { error: "buildid" };
  const stack = crashFrames(extra.StackTraces);
  if (!stack) return { error: "stack" };
  return {
    version: extra.Version,
    buildId: extra.BuildID,
    channel: extra.ReleaseChannel,
    os: short(extra.OS),
    arch: short(extra.CPUArchitecture),
    // The client drops ProcessType for the main process (net/report.rs).
    process: short(extra.ProcessType) || "main",
    crashType: stack.crashType,
    frames: stack.frames,
  };
}

// The day's tally: one more summary, unless the day already has DAY_SUMMARIES.
// Claimed after the stack is written, so it counts only what was stored.
const CLAIM = `INSERT INTO crash_days (day, summaries, stacks) VALUES (?1, 1, 0)
  ON CONFLICT (day) DO UPDATE SET summaries = summaries + 1 WHERE summaries < ${DAY_SUMMARIES}`;
// A day at its tally takes no more stacks: both numbers are claimed together.
const ROOM = `COALESCE((SELECT summaries FROM crash_days WHERE day = ?1), 0) < ${DAY_SUMMARIES}`;
// A stack already counted today.
const BUMP = `UPDATE crash_counts SET count = count + 1
  WHERE day = ?1 AND build_id = ?2 AND channel = ?3 AND os = ?4 AND arch = ?5 AND process = ?6
    AND crash_type = ?7 AND frames_key = ?8 AND count < ${DAILY_CAP} AND ${ROOM}`;
// A new stack, only while the day has fewer than DAY_STACKS rows.
const ADD = `INSERT INTO crash_counts
  (day, version, build_id, channel, os, arch, process, crash_type, frames_key, frames, count)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 1
  WHERE COALESCE((SELECT stacks FROM crash_days WHERE day = ?1), 0) < ${DAY_STACKS} AND ${ROOM}
  ON CONFLICT (day, build_id, channel, os, arch, process, crash_type, frames_key) DO NOTHING`;
// The new stack is counted, and the day's row exists for the tally that follows.
const ADDED = `INSERT INTO crash_days (day, summaries, stacks) VALUES (?1, 0, 1)
  ON CONFLICT (day) DO UPDATE SET stacks = stacks + 1`;

const changes = (result) => result?.meta?.changes ?? 0;

async function submit(request, env, now) {
  if (request.method !== "POST") {
    return new Response("Method not allowed\n", { status: 405, headers: { ...TEXT, allow: "POST" } });
  }
  if (!(await senderAllowed(request, env, now))) return later("rate_limited", 60);
  // Read no further than MAX_BODY, with or without a Content-Length (limit.js).
  const body = await readCapped(request, MAX_BODY);
  if (body === null) return discarded("post_body_too_large", 413);
  let form;
  try {
    form = await new Request(request.url, { method: "POST", headers: request.headers, body }).formData();
  } catch {
    return discarded("form");
  }
  // A dump means a client Sadim did not build; Sadim's sends `extra` only.
  for (const name of form.keys()) {
    if (name !== "extra") return discarded("part");
  }
  const part = form.get("extra");
  if (part === null) return discarded("extra");
  let extra;
  try {
    extra = JSON.parse(typeof part === "string" ? part : await part.text());
  } catch {
    return discarded("extra");
  }
  const s = summary(extra);
  if (s.error) return discarded(s.error);
  const day = now.toISOString().slice(0, 10);
  const frames = JSON.stringify(s.frames);
  const key = await sha256(frames);
  const db = env.CRASHES;
  // The stack is written first: what a post cannot store, it cannot spend.
  const bumped = await db.prepare(BUMP).bind(day, s.buildId, s.channel, s.os, s.arch, s.process, s.crashType, key).run();
  if (!changes(bumped)) {
    const added = await db
      .prepare(ADD)
      .bind(day, s.version, s.buildId, s.channel, s.os, s.arch, s.process, s.crashType, key, frames)
      .run();
    // The day is full of stacks, or this stack reached DAILY_CAP: keep it pending.
    if (!changes(added)) return later("daily_limit", secondsToNextDay(now));
    await db.prepare(ADDED).bind(day).run();
  }
  // Count the summary now that its stack is stored. A day already at
  // DAY_SUMMARIES keeps the report pending, as it did before, and its stacks
  // are closed by ROOM above, so nothing was written for it.
  if (!changes(await db.prepare(CLAIM).bind(day).run())) return later("daily_limit", secondsToNextDay(now));
  return new Response(`CrashID=bp-${crypto.randomUUID()}\n`, { headers: TEXT });
}

function sameToken(given, expected) {
  if (!expected || typeof given !== "string" || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// The day's counts for crash-summary.yml, behind CRASH_READ_TOKEN (a Worker
// secret and a repository secret). Counts include frames, so they are not public
// until the summary names the functions.
async function aggregate(request, env) {
  if (request.method !== "GET") {
    return new Response("Method not allowed\n", { status: 405, headers: { ...TEXT, allow: "GET" } });
  }
  const auth = request.headers.get("authorization") ?? "";
  if (!sameToken(auth.replace(/^Bearer /, ""), env.CRASH_READ_TOKEN)) {
    return new Response("Unauthorized\n", { status: 401, headers: TEXT });
  }
  const day = new URL(request.url).searchParams.get("day") ?? "";
  if (!DAY.test(day)) return new Response("day=YYYY-MM-DD\n", { status: 400, headers: TEXT });
  const { results } = await env.CRASHES.prepare(
    `SELECT version, build_id, channel, os, arch, process, crash_type, frames, count
     FROM crash_counts WHERE day = ?1 ORDER BY count DESC`,
  )
    .bind(day)
    .all();
  const rows = results.map((r) => ({ ...r, frames: JSON.parse(r.frames) }));
  return new Response(JSON.stringify({ day, rows }), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export function crash(request, env, now = new Date()) {
  const path = new URL(request.url).pathname;
  if (path === "/crash/submit") return submit(request, env, now);
  if (path === "/crash/aggregate") return aggregate(request, env);
  return new Response("Not found\n", { status: 404, headers: TEXT });
}
