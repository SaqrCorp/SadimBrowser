#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// What the Sadim browser copies of SShield, in one place: browser.json. The
// browser's script (scripts/sync-sshield.mjs there) downloads this repository
// at the commit it pins and writes the trees below into the browser's own
// paths, renaming the four lib/ modules it loads as Gecko modules
// (docs/BROWSER.md).
//
//   node tools/browser-contract.mjs                 check browser.json against this repository
//   node tools/browser-contract.mjs --sadim <path>  also compare it with a Sadim checkout
//
// The check is about the two failures that cost a release: a folder added here
// that the browser never gets (so the product has a part one client cannot
// use), and a module the browser loads that cannot run in Gecko (a Node
// import, a package, a JSON import attribute). Neither is visible in this
// repository's own tests: they only break in the browser's build.
//
// What it never does: change anything, or read the browser repository over the
// network. Without --sadim it checks this repository alone.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function contract(root = ROOT) {
  return JSON.parse(readFileSync(join(root, "browser.json"), "utf8"));
}

const has = (root, path) => existsSync(join(root, path));
const isDir = (root, path) => {
  try {
    return statSync(join(root, path)).isDirectory();
  } catch {
    return false;
  }
};

/** Names at the top of the repository, the ones a contract has to account for. */
export function rootEntries(root = ROOT) {
  return readdirSync(root)
    .filter(name => name != ".git")
    .sort();
}

/**
 * The names at the top of the repository, as git has them. A checkout also
 * holds folders that are nobody's business but the machine's: an agent's
 * .agents/, an editor's cache. A contract checked against those would demand an
 * exemption for a file that is not part of the repository. Where there is no
 * git, the folder is the best answer available.
 */
export function trackedEntries(root = ROOT) {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" });
    return new Set(out.split("\0").filter(Boolean).map(path => path.split("/")[0]));
  } catch {
    return null;
  }
}

const IMPORTS = /(?:^|[^.\w])(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

function importsOf(text) {
  return [...text.matchAll(IMPORTS)].map(m => m[1]);
}

/** Is this file inside one of the trees the browser copies? */
function copied(c, path) {
  return c.trees.some(t => (t.from.endsWith("/") ? path.startsWith(t.from) : path == t.from));
}

/** The checks browser.json can be held to without the browser repository. */
export function check(root = ROOT) {
  const c = contract(root);
  const problems = [];

  for (const tree of c.trees) {
    if (!has(root, tree.from)) {
      problems.push(`browser.json: the tree "${tree.from}" is not in this repository`);
    }
  }

  // Every name at the top is either copied or refused on purpose. A folder
  // added here and named in neither is how SShield grew a part the browser
  // did not have: accounts/ sat here for a release with no client taking it.
  const taken = new Set(c.trees.map(t => t.from));
  const never = new Set(c.never);
  const tracked = trackedEntries(root);
  for (const name of tracked ?? rootEntries(root)) {
    if (taken.has(name) || taken.has(`${name}/`) || never.has(name) || never.has(`${name}/`)) {
      continue;
    }
    problems.push(`browser.json: "${name}" is neither copied to the browser nor listed in never: say which it is`);
  }
  for (const name of never) {
    if (has(root, name)) continue;
    // An exemption for a folder git does not have is a machine's own business,
    // not a dead exemption: .agents/ lives in a checkout and in no commit. An
    // exemption for a file this repository deleted is the case worth catching.
    if (tracked && !tracked.has(name.replace(/\/$/, ""))) continue;
    problems.push(`browser.json: never names "${name}", which is not in this repository`);
  }

  for (const path of c.loads) {
    if (!has(root, path)) {
      problems.push(`browser.json: loads names "${path}", which is not in this repository`);
      continue;
    }
    if (!copied(c, path)) {
      problems.push(`browser.json: loads names "${path}", which no tree copies`);
    }
    const text = readFileSync(join(root, path), "utf8");
    if (!/Mozilla Public[\s*]+License, v\. 2\.0/.test(text.slice(0, 600))) {
      problems.push(`${path}: no MPL-2.0 header (AGENTS.md, "Licence header")`);
    }
    for (const bad of ["node:", "require(", "process.", "__dirname", "Buffer."]) {
      if (text.includes(bad)) {
        problems.push(`${path}: uses ${bad}, which does not run in the browser`);
      }
    }
    if (/with\s*\{\s*type:\s*["']json["']\s*\}/.test(text)) {
      problems.push(`${path}: imports JSON with an import attribute, which Gecko's module loader has not been shown to take`);
    }
    for (const specifier of importsOf(text)) {
      if (specifier.startsWith(".")) {
        const target = relative(root, resolve(root, dirname(path), specifier)).split("\\").join("/");
        if (!has(root, target)) {
          problems.push(`${path}: imports ${specifier}, which is not here`);
        } else if (!copied(c, target)) {
          problems.push(`${path}: imports ${specifier}, which no tree copies, so the browser would not have it`);
        } else if (path.startsWith("lib/") && !/^\.\/[a-z]+\.mjs$/.test(specifier)) {
          problems.push(`${path}: imports ${specifier}; a lib/ module the browser loads may import only its siblings (./<name>.mjs)`);
        } else if (path.startsWith("lib/")) {
          const name = /^\.\/([a-z]+)\.mjs$/.exec(specifier)?.[1];
          if (!c.modules[name]) {
            problems.push(`${path}: imports ${specifier}, and modules has no browser name for "${name}"`);
          }
        }
        continue;
      }
      problems.push(`${path}: imports "${specifier}", which is not a relative file: the browser build takes no packages`);
    }
  }

  return problems;
}

/** browser.json against a Sadim checkout's own mapping, both ways. */
export function compare(c, { trees, modules }) {
  const problems = [];
  const here = new Map(c.trees.map(t => [t.from, t.to]));
  const there = new Map((trees ?? []).map(([from, to]) => [from, to]));
  for (const [from, to] of there) {
    if (!here.has(from)) {
      problems.push(`the browser copies "${from}" and browser.json does not name it: add it here`);
    } else if (here.get(from) != to) {
      problems.push(`"${from}" goes to "${to}" in the browser and "${here.get(from)}" in browser.json: one of them is wrong`);
    }
  }
  for (const [from, to] of here) {
    if (!there.has(from)) {
      problems.push(`browser.json copies "${from}" and the browser's script does not: add it there (${to})`);
    }
  }
  for (const [name, module] of Object.entries(c.modules)) {
    if (!modules || modules[name] !== module) {
      problems.push(`modules.${name}: browser.json says "${module}", the browser's script says "${modules?.[name] ?? "nothing"}"`);
    }
  }
  return problems;
}

async function main(args) {
  const at = args.indexOf("--sadim");
  const sadim = at >= 0 ? args[at + 1] : null;
  const c = contract();
  const problems = check();
  if (sadim) {
    const script = join(resolve(sadim), c.script);
    if (!existsSync(script)) {
      problems.push(`--sadim: ${script} is not there`);
    } else {
      const found = await import(pathToFileURL(script).href);
      problems.push(...compare(c, { trees: found.TREES, modules: found.MODULES }));
    }
  }
  if (problems.length) {
    console.error(`browser.json does not hold${sadim ? ` with ${sadim}` : ""}:`);
    for (const line of problems) {
      console.error(`  ${line}`);
    }
    process.exit(1);
  }
  console.log(`browser.json holds: ${c.trees.length} trees, ${c.loads.length} modules the browser loads${sadim ? `, and the same mapping as ${sadim}` : ""}.`);
}

if (process.argv[1] == fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`browser-contract: ${e.message}`);
    process.exit(1);
  });
}
