#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Joins shield/crawler/src/runner.mjs and every file it imports, with the
// crawler's data files, into the one function Browser Run's /script runs
// (docs/SHIELD-DETECTION.md section 10.4). The signals, the verdict rules, the
// allowlist and the brand list are the command line's own files, not copies:
// this script reads them and writes src/generated/runner-source.mjs, which the
// Worker sends to the browser.
//
//   node shield/crawler-worker/build/bundle.mjs          write the file
//   node shield/crawler-worker/build/bundle.mjs --check  fail if the file is out of date
//
// No package: the files use plain `import { a } from "./x.mjs"` and
// `export function|const|class`, which this reads. A file with a Node-only
// import (node:...) or a form this does not read stops the build, so the
// browser never gets code it cannot run.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, "../../crawler/src");
const DATA = resolve(HERE, "../../crawler/data");
const OUT = resolve(HERE, "../src/generated/runner-source.mjs");
const ENTRY = "runner.mjs";
const DATA_FILES = { brands: "brands.json", allowlist: "allowlist.json", miners: "miners.json" };

const IMPORT = /^import\s+(?:\*\s+as\s+(\w+)|\{([^}]*)\})\s+from\s+"\.\/([\w-]+\.mjs)";\n/gm;

/** One module as a function body that returns its exports. */
export function transform(name, source) {
  if (/^import\s.*from\s+"(?!\.\/)/m.test(source) || /^import\s+"/m.test(source)) {
    throw new Error(`${name}: imports something that is not a sibling file (the browser has no Node APIs)`);
  }
  const deps = [];
  let body = source.replace(IMPORT, (_all, star, named, file) => {
    deps.push(file);
    if (star) {
      return `const ${star} = __req("${file}");\n`;
    }
    const names = named
      .split(",")
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => s.replace(/\s+as\s+/, ": "));
    return `const { ${names.join(", ")} } = __req("${file}");\n`;
  });
  if (/^import\s/m.test(body)) {
    throw new Error(`${name}: an import this build does not read`);
  }
  const exported = [];
  body = body.replace(/^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+(\w+)/gm, (match, id) => {
    exported.push([id, id]);
    return match.replace(/^export\s+/, "");
  });
  body = body.replace(/^export\s*\{([^}]*)\};?\n/gm, (_all, list) => {
    for (const part of list.split(",").map(s => s.trim()).filter(Boolean)) {
      const [local, as] = part.split(/\s+as\s+/);
      exported.push([as ?? local, local]);
    }
    return "";
  });
  if (/^export\s/m.test(body)) {
    throw new Error(`${name}: an export this build does not read`);
  }
  if (/\bimport\.meta\b|\brequire\s*\(|\bprocess\.|\bBuffer\b/.test(body.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""))) {
    throw new Error(`${name}: uses a Node-only name`);
  }
  const ret = `return { ${exported.map(([as, local]) => (as == local ? as : `${as}: ${local}`)).join(", ")} };`;
  return { deps, code: `__mods["${name}"] = (() => {\n${body}\n${ret}\n})();` };
}

export function bundle({ srcDir = SRC, dataDir = DATA, entry = ENTRY } = {}) {
  const order = [];
  const seen = new Set();
  const modules = new Map();
  const visit = name => {
    if (seen.has(name)) {
      return;
    }
    seen.add(name);
    const t = transform(name, readFileSync(join(srcDir, name), "utf8"));
    modules.set(name, t);
    for (const d of t.deps) {
      visit(d);
    }
    order.push(name);
  };
  visit(entry);
  const data = Object.fromEntries(Object.entries(DATA_FILES).map(([key, file]) => [key, JSON.parse(readFileSync(join(dataDir, file), "utf8"))]));
  const parts = [
    "async ({ browser }) => {",
    "const __input = __INPUT__;",
    "const __mods = {};",
    "const __req = name => __mods[name];",
    ...order.map(n => modules.get(n).code),
    `const __data = ${JSON.stringify(data)};`,
    `return await __mods["${entry}"].runVisits(browser, __input.targets, __data, { deadlineAt: Date.now() + __input.windowMs, concurrency: __input.concurrency });`,
    "}",
  ];
  return parts.join("\n");
}

export function render() {
  return `// Made by shield/crawler-worker/build/bundle.mjs from shield/crawler/src and shield/crawler/data. Do not edit.\n// The Worker replaces __INPUT__ with the targets of one run and sends this to Browser Run.\nexport const RUNNER_SOURCE = ${JSON.stringify(bundle())};\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const text = render();
  if (process.argv.includes("--check")) {
    if (!existsSync(OUT) || readFileSync(OUT, "utf8") != text) {
      console.error("error: shield/crawler-worker/src/generated/runner-source.mjs is out of date; run node shield/crawler-worker/build/bundle.mjs");
      process.exit(1);
    }
    console.log("runner-source.mjs is up to date");
  } else {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, text);
    console.log(`wrote ${OUT} (${text.length} bytes)`);
  }
}
