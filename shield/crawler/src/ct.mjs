/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Discovery from Certificate Transparency (SaqrCorp/SShield-Extended's docs/DETECTION.md section
// 6.1): read the newest entries of public logs (RFC 6962), take the names a
// new certificate covers and keep those that look like a protected brand.
// Node only; the certificate parts it needs are read with a small DER reader.

import { BOT_USER_AGENT, CT } from "./config.mjs";
import { bestLookalike, normalizeHost, splitHost } from "./domain.mjs";

// ---- DER -------------------------------------------------------------------

function tlv(buf, off) {
  if (off + 2 > buf.length) {
    throw new Error("DER: truncated");
  }
  const tag = buf[off];
  let len = buf[off + 1];
  let p = off + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n == 0 || n > 4) {
      throw new Error("DER: bad length");
    }
    len = 0;
    for (let i = 0; i < n; i++) {
      len = len * 256 + buf[p++];
    }
  }
  if (p + len > buf.length) {
    throw new Error("DER: length past the end");
  }
  return { tag, start: p, end: p + len, next: p + len };
}

function children(buf, node) {
  const out = [];
  for (let p = node.start; p < node.end; ) {
    const t = tlv(buf, p);
    out.push(t);
    p = t.next;
  }
  return out;
}

function parseTime(buf, node) {
  const s = buf.toString("latin1", node.start, node.end);
  const m = node.tag == 0x17 ? s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/) : s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/);
  if (!m) {
    return null;
  }
  const year = node.tag == 0x17 ? (Number(m[1]) >= 50 ? 1900 : 2000) + Number(m[1]) : Number(m[1]);
  return new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]))).toISOString();
}

const OID_SAN = Buffer.from([0x55, 0x1d, 0x11]);

/**
 * Names and validity of a certificate or of a precertificate's TBS part.
 *
 * @param {Buffer} buf DER bytes.
 * @param {boolean} wrapped True for a whole certificate, false for a bare TBSCertificate.
 * @returns {{names: string[], notBefore: string | null, notAfter: string | null}}
 */
export function parseCertificate(buf, wrapped) {
  const tbs = wrapped ? tlv(buf, tlv(buf, 0).start) : tlv(buf, 0);
  const kids = children(buf, tbs);
  const i = kids[0].tag == 0xa0 ? 1 : 0;
  // serial, signature, issuer, validity, subject
  const validity = kids[i + 3];
  const times = validity ? children(buf, validity) : [];
  const names = [];
  const ext = kids.find(k => k.tag == 0xa3);
  if (ext) {
    for (const e of children(buf, tlv(buf, ext.start))) {
      const parts = children(buf, e);
      if (buf.subarray(parts[0].start, parts[0].end).equals(OID_SAN)) {
        const value = parts[parts.length - 1];
        const inner = tlv(buf, value.start);
        for (const gn of children(buf, inner)) {
          if (gn.tag == 0x82) {
            names.push(buf.toString("latin1", gn.start, gn.end).toLowerCase());
          }
        }
      }
    }
  }
  return {
    names,
    notBefore: times[0] ? parseTime(buf, times[0]) : null,
    notAfter: times[1] ? parseTime(buf, times[1]) : null,
  };
}

/** One log entry's leaf: a certificate (type 0) or a precertificate (type 1), RFC 6962 section 3.4. */
export function parseLeaf(leafInputBase64) {
  const b = Buffer.from(leafInputBase64, "base64");
  if (b.length < 15 || b[0] != 0 || b[1] != 0) {
    throw new Error("leaf: not a version 1 timestamped entry");
  }
  const timestamp = Number(b.readBigUInt64BE(2));
  const entryType = b.readUInt16BE(10);
  let p = 12;
  if (entryType == 1) {
    p += 32; // issuer_key_hash
  } else if (entryType != 0) {
    throw new Error("leaf: unknown entry type");
  }
  const len = b.readUIntBE(p, 3);
  p += 3;
  return { timestamp, entryType, ...parseCertificate(b.subarray(p, p + len), entryType == 0) };
}

// ---- Logs ------------------------------------------------------------------

export async function fetchJson(url, { timeoutMs = CT.requestTimeoutMs } = {}) {
  const res = await fetch(url, {
    headers: { "user-agent": BOT_USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });
  if (!res.ok) {
    const err = new Error(`${url}: HTTP ${res.status}`);
    err.status = res.status;
    // Retry-After in seconds (RFC 9110 section 10.2.3); a date form is read as unknown.
    const after = Number(res.headers.get("retry-after"));
    err.retryAfterMs = Number.isFinite(after) && after > 0 ? after * 1000 : null;
    throw err;
  }
  return res.json();
}

/**
 * The RFC 6962 logs in a Google-format log list that accept new entries now.
 * Sorted by address so a run's pick is a pure function of its seed.
 */
export function selectLogs(list, { now = Date.now() } = {}) {
  const out = [];
  for (const op of list.operators ?? []) {
    for (const log of op.logs ?? []) {
      const usable = log.state && "usable" in log.state;
      const t = log.temporal_interval;
      const inInterval = !t || (Date.parse(t.start_inclusive) <= now && now < Date.parse(t.end_exclusive));
      if (usable && inInterval && typeof log.url == "string") {
        out.push({ url: log.url.replace(/\/?$/, "/"), description: log.description ?? "", operator: op.name ?? "" });
      }
    }
  }
  return out.sort((a, b) => a.url.localeCompare(b.url));
}

/** Pick `count` logs starting at a position that moves with the seed, wrapping round. */
export function pickLogs(logs, count, seed) {
  if (!logs.length) {
    return [];
  }
  const start = Math.abs(seed) % logs.length;
  return Array.from({ length: Math.min(count, logs.length) }, (_, i) => logs[(start + i) % logs.length]);
}

/**
 * Read the newest entries of one log, from the checkpoint when there is one.
 * `deadline` (a Date.now() value) stops paging in time, keeping what was read,
 * so a slow log cannot eat a whole run.
 *
 * @returns {{names: {name: string, notBefore: string | null, log: string}[], next: number, size: number}}
 */
export async function scanLog(log, { checkpoint, entries = CT.entriesPerLog, deadline = null, get = fetchJson, clock = Date.now } = {}) {
  const sth = await get(`${log.url}ct/v1/get-sth`);
  const last = sth.tree_size - 1;
  if (!Number.isInteger(last) || last < 0) {
    throw new Error(`${log.url}: no tree size`);
  }
  // Never go further back than `entries`: a checkpoint older than that is a gap we accept.
  let start = Math.max(checkpoint ?? 0, last - entries + 1, 0);
  const names = [];
  let read = 0;
  while (start <= last && read < entries && (deadline == null || clock() < deadline)) {
    const end = Math.min(last, start + 255);
    let page;
    try {
      page = await get(`${log.url}ct/v1/get-entries?start=${start}&end=${end}`);
    } catch (e) {
      // A rate limit or a hiccup halfway keeps what was read; none at all is an error.
      if (!names.length && !read) {
        throw e;
      }
      break;
    }
    if (!page.entries?.length) {
      break;
    }
    for (const e of page.entries) {
      try {
        const leaf = parseLeaf(e.leaf_input);
        for (const name of leaf.names) {
          names.push({ name, notBefore: leaf.notBefore, log: log.url });
        }
      } catch {
        // One entry we cannot read is not worth a run.
      }
    }
    start += page.entries.length;
    read += page.entries.length;
  }
  return { names, next: start, size: sth.tree_size };
}

// ---- crt.sh ----------------------------------------------------------------

/** Certificates issued for names that contain `token`, newest window only. */
export async function queryCrtSh(token, { days = 7, now = Date.now(), get = fetchJson } = {}) {
  const url = `https://crt.sh/?q=${encodeURIComponent(`%${token}%`)}&output=json&exclude=expired`;
  const rows = await get(url, { timeoutMs: CT.crtShPerBrandTimeoutMs });
  const since = now - days * 86_400_000;
  const out = [];
  for (const row of rows) {
    const notBefore = row.not_before ? new Date(`${row.not_before}Z`).toISOString() : null;
    if (notBefore && Date.parse(notBefore) < since) {
      continue;
    }
    for (const name of String(row.name_value ?? "").split("\n")) {
      out.push({ name: name.trim().toLowerCase(), notBefore, log: "crt.sh" });
    }
  }
  return out;
}

// ---- Candidates ------------------------------------------------------------

/**
 * Names from certificates to hosts worth rendering: the ones that look like a
 * brand. One candidate per registrable domain, the best match first.
 */
export function candidatesFromNames(names, brands, { minScore = CT.minLookalikeScore } = {}) {
  const byDomain = new Map();
  for (const { name, notBefore, log } of names) {
    const host = normalizeHost(name.replace(/^\*\./, ""));
    if (!host) {
      continue;
    }
    const hit = bestLookalike(host, brands);
    if (!hit || hit.score < minScore) {
      continue;
    }
    const key = splitHost(host).registrable;
    const old = byDomain.get(key);
    if (!old || hit.score > old.lookalike.score) {
      byDomain.set(key, {
        host,
        url: `https://${host}/`,
        source: "ct",
        lookalike: hit,
        certNotBefore: notBefore,
        log,
      });
    }
  }
  return [...byDomain.values()].sort((a, b) => b.lookalike.score - a.lookalike.score);
}
