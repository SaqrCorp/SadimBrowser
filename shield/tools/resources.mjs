#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Make the bundle's resources file: the stand-ins and scriptlets the uAssets
// lists name, in the adblock crate's format (docs/SHIELD.md section 6).
// Node only; no packages.
//
//   node shield/tools/resources.mjs <uBlock checkout> <out.json>
//
// The checkout is https://github.com/gorhill/uBlock at a tag. Stand-ins come
// from src/js/redirect-resources.js and src/web_accessible_resources/; the
// scriptlets from src/js/resources/scriptlets.js, each function's own source.
// They are GPL-3.0 data shipped in the bundle, never compiled into Sadim
// (docs/SHIELD.md section 4.2). Scriptlets meant for an isolated world are
// left out: Sadim runs scriptlets in the page's world only.

import { readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// The adblock crate's MIME names (adblock src/resources/mod.rs).
const MIME = {
  ".css": "text/css",
  ".gif": "image/gif",
  ".html": "text/html",
  ".js": "application/javascript",
  ".json": "application/json",
  ".mp3": "audio/mp3",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".txt": "text/plain",
  ".xml": "text/xml",
};

// adblock's PermissionMask bit for scriptlets only trusted lists may use
// (TRUSTED in components/sadimshield/rust/core/src/lib.rs).
const TRUSTED = 1;

const base64 = data => Buffer.from(data).toString("base64");
const asList = value => (value === undefined ? [] : [value].flat());

/** Stand-ins from redirect-resources.js's Map: name -> {alias, data, ...}. */
export function standIns(redirects, readFile) {
  const out = [];
  for (const [name, props] of redirects) {
    out.push({
      name,
      aliases: asList(props.alias),
      // ".empty" is uBO's empty answer.
      kind: { mime: MIME[extname(name)] ?? "text/plain" },
      content: base64(readFile(name)),
      permission: props.requiresTrust ? TRUSTED : 0,
    });
  }
  return out;
}

/** Scriptlets from uBO's builtinScriptlets: {name, aliases, fn, dependencies, ...}. */
export function scriptlets(builtin) {
  const out = [];
  for (const s of builtin) {
    if (s.world === "ISOLATED") {
      continue;
    }
    if (typeof s.fn !== "function") {
      throw new Error(`scriptlet ${s.name} has no function`);
    }
    out.push({
      name: s.name,
      aliases: asList(s.aliases),
      // A ".fn" entry is a helper another scriptlet calls, never injected by name.
      kind: { mime: s.name.endsWith(".fn") ? "fn/javascript" : "application/javascript" },
      content: base64(s.fn.toString()),
      dependencies: asList(s.dependencies),
      permission: s.requiresTrust ? TRUSTED : 0,
    });
  }
  // A scriptlet whose helper was left out could never run.
  const names = new Set(out.map(r => r.name));
  return out.filter(r => r.dependencies.every(d => names.has(d)));
}

export async function buildResources(checkout) {
  const js = join(checkout, "src", "js");
  const redirects = (await import(pathToFileURL(join(js, "redirect-resources.js")).href)).default;
  const { builtinScriptlets } = await import(pathToFileURL(join(js, "resources", "scriptlets.js")).href);
  const war = join(checkout, "src", "web_accessible_resources");
  return [...standIns(redirects, name => readFileSync(join(war, name))), ...scriptlets(builtinScriptlets)];
}

async function main(argv) {
  if (argv.length != 2) {
    throw new Error("usage: resources.mjs <uBlock checkout> <out.json>");
  }
  const resources = await buildResources(resolve(argv[0]));
  writeFileSync(argv[1], JSON.stringify(resources));
  console.log(`${resources.length} resources written to ${argv[1]}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch(e => {
    console.error(e.message);
    process.exit(1);
  });
}
