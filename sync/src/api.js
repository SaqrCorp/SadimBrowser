/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The storage server: Firefox Sync 1.5, over D1.
//
// The client is the specification. It reads `X-Weave-Timestamp` to know the
// server's clock, sends it back as `X-If-Modified-Since` and
// `X-If-Unmodified-Since`, pages a collection with `limit`/`offset`, and
// decides a record changed by comparing `modified`. Every one of those is
// answered here, and the headers are the part that fails silently when wrong.
//
// Every write goes through `commit` below: read the collection's timestamp,
// check the client's precondition, claim the next timestamp with a
// compare-and-swap, then write under a guard that the collection is still at
// the claimed value. Two devices writing the same record at the same time
// cannot both win, and the loser is told to retry instead of silently
// overwriting.

import { identify } from "./identity.js";
import { configuration, DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT, LIMITS, USER_LIMITS, limitsFor } from "./limits.js";
import { Store } from "./store.js";

const JSON_TYPE = "application/json";

/** A timestamp for a write: now, or one step past the collection's own. */
function nextModified(last, serverNow) {
  const candidate = last == null ? serverNow : Math.max(serverNow, last + 0.01);
  return Math.ceil(candidate * 100) / 100;
}

function respond(body, { status = 200, headers = {}, serverNow } = {}) {
  const out = new Headers(headers);
  out.set("X-Weave-Timestamp", String(serverNow ?? Math.round((Date.now() / 1000) * 100) / 100));
  out.set("Cache-Control", "no-store");
  if (body === null) return new Response(null, { status, headers: out });
  out.set("Content-Type", JSON_TYPE);
  return new Response(JSON.stringify(body), { status, headers: out });
}

function fail(status, message, extra = {}) {
  return respond({ code: status, error: message }, { status, headers: extra });
}

function numberParam(url, name) {
  const raw = url.searchParams.get(name);
  if (raw === null || raw === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function boolParam(url, name) {
  const raw = url.searchParams.get(name);
  return raw === "1" || raw === "true";
}

/** A record id: what the protocol allows, and nothing that needs escaping. */
function validId(id) {
  return typeof id === "string" && id.length > 0 && id.length <= 64 && /^[A-Za-z0-9._-]+$/.test(id);
}

/**
 * Normalize a record as it arrives. Returns `{record}` or `{error}`; the
 * payload is stored as the string the client sent, because that is what it
 * will compare byte for byte when it decrypts.
 */
function readRecord(input) {
  if (!input || typeof input !== "object") return { error: "record is not an object" };
  const { id } = input;
  if (!validId(id)) return { error: "record id is not valid" };
  let payload = input.payload;
  if (payload === undefined || payload === null) return { error: "record has no payload" };
  if (typeof payload !== "string") payload = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(payload).length;
  if (bytes > LIMITS.max_record_payload_bytes) return { error: "record payload is too large" };
  const record = { id, payload };
  if (input.sortindex !== undefined && input.sortindex !== null) {
    if (!Number.isInteger(input.sortindex)) return { error: "sortindex is not an integer" };
    record.sortindex = input.sortindex;
  }
  if (input.ttl !== undefined && input.ttl !== null) {
    if (!Number.isInteger(input.ttl)) return { error: "ttl is not an integer" };
    record.ttl = input.ttl;
  }
  return { record };
}

/** A stored row as the client expects it: payload is a string, nulls dropped. */
function cleanRecord(row) {
  const out = { id: row.id, modified: row.modified, payload: row.payload };
  if (row.sortindex !== null && row.sortindex !== undefined) out.sortindex = row.sortindex;
  if (row.ttl !== null && row.ttl !== undefined) out.ttl = row.ttl;
  return out;
}

export function createHandler({ db, sharedSecret, secrets, isRevoked, limits = USER_LIMITS, now = () => Date.now() }) {
  const store = new Store(db);

  /**
   * The one way anything is written. `apply(at)` performs the write and
   * answers whether it landed under the claimed timestamp.
   *
   * A conditional request that loses the claim gets 412 and the client
   * retries the whole sync; an unconditional one retries here, a few times,
   * and then says 503 rather than pretending.
   */
  async function commit(uid, name, { ifUnmodifiedSince, apply, serverNow }) {
    const conditional = ifUnmodifiedSince !== null && ifUnmodifiedSince !== undefined;
    const since = conditional ? Number(ifUnmodifiedSince) : null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const seen = await store.collectionModified(uid, name);
      if (conditional && Number.isFinite(since) && seen !== null && seen > since) {
        return { ok: false, status: 412, message: "collection changed since X-If-Unmodified-Since" };
      }

      const at = nextModified(seen, serverNow);
      if (!(await store.claim(uid, name, seen, at))) {
        if (conditional) return { ok: false, status: 412, message: "another device wrote first" };
        continue;
      }

      if (await apply(at)) return { ok: true, at };
      if (conditional) return { ok: false, status: 412, message: "another device wrote first" };
    }

    return { ok: false, status: 503, message: "the collection is being written too often; retry" };
  }

  return async function handle(request) {
    const url = new URL(request.url);
    const serverNow = Math.round((now() / 1000) * 100) / 100;

    if (url.pathname === "/__heartbeat__") {
      return new Response("ok", { status: 200, headers: { "X-Weave-Timestamp": String(serverNow) } });
    }

    // One body read, so a payload hash can be checked and the JSON parsed from
    // the same bytes. A GET has no body; the empty array is what a hash of an
    // empty body is computed over.
    const raw = new Uint8Array(await request.arrayBuffer());
    if (raw.byteLength > LIMITS.max_request_bytes) {
      return fail(413, "request body is too large", { "X-Weave-Timestamp": String(serverNow) });
    }

    const who = await identify({
      authorization: request.headers.get("Authorization"),
      method: request.method,
      url: request.url,
      body: raw,
      sharedSecret,
      secrets,
      isRevoked,
      now: now(),
    });
    if (!who.ok) return fail(who.status ?? 401, who.message ?? "unauthorized", { "X-Weave-Timestamp": String(serverNow) });

    // Optional deployment prefix, so the Worker can live under /1.5.
    let path = url.pathname.replace(/^\/1\.5(?=\/|$)/, "");
    if (!path.startsWith("/")) path = `/${path}`;
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);

    // The account's own limits: the free floor, raised by what its Saqr ID assertion granted
    // (limits.js, limitsFor). Read per request from the token, never stored on this closure.
    const userLimits = limitsFor(who.claims, limits);

    try {
      if (parts[0] === "info") return await info(parts[1], who.uid, url, serverNow, userLimits);
      if (parts.length === 0) return fail(404, "no such path");
      if (parts.length === 1) return await collection(request, parts[0], who.uid, url, raw, serverNow, userLimits);
      if (parts.length === 2) return await record(request, parts[0], parts[1], who.uid, url, raw, serverNow, userLimits);
      return fail(404, "no such path");
    } catch (error) {
      return fail(500, `storage error: ${error?.message ?? error}`, { "X-Weave-Timestamp": String(serverNow) });
    }
  };

  // ---- /info ---------------------------------------------------------------

  async function info(which, uid, url, serverNow, userLimits) {
    switch (which) {
      case "collections": {
        const rows = await store.collections(uid);
        const body = {};
        for (const row of rows) body[row.collection] = row.modified;
        return respond(body, { serverNow });
      }
      case "collection_counts":
        return respond(await store.counts(uid), { serverNow });
      case "collection_usage":
        return respond(await store.usage(uid), { serverNow });
      case "configuration":
        return respond(configuration(), { serverNow });
      case "quota": {
        const { bytes } = await store.totals(uid);
        // The client reads [used, limit]; the limit is this account's, so a granted account sees its own ceiling
        return respond([bytes / 1024, userLimits.maxBytes / 1024], { serverNow });
      }
      default:
        return fail(404, "no such info resource", { "X-Weave-Timestamp": String(serverNow) });
    }
  }

  // ---- /{collection} -------------------------------------------------------

  async function collection(request, name, uid, url, raw, serverNow, userLimits) {
    if (request.method === "GET" || request.method === "HEAD") {
      const limit = Math.min(Math.max(numberParam(url, "limit") ?? DEFAULT_LIST_LIMIT, 1), MAX_LIST_LIMIT);
      const offset = Math.max(numberParam(url, "offset") ?? 0, 0);
      const idsParam = url.searchParams.get("ids");
      const ids = idsParam ? idsParam.split(",").filter(Boolean) : undefined;
      const full = boolParam(url, "full");
      const { rows, total } = await store.list(uid, name, {
        ids,
        newer: numberParam(url, "newer"),
        older: numberParam(url, "older"),
        full,
        limit,
        offset,
        sort: url.searchParams.get("sort") ?? undefined,
      });

      const headers = {
        "X-Weave-Records": String(rows.length),
        "X-Weave-Total-Records": String(total),
      };
      if (offset + rows.length < total) headers["X-Weave-Next-Offset"] = String(offset + rows.length);

      return respond(
        rows.map((row) => (full ? cleanRecord(row) : row.id)),
        { headers, serverNow },
      );
    }

    if (request.method === "POST") {
      return await postBatch(name, uid, raw, request.headers, serverNow, userLimits);
    }

    if (request.method === "DELETE") {
      const ifUnmodified = request.headers.get("X-If-Unmodified-Since");
      if (ifUnmodified === null) return fail(400, "X-If-Unmodified-Since is required to delete a collection");

      const done = await commit(uid, name, {
        ifUnmodifiedSince: ifUnmodified,
        serverNow,
        apply: (at) => store.removeCollection(uid, name, at),
      });
      if (!done.ok) return fail(done.status, done.message, { "X-Weave-Timestamp": String(serverNow) });
      return respond({ modified: done.at }, { headers: { "X-Last-Modified": String(done.at) }, serverNow });
    }

    return fail(405, "method not allowed");
  }

  async function postBatch(name, uid, raw, headers, serverNow, userLimits) {
    let parsed;
    try {
      parsed = JSON.parse(new TextDecoder().decode(raw) || "[]");
    } catch {
      return fail(400, "body is not JSON");
    }
    const incoming = Array.isArray(parsed) ? parsed : parsed?.records;
    if (!Array.isArray(incoming)) return fail(400, "body is not an array of records");
    if (incoming.length > LIMITS.max_post_records) return fail(400, "too many records in one batch");
    if (raw.byteLength > LIMITS.max_post_bytes) return fail(413, "batch is too large");

    const failed = {};
    const good = [];
    for (const input of incoming) {
      const { record, error } = readRecord(input);
      if (error) {
        failed[input?.id ?? "unknown"] = [400, error];
        continue;
      }
      good.push(record);
    }

    if (!good.length) {
      const modified = await store.collectionModified(uid, name);
      return respond({ modified: modified ?? 0, success: [], failed }, { serverNow });
    }

    // Quotas and the device cap are checked before anything is written, so a
    // batch is all or nothing on the limits even though a bad record in it is
    // reported rather than failing the batch.
    const existing = await store.list(uid, name, { ids: good.map((r) => r.id), limit: good.length, offset: 0 });
    const existingIds = new Set(existing.rows.map((row) => row.id));
    const newRecords = good.filter((record) => !existingIds.has(record.id));

    if (name === "clients") {
      const devices = await store.collectionCount(uid, name);
      if (devices + newRecords.length > userLimits.maxDevices) {
        return fail(400, `a sync chain holds at most ${userLimits.maxDevices} devices`, {
          "X-Weave-Timestamp": String(serverNow),
        });
      }
    }

    const totals = await store.totals(uid);
    const addedBytes = newRecords.reduce((sum, record) => sum + new TextEncoder().encode(record.payload).length, 0);
    if (totals.records + newRecords.length > userLimits.maxRecords || totals.bytes + addedBytes > userLimits.maxBytes) {
      return fail(403, "quota exceeded", { "X-Weave-Timestamp": String(serverNow) });
    }

    const done = await commit(uid, name, {
      ifUnmodifiedSince: headers.get("X-If-Unmodified-Since"),
      serverNow,
      apply: (at) => store.putMany(uid, name, good, at),
    });
    if (!done.ok) return fail(done.status, done.message, { "X-Weave-Timestamp": String(serverNow) });

    return respond(
      { modified: done.at, success: good.map((record) => record.id), failed },
      { headers: { "X-Last-Modified": String(done.at) }, serverNow },
    );
  }

  // ---- /{collection}/{id} --------------------------------------------------

  async function record(request, name, id, uid, url, raw, serverNow, userLimits) {
    if (!validId(id)) return fail(400, "record id is not valid");

    if (request.method === "GET" || request.method === "HEAD") {
      const found = await store.getRecord(uid, name, id);
      if (!found) return fail(404, "no such record", { "X-Weave-Timestamp": String(serverNow) });
      const ifModifiedSince = request.headers.get("X-If-Modified-Since");
      if (ifModifiedSince !== null && Number(ifModifiedSince) >= found.modified) {
        return respond(null, { status: 304, headers: { "X-Last-Modified": String(found.modified) }, serverNow });
      }
      return respond(cleanRecord(found), { headers: { "X-Last-Modified": String(found.modified) }, serverNow });
    }

    if (request.method === "PUT") {
      let parsed;
      try {
        parsed = JSON.parse(new TextDecoder().decode(raw) || "{}");
      } catch {
        return fail(400, "body is not JSON");
      }
      const { record: incoming, error } = readRecord({ ...parsed, id });
      if (error) return fail(400, error);

      const existing = await store.getRecord(uid, name, id);
      if (name === "clients" && !existing) {
        const devices = await store.collectionCount(uid, name);
        if (devices + 1 > userLimits.maxDevices) {
          return fail(400, `a sync chain holds at most ${userLimits.maxDevices} devices`, {
            "X-Weave-Timestamp": String(serverNow),
          });
        }
      }
      const totals = await store.totals(uid);
      const addedBytes = new TextEncoder().encode(incoming.payload).length;
      const previousBytes = existing ? new TextEncoder().encode(existing.payload).length : 0;
      if (
        (!existing && totals.records + 1 > userLimits.maxRecords) ||
        totals.bytes - previousBytes + addedBytes > userLimits.maxBytes
      ) {
        return fail(403, "quota exceeded", { "X-Weave-Timestamp": String(serverNow) });
      }

      const done = await commit(uid, name, {
        ifUnmodifiedSince: request.headers.get("X-If-Unmodified-Since"),
        serverNow,
        apply: (at) => store.put(uid, name, incoming, at),
      });
      if (!done.ok) return fail(done.status, done.message, { "X-Weave-Timestamp": String(serverNow) });
      return respond({ modified: done.at }, { headers: { "X-Last-Modified": String(done.at) }, serverNow });
    }

    if (request.method === "DELETE") {
      const existing = await store.getRecord(uid, name, id);
      if (!existing) return fail(404, "no such record", { "X-Weave-Timestamp": String(serverNow) });

      const done = await commit(uid, name, {
        ifUnmodifiedSince: request.headers.get("X-If-Unmodified-Since"),
        serverNow,
        apply: (at) => store.remove(uid, name, id, at),
      });
      if (!done.ok) return fail(done.status, done.message, { "X-Weave-Timestamp": String(serverNow) });
      return respond({ modified: done.at }, { headers: { "X-Last-Modified": String(done.at) }, serverNow });
    }

    return fail(405, "method not allowed");
  }
}
