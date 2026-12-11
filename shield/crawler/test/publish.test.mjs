/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildEmergency } from "../../tools/emergency.mjs";
import { LIST_ID, buildOutputs, emergencyEntries, renderEvidence, renderList, renderNotices } from "../src/publish.mjs";
import { emptyState, recordVisit } from "../src/store.mjs";
import { NOW, guard } from "./helpers.mjs";

const MIN = 60_000;
const bad = { verdict: "malicious", score: 95, high: true, status: "ok", signals: [{ id: "clipboard-lure", strength: "decisive", score: 90, blocking: true, evidence: ["a copied command"] }] };

function stateWith(...hosts) {
  const state = emptyState();
  for (const host of hosts) {
    const t = { host, url: `https://${host}/`, source: "ct" };
    recordVisit(state, t, bad, { runId: "r1", now: NOW });
    recordVisit(state, t, bad, { runId: "r2", now: NOW + 31 * MIN });
  }
  return state;
}

const now = NOW + 40 * MIN;

test("the list holds one bare host per line and nothing wider", () => {
  const out = buildOutputs(stateWith("bad.example", "worse.example"), guard, now);
  const hosts = out.list.split("\n").filter(l => l && !l.startsWith("#"));
  assert.deepEqual(hosts.sort(), ["bad.example", "worse.example"]);
  assert.match(out.list, /^# Title: /);
  assert.match(out.list, /# Entries: 2\n/);
  assert.equal(LIST_ID, "crawler-dangerous");
  for (const line of out.list.split("\n").filter(Boolean)) {
    assert.ok(line.startsWith("# ") || /^[a-z0-9.-]+$/.test(line), line);
  }
});

test("nothing the guard refuses reaches the list", () => {
  const out = buildOutputs(stateWith("www.paypal.com", "bad.example"), guard, now);
  assert.deepEqual(out.entries.map(e => e.host), ["bad.example"]);
  assert.doesNotMatch(out.list, /paypal/);
});

test("the evidence file explains each listed host", () => {
  const out = buildOutputs(stateWith("bad.example"), guard, now);
  const doc = JSON.parse(renderEvidence(out.entries, now));
  assert.equal(doc.count, 1);
  assert.equal(doc.entries[0].host, "bad.example");
  assert.equal(doc.entries[0].checks.length, 2);
  assert.equal(doc.entries[0].evidence[0].id, "clipboard-lure");
});

test("notices never block", () => {
  const state = emptyState();
  const sus = { verdict: "suspicious", score: 50, high: false, status: "ok", signals: [{ id: "cloaking", strength: "medium", score: 36, blocking: true, evidence: ["x"] }] };
  recordVisit(state, { host: "maybe.example", url: "https://maybe.example/", source: "ct" }, sus, { runId: "r1", now: NOW });
  const doc = JSON.parse(renderNotices(state, now));
  assert.equal(doc.blocks, false);
  assert.equal(doc.count, 1);
  assert.equal(buildOutputs(state, guard, now).list.includes("maybe.example"), false);
});

test("emergency entries name the dangerous-site page, or a plain rule on request", () => {
  const out = buildOutputs(stateWith("bad.example", "worse.example"), guard, now);
  assert.deepEqual(out.emergency.map(e => e.dangerous).sort(), ["bad.example", "worse.example"]);
  assert.match(out.emergency[0].reason.en, /confirmed bad\.example|confirmed worse\.example/);
  assert.match(out.emergency[0].reason.ar, /[\u0600-\u06ff]/);
  assert.equal(emergencyEntries(out.entries, { max: 1 }).length, 1);
  // The rule form is what shield/tools/emergency.mjs accepts on every build.
  const rules = buildOutputs(stateWith("bad.example", "worse.example"), guard, now, { emergencyForm: "rule" }).emergency;
  const payload = buildEmergency(rules, { serial: 1, now });
  assert.equal(payload.entries.length, 2);
  assert.match(payload.rules, /\|\|bad\.example\^/);
  assert.deepEqual(renderList([], now).split("\n").filter(l => l && !l.startsWith("#")), []);
});
