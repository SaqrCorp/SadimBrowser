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
  // Optional: what is still open in this version, shown under «ما نعرفه
  // ونعمل عليه» (pages.mjs releasePage, copy.mjs noteKnown).
  if (release.known !== undefined) text(release.known, `${file}: known`);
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

// Sadim's version names, as the notes files (153.9.0-1) and release.yml's
// tags (153.9.0.1, a beta 153.9.0.1b2) write them, to numbers to compare. A
// beta comes before the release of the same number, as Firefox orders them.
function versionKey(version) {
  const match = /^(\d+(?:[.-]\d+)*)(?:b(\d+))?$/.exec(version);
  if (!match) throw new Error(`not a Sadim version: ${version}`);
  return { parts: match[1].split(/[.-]/).map(Number), beta: match[2] ? Number(match[2]) : Number.POSITIVE_INFINITY };
}

// Negative when a is older than b.
export function compareVersions(a, b) {
  const ka = versionKey(a);
  const kb = versionKey(b);
  for (let i = 0; i < Math.max(ka.parts.length, kb.parts.length); i++) {
    const d = (ka.parts[i] ?? 0) - (kb.parts[i] ?? 0);
    if (d) return d;
  }
  return ka.beta === kb.beta ? 0 : ka.beta < kb.beta ? -1 : 1;
}

// Newest first.
export function compareReleases(a, b) {
  return compareVersions(b.version, a.version);
}

// The notes file 153.9.0-1 and the tag v153.9.0.1 name the same build.
const coreOf = (version) => version.replace(/-(\d+)$/, ".$1");

// The update log: one entry per notes file (site/releases/) and per published
// GitHub release (github.mjs), newest first. A published release build takes
// over the notes file of its number: the planned version becomes released,
// with GitHub's date and notes, at no extra edit. Its tag's version is kept
// as an alias, the address release.yml gives the updater.
export function updateLog(local, published = []) {
  const entries = local.map((r) => ({
    version: r.version,
    aliases: [],
    channel: r.draft ? null : "release",
    draft: r.draft,
    date: r.date,
    esr: r.esr,
    summary: r.summary,
    steps: r.steps,
    advisory: r.advisory,
    items: null,
    url: null,
  }));
  for (const g of published) {
    const same = entries.find((e) => e.steps && coreOf(e.version) === g.core);
    if (same && g.channel === "release") {
      Object.assign(same, { draft: false, channel: "release", date: same.date ?? g.date, items: g.notes, url: g.url });
      same.aliases.push(g.version);
      continue;
    }
    entries.push({
      version: g.version,
      aliases: [],
      channel: g.channel,
      draft: false,
      date: g.date,
      esr: g.esr,
      summary: null,
      steps: null,
      advisory: null,
      items: g.notes,
      url: g.url,
    });
  }
  return entries.sort(compareReleases);
}

// The CMS (SaqrCorp/saqrcorp.github.io docs/CMS.md) writes an empty date or
// advisory as "", never null; a notes file means the same by either.
function fromFile(release) {
  for (const key of ["date", "advisory"]) if (release[key] === "") release[key] = null;
  return release;
}

export function loadReleases(dir) {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      const release = validateRelease(fromFile(JSON.parse(readFileSync(join(dir, name), "utf8"))), name);
      if (name !== `${release.version}.json`) throw new Error(`${name}: the file must be named ${release.version}.json`);
      return release;
    })
    .sort(compareReleases);
}
