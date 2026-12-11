// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Release notes: one site/releases/<version>.json per Sadim version, written
// by people in Arabic and English (docs/RELEASE_ENGINEERING.md, Update log).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LANGS } from "./html.mjs";

export const VERSION = /^(\d+\.\d+\.\d+)-(\d+)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ADVISORY = /^https:\/\/www\.mozilla\.org\/[a-zA-Z-]+\/security\/advisories\/mfsa\d{4}-\d+\/$/;

function text(value, where) {
  for (const lang of LANGS) {
    if (typeof value?.[lang] !== "string" || !value[lang].trim()) throw new Error(`${where}: needs ${lang} text`);
  }
  return value;
}

export const MAX_STEPS = 3;

export function validateRelease(release, file = "release") {
  const match = VERSION.exec(release.version ?? "");
  if (!match) throw new Error(`${file}: version must look like 153.9.0-1`);
  if (release.esr !== match[1]) throw new Error(`${file}: esr must be ${match[1]}, the version's Firefox ESR`);
  if (typeof release.draft !== "boolean") throw new Error(`${file}: draft must be true or false`);
  if (release.draft ? release.date !== null : !DATE.test(release.date ?? "")) {
    throw new Error(`${file}: a draft has date null; a release has its date as YYYY-MM-DD`);
  }
  if (release.advisory !== null && !ADVISORY.test(release.advisory ?? "")) {
    throw new Error(`${file}: advisory must be null or a mozilla.org security advisory address`);
  }
  if (!release.draft && release.advisory === null) throw new Error(`${file}: a release names its security advisory`);
  text(release.summary, `${file}: summary`);
  // At most three: users skip longer tours (docs/RELEASE_ENGINEERING.md,
  // What users said, rule 17). The home page lists everything else.
  if (!Array.isArray(release.steps) || release.steps.length === 0 || release.steps.length > MAX_STEPS) {
    throw new Error(`${file}: steps must be a list of 1 to ${MAX_STEPS}`);
  }
  release.steps.forEach((step, i) => {
    text(step.title, `${file}: steps[${i}].title`);
    text(step.body, `${file}: steps[${i}].body`);
    text(step.where, `${file}: steps[${i}].where`);
  });
  return release;
}

function versionKey(version) {
  const [esr, build] = version.split("-");
  return [...esr.split(".").map(Number), Number(build)];
}

// Newest first.
export function compareReleases(a, b) {
  const ka = versionKey(a.version);
  const kb = versionKey(b.version);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
  return 0;
}

export function loadReleases(dir) {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      const release = validateRelease(JSON.parse(readFileSync(join(dir, name), "utf8")), name);
      if (name !== `${release.version}.json`) throw new Error(`${name}: the file must be named ${release.version}.json`);
      return release;
    })
    .sort(compareReleases);
}
