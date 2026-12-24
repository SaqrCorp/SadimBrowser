/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A protection profile: the settings a product (or a person) keeps for one or
// more of SShield's five surfaces, with a target's own overrides on top
// (docs/PROFILES.md). Plain module: WebCrypto and JSON only, no Node or
// Workers API, so a Worker, the browser and Node read the same file.
//
//   const profile = parseProfile({ name: "My office", surfaces: { websites: { level: "strict" } },
//     targets: [{ surface: "websites", match: "*.example.com", settings: { scriptlets: false } }] });
//   resolveSettings(profile, "websites", "shop.example.com").scriptlets   // false
//   resolveSettings(profile, "websites", "example.org").cookies           // "block" (the strict value)
//
// A profile is data, never code: every key is in profiles/schema.mjs, every
// value is its type and range, and a key the catalogue does not have is an
// error rather than something a program later trips over.

import {
  ALL_SETTINGS,
  HTTP_METHODS,
  ITEM_PATTERNS,
  LEVELS,
  PROFILE_FORMAT,
  SETTINGS,
  SURFACES,
  presetFor,
} from "./schema.mjs";

export { LEVELS, PROFILE_FORMAT, SETTINGS, SURFACES, presetFor } from "./schema.mjs";

/** Why a profile was refused: `path` is where in the document, as "websites.settings.cookies". */
export class ProfileError extends Error {
  constructor(reason, path = "") {
    super(path ? `${path}: ${reason}` : reason);
    this.name = "ProfileError";
    this.path = path;
  }
}

const BY_KEY = new Map(ALL_SETTINGS.map(s => [`${s.surface}.${s.key}`, s]));
const NAME = /^[\w .:+-]{1,80}$/u;
const MATCH = /^[a-z0-9*?._:@/-]{1,200}$/i;
const MAX_TARGETS = 200;
const MAX_LIST_ITEMS = 200;

const isPlainObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** A setting's definition on a surface, or null when the catalogue has no such key. */
export function definitionOf(surface, key) {
  return BY_KEY.get(`${surface}.${key}`) ?? null;
}

/** Every setting a surface has, in screen order. */
export function settingsOf(surface) {
  return SETTINGS[surface] ?? [];
}

/**
 * Is this the value a setting accepts? Returns null when it is, or one line
 * saying what the setting takes. `where` names the setting in the message.
 */
function valueProblem(definition, value, where) {
  switch (definition.type) {
    case "boolean":
      return typeof value == "boolean" ? null : `${where} takes true or false`;
    case "choice":
      return definition.choices.includes(value) ? null : `${where} takes one of ${definition.choices.join(", ")}`;
    case "number":
      if (!Number.isSafeInteger(value)) {
        return `${where} takes a whole number`;
      }
      return value >= definition.min && value <= definition.max
        ? null
        : `${where} takes a number from ${definition.min} to ${definition.max}`;
    case "list": {
      if (!Array.isArray(value)) {
        return `${where} takes a list`;
      }
      if (value.length > MAX_LIST_ITEMS) {
        return `${where} takes at most ${MAX_LIST_ITEMS} items`;
      }
      const pattern = ITEM_PATTERNS[definition.item];
      const seen = new Set();
      for (const item of value) {
        if (typeof item != "string" || !pattern.test(item)) {
          return `${where} takes ${definition.item} items, and ${JSON.stringify(item)} is not one`;
        }
        const named = item.includes(":") ? item.slice(0, item.indexOf(":")) : item;
        if (seen.has(named)) {
          return `${where} names ${JSON.stringify(named)} twice`;
        }
        seen.add(named);
        if (definition.item == "httpMethod" && !HTTP_METHODS.includes(item)) {
          return `${where} takes a method from ${HTTP_METHODS.join(", ")}`;
        }
      }
      return null;
    }
    default:
      return `${where} has an unknown type`;
  }
}

/**
 * Everything wrong with a profile, in document order: an empty list means it
 * is good. Never throws, so a settings screen can show every problem at once.
 *
 * @param {unknown} value
 * @returns {{path: string, message: string}[]}
 */
export function validateProfile(value) {
  const problems = [];
  const bad = (path, message) => problems.push({ path, message });
  if (!isPlainObject(value)) {
    bad("", "a profile is an object");
    return problems;
  }
  if (value.format !== PROFILE_FORMAT) {
    bad("format", `is ${JSON.stringify(value.format)}, not ${PROFILE_FORMAT}`);
  }
  for (const key of Object.keys(value)) {
    if (!["format", "name", "surfaces", "targets"].includes(key)) {
      bad(key, "is not part of a profile");
    }
  }
  if (value.name !== undefined && (typeof value.name != "string" || !NAME.test(value.name))) {
    bad("name", "is the profile's name: 1 to 80 letters, digits, spaces and . : + - _");
  }
  if (value.surfaces === undefined) {
    bad("surfaces", "is missing: a profile names at least one surface");
  } else if (!isPlainObject(value.surfaces)) {
    bad("surfaces", "is an object of surfaces");
  } else {
    for (const [surface, body] of Object.entries(value.surfaces)) {
      const path = `surfaces.${surface}`;
      if (!Object.hasOwn(SURFACES, surface)) {
        bad(surface, `is not a surface; the surfaces are ${Object.keys(SURFACES).join(", ")}`);
        continue;
      }
      if (!isPlainObject(body)) {
        bad(path, "is an object with level and settings");
        continue;
      }
      for (const key of Object.keys(body)) {
        if (!["level", "settings"].includes(key)) {
          bad(`${path}.${key}`, "is not part of a surface");
        }
      }
      if (body.level !== undefined && !LEVELS.includes(body.level)) {
        bad(`${path}.level`, `is one of ${LEVELS.join(", ")}`);
      }
      if (body.settings !== undefined) {
        if (!isPlainObject(body.settings)) {
          bad(`${path}.settings`, "is an object of settings");
        } else {
          for (const [key, setting] of Object.entries(body.settings)) {
            const definition = definitionOf(surface, key);
            if (!definition) {
              bad(`${path}.settings.${key}`, `is not a ${surface} setting`);
              continue;
            }
            const problem = valueProblem(definition, setting, `${path}.settings.${key}`);
            if (problem) {
              bad(`${path}.settings.${key}`, problem);
            }
          }
        }
      }
      checkTogether(surface, value.surfaces[surface], path, bad);
    }
    if (!Object.keys(value.surfaces).length) {
      bad("surfaces", "names no surface");
    }
  }
  if (value.targets !== undefined) {
    if (!Array.isArray(value.targets)) {
      bad("targets", "is a list of targets");
    } else if (value.targets.length > MAX_TARGETS) {
      bad("targets", `holds at most ${MAX_TARGETS} targets`);
    } else {
      value.targets.forEach((target, i) => {
        const path = `targets[${i}]`;
        if (!isPlainObject(target)) {
          bad(path, "is an object with surface, match and settings");
          return;
        }
        for (const key of Object.keys(target)) {
          if (!["surface", "match", "settings"].includes(key)) {
            bad(`${path}.${key}`, "is not part of a target");
          }
        }
        if (!Object.hasOwn(SURFACES, target.surface)) {
          bad(`${path}.surface`, `is one of ${Object.keys(SURFACES).join(", ")}`);
          return;
        }
        if (typeof target.match != "string" || !MATCH.test(target.match)) {
          bad(`${path}.match`, "is a name or pattern: letters, digits, * ? . : / @ - _");
        }
        if (!isPlainObject(target.settings) || !Object.keys(target.settings).length) {
          bad(`${path}.settings`, "is an object of at least one setting");
          return;
        }
        for (const [key, setting] of Object.entries(target.settings)) {
          const definition = definitionOf(target.surface, key);
          if (!definition) {
            bad(`${path}.settings.${key}`, `is not a ${target.surface} setting`);
            continue;
          }
          const problem = valueProblem(definition, setting, `${path}.settings.${key}`);
          if (problem) {
            bad(`${path}.settings.${key}`, problem);
          }
        }
      });
    }
  }
  return problems;
}

/** Settings whose meaning depends on another on the same surface. */
function checkTogether(surface, body, path, bad) {
  const settings = body?.settings;
  if (!isPlainObject(settings)) {
    return;
  }
  const level = body.level ?? "standard";
  // The level's own problem is reported already; a value it does not have is
  // no basis for a second one, and the validator never throws.
  if (!LEVELS.includes(level)) {
    return;
  }
  const valueOf = key => (settings[key] !== undefined ? settings[key] : presetFor(surface, level)[key]);
  if (valueOf("maxPasswordLength") < valueOf("minPasswordLength")) {
    bad(`${path}.settings.maxPasswordLength`, "is shorter than minPasswordLength");
  }
  if (surface == "accounts" && valueOf("passkeysOnly") && !valueOf("allowPasskeys")) {
    bad(`${path}.settings.passkeysOnly`, "needs allowPasskeys on");
  }
  if (surface == "services" && Array.isArray(settings.methods) && !settings.methods.length) {
    bad(`${path}.settings.methods`, "names no method, so the service would answer nothing");
  }
}

/**
 * A checked profile. Throws a ProfileError at the first problem, naming where
 * it is; use validateProfile to show them all.
 *
 * @param {object|string} input A profile, or its JSON text.
 * @returns {object} the profile, unchanged
 */
export function parseProfile(input) {
  let value = input;
  if (typeof input == "string") {
    try {
      value = JSON.parse(input);
    } catch {
      throw new ProfileError("is not JSON", "");
    }
  }
  const problems = validateProfile(value);
  if (problems.length) {
    throw new ProfileError(problems[0].message, problems[0].path);
  }
  return value;
}

/**
 * Does a target's pattern name this site, app, device or account? `*` stands
 * for any run of characters and `?` for one. The match is on the whole name,
 * in either case.
 */
export function matches(pattern, name) {
  const escaped = String(pattern)
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`, "i").test(String(name ?? ""));
}

/**
 * The settings in force on one surface for one target: the surface's level,
 * then the surface's own settings, then every target whose pattern names it,
 * in the order the profile lists them, so the last word is the last match.
 *
 * A target name may be left out to ask what the surface itself says.
 *
 * @param {object} profile
 * @param {keyof SURFACES} surface
 * @param {string} [target]
 * @returns {Record<string, unknown>}
 */
export function resolveSettings(profile, surface, target) {
  if (!Object.hasOwn(SURFACES, surface)) {
    throw new ProfileError(`is not a surface; the surfaces are ${Object.keys(SURFACES).join(", ")}`, surface);
  }
  const body = profile.surfaces?.[surface];
  const settings = { ...presetFor(surface, body?.level ?? "standard"), ...(body?.settings ?? {}) };
  if (target === undefined || !Array.isArray(profile.targets)) {
    return settings;
  }
  for (const rule of profile.targets) {
    if (rule.surface == surface && matches(rule.match, target)) {
      Object.assign(settings, rule.settings);
    }
  }
  return settings;
}

/**
 * What this profile changes from Standard, for one surface and target: each
 * setting whose value is not the Standard value, with both.
 */
export function changedSettings(profile, surface, target) {
  const inForce = resolveSettings(profile, surface, target);
  const standard = presetFor(surface, "standard");
  const changed = {};
  for (const [key, value] of Object.entries(inForce)) {
    if (JSON.stringify(value) !== JSON.stringify(standard[key])) {
      changed[key] = { value, standard: standard[key] };
    }
  }
  return changed;
}

/** A profile over one surface at one level, with nothing else set. */
export function profileFor(surface, level = "standard", name) {
  if (!Object.hasOwn(SURFACES, surface)) {
    throw new ProfileError(`is not a surface; the surfaces are ${Object.keys(SURFACES).join(", ")}`, surface);
  }
  if (!LEVELS.includes(level)) {
    throw new ProfileError(`is one of ${LEVELS.join(", ")}`, "level");
  }
  return {
    format: PROFILE_FORMAT,
    ...(name === undefined ? {} : { name }),
    surfaces: { [surface]: { level } },
  };
}

/**
 * What a screen needs to show a profile without reading the catalogue: for
 * each surface it names, the level, how many settings differ from Standard,
 * and which of those settings are on at all.
 */
export function summarizeProfile(profile) {
  const surfaces = {};
  for (const [surface, body] of Object.entries(profile.surfaces ?? {})) {
    const changed = changedSettings(profile, surface);
    surfaces[surface] = {
      level: body.level ?? "standard",
      total: settingsOf(surface).length,
      changed: Object.keys(changed).length,
      keys: Object.keys(changed),
    };
  }
  return {
    name: profile.name ?? "",
    surfaces,
    targets: (profile.targets ?? []).map(t => ({ surface: t.surface, match: t.match, keys: Object.keys(t.settings) })),
  };
}

/**
 * A profile as one line of JSON, keys sorted at every depth, so two profiles
 * that mean the same thing have the same text (and the same digest).
 */
export function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** SHA-256 of a string as lowercase hex. WebCrypto only, so this module stands alone. */
async function sha256Hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The SHA-256 of a profile's canonical text, as lowercase hex. Two devices
 * holding the same profile show the same digest, so a person can check that
 * what they set is what runs.
 *
 * @param {object} profile
 * @returns {Promise<string>}
 */
export function profileDigest(profile) {
  return sha256Hex(canonicalJson(profile));
}
