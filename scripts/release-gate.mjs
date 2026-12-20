#!/usr/bin/env node
// Sadim's release gate: nine conditions, each one a question a person can
// answer yes or no, and the command or the file that answers it.
//
//   node scripts/release-gate.mjs            check the tree you are in
//   node scripts/release-gate.mjs --root DIR check another tree
//   node scripts/release-gate.mjs --list     print the nine and exit
//   node scripts/release-gate.mjs --only 1,9 run a subset (by number)
//   node scripts/release-gate.mjs --json     machine-readable result
//
// Exit status: 0 when every condition holds, 1 when any does not. A condition
// that cannot run is a failure, never a pass: "the check did not run" and "the
// check passed" are the two things this file exists to keep apart.
//
// The questions and what answers each one are written out for a person in
// docs/RELEASE-GATE.md; this script is the same nine, run.
//
// Standard library only. Node 22 or later.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, "..");

const args = process.argv.slice(2);
const flag = name => args.includes(`--${name}`);
const value = name => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null;
};

const root = resolve(value("root") || DEFAULT_ROOT);
const json = flag("json");
const only = (value("only") || "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean)
  .map(Number);

const read = file => {
  const p = join(root, file);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
};

const run = (command, argv, options = {}) => {
  const r = spawnSync(command, argv, {
    cwd: root,
    encoding: "utf8",
    timeout: options.timeout ?? 300_000,
    env: { ...process.env, ...(options.env || {}) },
  });
  const full = `${r.stdout || ""}${r.stderr || ""}`.trim();
  // `full` is for reading numbers out of; `out` is the last few lines, which is
  // what belongs in a failure message.
  return { ok: r.status === 0, code: r.status, full, out: full.split("\n").slice(-3).join(" / ") };
};

// 1. The version is a release, and the release channel agrees with it.
function version() {
  const text = read("version.txt");
  if (text === null) return { pass: false, evidence: "version.txt is missing" };
  const v = text.trim();
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(v)) {
    return { pass: false, evidence: `version.txt is "${v}"; a release is four numbers with no a or b suffix` };
  }
  const plan = run("python3", ["scripts/sadim-version.py", "plan", "--channel", "release"]);
  if (!plan.ok) return { pass: false, evidence: `sadim-version.py plan failed: ${plan.out}` };
  const planned = (plan.out.match(/VERSION=(\S+)/) || [])[1];
  if (planned && planned !== v) {
    return { pass: false, evidence: `version.txt is ${v} but the release plan prints ${planned}` };
  }
  return { pass: true, evidence: `version.txt is ${v} and the release plan prints it` };
}

// 2. The update channel has a release build to hand people.
function channel() {
  const text = read("updates/channels.json");
  if (text === null) return { pass: false, evidence: "updates/channels.json is missing" };
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { pass: false, evidence: `updates/channels.json does not parse: ${e.message}` };
  }
  const release = data.channels?.release;
  if (!release) return { pass: false, evidence: "channels.release does not exist; every install would stay on beta" };
  const targets = Object.entries(release.targets || {}).filter(([, t]) => t?.current?.url);
  if (!targets.length) return { pass: false, evidence: "channels.release has no target with a current build URL" };
  const versions = [...new Set(targets.map(([, t]) => t.current.appVersion))];
  return { pass: true, evidence: `channels.release serves ${versions.join(", ")} to ${targets.length} target(s)` };
}

// 3. The site does not still call the release a beta.
function copy() {
  const text = read("site/lib/copy.mjs");
  if (text === null) return { pass: false, evidence: "site/lib/copy.mjs is missing" };
  // The `channel` line is what a release page prints under the title, and it is
  // the one that stayed behind when the pages themselves learned about releases
  // (docs/AUDIT-RELEASE-2026-12.md, section 3). Beta strings of their own are
  // fine: a beta channel still exists.
  const hits = [];
  text.split("\n").forEach((line, i) => {
    if (!/^\s*channel:\s*"/.test(line)) return;
    if (/(?:^|[^A-Za-z])beta(?:[^A-Za-z]|$)/i.test(line) || line.includes("تجريبي")) {
      hits.push(`${i + 1}: ${line.trim().slice(0, 90)}`);
    }
  });
  if (hits.length) {
    return { pass: false, evidence: `a release page would print the beta channel line: ${hits.join(" | ")}` };
  }
  return { pass: true, evidence: "the channel line carries no beta wording in either language" };
}

// 4. Every patch carries its reason.
function patches() {
  const r = run("python3", ["scripts/check-patches.py"]);
  return { pass: r.ok, evidence: r.ok ? "every patch has a reason" : r.out };
}

// 5. The security checks pass.
function security() {
  const r = run("python3", ["-m", "unittest", "discover", "-s", "tests/security"]);
  const ran = (r.out.match(/Ran (\d+) tests?/) || [])[1];
  return { pass: r.ok, evidence: r.ok ? `${ran ?? "the"} security tests pass` : r.out };
}

// 6. The browser's own suites pass, the ones that do not need a build.
function tests() {
  const r = run("node", [
    "--test",
    "features/tests/*.test.mjs",
    "tabs/tests/*.test.mjs",
    "homepage/tests/*.test.mjs",
  ]);
  const pass = (r.full.match(/# pass (\d+)/) || [])[1];
  const fail = (r.full.match(/# fail (\d+)/) || [])[1];
  return { pass: r.ok, evidence: r.ok ? `${pass ?? "the"} tests pass, ${fail ?? 0} fail` : r.out };
}

// 7. SShield's own gate: a live signed list the browser would accept.
function shield() {
  const r = run("node", ["scripts/check-protection.mjs"], { timeout: 120_000 });
  return { pass: r.ok, evidence: r.ok ? "the published shield bundle verifies" : r.out };
}

// 8. Nothing Mozilla's is left in the branding or the package names.
function branding() {
  const r = run("bash", ["scripts/check-names.sh"]);
  return { pass: r.ok, evidence: r.ok ? "no Mozilla or Firefox names in Sadim's own files" : r.out };
}

// 9. The release has a page of its own, and it is not the planned placeholder.
function notes() {
  const text = read("version.txt");
  const v = text ? text.trim() : "";
  const file = `site/releases/${v.replace(/\.(\d+)$/, "-$1")}.json`;
  const body = read(file);
  if (body === null) return { pass: false, evidence: `${file} does not exist; the release has no page` };
  try {
    const data = JSON.parse(body);
    if (data.draft === true || data.planned === true) {
      return { pass: false, evidence: `${file} is still a draft` };
    }
  } catch (e) {
    return { pass: false, evidence: `${file} does not parse: ${e.message}` };
  }
  return { pass: true, evidence: `${file} exists and is not a draft` };
}

const CONDITIONS = [
  { n: 1, id: "version", question: "Is the version a release, with no a or b suffix, and does the release plan agree?", check: version },
  { n: 2, id: "channel", question: "Does the release update channel carry a build for at least one target?", check: channel },
  { n: 3, id: "copy", question: "Does the site's copy stop calling it a beta?", check: copy },
  { n: 4, id: "patches", question: "Does every patch still carry its reason?", check: patches },
  { n: 5, id: "security", question: "Do the security checks pass?", check: security },
  { n: 6, id: "tests", question: "Do the browser's own suites pass?", check: tests },
  { n: 7, id: "shield", question: "Does the published SShield bundle verify?", check: shield },
  { n: 8, id: "branding", question: "Are Mozilla's and Firefox's names gone from Sadim's own files?", check: branding },
  { n: 9, id: "notes", question: "Does the release have a page of its own that is not a draft?", check: notes },
];

if (flag("list")) {
  for (const c of CONDITIONS) console.log(`${c.n}. ${c.question}`);
  process.exit(0);
}

const chosen = only.length ? CONDITIONS.filter(c => only.includes(c.n)) : CONDITIONS;
const results = chosen.map(c => {
  let result;
  try {
    result = c.check();
  } catch (e) {
    result = { pass: false, evidence: `the check itself threw: ${e.message}` };
  }
  return { n: c.n, id: c.id, question: c.question, ...result };
});

if (json) {
  console.log(JSON.stringify({ root, results, passed: results.every(r => r.pass) }, null, 2));
} else {
  console.log(`Release gate: ${root}\n`);
  for (const r of results) {
    console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.n}. ${r.question}`);
    console.log(`      ${r.evidence}\n`);
  }
  const failed = results.filter(r => !r.pass);
  console.log(
    failed.length
      ? `${failed.length} of ${results.length} conditions do not hold. Do not cut this release.`
      : `All ${results.length} conditions hold.`
  );
}

process.exit(results.every(r => r.pass) ? 0 : 1);
