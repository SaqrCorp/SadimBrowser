#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Move SShield's three Workers to another Cloudflare account's workers.dev
// subdomain. Node 24, no packages.
//
//   node tools/set-host.mjs <subdomain>
//
// Rewrites sadim-shield.<old>.workers.dev, sadim-shield-crawler.<old>.workers.dev
// and secure.<old>.workers.dev (the page) to <subdomain> in every tracked file
// (server.json, sources.json, the Worker configs, the tests, the workflow
// comments and the policies), where <old> is each subdomain server.json's two
// hosts name now (server and reportURL may differ before the cutover).
// The allowlists keep the old hosts and gain the new ones, so neither can ever
// be listed, and lib/brands.mjs is made again from them. Documents that say
// where the lists are live today (README.md, docs/)
// are left for a person: clients keep reading the old host until they change.
// The page in site/ reads its addresses from server.json (lib/hosts.mjs), and
// this tool's own test names the first host on purpose. A move between
// accounts is not the move to Saqr Tech's own domain: that is server.json's
// canonical block (docs/LAUNCH-RUNBOOK.md).

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deploySubdomain, serverSubdomain } from "./cloudflare.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const SKIP = [/^README\.md$/, /^docs\//, /^allowlist\.txt$/, /^crawler\/data\/allowlist\.json$/, /^lib\/brands\.mjs$/, /^site\//, /^test\/cloudflare\.test\.mjs$/];
const WORKERS = ["sadim-shield", "sadim-shield-crawler", "secure"];

/** Rewrites the served hosts in one file's text. */
export function rewrite(text, from, to) {
  // Also the escaped form a regular expression in a test writes: sadim-shield\.sqr\.workers\.dev.
  return text
    .replace(new RegExp(`\\b(${WORKERS.join("|")})\\.${from}\\.workers\\.dev\\b`, "g"), `$1.${to}.workers.dev`)
    .replace(new RegExp(`\\b(${WORKERS.join("|")})\\\\\\.${from}\\\\\\.workers\\\\\\.dev\\b`, "g"), `$1\\.${to}\\.workers\\.dev`);
}

/** Adds the new main host after the old one in allowlist.txt, once. */
export function addAllowLine(text, from, to) {
  const host = `sadim-shield.${to}.workers.dev`;
  if (text.split("\n").includes(host)) return text;
  const lines = text.split("\n");
  const at = lines.indexOf(`sadim-shield.${from}.workers.dev`);
  if (at < 0) throw new Error(`allowlist.txt has no line sadim-shield.${from}.workers.dev to add ${host} after.`);
  lines.splice(at + 1, 0, host);
  return lines.join("\n");
}

/** Adds `newHost` after `oldHost` in allowlist.txt, once; nothing when `oldHost` is not there. */
export function addAllowAfter(text, oldHost, newHost) {
  const lines = text.split("\n");
  const at = lines.indexOf(oldHost);
  if (at < 0 || lines.includes(newHost)) return text;
  lines.splice(at + 1, 0, newHost);
  return lines.join("\n");
}

/** Adds `<to>.workers.dev` to the crawler's never-list domains, after `<from>.workers.dev`. */
export function addAllowDomain(json, from, to) {
  const data = JSON.parse(json);
  const domain = `${to}.workers.dev`;
  if (!data.domains.includes(domain)) {
    const at = data.domains.indexOf(`${from}.workers.dev`);
    data.domains.splice(at < 0 ? data.domains.length : at + 1, 0, domain);
  }
  return `${JSON.stringify(data, null, 1)}\n`;
}

function main([to]) {
  if (!to || !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(to)) {
    console.error("usage: node tools/set-host.mjs <workers.dev subdomain>");
    return 2;
  }
  const froms = [...new Set([serverSubdomain(), deploySubdomain()])].filter(from => from !== to);
  if (froms.length === 0) {
    console.log(`server.json already names ${to}.workers.dev.`);
    return 0;
  }
  const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  let changed = 0;
  for (const file of files) {
    if (SKIP.some(pattern => pattern.test(file))) continue;
    let text;
    try {
      text = readFileSync(`${root}${file}`, "utf8");
    } catch {
      continue;
    }
    const next = froms.reduce((acc, from) => rewrite(acc, from, to), text);
    if (next !== text) {
      writeFileSync(`${root}${file}`, next);
      console.log(`rewrote ${file}`);
      changed++;
    }
  }
  const allowJson = `${root}crawler/data/allowlist.json`;
  for (const from of froms) {
    const allow = addAllowLine(readFileSync(`${root}allowlist.txt`, "utf8"), from, to);
    writeFileSync(`${root}allowlist.txt`, addAllowAfter(allow, `secure.${from}.workers.dev`, `secure.${to}.workers.dev`));
    writeFileSync(allowJson, addAllowDomain(readFileSync(allowJson, "utf8"), from, to));
  }
  execFileSync(process.execPath, ["tools/brands.mjs"], { cwd: root, stdio: "inherit" });
  const kept = froms.map(from => `${from}.workers.dev`).join(" and ");
  console.log(`${changed} files now name ${to}.workers.dev; the allowlists keep ${kept} beside it.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
