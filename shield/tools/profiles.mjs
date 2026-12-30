#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A profile from the command line: print the catalogue, a level's defaults, a
// profile's settings in force, or check a file before a product takes it
// (docs/PROFILES.md). Node only; no packages.
//
//   node tools/profiles.mjs catalogue [surface]      every setting, or one surface's
//   node tools/profiles.mjs defaults <surface> [level]
//   node tools/profiles.mjs check <file|->           exit 1 with every problem
//   node tools/profiles.mjs resolve <file> <surface> [target]
//   node tools/profiles.mjs digest <file>
//   node tools/profiles.mjs new <surface> [level] [name]   a profile to edit, as JSON
//
// stdin ("-") lets a build pipe a profile through the check instead of
// writing it to disk.

import { readFileSync } from "node:fs";

import {
  LEVELS,
  SURFACES,
  matches,
  parseProfile,
  presetFor,
  profileDigest,
  resolveSettings,
  settingsOf,
  summarizeProfile,
  validateProfile,
} from "../profiles/index.mjs";
import { PROFILE_FORMAT } from "../profiles/schema.mjs";

const out = value => process.stdout.write(`${typeof value == "string" ? value : JSON.stringify(value, null, 2)}\n`);

function read(file) {
  return file == "-" ? readFileSync(0, "utf8") : readFileSync(file, "utf8");
}

function catalogue(surface) {
  const surfaces = surface ? [surface] : Object.keys(SURFACES);
  for (const name of surfaces) {
    if (!Object.hasOwn(SURFACES, name)) {
      throw new Error(`no surface ${JSON.stringify(name)}; the surfaces are ${Object.keys(SURFACES).join(", ")}`);
    }
    console.log(`${name}: ${SURFACES[name].covers}`);
    for (const s of settingsOf(name)) {
      const values = LEVELS.map(level => `${level}=${JSON.stringify(s[level])}`).join(" ");
      const range = s.type == "number" ? ` ${s.min}..${s.max}${s.unit ? ` ${s.unit}` : ""}` : "";
      console.log(`  ${s.key}  (${s.type}${range}) ${values}`);
      console.log(`    ${s.note}`);
      for (const source of s.sources) {
        console.log(`    source: ${source}`);
      }
    }
    console.log("");
  }
}

function main(argv) {
  const [command, ...rest] = argv;
  switch (command) {
    case "catalogue":
      return catalogue(rest[0]);
    case "defaults": {
      const [surface, level = "standard"] = rest;
      if (!surface) {
        throw new Error("defaults <surface> [level]");
      }
      return out(presetFor(surface, level));
    }
    case "new": {
      const [surface, level = "standard", name] = rest;
      if (!surface) {
        throw new Error("new <surface> [level] [name]");
      }
      const profile = { format: PROFILE_FORMAT, ...(name === undefined ? {} : { name }), surfaces: { [surface]: { level } } };
      // Checked before it is printed, so the command cannot offer a file the
      // check would refuse.
      parseProfile(profile);
      return out(profile);
    }
    case "check": {
      const [file] = rest;
      if (!file) {
        throw new Error("check <file|->");
      }
      const text = read(file);
      let value;
      try {
        value = JSON.parse(text);
      } catch {
        console.error(`${file}: is not JSON`);
        return 1;
      }
      const problems = validateProfile(value);
      for (const problem of problems) {
        console.error(`${file}: ${problem.path ? `${problem.path}: ` : ""}${problem.message}`);
      }
      if (problems.length) {
        return 1;
      }
      console.log(`${file}: ok, ${JSON.stringify(summarizeProfile(value))}`);
      return 0;
    }
    case "resolve": {
      const [file, surface, target] = rest;
      if (!file || !surface) {
        throw new Error("resolve <file> <surface> [target]");
      }
      return out(resolveSettings(parseProfile(read(file)), surface, target));
    }
    case "match": {
      const [pattern, name] = rest;
      if (pattern === undefined || name === undefined) {
        throw new Error("match <pattern> <name>");
      }
      console.log(matches(pattern, name) ? "yes" : "no");
      return;
    }
    case "digest": {
      const [file] = rest;
      if (!file) {
        throw new Error("digest <file>");
      }
      return profileDigest(parseProfile(read(file))).then(digest => console.log(digest));
    }
    default:
      throw new Error(
        "profiles.mjs catalogue [surface] | defaults <surface> [level] | new <surface> [level] [name] | " +
          "check <file|-> | resolve <file> <surface> [target] | match <pattern> <name> | digest <file>"
      );
  }
}

const code = await Promise.resolve()
  .then(() => main(process.argv.slice(2)))
  .catch(error => {
    console.error(`profiles: ${error.message}`);
    return 2;
  });
process.exitCode = typeof code == "number" ? code : 0;
