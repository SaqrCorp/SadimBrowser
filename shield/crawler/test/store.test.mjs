/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LIFECYCLE } from "../src/config.mjs";
import { applyClearReports, dueForRecheck, emptyState, listed, loadState, prune, recordVisit, saveState } from "../src/store.mjs";
import { NOW, guard } from "./helpers.mjs";

const DAY = 86_400_000;
const MIN = 60_000;
const target = (host = "bad.example") => ({ host, url: `https://${host}/`, source: "ct" });
const bad = { verdict: "malicious", score: 95, high: true, status: "ok", signals: [{ id: "clipboard-lure", strength: "decisive", score: 90, blocking: true, evidence: ["a copied command"] }] };
const clean = { verdict: "clean", score: 0, high: false, status: "ok", signals: [] };

/** A host that two separate runs, 31 minutes apart, found malicious. */
function confirmed(host = "bad.example") {
  const state = emptyState();
  assert.equal(recordVisit(state, target(host), bad, { runId: "r1", now: NOW }), "pending");
  assert.equal(recordVisit(state, target(host), bad, { runId: "r2", now: NOW + 31 * MIN }), "confirmed");
  return state;
}

test("a first malicious verdict only waits; it is not listed", () => {
  const state = emptyState();
  assert.equal(recordVisit(state, target(), bad, { runId: "r1", now: NOW }), "pending");
  assert.equal(state.entries["bad.example"].status, "pending");
  assert.deepEqual(listed(state, guard, NOW + DAY), []);
  assert.deepEqual(dueForRecheck(state, NOW).map(d => d.host), ["bad.example"]);
});

test("the same run, or a second look too soon, does not confirm", () => {
  const state = emptyState();
  recordVisit(state, target(), bad, { runId: "r1", now: NOW });
  assert.equal(recordVisit(state, target(), bad, { runId: "r1", now: NOW + 2 * 3600e3 }), "kept");
  assert.equal(recordVisit(state, target(), bad, { runId: "r2", now: NOW + 10 * MIN }), "kept");
  assert.equal(state.entries["bad.example"].status, "pending");
  assert.equal(recordVisit(state, target(), bad, { runId: "r2", now: NOW + 31 * MIN }), "confirmed");
});

test("a confirmed host is listed until it expires, and a later confirmation extends it", () => {
  const state = confirmed();
  const entry = state.entries["bad.example"];
  assert.equal(Date.parse(entry.expires), NOW + 31 * MIN + LIFECYCLE.ttlDays * DAY);
  assert.deepEqual(listed(state, guard, NOW + DAY).map(e => e.host), ["bad.example"]);
  assert.equal(recordVisit(state, target(), bad, { runId: "r3", now: NOW + 5 * DAY }), "reconfirmed");
  assert.equal(Date.parse(entry.expires), NOW + 5 * DAY + LIFECYCLE.ttlDays * DAY);
  assert.deepEqual(listed(state, guard, NOW + 18 * DAY).map(e => e.host), ["bad.example"]);
  assert.deepEqual(listed(state, guard, NOW + 20 * DAY), []);
  assert.equal(prune(state, NOW + 25 * DAY).expired, 1);
  assert.equal(entry.status, "released");
});

test("two clean checks from two runs release a confirmed host; one does not", () => {
  const state = confirmed();
  assert.equal(recordVisit(state, target(), clean, { runId: "r3", now: NOW + DAY }), "kept");
  assert.deepEqual(listed(state, guard, NOW + DAY).length, 1);
  assert.equal(recordVisit(state, target(), clean, { runId: "r4", now: NOW + 2 * DAY }), "expired");
  assert.equal(state.entries["bad.example"].status, "released");
  assert.deepEqual(listed(state, guard, NOW + 2 * DAY), []);
  // And a released host can start again, as pending.
  assert.equal(recordVisit(state, target(), bad, { runId: "r5", now: NOW + 3 * DAY }), "pending");
});

test("a pending host that turns clean is dropped, and one nobody confirmed is pruned", () => {
  const state = emptyState();
  recordVisit(state, target(), bad, { runId: "r1", now: NOW });
  assert.equal(recordVisit(state, target(), clean, { runId: "r2", now: NOW + DAY }), "dropped");
  assert.deepEqual(state.entries, {});
  recordVisit(state, target("other.example"), bad, { runId: "r3", now: NOW });
  assert.equal(prune(state, NOW + 2 * DAY).pending, 0);
  assert.equal(prune(state, NOW + (LIFECYCLE.pendingDays + 1) * DAY).pending, 1);
});

test("a report that a site is not dangerous clears it; the second one hands it to a person", () => {
  const state = confirmed();
  assert.equal(applyClearReports(state, ["bad.example", "unknown.example"], { now: NOW + DAY }), 1);
  const entry = state.entries["bad.example"];
  assert.equal(entry.status, "cleared");
  assert.deepEqual(listed(state, guard, NOW + DAY), []);
  assert.equal(recordVisit(state, target(), bad, { runId: "r3", now: NOW + 2 * DAY }), "ignored");
  // Once the clearance has run out, a new malicious verdict starts again as pending.
  assert.equal(recordVisit(state, target(), bad, { runId: "r4", now: NOW + 9 * DAY }), "pending");
  assert.equal(entry.status, "pending");
  assert.equal(applyClearReports(state, ["bad.example"], { now: NOW + 10 * DAY }), 1);
  assert.equal(entry.status, "review");
  assert.equal(recordVisit(state, target(), bad, { runId: "r5", now: NOW + 30 * DAY }), "ignored");
  assert.equal(entry.status, "review");
  assert.deepEqual(listed(state, guard, NOW + 30 * DAY), []);
});

test("suspicious and not-high verdicts only leave a notice; an inconclusive visit changes nothing", () => {
  const state = emptyState();
  const sus = { verdict: "suspicious", score: 50, high: false, status: "ok", signals: [{ id: "cloaking", strength: "medium", score: 36, blocking: true, evidence: ["x"] }] };
  assert.equal(recordVisit(state, target(), sus, { runId: "r1", now: NOW }), "watch");
  assert.deepEqual(state.entries, {});
  assert.ok(state.watch["bad.example"]);
  assert.equal(recordVisit(state, target(), clean, { runId: "r2", now: NOW + DAY }), "none");
  assert.deepEqual(state.watch, {});
  const lost = { verdict: "suspicious", score: 0, high: false, status: "inconclusive", signals: [] };
  assert.equal(recordVisit(state, target(), lost, { runId: "r3", now: NOW }), "ignored");
  assert.deepEqual(state.entries, {});
  const notHigh = { ...bad, high: false, verdict: "malicious" };
  assert.equal(recordVisit(state, target(), notHigh, { runId: "r4", now: NOW }), "watch");
});

test("the guard filters the list even for a confirmed entry", () => {
  const state = confirmed("www.paypal.com");
  assert.deepEqual(listed(state, guard, NOW + DAY), []);
});

test("an entry at risk of expiring is rechecked after pending ones", () => {
  const state = confirmed();
  recordVisit(state, target("new.example"), bad, { runId: "r9", now: NOW + 8 * DAY });
  const due = dueForRecheck(state, NOW + 10 * DAY);
  assert.deepEqual(due.map(d => d.host), ["new.example", "bad.example"]);
});

test("state is saved and loaded as it was", () => {
  const dir = mkdtempSync(join(tmpdir(), "sshield-state-"));
  try {
    const path = join(dir, "state.json");
    assert.deepEqual(loadState(path), emptyState());
    const state = confirmed();
    saveState(path, state, NOW);
    assert.equal(JSON.parse(readFileSync(path, "utf8")).updated, new Date(NOW).toISOString());
    assert.equal(loadState(path).entries["bad.example"].status, "confirmed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
