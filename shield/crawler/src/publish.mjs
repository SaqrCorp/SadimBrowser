/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// What the crawler hands on (docs/SHIELD-DETECTION.md section 8.3). It never
// signs and never uploads: it writes files, and the existing tools
// (shield/tools/build.mjs for a list, emergency.mjs for fast entries, sign.mjs
// for both) do the rest on the machine that holds the key.

import { listed } from "./lifecycle.mjs";

export const LIST_ID = "crawler-dangerous";

/**
 * The listed hosts, one per line, in the format SShield's dangerous lists use
 * (`entries: "hosts"` in shield/sources.json, read by shield/tools/dangerous.mjs):
 * a bare host, which covers that host and every host under it. Lines starting
 * with "#" are comments. Hosts only, never a path: an entry must not be wider
 * than what the crawler judged.
 */
export function renderList(entries, now) {
  const lines = [
    "# Title: SShield crawler, confirmed dangerous hosts",
    `# Generated: ${new Date(now).toISOString()}`,
    `# Entries: ${entries.length}`,
    "# Each host was found malicious with high confidence by two separate runs and expires unless a later run confirms it again.",
    "# Evidence: crawler-evidence.json",
    ...entries.map(e => e.host),
  ];
  return `${lines.join("\n")}\n`;
}

/** The evidence for every listed host: public, so anyone can check a decision. */
export function renderEvidence(entries, now) {
  return `${JSON.stringify(
    {
      format: 1,
      generated: new Date(now).toISOString(),
      count: entries.length,
      entries: entries.map(e => ({
        host: e.host,
        url: e.url,
        firstSeen: e.firstSeen,
        lastConfirmed: e.lastConfirmed,
        expires: e.expires,
        sources: e.sources,
        checks: e.checks.map(c => ({ run: c.run, at: c.at, verdict: c.verdict, score: c.score })),
        evidence: e.evidence,
      })),
    },
    null,
    1
  )}\n`;
}

/** Suspicious hosts: nothing blocks on these, they feed at most a quiet notice. */
export function renderNotices(state, now) {
  const items = Object.values(state.watch)
    .filter(w => now < Date.parse(w.expires))
    .sort((a, b) => b.score - a.score);
  return `${JSON.stringify({ format: 1, generated: new Date(now).toISOString(), blocks: false, count: items.length, suspicious: items }, null, 1)}\n`;
}

/**
 * Entries for shield/tools/emergency.mjs: the newest confirmations, with their reasons in both languages.
 * `dangerous` entries get the dangerous-site warning page; `rule` entries are
 * plain blocking rules, for a build whose emergency tool has no dangerous kind.
 */
export function emergencyEntries(entries, { max = 100, form = "dangerous" } = {}) {
  return entries.slice(0, max).map(e => ({
    ...(form == "rule" ? { rule: `||${e.host}^` } : { dangerous: e.host }),
    reason: {
      en: `SShield's crawler confirmed ${e.host} as dangerous on ${e.lastConfirmed.slice(0, 10)}.`,
      ar: `أكّد زاحف SShield أن ${e.host} موقع خطر بتاريخ ${e.lastConfirmed.slice(0, 10)}.`,
    },
  }));
}

export function buildOutputs(state, guard, now, { emergencyForm = "dangerous" } = {}) {
  const entries = listed(state, guard, now);
  return {
    entries,
    list: renderList(entries, now),
    evidence: renderEvidence(entries, now),
    notices: renderNotices(state, now),
    emergency: emergencyEntries(entries, { form: emergencyForm }),
  };
}
