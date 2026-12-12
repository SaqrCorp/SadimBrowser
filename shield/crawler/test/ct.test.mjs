/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { candidatesFromNames, parseCertificate, parseLeaf, pickLogs, queryCrtSh, scanLog, selectLogs } from "../src/ct.mjs";
import { NOW, brandsDoc } from "./helpers.mjs";

// A throwaway self-signed certificate made for these tests (its key was thrown away).
const der = Buffer.from(readFileSync(new URL("./fixtures/cert-san.der.b64", import.meta.url), "utf8").trim(), "base64");

/** The bytes of the first element inside the outer SEQUENCE: the TBSCertificate, as a precertificate entry carries it. */
function tbsOf(cert) {
  const head = (buf, off) => {
    let len = buf[off + 1];
    let n = 2;
    if (len & 0x80) {
      const count = len & 0x7f;
      len = 0;
      for (let i = 0; i < count; i++) {
        len = len * 256 + buf[off + 2 + i];
      }
      n = 2 + count;
    }
    return { n, len };
  };
  const outer = head(cert, 0);
  const inner = head(cert, outer.n);
  return cert.subarray(outer.n, outer.n + inner.n + inner.len);
}

function leaf(type, body, timestamp = NOW) {
  const parts = [Buffer.from([0, 0]), Buffer.alloc(8), Buffer.alloc(2)];
  parts[1].writeBigUInt64BE(BigInt(timestamp));
  parts[2].writeUInt16BE(type);
  const len = Buffer.alloc(3);
  len.writeUIntBE(body.length, 0, 3);
  return Buffer.concat([...parts, type == 1 ? Buffer.alloc(32) : Buffer.alloc(0), len, body, Buffer.alloc(2)]).toString("base64");
}

test("names and validity are read from a certificate", () => {
  const c = parseCertificate(der, true);
  assert.deepEqual(c.names, ["nbe-secure-login.example", "*.nbe-secure-login.example", "www.paypa1-account.test"]);
  assert.equal(c.notBefore, "2026-12-11T20:15:20.000Z");
  assert.equal(c.notAfter, "2027-03-11T20:15:20.000Z");
});

test("a log entry is read for both entry types", () => {
  const x509 = parseLeaf(leaf(0, der));
  const pre = parseLeaf(leaf(1, tbsOf(der)));
  assert.equal(x509.entryType, 0);
  assert.equal(pre.entryType, 1);
  assert.deepEqual(pre.names, x509.names);
  assert.equal(pre.notBefore, x509.notBefore);
  assert.equal(x509.timestamp, NOW);
});

test("a malformed entry is an error, not a crash", () => {
  assert.throws(() => parseLeaf(Buffer.from("garbage").toString("base64")));
  assert.throws(() => parseCertificate(Buffer.from([0x30, 0x84, 0xff, 0xff, 0xff, 0xff]), true));
});

const list = {
  operators: [
    {
      name: "Op A",
      logs: [
        { url: "https://a.example.test/log/", description: "a", state: { usable: { timestamp: "2026-01-01T00:00:00Z" } }, temporal_interval: { start_inclusive: "2026-07-01T00:00:00Z", end_exclusive: "2027-01-01T00:00:00Z" } },
        { url: "https://old.example.test/log", state: { usable: {} }, temporal_interval: { start_inclusive: "2025-01-01T00:00:00Z", end_exclusive: "2026-01-01T00:00:00Z" } },
        { url: "https://ro.example.test/log", state: { readonly: {} } },
        { url: "https://retired.example.test/log", state: { retired: {} } },
      ],
      tiled_logs: [{ monitoring_url: "https://tiled.example.test/", state: { usable: {} } }],
    },
    { name: "Op B", logs: [{ url: "https://b.example.test/log", state: { usable: {} } }] },
  ],
};

test("only usable RFC 6962 logs in their time window are chosen", () => {
  const logs = selectLogs(list, { now: NOW });
  assert.deepEqual(logs.map(l => l.url), ["https://a.example.test/log/", "https://b.example.test/log/"]);
  assert.deepEqual(pickLogs(logs, 1, 0).map(l => l.url), ["https://a.example.test/log/"]);
  assert.deepEqual(pickLogs(logs, 1, 1).map(l => l.url), ["https://b.example.test/log/"]);
  assert.deepEqual(pickLogs(logs, 5, 1).map(l => l.url), ["https://b.example.test/log/", "https://a.example.test/log/"]);
  assert.deepEqual(pickLogs([], 3, 7), []);
});

test("a log is read from its newest entries, in the pages it allows", async () => {
  const asked = [];
  const entry = { leaf_input: leaf(0, der), extra_data: "" };
  const get = async url => {
    asked.push(url);
    if (url.endsWith("get-sth")) {
      return { tree_size: 10 };
    }
    const [, start, end] = url.match(/start=(\d+)&end=(\d+)/);
    // The server returns at most 4 entries whatever is asked.
    return { entries: Array.from({ length: Math.min(4, Number(end) - Number(start) + 1) }, () => entry) };
  };
  const r = await scanLog({ url: "https://a.example.test/log/" }, { entries: 6, get });
  assert.equal(r.size, 10);
  assert.equal(r.next, 10);
  assert.equal(r.names.length, 6 * 3);
  assert.match(asked[1], /start=4&end=9/);
  assert.match(asked[2], /start=8&end=9/);
  // From a checkpoint, never back past `entries`.
  const again = await scanLog({ url: "https://a.example.test/log/" }, { entries: 6, checkpoint: 9, get });
  assert.equal(again.names.length, 3);
});

test("a rate limit halfway keeps what was read; nothing read is an error", async () => {
  const entry = { leaf_input: leaf(0, der), extra_data: "" };
  let calls = 0;
  const get = async url => {
    if (url.endsWith("get-sth")) {
      return { tree_size: 100 };
    }
    if (++calls > 1) {
      throw new Error("HTTP 429");
    }
    return { entries: [entry, entry] };
  };
  const partial = await scanLog({ url: "https://a.example.test/log/" }, { entries: 50, get });
  assert.equal(partial.names.length, 6);
  calls = 0;
  const failing = async url => {
    if (url.endsWith("get-sth")) {
      return { tree_size: 100 };
    }
    throw new Error("HTTP 429");
  };
  await assert.rejects(scanLog({ url: "https://a.example.test/log/" }, { entries: 50, get: failing }), /429/);
});

test("a deadline stops paging in time and keeps what was read", async () => {
  const entry = { leaf_input: leaf(0, der), extra_data: "" };
  let t = 0;
  const get = async url => (url.endsWith("get-sth") ? { tree_size: 1000 } : { entries: [entry, entry] });
  // The clock moves 10 ms before each page; a deadline at 30 allows two pages.
  const clock = () => (t += 10);
  const r = await scanLog({ url: "https://a.example.test/log/" }, { entries: 1000, deadline: 30, get, clock });
  assert.equal(r.names.length, 2 * 2 * 3);
  assert.equal(r.next, 4);
});

test("crt.sh rows keep only the recent window", async () => {
  const get = async () => [
    { name_value: "www.paypa1-login.test\nmail.paypa1-login.test", not_before: "2026-12-10T10:00:00" },
    { name_value: "old.paypal-update.test", not_before: "2026-11-01T00:00:00" },
  ];
  const rows = await queryCrtSh("paypal", { now: NOW, get });
  assert.deepEqual(rows.map(r => r.name), ["www.paypa1-login.test", "mail.paypa1-login.test"]);
  assert.equal(rows[0].notBefore, "2026-12-10T10:00:00.000Z");
});

test("certificate names become brand look-alike candidates, best first, one per domain", () => {
  const names = [
    ...parseCertificate(der, true).names.map(name => ({ name, notBefore: "2026-12-11T20:15:20.000Z", log: "x" })),
    { name: "www.example.org", notBefore: null, log: "x" },
    { name: "my-garden-blog.net", notBefore: null, log: "x" },
    { name: "mail.paypa1-account.test", notBefore: null, log: "x" },
  ];
  const c = candidatesFromNames(names, brandsDoc.brands);
  assert.deepEqual(c.map(x => x.host).sort(), ["nbe-secure-login.example", "www.paypa1-account.test"]);
  assert.ok(c[0].lookalike.score >= c[1].lookalike.score);
  assert.equal(c.find(x => x.host == "nbe-secure-login.example").url, "https://nbe-secure-login.example/");
});
